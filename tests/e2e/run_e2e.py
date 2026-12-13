#!/usr/bin/env python3
"""Zark opaque-box E2E test suite CLI runner (Tiers 1–4)."""

from __future__ import annotations

import argparse
import importlib
import os
import sys
import time
import unittest
from pathlib import Path
from typing import Iterable


REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from tests.e2e.harness.base import SharedE2ERuntime
from tests.e2e.harness.browser import E2EBrowserSession
from tests.e2e.harness.server import ZarkServerProcess


TIER_MODULES: dict[int, tuple[str, str]] = {
    1: ("tests.e2e.test_tier1_features", "Tier 1 — Feature Coverage"),
    2: ("tests.e2e.test_tier2_boundaries", "Tier 2 — Boundaries & Corner Cases"),
    3: ("tests.e2e.test_tier3_combinations", "Tier 3 — Cross-Feature Combinations"),
    4: ("tests.e2e.test_tier4_scenarios", "Tier 4 — Real-World E2E Scenarios"),
}


def _iter_tests(suite: unittest.TestSuite) -> Iterable[unittest.TestCase]:
    for item in suite:
        if isinstance(item, unittest.TestSuite):
            yield from _iter_tests(item)
        else:
            yield item


def discover_tier_tests(
    tiers: list[int],
    filter_substr: str | None = None,
) -> dict[int, list[unittest.TestCase]]:
    loader = unittest.TestLoader()
    pattern = filter_substr.lower() if filter_substr else None
    by_tier: dict[int, list[unittest.TestCase]] = {}

    for tier in tiers:
        mod_name, _ = TIER_MODULES[tier]
        module = importlib.import_module(mod_name)
        raw_suite = loader.loadTestsFromModule(module)
        matched: list[unittest.TestCase] = []
        for test in _iter_tests(raw_suite):
            tid = test.id()
            if pattern is None or pattern in tid.lower():
                matched.append(test)
        by_tier[tier] = matched

    return by_tier


def run_check_infra() -> int:
    ext_url = os.environ.get("ZARK_E2E_BASE_URL") or None
    if not ext_url:
        print("[check-infra] Validating build artifacts...")
        ZarkServerProcess.validate_build_artifacts()
    else:
        print(f"[check-infra] Using external server {ext_url} (skipping local build artifact check)")

    server = ZarkServerProcess(external_base_url=ext_url)
    data_dir: Path | None = None
    t0 = time.monotonic()
    checks_passed = False

    try:
        server.start()
        data_dir = server.data_dir
        print(f"[check-infra] Server ready at {server.base_url} (DATA_DIR={data_dir})")

        status, health = server.http_get_json("/api/health")
        if status != 200 or health.get("status") != "ok" or health.get("db", {}).get("status") != "connected":
            raise RuntimeError(f"/api/health failed: HTTP {status} -> {health}")
        print(
            f"[check-infra] /api/health OK: version={health.get('version')}, "
            f"db={health['db'].get('status')}, activeRooms={health.get('activeRooms')}"
        )

        root_status, root_html = server.http_get_text("/")
        if root_status != 200 or '<div id="root">' not in root_html:
            raise RuntimeError(f"GET / did not serve SPA root (HTTP {root_status})")
        print("[check-infra] SPA root HTML OK (<div id=\"root\"> verified)")

        with E2EBrowserSession() as browser:
            mp = browser.open_device("phone_small", server.base_url, path="/", label="infra-smoke")
            title = mp.page.title()
            root_children = mp.page.evaluate("() => document.querySelectorAll('#root > *').length")
            if root_children <= 0:
                raise RuntimeError("SPA did not mount inside #root")
            if mp.page_errors:
                raise RuntimeError(f"Uncaught pageerror during smoke load: {mp.page_errors}")
            print(f"[check-infra] Headless Chromium OK: title={title!r}, mounted={root_children}")

        checks_passed = True
    finally:
        exit_code = server.stop()
        if not server.is_external:
            if checks_passed and exit_code != 0:
                raise RuntimeError(
                    f"Managed Zark server did not stop cleanly (exit_code={exit_code})"
                )
            print(f"[check-infra] Server stopped cleanly (exit_code={exit_code})")
            if data_dir is not None and data_dir.exists():
                raise RuntimeError(f"Temporary DATA_DIR was not deleted: {data_dir}")
            print(f"[check-infra] Temp DATA_DIR deleted verified ({data_dir})")

    elapsed = time.monotonic() - t0
    print(f"[check-infra] PASS in {elapsed:.2f}s")
    return 0


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run Zark opaque-box Playwright E2E test suite (Tiers 1–4).",
    )
    parser.add_argument(
        "--tier",
        type=int,
        choices=[1, 2, 3, 4],
        action="append",
        help="Tier(s) to run (repeatable). Defaults to all tiers 1..4.",
    )
    parser.add_argument(
        "--filter",
        dest="filter_substr",
        default=None,
        help="Case-insensitive substring filter matched against test IDs.",
    )
    parser.add_argument(
        "--list",
        action="store_true",
        help="List discovered tests by tier without starting server or browser.",
    )
    parser.add_argument(
        "--check-infra",
        action="store_true",
        help="Self-check server spawn, /api/health, SPA mount, Chromium, and temp DATA_DIR cleanup.",
    )
    parser.add_argument(
        "--verbosity",
        type=int,
        choices=[0, 1, 2],
        default=2,
        help="unittest verbosity level (default: 2).",
    )
    parser.add_argument(
        "--failfast",
        action="store_true",
        help="Stop on first failure or error.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)

    if args.check_infra:
        return run_check_infra()

    tiers = sorted(set(args.tier)) if args.tier else [1, 2, 3, 4]
    by_tier = discover_tier_tests(tiers, args.filter_substr)
    total_discovered = sum(len(tests) for tests in by_tier.values())

    if args.list:
        for tier in tiers:
            _, label = TIER_MODULES[tier]
            tests = by_tier[tier]
            print(f"\n=== {label} ({len(tests)} tests) ===")
            for t in tests:
                print(f"  {t.id()}")
        print(f"\nTotal discovered: {total_discovered} tests across {len(tiers)} tier(s).")
        return 0

    if total_discovered == 0:
        print(
            f"No tests matched tiers={tiers} filter={args.filter_substr!r}.",
            file=sys.stderr,
        )
        return 2

    tier_stats: list[tuple[int, str, int, int, int, int, int]] = []
    overall_ok = True
    t_start = time.monotonic()

    try:
        SharedE2ERuntime.acquire()
        runner = unittest.TextTestRunner(
            verbosity=args.verbosity,
            failfast=args.failfast,
            stream=sys.stdout,
        )
        for tier in tiers:
            _, label = TIER_MODULES[tier]
            tests = by_tier[tier]
            if not tests:
                continue
            print(f"\n{'=' * 72}\nRunning {label} ({len(tests)} tests)\n{'=' * 72}")
            suite = unittest.TestSuite(tests)
            res = runner.run(suite)
            skip_c = len(res.skipped)
            passed = res.testsRun - len(res.failures) - len(res.errors) - skip_c
            tier_stats.append(
                (tier, label, res.testsRun, passed, len(res.failures), len(res.errors), skip_c)
            )
            if not res.wasSuccessful() or skip_c > 0:
                overall_ok = False
                if args.failfast:
                    break
    finally:
        # Strict teardown order: close Chromium & contexts FIRST, then single SIGTERM to server.
        SharedE2ERuntime.shutdown()

    elapsed = time.monotonic() - t_start
    print(f"\n{'=' * 72}\nZark E2E Summary ({elapsed:.2f}s)\n{'=' * 72}")
    total_run = total_pass = total_fail = total_err = total_skip = 0
    for tier, label, run_c, pass_c, fail_c, err_c, skip_c in tier_stats:
        total_run += run_c
        total_pass += pass_c
        total_fail += fail_c
        total_err += err_c
        total_skip += skip_c
        status = "PASS" if (fail_c == 0 and err_c == 0 and skip_c == 0) else "FAIL"
        print(
            f"  [{status}] {label}: {pass_c}/{run_c} passed "
            f"(failures={fail_c}, errors={err_c}, skipped={skip_c})"
        )
    print(
        f"  TOTAL: {total_pass}/{total_run} passed "
        f"(failures={total_fail}, errors={total_err}, skipped={total_skip})"
    )
    return 0 if overall_ok and total_run > 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
