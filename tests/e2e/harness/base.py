"""Shared unittest base class binding the ephemeral Zark server & Chromium browser."""

from __future__ import annotations

import atexit
import os
import unittest
from typing import ClassVar

from .browser import E2EBrowserSession, ManagedPage
from .server import ZarkServerProcess
from .socketio_client import SocketIOClient


class SharedE2ERuntime:
    """Process-wide singleton managing one shared server + Chromium browser for a test run.

    Teardown strictly closes all browser contexts & Chromium BEFORE sending a single
    SIGTERM to the Zark Node server and cleaning up the temporary DATA_DIR.
    """

    server: ZarkServerProcess | None = None
    browser: E2EBrowserSession | None = None
    _refcount: int = 0
    _atexit_registered: bool = False

    @classmethod
    def acquire(cls) -> tuple[ZarkServerProcess, E2EBrowserSession]:
        if not cls._atexit_registered:
            atexit.register(cls.shutdown)
            cls._atexit_registered = True
        if cls.server is None:
            ext_url = os.environ.get("ZARK_E2E_BASE_URL") or None
            cls.server = ZarkServerProcess(external_base_url=ext_url).start()
        if cls.browser is None:
            cls.browser = E2EBrowserSession().start()
        cls._refcount += 1
        return cls.server, cls.browser

    @classmethod
    def shutdown(cls) -> None:
        # 1) Close browser & all contexts FIRST so WebSockets close cleanly.
        if cls.browser is not None:
            cls.browser.stop()
            cls.browser = None
        # 2) Send single SIGTERM to Zark server & remove temp DATA_DIR.
        if cls.server is not None:
            cls.server.stop()
            cls.server = None
        cls._refcount = 0


class ZarkE2ETestCase(unittest.TestCase):
    """Base TestCase providing isolated per-test BrowserContexts and pageerror checking."""

    server: ClassVar[ZarkServerProcess]
    browser_session: ClassVar[E2EBrowserSession]
    _allow_page_errors: bool = False

    @classmethod
    def setUpClass(cls) -> None:
        super().setUpClass()
        cls.server, cls.browser_session = SharedE2ERuntime.acquire()

    def setUp(self) -> None:
        super().setUp()
        self._managed_pages: list[ManagedPage] = []
        self._socket_clients: list[SocketIOClient] = []
        self._allow_page_errors = False

    @property
    def base_url(self) -> str:
        return self.server.base_url

    def open_device(
        self,
        profile_name: str,
        *,
        path: str = "/",
        locale: str = "en-US",
        label: str | None = None,
        local_storage: dict[str, str] | None = None,
    ) -> ManagedPage:
        managed = self.browser_session.open_device(
            profile_name,
            self.base_url,
            path=path,
            locale=locale,
            label=label,
            local_storage=local_storage,
        )
        self._managed_pages.append(managed)
        return managed

    def open_socket(self) -> SocketIOClient:
        client = SocketIOClient(self.server.ws_base_url).connect()
        self._socket_clients.append(client)
        return client

    def tearDown(self) -> None:
        # Capture failure screenshots if ZARK_E2E_ARTIFACTS_DIR is configured.
        outcome = getattr(self, "_outcome", None)
        failed = False
        if outcome is not None:
            result = getattr(outcome, "result", None)
            if result is not None:
                failed = any(t is self for t, _ in result.failures + result.errors)

        page_errors: list[str] = []
        for mp in self._managed_pages:
            if mp.page_errors:
                page_errors.extend(f"[{mp.label}] {e}" for e in mp.page_errors)

        will_fail_on_page_errors = bool(page_errors and not self._allow_page_errors and not failed)
        if failed or will_fail_on_page_errors:
            self.browser_session.save_failure_screenshots(self.id())

        for sock in self._socket_clients:
            sock.close()
        self._socket_clients.clear()

        for mp in self._managed_pages:
            self.browser_session.close_page(mp)
        self._managed_pages.clear()

        if will_fail_on_page_errors:
            self.fail("Uncaught browser pageerror(s):\n  - " + "\n  - ".join(page_errors))

        super().tearDown()
