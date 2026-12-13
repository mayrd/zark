"""Minimal genuine Engine.IO v4 / Socket.IO v4 WebSocket client for opaque-box protocol tests."""

from __future__ import annotations

import json
import re
import time
from typing import Any, Callable

import websocket


_ACK_RE = re.compile(r"^43(\d+)(.*)$", re.DOTALL)
_EVENT_RE = re.compile(r"^42(\d*)(.*)$", re.DOTALL)


class SocketIOClient:
    """Real Socket.IO v4 client over `websocket-client`.

    Speaks the public `/socket.io/?EIO=4&transport=websocket` wire protocol to verify
    server-side invariants (e.g. spectator `SEAT_REQUIRED`, 0-player Ludo `activeCorner`,
    `room:removed` eviction event) without importing any server code.
    """

    def __init__(self, ws_base_url: str, timeout: float = 5.0) -> None:
        self._ws_url = f"{ws_base_url.rstrip('/')}/socket.io/?EIO=4&transport=websocket"
        self._timeout = timeout
        self._ws: websocket.WebSocket | None = None
        self._ack_seq = 0
        self.events: list[tuple[str, Any]] = []
        self.sid: str | None = None

    def connect(self) -> "SocketIOClient":
        self._ws = websocket.create_connection(self._ws_url, timeout=self._timeout)
        # 1) Engine.IO OPEN packet: `0{"sid":...}`
        try:
            open_pkt = self._recv_raw(timeout=self._timeout)
        except websocket.WebSocketTimeoutException as exc:
            raise TimeoutError("Timed out waiting for Engine.IO OPEN packet (0)") from exc
        if open_pkt == "" or open_pkt.startswith("41"):
            raise ConnectionError("Socket.IO disconnected before Engine.IO OPEN packet (0)")
        if not open_pkt.startswith("0"):
            raise RuntimeError(f"Expected Engine.IO OPEN (0), got: {open_pkt!r}")
        # 2) Socket.IO CONNECT packet: `40`
        self._ws.send("40")
        # 3) Wait for Socket.IO CONNECT ack: `40{"sid":...}`
        deadline = time.monotonic() + self._timeout
        while time.monotonic() < deadline:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            try:
                pkt = self._recv_raw(timeout=min(0.5, max(0.05, remaining)))
            except websocket.WebSocketTimeoutException:
                continue
            if pkt == "" or pkt.startswith("41"):
                raise ConnectionError("Socket.IO disconnected during handshake")
            if pkt == "2":
                self._ws.send("3")
                continue
            if pkt.startswith("40"):
                payload_txt = pkt[2:]
                if payload_txt:
                    self.sid = json.loads(payload_txt).get("sid")
                return self
            self._handle_packet(pkt)
        raise TimeoutError("Timed out waiting for Socket.IO CONNECT ack (40)")

    def _recv_raw(self, timeout: float) -> str:
        if self._ws is None:
            raise RuntimeError("SocketIOClient is not connected")
        self._ws.settimeout(timeout)
        data = self._ws.recv()
        if isinstance(data, bytes):
            return data.decode("utf-8", errors="replace")
        return str(data)

    def _handle_packet(self, pkt: str) -> tuple[int | None, Any | None]:
        """Process one wire packet. Returns (ack_id, ack_data) if it is an ACK packet."""
        if pkt == "2":
            # Engine.IO PING -> PONG
            if self._ws is not None:
                self._ws.send("3")
            return None, None
        if pkt == "3" or pkt == "40" or pkt.startswith("0"):
            return None, None
        if pkt.startswith("41"):
            return None, None

        ack_match = _ACK_RE.match(pkt)
        if ack_match:
            ack_id = int(ack_match.group(1))
            body = json.loads(ack_match.group(2)) if ack_match.group(2) else []
            value = body[0] if isinstance(body, list) and len(body) == 1 else body
            return ack_id, value

        event_match = _EVENT_RE.match(pkt)
        if event_match:
            arr = json.loads(event_match.group(2))
            if isinstance(arr, list) and len(arr) >= 1:
                ev_name = str(arr[0])
                ev_payload = arr[1] if len(arr) > 1 else None
                self.events.append((ev_name, ev_payload))
            return None, None

        return None, None

    def emit(
        self,
        event: str,
        payload: Any = None,
        *,
        expect_ack: bool = True,
        timeout: float = 5.0,
    ) -> Any:
        if self._ws is None:
            raise RuntimeError("SocketIOClient is not connected")
        body = [event] if payload is None else [event, payload]
        if not expect_ack:
            self._ws.send("42" + json.dumps(body))
            return None

        self._ack_seq += 1
        ack_id = self._ack_seq
        self._ws.send(f"42{ack_id}{json.dumps(body)}")

        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            try:
                pkt = self._recv_raw(timeout=min(0.5, max(0.05, remaining)))
            except websocket.WebSocketTimeoutException:
                continue
            if pkt == "" or pkt.startswith("41"):
                raise ConnectionError(
                    f"Socket.IO connection closed while waiting for ack #{ack_id} on event {event!r}"
                )
            got_id, value = self._handle_packet(pkt)
            if got_id == ack_id:
                return value
        raise TimeoutError(f"Timed out waiting for ack #{ack_id} on event {event!r}")

    def drain_events(self, duration_s: float = 0.25) -> list[tuple[str, Any]]:
        """Non-destructively read any pending pushed events for up to `duration_s`."""
        deadline = time.monotonic() + duration_s
        while time.monotonic() < deadline:
            try:
                pkt = self._recv_raw(timeout=min(0.08, max(0.01, deadline - time.monotonic())))
                if pkt == "" or pkt.startswith("41"):
                    break
                self._handle_packet(pkt)
            except websocket.WebSocketTimeoutException:
                break
            except Exception:
                break
        return list(self.events)

    def wait_for_event(
        self,
        event_name: str,
        *,
        predicate: Callable[[Any], bool] | None = None,
        timeout: float = 5.0,
        consume: bool = True,
    ) -> Any:
        """Wait for a server-pushed event matching `event_name` (and optional `predicate`)."""
        def _find_in_buffer() -> tuple[int, Any] | None:
            for idx, (name, payload) in enumerate(self.events):
                if name == event_name and (predicate is None or predicate(payload)):
                    return idx, payload
            return None

        found = _find_in_buffer()
        if found is not None:
            idx, payload = found
            if consume:
                self.events.pop(idx)
            return payload

        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            try:
                pkt = self._recv_raw(timeout=min(0.5, max(0.05, remaining)))
            except websocket.WebSocketTimeoutException:
                continue
            if pkt == "" or pkt.startswith("41"):
                raise ConnectionError(
                    f"Socket.IO connection closed while waiting for event {event_name!r}"
                )
            self._handle_packet(pkt)
            found = _find_in_buffer()
            if found is not None:
                idx, payload = found
                if consume:
                    self.events.pop(idx)
                return payload

        seen = [name for name, _ in self.events]
        raise TimeoutError(
            f"Timed out after {timeout}s waiting for Socket.IO event {event_name!r} "
            f"(seen events: {seen})"
        )

    def close(self) -> None:
        if self._ws is not None:
            try:
                self._ws.close()
            except Exception:
                pass
            self._ws = None

    def __enter__(self) -> "SocketIOClient":
        return self.connect()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()
