"""Shared Playwright Chromium session and realistic multi-device context factory."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from playwright.sync_api import Browser, BrowserContext, Page, Playwright, sync_playwright


@dataclass(frozen=True)
class DeviceProfile:
    name: str
    width: int
    height: int
    is_mobile: bool
    has_touch: bool
    device_scale_factor: float


DEVICE_PROFILES: dict[str, DeviceProfile] = {
    "phone_small": DeviceProfile(
        name="phone_small",
        width=360,
        height=667,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=2,
    ),
    "phone_portrait": DeviceProfile(
        name="phone_portrait",
        width=390,
        height=844,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=3,
    ),
    "phone_landscape": DeviceProfile(
        name="phone_landscape",
        width=667,
        height=375,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=2,
    ),
    "tablet_portrait": DeviceProfile(
        name="tablet_portrait",
        width=768,
        height=1024,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=2,
    ),
    "tablet_landscape": DeviceProfile(
        name="tablet_landscape",
        width=1024,
        height=768,
        is_mobile=True,
        has_touch=True,
        device_scale_factor=2,
    ),
    "tv_hd": DeviceProfile(
        name="tv_hd",
        width=1280,
        height=720,
        is_mobile=False,
        has_touch=False,
        device_scale_factor=1,
    ),
    "tv_fhd": DeviceProfile(
        name="tv_fhd",
        width=1920,
        height=1080,
        is_mobile=False,
        has_touch=False,
        device_scale_factor=1,
    ),
}


@dataclass
class ManagedPage:
    label: str
    profile: DeviceProfile
    context: BrowserContext
    page: Page
    page_errors: list[str] = field(default_factory=list)
    console_errors: list[str] = field(default_factory=list)

    def close(self) -> None:
        try:
            self.context.close()
        except Exception:
            pass


class E2EBrowserSession:
    """Manages a single shared headless Chromium Browser and per-test isolated BrowserContexts."""

    def __init__(self, *, default_timeout_ms: int = 8000) -> None:
        self._playwright: Playwright | None = None
        self._browser: Browser | None = None
        self._default_timeout_ms = default_timeout_ms
        self._open_pages: list[ManagedPage] = []

    def start(self) -> "E2EBrowserSession":
        if self._browser is not None:
            return self
        self._playwright = sync_playwright().start()
        self._browser = self._playwright.chromium.launch(headless=True)
        return self

    @property
    def browser(self) -> Browser:
        if self._browser is None:
            raise RuntimeError("E2EBrowserSession has not been started")
        return self._browser

    def open_device(
        self,
        profile_name: str,
        base_url: str,
        *,
        path: str = "/",
        locale: str = "en-US",
        label: str | None = None,
        local_storage: dict[str, str] | None = None,
        wait_until: str = "domcontentloaded",
    ) -> ManagedPage:
        if profile_name not in DEVICE_PROFILES:
            raise ValueError(
                f"Unknown device profile {profile_name!r}; expected one of {sorted(DEVICE_PROFILES)}"
            )
        profile = DEVICE_PROFILES[profile_name]
        ctx = self.browser.new_context(
            viewport={"width": profile.width, "height": profile.height},
            is_mobile=profile.is_mobile,
            has_touch=profile.has_touch,
            device_scale_factor=profile.device_scale_factor,
            locale=locale,
            service_workers="block",
        )
        ctx.set_default_timeout(self._default_timeout_ms)
        try:
            ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=base_url)
        except Exception:
            pass

        if local_storage:
            items_js = "\n".join(
                f"      window.localStorage.setItem({json.dumps(k)}, {json.dumps(v)});"
                for k, v in local_storage.items()
            )
            ctx.add_init_script(
                "(() => {\n"
                "  try {\n"
                "    if (!window.sessionStorage.getItem('__zark_e2e_ls_seeded')) {\n"
                f"{items_js}\n"
                "      window.sessionStorage.setItem('__zark_e2e_ls_seeded', '1');\n"
                "    }\n"
                "  } catch (e) {}\n"
                "})();"
            )

        page = ctx.new_page()
        page.set_default_timeout(self._default_timeout_ms)

        managed = ManagedPage(
            label=label or f"{profile_name}-{len(self._open_pages) + 1}",
            profile=profile,
            context=ctx,
            page=page,
        )
        page.on("pageerror", lambda err: managed.page_errors.append(str(err)))
        page.on(
            "console",
            lambda msg: managed.console_errors.append(msg.text)
            if msg.type == "error"
            else None,
        )

        self._open_pages.append(managed)

        if path is not None:
            url = f"{base_url.rstrip('/')}{path if path.startswith('/') else '/' + path}"
            page.goto(url, wait_until=wait_until)
            page.wait_for_selector("#root > *", timeout=self._default_timeout_ms)

        return managed

    def close_page(self, managed: ManagedPage) -> None:
        if managed in self._open_pages:
            self._open_pages.remove(managed)
        managed.close()

    def close_all_contexts(self) -> None:
        pages = list(self._open_pages)
        self._open_pages.clear()
        for managed in pages:
            managed.close()

    def save_failure_screenshots(self, test_id: str) -> list[Path]:
        artifacts_dir = os.environ.get("ZARK_E2E_ARTIFACTS_DIR")
        if not artifacts_dir:
            return []
        out_dir = Path(artifacts_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        safe_id = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in test_id)
        saved: list[Path] = []
        for idx, managed in enumerate(self._open_pages):
            try:
                safe_label = "".join(
                    ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in managed.label
                )
                target = out_dir / f"{safe_id}_{idx}_{safe_label}.png"
                managed.page.screenshot(path=str(target), full_page=False)
                saved.append(target)
            except Exception:
                pass
        return saved

    def stop(self) -> None:
        self.close_all_contexts()
        if self._browser is not None:
            try:
                self._browser.close()
            except Exception:
                pass
            self._browser = None
        if self._playwright is not None:
            try:
                self._playwright.stop()
            except Exception:
                pass
            self._playwright = None

    def __enter__(self) -> "E2EBrowserSession":
        return self.start()

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()
