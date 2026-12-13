"""Ephemeral production Zark server lifecycle manager for E2E tests."""

from __future__ import annotations

import json
import os
import shutil
import signal
import socket
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any


REPO_ROOT = Path(__file__).resolve().parents[3]
SERVER_DIST_ENTRY = REPO_ROOT / "apps" / "server" / "dist" / "index.js"
WEB_DIST_DIR = REPO_ROOT / "apps" / "web" / "dist"
WEB_DIST_INDEX = WEB_DIST_DIR / "index.html"


def _pick_free_loopback_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


class ZarkServerProcess:
    """Context manager launching a real compiled Zark server on a free loopback port.

    Guarantees:
    - Validates `apps/server/dist/index.js` and `apps/web/dist/index.html` exist.
    - Uses an isolated temporary `DATA_DIR` (never touching repo `./data` and never `:memory:`).
    - Sets `NODE_ENV=test` so rate-limiting does not throttle E2E room bursts.
    - Polls `GET /api/health` (`status == "ok"` and `db.status == "connected"`) AND
      `GET /` (`<div id="root">`) before yielding.
    - Shuts down cleanly with a single `SIGTERM` (up to 5s wait), escalating to
      `SIGKILL` only on timeout, then removes the temporary `DATA_DIR`.
    """

    def __init__(
        self,
        *,
        external_base_url: str | None = None,
        startup_timeout_s: float = 15.0,
        shutdown_timeout_s: float = 5.0,
    ) -> None:
        self._external_base_url = external_base_url.rstrip("/") if external_base_url else None
        self._startup_timeout_s = startup_timeout_s
        self._shutdown_timeout_s = shutdown_timeout_s
        self._proc: subprocess.Popen[bytes] | None = None
        self._data_dir: Path | None = None
        self._port: int | None = None
        self._base_url: str | None = self._external_base_url
        self._stderr_file: Any | None = None
        self._stderr_log_path: Path | None = None

    @property
    def base_url(self) -> str:
        if not self._base_url:
            raise RuntimeError("ZarkServerProcess has not been started")
        return self._base_url

    @property
    def ws_base_url(self) -> str:
        url = self.base_url
        if url.startswith("https://"):
            return "wss://" + url[len("https://") :]
        if url.startswith("http://"):
            return "ws://" + url[len("http://") :]
        return url

    @property
    def data_dir(self) -> Path | None:
        return self._data_dir

    @property
    def port(self) -> int | None:
        return self._port

    @property
    def is_external(self) -> bool:
        return self._external_base_url is not None

    @staticmethod
    def validate_build_artifacts() -> None:
        missing: list[str] = []
        if not SERVER_DIST_ENTRY.is_file():
            missing.append(str(SERVER_DIST_ENTRY))
        if not WEB_DIST_INDEX.is_file():
            missing.append(str(WEB_DIST_INDEX))
        if missing:
            raise FileNotFoundError(
                "Missing compiled Zark build artifacts:\n  - "
                + "\n  - ".join(missing)
                + "\nRun `pnpm build` in the repository root before executing E2E tests."
            )

    def http_get_text(self, path: str, timeout: float = 5.0) -> tuple[int, str]:
        url = f"{self.base_url}{path if path.startswith('/') else '/' + path}"
        req = urllib.request.Request(url, method="GET")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            return exc.code, body

    def http_get_json(self, path: str, timeout: float = 5.0) -> tuple[int, dict[str, Any]]:
        status, text = self.http_get_text(path, timeout=timeout)
        return status, json.loads(text)

    def start(self) -> "ZarkServerProcess":
        if self._external_base_url:
            self._wait_until_ready()
            return self

        self.validate_build_artifacts()

        last_err: Exception | None = None
        for attempt in range(3):
            port = _pick_free_loopback_port()
            data_dir = Path(tempfile.mkdtemp(prefix="zark-e2e-data-"))
            base_url = f"http://127.0.0.1:{port}"
            env = os.environ.copy()
            env.update(
                {
                    "HOST": "127.0.0.1",
                    "PORT": str(port),
                    "PUBLIC_URL": base_url,
                    "DATA_DIR": str(data_dir),
                    "STATIC_DIR": str(WEB_DIST_DIR),
                    "NODE_ENV": "test",
                }
            )
            stderr_log_path = data_dir / "server.stderr.log"
            stderr_fh = open(stderr_log_path, "w+", encoding="utf-8")
            try:
                proc = subprocess.Popen(
                    ["node", str(SERVER_DIST_ENTRY)],
                    cwd=str(REPO_ROOT),
                    env=env,
                    stdout=subprocess.DEVNULL,
                    stderr=stderr_fh,
                )
            except Exception:
                try:
                    stderr_fh.close()
                except Exception:
                    pass
                shutil.rmtree(data_dir, ignore_errors=True)
                raise
            self._proc = proc
            self._data_dir = data_dir
            self._port = port
            self._base_url = base_url
            self._stderr_file = stderr_fh
            self._stderr_log_path = stderr_log_path

            try:
                self._wait_until_ready()
                return self
            except Exception as exc:
                last_err = exc
                stderr_out = self._read_stderr_log()
                self.stop()
                if ("EADDRINUSE" in stderr_out or "EADDRINUSE" in str(exc)) and attempt < 2:
                    continue
                raise RuntimeError(
                    f"Failed to boot Zark E2E server on {base_url}: {exc}\n"
                    f"Server stderr:\n{stderr_out.strip()}"
                ) from exc

        raise RuntimeError(f"Failed to boot Zark E2E server after retries: {last_err}")

    def _read_stderr_log(self) -> str:
        if self._stderr_file is not None:
            try:
                self._stderr_file.flush()
            except Exception:
                pass
        if self._stderr_log_path is not None and self._stderr_log_path.is_file():
            try:
                return self._stderr_log_path.read_text(encoding="utf-8", errors="replace")
            except Exception:
                return ""
        return ""

    def _wait_until_ready(self) -> None:
        deadline = time.monotonic() + self._startup_timeout_s
        last_reason = "no response yet"
        while time.monotonic() < deadline:
            if self._proc is not None and self._proc.poll() is not None:
                stderr_out = self._read_stderr_log()
                raise RuntimeError(
                    f"Zark server exited prematurely with code {self._proc.returncode}: {stderr_out.strip()}"
                )
            try:
                health_status, health = self.http_get_json("/api/health", timeout=1.5)
                if (
                    health_status == 200
                    and health.get("status") == "ok"
                    and isinstance(health.get("db"), dict)
                    and health["db"].get("status") == "connected"
                ):
                    root_status, root_html = self.http_get_text("/", timeout=1.5)
                    if root_status == 200 and '<div id="root">' in root_html:
                        return
                    last_reason = f"GET / returned {root_status} without <div id=\"root\">"
                else:
                    last_reason = f"GET /api/health returned {health_status}: {health}"
            except Exception as exc:
                last_reason = str(exc)
            time.sleep(0.1)

        raise TimeoutError(
            f"Zark server at {self._base_url} did not become ready within "
            f"{self._startup_timeout_s}s (last status: {last_reason})"
        )

    def stop(self) -> int | None:
        exit_code: int | None = None
        proc = self._proc
        self._proc = None

        if proc is not None:
            if proc.poll() is None:
                # Send exactly ONE SIGTERM so Node runs its single graceful shutdown path.
                proc.send_signal(signal.SIGTERM)
                try:
                    exit_code = proc.wait(timeout=self._shutdown_timeout_s)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    exit_code = proc.wait(timeout=3.0)
            else:
                exit_code = proc.returncode

        stderr_fh = self._stderr_file
        self._stderr_file = None
        self._stderr_log_path = None
        if stderr_fh is not None:
            try:
                stderr_fh.close()
            except Exception:
                pass

        data_dir = self._data_dir
        self._data_dir = None
        if data_dir is not None and data_dir.exists():
            shutil.rmtree(data_dir, ignore_errors=True)

        return exit_code

    def __enter__(self) -> "ZarkServerProcess":
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()
