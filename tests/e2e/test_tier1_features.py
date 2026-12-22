"""Tier 1 — Comprehensive Feature Coverage E2E Tests (Areas A–F, 36 tests)."""

from __future__ import annotations

import re
import time

from playwright.sync_api import expect

from tests.e2e.harness.base import ZarkE2ETestCase
from tests.e2e.harness.geometry import (
    assert_clickable_via_element_from_point,
    assert_inside_viewport,
    assert_ludo_square_and_single_viewport,
    assert_no_horizontal_overflow,
    assert_touch_targets,
)
from tests.e2e.harness.wordlists import (
    assert_code_matches_locale,
    make_forgiving_variants,
    normalize_room_code,
)
from tests.e2e.harness.zark_flows import (
    AVATAR_REGEXES,
    RE_CLOSE,
    RE_CREATE_ROOM,
    RE_JOIN_ROOM,
    RE_PHONES_ONLY,
    RE_START_CENTER,
    RE_TABLE_CONTROLS,
    apply_scale_preset,
    close_active_modal,
    create_center_screen_room,
    create_phones_only_room,
    extract_room_code,
    find_scale_trigger,
    join_room_manually,
    join_room_via_url,
    launch_game,
    open_diagnostics,
    open_options,
    open_qr_modal,
    open_scale_control,
    open_scoreboard,
    open_table_controls,
    resolve_modal_panel,
    resume_active_game,
    return_to_lobby,
    select_theme,
    set_scale_extremes,
    switch_language,
)


# =============================================================================
# Area A — Mobile Onboarding, Lobby & Gameplay UX (6 tests)
# =============================================================================


class TestTier1AreaAMobileUX(ZarkE2ETestCase):
    def test_a01_mobile_portrait_zero_overflow_start_and_lobby(self) -> None:
        for profile in ("phone_small", "phone_portrait"):
            mp = self.open_device(profile, label=f"start-{profile}")
            assert_no_horizontal_overflow(mp.page, label=f"{profile} start")
            # Primary Start Screen CTA (not header utility button) must sit above initial portrait fold
            cta = None
            for pattern in (RE_START_CENTER, RE_PHONES_ONLY, RE_CREATE_ROOM, RE_JOIN_ROOM):
                cand = mp.page.get_by_role("button", name=pattern).first
                if cand.count() > 0 and cand.is_visible():
                    cta = cand
                    break
            self.assertIsNotNone(cta, f"Could not find primary Start Screen CTA on {profile}")
            box = cta.bounding_box()
            self.assertIsNotNone(box)
            self.assertLessEqual(
                box["y"] + box["height"],
                mp.profile.height,
                f"Start Screen primary CTA must sit completely above initial portrait fold on {profile}: {box}",
            )

            code = create_phones_only_room(mp.page, f"Player{profile[-3:]}")
            self.assertRegex(code, r"^[A-Z]+-[A-Z]+")
            assert_no_horizontal_overflow(mp.page, label=f"{profile} lobby")

    def test_a02_mobile_landscape_zero_overflow_gameplay(self) -> None:
        phone = self.open_device("phone_landscape", label="land-phone")
        assert_no_horizontal_overflow(phone.page, label="landscape start")
        create_phones_only_room(phone.page, "Lana")
        assert_no_horizontal_overflow(phone.page, label="landscape lobby")
        launch_game(phone.page, "color-match")
        assert_no_horizontal_overflow(phone.page, label="landscape color-match")

    def test_a03_mobile_unified_single_tabletop_header_f04(self) -> None:
        phone = self.open_device("phone_portrait", label="header-phone")
        create_phones_only_room(phone.page, "Mia")
        launch_game(phone.page, "color-match")

        # F04: App.tsx global <header> MUST collapse during active tabletop on mobile too,
        # leaving a single unified compact gameplay header (no duplicate header / duplicate Options).
        header_metrics = phone.page.evaluate(
            """() => {
                const headers = Array.from(document.querySelectorAll('header')).filter((el) => {
                    const st = window.getComputedStyle(el);
                    const r = el.getBoundingClientRect();
                    return st.display !== 'none' && st.visibility !== 'hidden' && r.height > 4;
                });
                const optionBtns = Array.from(document.querySelectorAll('button')).filter((b) => {
                    const st = window.getComputedStyle(b);
                    const r = b.getBoundingClientRect();
                    const lbl = (b.innerText || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
                    return st.display !== 'none' && r.width > 0 && r.height > 0 && /options|optionen|opciones/i.test(lbl);
                });
                return {
                    visibleHeaderCount: headers.length,
                    headerHeights: headers.map((h) => h.getBoundingClientRect().height),
                    visibleOptionsButtons: optionBtns.length,
                    hasGlobalTagline: /family tabletop/i.test(document.body.innerText),
                };
            }"""
        )
        self.assertFalse(
            header_metrics["hasGlobalTagline"],
            f"Global App header tagline remained visible during mobile tabletop (F04): {header_metrics}",
        )
        self.assertLessEqual(
            header_metrics["visibleHeaderCount"],
            1,
            f"Expected <= 1 unified header during mobile tabletop (F04): {header_metrics}",
        )
        self.assertEqual(
            header_metrics["visibleOptionsButtons"],
            1,
            f"Expected exactly 1 Options trigger in unified mobile tabletop bar (F04): {header_metrics}",
        )

    def test_a04_mobile_dvh_and_safe_area_shell_f03(self) -> None:
        phone = self.open_device("phone_portrait", label="dvh-phone")
        create_phones_only_room(phone.page, "Noah")
        launch_game(phone.page, "color-match")

        metrics = phone.page.evaluate(
            """() => {
                const shellCandidates = [
                    document.querySelector('#root > div'),
                    document.querySelector('#root > div > main'),
                    ...Array.from(document.querySelectorAll('#root > div > div')).slice(0, 4),
                ].filter(Boolean);

                const shellClasses = shellCandidates.map((el) => String(el.className || ''));
                let shellUsesDvh = shellClasses.some((cls) => /dvh/i.test(cls));
                let hasSafeAreaRule = false;

                const sheets = Array.from(document.styleSheets);
                for (const sh of sheets) {
                    try {
                        for (const rule of Array.from(sh.cssRules || [])) {
                            const txt = rule.cssText || '';
                            if (txt.includes('safe-area-inset')) hasSafeAreaRule = true;
                            if (!shellUsesDvh && txt.includes('dvh') && rule.selectorText) {
                                for (const el of shellCandidates) {
                                    try {
                                        if (el.matches(rule.selectorText)) {
                                            shellUsesDvh = true;
                                            break;
                                        }
                                    } catch (e) {}
                                }
                            }
                        }
                    } catch (e) {}
                }
                return {
                    hasSafeAreaRule,
                    shellUsesDvh,
                    shellClasses: shellClasses.slice(0, 3),
                    scrollHeight: document.documentElement.scrollHeight,
                    innerHeight: window.innerHeight,
                };
            }"""
        )
        self.assertTrue(
            metrics["hasSafeAreaRule"],
            f"Expected env(safe-area-inset-*) CSS utility rules in stylesheet (F03): {metrics}",
        )
        self.assertTrue(
            metrics["shellUsesDvh"],
            f"Expected app shell / active tabletop container itself to use dvh height sizing (F03): {metrics}",
        )
        assert_no_horizontal_overflow(phone.page, label="dvh-phone tabletop")

    def test_a05_mobile_private_hand_actions_sort_send_and_privacy_shield_f14(self) -> None:
        phone = self.open_device("phone_portrait", label="hand-phone")
        create_phones_only_room(phone.page, "Clara")
        launch_game(phone.page, "color-match")
        time.sleep(0.35)

        def _count_hand_cards() -> int:
            return int(
                phone.page.evaluate(
                    """() => {
                        const scrollers = Array.from(document.querySelectorAll('div, section')).filter((el) => {
                            const ox = window.getComputedStyle(el).overflowX;
                            return (ox === 'auto' || ox === 'scroll') && el.getBoundingClientRect().height >= 70;
                        });
                        let best = 0;
                        for (const sc of scrollers) {
                            const tagged = Array.from(sc.querySelectorAll('[data-card-id]')).filter((c) => {
                                const r = c.getBoundingClientRect();
                                return r.width >= 40 && r.height >= 60;
                            });
                            if (tagged.length > best) best = tagged.length;
                            const inner = sc.firstElementChild && sc.children.length === 1 ? sc.firstElementChild : sc;
                            const children = Array.from(inner.children).filter((c) => {
                                const r = c.getBoundingClientRect();
                                return r.width >= 40 && r.height >= 60;
                            });
                            if (children.length > best) best = children.length;
                        }
                        return best;
                    }"""
                )
            )

        before_draw = _count_hand_cards()
        self.assertGreaterEqual(before_draw, 7, f"Expected initial Color Match hand >= 7 cards, got {before_draw}")

        # Draw a card via Draw Card / Draw button (7 -> 8)
        draw_btn = phone.page.get_by_role("button", name=re.compile(r"draw|ziehen|robar|piocher", re.I)).first
        self.assertTrue(draw_btn.is_visible(), "Draw button should be visible in PrivateHandTray")
        draw_btn.click()
        time.sleep(0.35)
        after_draw = _count_hand_cards()
        self.assertEqual(
            after_draw,
            before_draw + 1,
            f"Expected Draw to increment hand count from {before_draw} to {before_draw + 1}, got {after_draw}",
        )

        # Sort hand (succeeds and preserves card count)
        sort_btn = phone.page.get_by_role("button", name=re.compile(r"sort|sortieren|ordenar|trier", re.I)).first
        self.assertTrue(sort_btn.is_visible())
        sort_btn.click()
        time.sleep(0.25)
        self.assertEqual(_count_hand_cards(), after_draw, "Sort hand must preserve hand card count")

        # Select card #1 and Send to community table (hand count decreases by 1)
        first_card_xy = phone.page.evaluate(
            """() => {
                const scrollers = Array.from(document.querySelectorAll('div, section')).filter((el) => {
                    const ox = window.getComputedStyle(el).overflowX;
                    return (ox === 'auto' || ox === 'scroll') && el.getBoundingClientRect().height >= 70;
                });
                for (const sc of scrollers) {
                    sc.scrollLeft = 0;
                    const inner = sc.firstElementChild && sc.children.length === 1 ? sc.firstElementChild : sc;
                    const cards = Array.from(inner.children).filter((c) => {
                        const r = c.getBoundingClientRect();
                        return r.width >= 40 && r.height >= 60;
                    });
                    if (cards.length >= 1) {
                        const r = cards[0].getBoundingClientRect();
                        return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 };
                    }
                }
                return null;
            }"""
        )
        self.assertIsNotNone(first_card_xy, "Could not locate card #1 in PrivateHandTray for Send check")
        phone.page.mouse.click(first_card_xy["x"], first_card_xy["y"])
        time.sleep(0.2)
        send_btn = phone.page.get_by_role("button", name=re.compile(r"send up|send selected|senden|enviar|envoyer", re.I)).first
        self.assertTrue(send_btn.is_visible(), "Selecting a hand card should reveal/enable Send button")
        send_btn.click()
        time.sleep(0.35)
        after_send = _count_hand_cards()
        self.assertEqual(
            after_send,
            after_draw - 1,
            f"Expected Send to move selected card to community table ({after_draw} -> {after_draw - 1}), got {after_send}",
        )

        # Privacy shield toggle: Hide Hand -> overlay appears -> tap overlay to reveal
        hide_btn = phone.page.get_by_role("button", name=re.compile(r"hide hand|verdecken|ocultar mano|cacher", re.I)).first
        self.assertTrue(hide_btn.is_visible())
        hide_btn.click()
        shield = phone.page.get_by_text(re.compile(r"hand shielded|tap to peek", re.I)).first
        shield.wait_for(state="visible", timeout=4000)
        shield.click()
        shield.wait_for(state="hidden", timeout=4000)

        # Bottom thumb bar check (F14): primary hand actions live in lower half of phone viewport
        sort_box = sort_btn.bounding_box()
        self.assertIsNotNone(sort_box)
        self.assertGreater(
            sort_box["y"],
            phone.profile.height * 0.55,
            f"Expected F14 bottom thumb-friendly action bar in lower viewport half, got y={sort_box['y']}",
        )

    def test_a06_mobile_poker_2tap_allin_and_sandbox_dice_tap_to_hold_f12_f15(self) -> None:
        phone = self.open_device("phone_portrait", label="poker-dice-phone")
        create_phones_only_room(phone.page, "Felix")
        launch_game(phone.page, "texas-holdem")

        # Stage +25 twice, then take back 25 before placing onto the table!
        bet_25 = phone.page.get_by_role("button", name=re.compile(r"\+25")).first
        bet_25.wait_for(state="visible", timeout=5000)
        bet_25.click()
        bet_25.click()
        time.sleep(0.2)
        self.assertIn("1,000", phone.page.locator("body").inner_text(), "Staging chips must not deduct chips before placing")
        remove_25 = phone.page.locator('[data-remove-staged-chip="25"]')
        remove_25.wait_for(state="visible", timeout=3000)
        remove_25.click()
        time.sleep(0.15)
        place_btn = phone.page.locator('[data-place-bet-button="true"]')
        self.assertIn("25", place_btn.inner_text())
        place_btn.click()
        time.sleep(0.3)
        self.assertIn("975", phone.page.locator("body").inner_text(), "Placing staged 25 should reduce chips from 1000 to 975")

        # F15: 2-tap All-In guard — first tap MUST NOT deduct chips!
        all_in = phone.page.get_by_role("button", name=re.compile(r"all-in", re.I)).first
        all_in.click()
        time.sleep(0.3)
        body_after_first = phone.page.locator("body").inner_text()
        self.assertIn(
            "975",
            body_after_first,
            "First tap on All-In committed chips immediately — missing F15 2-tap All-In guard!",
        )

        # Second tap commits All-In (chips -> 0, pot -> 1000)
        all_in_confirm = phone.page.get_by_role(
            "button",
            name=re.compile(r"all-in|confirm|tap again", re.I),
        ).first
        all_in_confirm.click()
        time.sleep(0.35)
        self.assertIn("1,000", phone.page.locator("body").inner_text())

        # Return to lobby, launch Sandbox, verify DiceTrayWidget tapToHold visible on mobile (F12)
        return_to_lobby(phone.page)
        launch_game(phone.page, "sandbox")
        dice_btn = phone.page.get_by_role("button", name=re.compile(r"dice|würfel|dados|dés", re.I)).first
        dice_btn.click()
        tap_hold = phone.page.get_by_text(re.compile(r"tap any die to hold", re.I)).first
        self.assertTrue(
            tap_hold.is_visible(),
            "Expected DiceTrayWidget tapToHold hint to be visible on mobile (F12), not hidden below md",
        )


# =============================================================================
# Area B — Center Screen Only UX (6 tests)
# =============================================================================


class TestTier1AreaBCenterScreenUX(ZarkE2ETestCase):
    def test_b01_center_screen_1tap_start_and_table_host_routes_f08(self) -> None:
        # 1) Start Screen on TV has a clear 1-tap Start Center Screen option
        tv_home = self.open_device("tv_fhd", path="/", label="tv-home")
        assert_no_horizontal_overflow(tv_home.page, label="tv_fhd start")
        start_center = tv_home.page.get_by_role(
            "button",
            name=re.compile(r"start center screen", re.I),
        ).first
        self.assertTrue(
            start_center.is_visible(),
            "Expected 1-tap 'Start Center Screen' button on Start Screen (F08)",
        )

        # 2) Direct /table route auto-creates or enters Center Screen flow (not neutral Start screen)
        tv_table = self.open_device("tv_hd", path="/table", label="tv-table-route")
        tv_table.page.wait_for_function(
            r"() => /\/room\/[A-Z]{2,}-[A-Z]{2,}/.test(window.location.pathname)",
            timeout=6000,
        )
        code1 = extract_room_code(tv_table.page)
        status, room_info = self.server.http_get_json(f"/api/rooms/{code1}")
        self.assertEqual(status, 200)
        self.assertTrue(room_info["exists"])
        self.assertGreaterEqual(room_info["tableScreenCount"], 1)

        # 3) Direct /host alias route also works
        tv_host = self.open_device("tv_hd", path="/host", label="tv-host-route")
        tv_host.page.wait_for_function(
            r"() => /\/room\/[A-Z]{2,}-[A-Z]{2,}/.test(window.location.pathname)",
            timeout=6000,
        )

    def test_b02_center_screen_lobby_large_clickable_qr_url_and_fullscreen_f09(self) -> None:
        tv = self.open_device("tv_fhd", label="tv-lobby")
        code = create_center_screen_room(tv.page)
        assert_no_horizontal_overflow(tv.page, label="tv_fhd lobby")

        # Visible /join/<CODE> URL text in Lobby
        body_text = tv.page.locator("body").inner_text()
        self.assertIn(f"/join/{code}", body_text, "Center Screen Lobby should display readable /join/<CODE> URL (F09)")

        # Fullscreen button present in Center Screen Lobby
        fs_btn = tv.page.get_by_role("button", name=re.compile(r"fullscreen|vollbild|pantalla completa|plein écran", re.I)).first
        self.assertTrue(fs_btn.is_visible(), "Expected Fullscreen button in Center Screen Lobby (F09)")

        # Large QR SVG visible in Lobby (pick largest square <svg>, not small 20px icons)
        lobby_qr_box = tv.page.evaluate(
            """() => {
                const svgs = Array.from(document.querySelectorAll('svg')).map((el) => {
                    const r = el.getBoundingClientRect();
                    return { width: r.width, height: r.height };
                }).filter((b) => b.width > 0 && b.height > 0 && Math.abs(b.width - b.height) <= 4);
                svgs.sort((a, b) => (b.width * b.height) - (a.width * a.height));
                return svgs[0] || null;
            }"""
        )
        self.assertIsNotNone(lobby_qr_box, "Could not locate square QR SVG in Center Screen Lobby")
        self.assertGreaterEqual(lobby_qr_box["width"], 160, f"Lobby QR too small for living-room TV: {lobby_qr_box}")

        modal_panel = open_qr_modal(tv.page)
        modal_qr_box = modal_panel.evaluate(
            """(root) => {
                const svgs = Array.from(root.querySelectorAll('svg')).map((el) => {
                    const r = el.getBoundingClientRect();
                    return { width: r.width, height: r.height };
                }).filter((b) => b.width > 0 && b.height > 0 && Math.abs(b.width - b.height) <= 4);
                svgs.sort((a, b) => (b.width * b.height) - (a.width * a.height));
                return svgs[0] || null;
            }"""
        )
        self.assertIsNotNone(modal_qr_box, "Could not locate square QR SVG inside QrModal")
        self.assertGreaterEqual(
            modal_qr_box["width"],
            260,
            f"QrModal 10-foot QR on TV should be >= 260px (F06), got {modal_qr_box['width']}px",
        )

    def test_b03_center_screen_empty_rail_collapse_and_10ft_hud_f10(self) -> None:
        tv = self.open_device("tv_hd", label="tv-rails")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="p1-hud")
        join_room_via_url(p1.page, self.base_url, code, "Emma")

        launch_game(tv.page, "color-match")
        time.sleep(0.4)

        # With only 1 player seated (south edge), E/W rails are empty and MUST collapse (F10)
        # so the central felt surface uses the vast majority of the horizontal frame width.
        felt_ratio = tv.page.evaluate(
            r"""() => {
                // Find the main green/felt tabletop canvas surface inside the frame
                const seats = document.querySelectorAll('[data-seat-player-id]');
                const emptySidePlaceholders = Array.from(document.querySelectorAll('div, span')).filter((el) => {
                    const txt = (el.innerText || '').trim();
                    const r = el.getBoundingClientRect();
                    return r.width > 40 && r.height > 20 && /^(East|West|Ost|Este|Oeste|Est|Ouest)(?:\s*\(\s*0\s*\/\s*\d+\s*\))?$/i.test(txt);
                });
                return {
                    seatedCount: seats.length,
                    emptySidePlaceholderCount: emptySidePlaceholders.length,
                    emptySideWidths: emptySidePlaceholders.map((el) => el.getBoundingClientRect().width),
                };
            }"""
        )
        self.assertEqual(felt_ratio["seatedCount"], 1)
        self.assertEqual(
            felt_ratio["emptySidePlaceholderCount"],
            0,
            f"Empty East/West rails should collapse in active Center Screen gameplay (F10): {felt_ratio}",
        )

        # 10-foot HUD: add +10 score and confirm visible on Center Screen seat pill
        dlg = open_scoreboard(tv.page)
        dlg.get_by_role("button", name=re.compile(r"(?:^|\s)\+10$")).first.click()
        close_active_modal(tv.page, via_escape=True)
        time.sleep(0.3)
        seat_text = tv.page.locator("[data-seat-player-id]").first.inner_text()
        self.assertRegex(
            seat_text,
            re.compile(r"10|pts", re.I),
            f"Expected 10-foot seat pill HUD to show Wizard bid/tricks or score (F10), got: {seat_text!r}",
        )

    def test_b04_center_screen_clean_zen_mode_and_restore_pill_f13(self) -> None:
        tv = self.open_device("tv_fhd", label="tv-zen")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "color-match")

        back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
        self.assertTrue(back_btn.is_visible())

        # Activate Clean / Zen mode via keyboard shortcut 'h'
        tv.page.keyboard.press("h")
        time.sleep(0.3)
        self.assertFalse(
            back_btn.is_visible(),
            "Expected Clean/Zen mode ('H') to hide the top Center Screen bar (F13)",
        )
        restore_pill = tv.page.get_by_role(
            "button",
            name=re.compile(r"exit clean|show controls|restore|zen|controls", re.I),
        ).first
        self.assertTrue(restore_pill.is_visible(), "Expected minimal restore pill in Zen Mode (F13)")

        restore_pill.click()
        time.sleep(0.25)
        self.assertTrue(back_btn.is_visible(), "Expected top Center Screen bar to restore after exiting Zen Mode")

    def test_b05_center_screen_zindex_isolation_and_flat_table_rotate_f11(self) -> None:
        tv = self.open_device("tv_hd", label="tv-zindex")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="p1-rotate")
        join_room_via_url(p1.page, self.base_url, code, "Otto")

        # Launch Sandbox (spawns 52 cards -> top draw card zIndex >= 52 > toolbar z-30)
        launch_game(tv.page, "sandbox")
        time.sleep(0.4)

        # Probe top toolbar buttons with elementFromPoint to ensure felt cards never occlude controls!
        back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
        assert_clickable_via_element_from_point(tv.page, back_btn, label="tv back btn over 52 deck")

        # Check felt container isolation (F11: isolate z-0 prevents card zIndex 52+ leaking above z-30)
        has_isolation = tv.page.evaluate(
            """() => {
                const els = Array.from(document.querySelectorAll('div'));
                return els.some((el) => {
                    const st = window.getComputedStyle(el);
                    return st.isolation === 'isolate' && el.getBoundingClientRect().height > 200;
                });
            }"""
        )
        self.assertTrue(
            has_isolation,
            "Expected felt card surface to establish an isolated stacking context (`isolation: isolate`, F11)",
        )

        # Enable Flat Table Rotate (via Table Controls sheet or direct toggle) and verify rotation persists
        controls_btn = tv.page.get_by_role("button", name=RE_TABLE_CONTROLS).first
        if controls_btn.is_visible():
            controls_btn.click()
            time.sleep(0.2)
        rot_btn = tv.page.get_by_role("button", name=re.compile(r"flat table rotate", re.I)).first
        self.assertTrue(rot_btn.is_visible(), "Expected Flat Table Rotate toggle")
        rot_btn.click()
        time.sleep(0.2)
        # Move player to North edge (180 deg) via socket or UI and verify card transform rotates
        sock = self.open_socket()
        join_res = sock.emit("room:join", {"code": code, "role": "player", "playerName": "NorthTester"})
        self.assertTrue(join_res["ok"])
        claim_res = sock.emit("room:claim_seat", {"edge": "north"})
        self.assertTrue(claim_res["ok"])
        pull_res = sock.emit("tabletop:pull_to_hand", {})
        self.assertTrue(pull_res["ok"])
        # Grab hand card id from tabletop:state
        state = sock.wait_for_event("tabletop:state", predicate=lambda s: len(s.get("myHand", [])) > 0)
        card_id = state["myHand"][0]["id"]
        send_res = sock.emit("tabletop:send_to_community", {"cardIds": [card_id]})
        self.assertTrue(send_res["ok"])
        time.sleep(0.4)

        has_180_rotated = tv.page.evaluate(
            """() => {
                const els = Array.from(document.querySelectorAll('div, button'));
                return els.some((el) => {
                    const r = el.getBoundingClientRect();
                    if (r.width < 30 || r.height < 40) return false;
                    const inlineTransform = el.style && el.style.transform ? el.style.transform : '';
                    const m = inlineTransform.match(/rotate\\((-?\\d+(?:\\.\\d+)?)deg\\)/);
                    if (m) {
                        const deg = Math.abs(parseFloat(m[1]));
                        if (deg >= 150 && deg <= 210) return true;
                    }
                    const computed = window.getComputedStyle(el).transform || '';
                    const mat = computed.match(/^matrix\\(([^)]+)\\)$/);
                    if (mat) {
                        const parts = mat[1].split(',').map((v) => parseFloat(v.trim()));
                        if (parts.length >= 2) {
                            const angle = Math.abs(Math.atan2(parts[1], parts[0]) * 180 / Math.PI);
                            if (angle >= 150 && angle <= 210) return true;
                        }
                    }
                    return false;
                });
            }"""
        )
        self.assertTrue(
            has_180_rotated,
            "Expected card sent from North edge to visually rotate ~180deg when Flat Table Rotate is ON (F11)",
        )

    def test_b06_center_screen_0player_ludo_4corner_cycle_and_localized_corners_f01_f16(self) -> None:
        tv = self.open_device("tv_hd", label="tv-0p-ludo")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "ludo")
        time.sleep(0.4)

        body = tv.page.locator("body").inner_text()
        self.assertNotIn("corner-0", body, "Raw internal 'corner-0' string must never appear on Ludo UI (F16)")
        for color_word in ("Red", "Blue", "Green", "Yellow"):
            self.assertIn(
                color_word,
                body,
                f"Expected localized 0-player corner team label {color_word!r} on Center Screen Ludo (F16)",
            )

        # Roll die and advance Next Turn across all 4 corners without NO_SEATED_PLAYERS error
        roll_btn = tv.page.get_by_role("button", name=re.compile(r"roll die", re.I)).first
        roll_btn.click()
        time.sleep(0.35)
        next_btn = tv.page.get_by_role("button", name=re.compile(r"next turn", re.I)).first
        for step in range(4):
            next_btn.click()
            time.sleep(0.25)
            err_text = tv.page.locator("body").inner_text()
            self.assertNotIn(
                "NO_SEATED_PLAYERS",
                err_text,
                f"0-player Ludo Next Turn step {step} failed with NO_SEATED_PLAYERS (F01)",
            )


# =============================================================================
# Area C — Experience Without Center Screen / Phones-Only (6 tests)
# =============================================================================


class TestTier1AreaCPhonesOnlyUX(ZarkE2ETestCase):
    def test_c01_phones_only_creation_and_zero_table_screens_req001(self) -> None:
        phone = self.open_device("phone_portrait", label="po-host")
        code = create_phones_only_room(phone.page, "Maya")

        status, info = self.server.http_get_json(f"/api/rooms/{code}")
        self.assertEqual(status, 200)
        self.assertTrue(info["exists"])
        self.assertEqual(info["tableScreenCount"], 0)
        self.assertEqual(info["seatedCount"], 1)

        self.assertRegex(
            phone.page.locator("body").inner_text(),
            re.compile(r"phones-only|no center screen", re.I),
            "Lobby must clearly indicate Phones-Only mode when tableScreenCount === 0 (REQ-001)",
        )

    def test_c02_phones_only_split_table_hand_view_switcher_f13(self) -> None:
        phone = self.open_device("phone_portrait", label="po-split")
        create_phones_only_room(phone.page, "Leo")
        launch_game(phone.page, "color-match")

        # F13: Expect 3-way Split / Table / Hand view switcher on mobile (allowing optional badge counts/labels)
        def _find_view_btn(include_re: re.Pattern[str], exclude_re: re.Pattern[str] | None = None):
            btns = phone.page.get_by_role("button", name=include_re)
            for idx in range(btns.count()):
                cand = btns.nth(idx)
                if not cand.is_visible():
                    continue
                txt = (cand.inner_text() or cand.get_attribute("aria-label") or "").strip()
                if exclude_re and exclude_re.search(txt):
                    continue
                return cand
            return None

        split_btn = _find_view_btn(re.compile(r"\bsplit\b", re.I))
        table_btn = _find_view_btn(
            re.compile(r"\btable\b", re.I),
            re.compile(r"table tools|table controls|hide table|show table|center table|join table|flat table", re.I),
        )
        hand_btn = _find_view_btn(
            re.compile(r"\bhand\b", re.I),
            re.compile(r"hide hand|show hand|sort hand|pull to hand|hand shielded", re.I),
        )

        self.assertIsNotNone(split_btn, "Expected 'Split' view switcher button on Phones-Only mobile (F13)")
        self.assertIsNotNone(table_btn, "Expected 'Table' view switcher button on Phones-Only mobile (F13)")
        self.assertIsNotNone(hand_btn, "Expected 'Hand' view switcher button on Phones-Only mobile (F13)")

        sort_hand_btn = phone.page.get_by_role("button", name=re.compile(r"sort", re.I)).first
        community_btn = phone.page.get_by_role(
            "button",
            name=re.compile(
                r"next turn|table tools|table controls|tisch-?menü|tisch-?steuerung|controles(?: de mesa)?|outils table|contrôles de table",
                re.I,
            ),
        ).first

        # Switch to Table -> community visible, private hand hidden
        table_btn.click()
        time.sleep(0.2)
        assert_no_horizontal_overflow(phone.page, label="phones-only Table view")
        self.assertTrue(community_btn.is_visible(), "Community controls must be visible in Table view (F13)")
        self.assertFalse(sort_hand_btn.is_visible(), "Private hand controls should be hidden in Table-only view (F13)")

        # Switch to Hand -> private hand visible, community hidden
        hand_btn.click()
        time.sleep(0.2)
        assert_no_horizontal_overflow(phone.page, label="phones-only Hand view")
        self.assertTrue(sort_hand_btn.is_visible(), "Private hand controls must be visible in Hand view (F13)")
        self.assertFalse(community_btn.is_visible(), "Community controls should be hidden in Hand-only view (F13)")

        # Switch to Split -> BOTH community felt AND private hand actions visible simultaneously
        split_btn.click()
        time.sleep(0.2)
        assert_no_horizontal_overflow(phone.page, label="phones-only Split view")
        self.assertTrue(sort_hand_btn.is_visible(), "Hand controls should remain visible in Split mode")
        self.assertTrue(community_btn.is_visible(), "Community controls should remain visible in Split mode")

    def test_c03_phones_only_single_viewport_ludo_no_duplicate_controls_f16(self) -> None:
        phone = self.open_device("phone_portrait", label="po-ludo")
        code = create_phones_only_room(phone.page, "Nora")
        p2 = self.open_device("phone_portrait", label="po-ludo-p2")
        join_room_via_url(p2.page, self.base_url, code, "Sam")

        launch_game(phone.page, "ludo")
        time.sleep(0.4)

        assert_no_horizontal_overflow(phone.page, label="phones-only ludo")
        assert_ludo_square_and_single_viewport(phone.page, is_phones_only=True, label="phones-only ludo p1")

    def test_c04_phones_only_community_table_controls_sheet_and_2tap_confirm_f11(self) -> None:
        phone = self.open_device("phone_portrait", label="po-controls")
        create_phones_only_room(phone.page, "Paul")
        launch_game(phone.page, "color-match")

        # Open compact Table Controls sheet (F11)
        sheet = open_table_controls(phone.page)
        new_round_btn = sheet.get_by_role("button", name=re.compile(r"new round", re.I)).first
        self.assertTrue(new_round_btn.is_visible(), "Expected New Round inside Table Controls sheet (F11)")

        # Tap once -> must arm 2-tap confirmation rather than resetting immediately
        new_round_btn.click()
        time.sleep(0.25)
        confirm_visible = phone.page.get_by_text(
            re.compile(r"tap again|confirm|sure", re.I)
        ).first.is_visible()
        self.assertTrue(
            confirm_visible,
            "Expected 2-tap confirmation prompt on first click of destructive 'New Round' (F11)",
        )

    def test_c05_phones_only_share_or_copy_invite_fallback_f06(self) -> None:
        phone = self.open_device("phone_portrait", label="po-share")
        code = create_phones_only_room(phone.page, "Eva")

        # Test Copy / Share in Lobby (runs on HTTP 127.0.0.1)
        copy_btn = phone.page.get_by_role(
            "button",
            name=re.compile(r"copy join link|share invite|copy code|copy link", re.I),
        ).first
        self.assertTrue(copy_btn.is_visible())
        copy_btn.click()
        time.sleep(0.25)
        self.assertRegex(
            phone.page.locator("body").inner_text(),
            re.compile(r"copied|kopiert|copiado|copié", re.I),
            f"Expected copy/share feedback on HTTP origin for room {code} (F06)",
        )

    def test_c06_phones_only_back_to_lobby_and_resume_active_game_f09(self) -> None:
        phone = self.open_device("phone_portrait", label="po-resume")
        create_phones_only_room(phone.page, "Ben")
        launch_game(phone.page, "color-match")

        # Draw a card to create non-initial state, then return to Lobby
        phone.page.get_by_role("button", name=re.compile(r"draw", re.I)).first.click()
        time.sleep(0.25)
        return_to_lobby(phone.page)

        # F09: Lobby must offer a "Resume Active Game" banner/CTA
        resume_active_game(phone.page)
        self.assertRegex(
            phone.page.locator("body").inner_text(),
            re.compile(r"color match|back to lobby|draw|sort", re.I),
            "Resume Active Game should return directly into the active Color Match tabletop",
        )


# =============================================================================
# Area D — Localized Spoken Room Codes (6 tests)
# =============================================================================


class TestTier1AreaDLocalizedCodes(ZarkE2ETestCase):
    def test_d01_localized_room_codes_all_four_locales_and_word_order_req002(self) -> None:
        for locale in ("en", "de", "es", "fr"):
            tv = self.open_device("tv_hd", label=f"code-{locale}")
            switch_language(tv.page, locale)
            code = create_center_screen_room(tv.page)
            assert_code_matches_locale(code, locale)
            self.browser_session.close_page(tv)
            self._managed_pages.remove(tv)

    def test_d02_mobile_small_direct_language_switcher_discoverable_f04_f08(self) -> None:
        phone = self.open_device("phone_small", label="mob-lang")
        # F04 / F08: LanguageSwitcher MUST be directly visible on <sm 360px phone Start Screen
        # without hunting inside Options drawer!
        switch_language(phone.page, "de", require_direct_visible=True)
        code = create_phones_only_room(phone.page, "Lukas")
        assert_code_matches_locale(code, "de")

    def test_d03_join_deep_link_url_prefills_join_form_req002(self) -> None:
        tv = self.open_device("tv_hd", label="dl-host")
        switch_language(tv.page, "de")
        code = create_center_screen_room(tv.page)

        phone = self.open_device("phone_portrait", label="dl-joiner")
        joined = join_room_via_url(phone.page, self.base_url, code, "Hannah", path_prefix="/join")
        self.assertEqual(joined, code)
        self.assertIn("Hannah", tv.page.locator("body").inner_text())

    def test_d04_room_url_without_stored_session_prefills_join_f08(self) -> None:
        tv = self.open_device("tv_hd", label="roomurl-host")
        code = create_center_screen_room(tv.page)

        # Fresh phone with empty localStorage navigates straight to /room/<CODE>
        phone = self.open_device("phone_portrait", path=f"/room/{code}", label="roomurl-joiner")
        # F08: Must prefill Join form directly (nickname input visible, code displayed) — NOT neutral start screen!
        nick = phone.page.locator('input[placeholder*="Alex"], input[placeholder*="Lukas"], input[placeholder*="Sofía"], input[placeholder*="Camille"]').first
        self.assertTrue(
            nick.is_visible(),
            f"Visiting /room/{code} without stored session must open Join form directly (F08)",
        )
        self.assertIn(code, phone.page.locator("body").inner_text())
        nick.fill("GuestRoomUrl")
        phone.page.locator('form button[type="submit"]').first.click()
        phone.page.wait_for_function(
            """() => /game library|spiele-bibliothek|leave room|arrange seats/i.test(document.body.innerText)""",
            timeout=6000,
        )
        self.assertIn("GuestRoomUrl", tv.page.locator("body").inner_text())

    def test_d05_forgiving_manual_code_entry_variants_req002(self) -> None:
        tv = self.open_device("tv_hd", label="forgive-host")
        switch_language(tv.page, "es")
        code = create_center_screen_room(tv.page)

        variants = make_forgiving_variants(code)
        for idx, variant in enumerate(variants):
            phone = self.open_device("phone_portrait", label=f"forgive-{idx}")
            joined = join_room_manually(phone.page, variant, f"User{idx}")
            self.assertEqual(
                joined,
                code,
                f"Forgiving variant {variant!r} should normalize & join {code!r}",
            )
            self.browser_session.close_page(phone)
            self._managed_pages.remove(phone)

        # Also verify hyphenless REST lookup resolves canonical hyphenated code
        compact_lower = code.replace("-", "").lower()
        status, compact_lookup = self.server.http_get_json(f"/api/rooms/{compact_lower}")
        self.assertEqual(status, 200)
        self.assertTrue(compact_lookup["exists"])
        self.assertEqual(compact_lookup["code"], code)

        # Also verify /join/<hyphenless> deep link displays canonical code and joins /room/<code>
        deep = self.open_device("phone_portrait", path=f"/join/{compact_lower}", label="forgive-deep")
        deep.page.wait_for_function(
            """(expected) => document.body.innerText.includes(expected)""",
            arg=code,
            timeout=6000,
        )
        self.assertIn(code, deep.page.locator("body").inner_text())
        nick = deep.page.locator('form input[type="text"]').last
        nick.fill("GuestCompactUrl")
        deep.page.locator('form button[type="submit"]').first.click()
        deep.page.wait_for_function(
            """() => /game library|spiele-bibliothek|leave room|arrange seats/i.test(document.body.innerText)""",
            timeout=6000,
        )
        self.assertIn(f"/room/{code}", deep.page.url)
        self.browser_session.close_page(deep)
        self._managed_pages.remove(deep)

        # Also verify German ß -> SS & diacritic normalization via public /api/rooms/:code lookup
        status, lookup = self.server.http_get_json("/api/rooms/gro%C3%9F_b%C3%A4r")
        self.assertEqual(status, 200)
        self.assertEqual(lookup["code"], normalize_room_code("groß_bär"))
        self.assertEqual(lookup["code"], "GROSS-BAR")

    def test_d06_cross_language_joining_preserves_creator_code_req002(self) -> None:
        tv = self.open_device("tv_hd", label="xlang-fr-host")
        switch_language(tv.page, "fr")
        code = create_center_screen_room(tv.page)
        assert_code_matches_locale(code, "fr")

        en_phone = self.open_device("phone_portrait", label="xlang-en")
        joined_en = join_room_via_url(en_phone.page, self.base_url, code, "Alice")
        self.assertEqual(joined_en, code)

        de_phone = self.open_device("phone_portrait", label="xlang-de")
        switch_language(de_phone.page, "de")
        joined_de = join_room_manually(de_phone.page, code.lower().replace("-", " "), "Jonas")
        self.assertEqual(joined_de, code)
        self.assertIn(code, de_phone.page.locator("body").inner_text())


# =============================================================================
# Area E — Per-Device Text & Item Scaling (6 tests)
# =============================================================================


class TestTier1AreaEDisplayScaling(ZarkE2ETestCase):
    def test_e01_all_four_presets_update_root_font_and_storage_req003(self) -> None:
        tv = self.open_device("tv_hd", label="scale-presets")
        expected = {
            "compact": (0.95, 0.90),
            "default": (1.00, 1.00),
            "large": (1.15, 1.30),
            "tv": (1.30, 1.65),
        }
        for preset, (exp_text, exp_item) in expected.items():
            apply_scale_preset(tv.page, preset)
            state = tv.page.evaluate(
                """() => ({
                    fontSize: parseFloat(window.getComputedStyle(document.documentElement).fontSize),
                    textScale: parseFloat(window.localStorage.getItem('zark.pref.textScale') || '1'),
                    itemScale: parseFloat(window.localStorage.getItem('zark.pref.itemScale') || '1'),
                })"""
            )
            self.assertAlmostEqual(state["textScale"], exp_text, delta=0.02, msg=f"Preset {preset} textScale")
            self.assertAlmostEqual(state["itemScale"], exp_item, delta=0.02, msg=f"Preset {preset} itemScale")
            self.assertAlmostEqual(
                state["fontSize"],
                exp_text * 16.0,
                delta=0.4,
                msg=f"Preset {preset} html root fontSize",
            )

    def test_e02_fine_grained_scale_extremes_85_to_160_and_75_to_200_req003(self) -> None:
        tv = self.open_device("tv_hd", label="scale-extremes")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "color-match")

        # Measure card width at 75% itemScale vs 200% itemScale
        t_min, i_min = set_scale_extremes(tv.page, 85, 75)
        self.assertAlmostEqual(t_min, 0.85, delta=0.03)
        self.assertAlmostEqual(i_min, 0.75, delta=0.05)
        min_font = tv.page.evaluate("() => parseFloat(getComputedStyle(document.documentElement).fontSize)")
        self.assertAlmostEqual(min_font, 13.6, delta=0.5)

        def _measure_max_card_width() -> float:
            return float(
                tv.page.evaluate(
                    """() => {
                        const cards = Array.from(document.querySelectorAll('div, button')).filter((el) => {
                            const r = el.getBoundingClientRect();
                            if (r.width < 36 || r.height < 50) return false;
                            const ratio = r.height / r.width;
                            if (ratio < 1.2 || ratio > 1.7) return false;
                            const st = window.getComputedStyle(el);
                            const cls = String(el.className || '');
                            return (
                                el.hasAttribute('data-card-id') ||
                                (st.position === 'absolute' && (cls.includes('card-') || cls.includes('rounded-') || parseFloat(st.borderRadius) >= 4))
                            );
                        });
                        return cards.reduce((m, el) => Math.max(m, el.getBoundingClientRect().width), 0);
                    }"""
                )
            )

        w_small = _measure_max_card_width()
        self.assertGreater(w_small, 35.0, "Expected visible playing card on Color Match felt")

        t_max, i_max = set_scale_extremes(tv.page, 160, 200)
        self.assertAlmostEqual(t_max, 1.60, delta=0.03)
        self.assertAlmostEqual(i_max, 2.00, delta=0.05)
        max_font = tv.page.evaluate("() => parseFloat(getComputedStyle(document.documentElement).fontSize)")
        self.assertAlmostEqual(max_font, 25.6, delta=0.6)

        w_large = _measure_max_card_width()
        self.assertGreater(
            w_large,
            w_small * 1.5,
            f"Expected card width to scale substantially between 75% ({w_small:.1f}px) and 200% ({w_large:.1f}px)",
        )

    def test_e03_per_device_scale_localstorage_isolation_and_reload_req003(self) -> None:
        tv = self.open_device("tv_hd", label="iso-tv")
        code = create_center_screen_room(tv.page)
        phone = self.open_device("phone_portrait", label="iso-phone")
        join_room_via_url(phone.page, self.base_url, code, "Max")

        apply_scale_preset(tv.page, "tv")
        apply_scale_preset(phone.page, "compact")

        tv_font = tv.page.evaluate("() => parseFloat(getComputedStyle(document.documentElement).fontSize)")
        ph_font = phone.page.evaluate("() => parseFloat(getComputedStyle(document.documentElement).fontSize)")
        self.assertAlmostEqual(tv_font, 20.8, delta=0.4)
        self.assertAlmostEqual(ph_font, 15.2, delta=0.4)

        # Reload phone and confirm its Compact preference persists independently of TV
        phone.page.reload(wait_until="domcontentloaded")
        phone.page.wait_for_selector("#root > *", timeout=6000)
        ph_font_after = phone.page.evaluate("() => parseFloat(getComputedStyle(document.documentElement).fontSize)")
        self.assertAlmostEqual(ph_font_after, 15.2, delta=0.4)

    def test_e04_mobile_360px_scale_popover_viewport_clamped_f05(self) -> None:
        phone = self.open_device("phone_small", label="pop-360")
        popover = open_scale_control(phone.page)
        assert_inside_viewport(phone.page, popover, label="360px DisplayScaleControl @ 100%")
        assert_no_horizontal_overflow(phone.page, label="360px scale popover @ 100%")

        # Bump to 160% text scale and re-verify popover stays completely inside 360px viewport
        close_active_modal(phone.page)
        set_scale_extremes(phone.page, 160, 160)
        popover2 = open_scale_control(phone.page)
        assert_inside_viewport(phone.page, popover2, label="360px DisplayScaleControl @ 160%")
        assert_no_horizontal_overflow(phone.page, label="360px scale popover @ 160%")

    def test_e05_center_screen_ingame_scale_control_in_cards_and_ludo_f05_f13(self) -> None:
        tv = self.open_device("tv_hd", label="tv-ingame-scale")
        create_center_screen_room(tv.page)

        # 1) Card game (Color Match)
        launch_game(tv.page, "color-match")
        aa_cards = find_scale_trigger(tv.page)
        self.assertIsNotNone(
            aa_cards,
            "Expected in-game DisplayScaleControl ('Aa') in Center Screen card-game top bar (F05/F13)",
        )

        # 2) Ludo (previously had NO scale control at all on Center Screen!)
        return_to_lobby(tv.page)
        launch_game(tv.page, "ludo")
        aa_ludo = find_scale_trigger(tv.page)
        self.assertIsNotNone(
            aa_ludo,
            "Expected in-game DisplayScaleControl ('Aa') in Center Screen Ludo top bar (F05/F13)",
        )
        apply_scale_preset(tv.page, "tv")
        self.assertEqual(
            tv.page.evaluate("() => window.localStorage.getItem('zark.pref.itemScale')"),
            "1.65",
        )

    def test_e06_table_options_drawer_scale_buttons_accessible_and_no_overflow_f05_f06(self) -> None:
        phone = self.open_device("phone_small", label="opt-scale-360")
        set_scale_extremes(phone.page, 140, 130)
        open_options(phone.page)

        smaller_btns = phone.page.get_by_role("button", name=re.compile(r"smaller", re.I))
        bigger_btns = phone.page.get_by_role("button", name=re.compile(r"bigger", re.I))
        self.assertGreaterEqual(
            smaller_btns.count(),
            2,
            "Expected accessible 'Smaller' aria-labels on both Text & Item scale rows in TableOptionsDrawer (F06)",
        )
        self.assertGreaterEqual(
            bigger_btns.count(),
            2,
            "Expected accessible 'Bigger' aria-labels on both Text & Item scale rows in TableOptionsDrawer (F06)",
        )
        assert_no_horizontal_overflow(phone.page, label="360px TableOptionsDrawer @ 140%")


# =============================================================================
# Area F — Family Graphics, Themes, Touch Ergonomics & A11y (6 tests)
# =============================================================================


class TestTier1AreaFThemesTouchA11y(ZarkE2ETestCase):
    def test_f01_all_three_themes_and_sunlit_diagnostics_contrast_f06_req004(self) -> None:
        tv = self.open_device("tv_hd", label="themes-tv")

        for theme, expected_dark in (("walnut", True), ("sunlit", False), ("midnight", True)):
            select_theme(tv.page, theme)
            state = tv.page.evaluate(
                """() => ({
                    dataTheme: document.documentElement.dataset.theme,
                    hasDark: document.documentElement.classList.contains('dark'),
                    stored: window.localStorage.getItem('zark.pref.theme'),
                })"""
            )
            self.assertEqual(state["dataTheme"], theme)
            self.assertEqual(state["hasDark"], expected_dark)
            self.assertEqual(state["stored"], theme)

        # Switch to sunlit and inspect DiagnosticsDrawer surface AND inner KPI cards / Ping & Burst buttons (F06)
        select_theme(tv.page, "sunlit")
        panel = open_diagnostics(tv.page)
        diag_audit = panel.evaluate(
            """(root) => {
                const canvas = document.createElement('canvas');
                canvas.width = 1;
                canvas.height = 1;
                const ctx = canvas.getContext('2d');
                function parseBg(bg) {
                    if (!bg || bg === 'transparent' || bg === 'rgba(0, 0, 0, 0)') return null;
                    ctx.clearRect(0, 0, 1, 1);
                    ctx.fillStyle = bg;
                    ctx.fillRect(0, 0, 1, 1);
                    const [r, g, b, aByte] = ctx.getImageData(0, 0, 1, 1).data;
                    const a = aByte / 255;
                    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                    return { bg, r, g, b, a, lum };
                }
                const outer = parseBg(window.getComputedStyle(root).backgroundColor);
                const innerDark = [];
                let checkedCount = 0;
                for (const el of Array.from(root.querySelectorAll('div, section, article, button, pre, code'))) {
                    const st = window.getComputedStyle(el);
                    if (st.display === 'none' || st.visibility === 'hidden') continue;
                    const r = el.getBoundingClientRect();
                    if (r.width < 28 || r.height < 22) continue;
                    const parsed = parseBg(st.backgroundColor);
                    if (!parsed || parsed.a < 0.35) continue;
                    checkedCount += 1;
                    if (parsed.lum < 120) {
                        innerDark.push({
                            tag: el.tagName.toLowerCase(),
                            text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
                            bg: parsed.bg,
                            lum: Math.round(parsed.lum),
                            cls: String(el.className || '').slice(0, 80),
                        });
                    }
                }
                return { outer, checkedCount, innerDark };
            }"""
        )
        self.assertIsNotNone(diag_audit["outer"])
        self.assertGreater(
            diag_audit["outer"]["lum"],
            150,
            f"DiagnosticsDrawer panel in sunlit theme must use light surface (F06): {diag_audit['outer']}",
        )
        self.assertGreaterEqual(
            diag_audit["checkedCount"],
            4,
            f"Expected >= 4 styled inner KPI/button surfaces inside DiagnosticsDrawer: {diag_audit}",
        )
        self.assertEqual(
            diag_audit["innerDark"],
            [],
            f"DiagnosticsDrawer inner KPI cards / Ping & Burst buttons still use dark slate in sunlit theme (F06): {diag_audit['innerDark'][:6]}",
        )

    def test_f02_all_eight_family_avatars_selectable_and_persisted_req004(self) -> None:
        phone = self.open_device("phone_portrait", label="avatars-phone")
        # Open Create Phones-Only form to reach avatar picker
        phones_btn = phone.page.get_by_role("button", name=RE_PHONES_ONLY).first
        if phones_btn.count() > 0 and phones_btn.is_visible():
            phones_btn.click()
        else:
            phone.page.get_by_role("button", name=RE_CREATE_ROOM).first.click()
        player_role = phone.page.get_by_role("button", name=re.compile(r"player device", re.I)).first
        if player_role.is_visible():
            player_role.click()

        for avatar_id, pattern in AVATAR_REGEXES.items():
            av = phone.page.get_by_role("button", name=pattern).first
            self.assertTrue(av.is_visible(), f"Avatar button {avatar_id!r} must be visible")
            av.click()

        # Submit with final selected avatar ('rocket') and check persistence
        nick = phone.page.locator('input[placeholder*="Alex"]').first
        nick.fill("Ava")
        phone.page.locator('form button[type="submit"]').first.click()
        phone.page.wait_for_function(r"() => /\/room\//.test(window.location.pathname)", timeout=6000)
        stored_avatar = phone.page.evaluate("() => window.localStorage.getItem('zark.profile.avatar')")
        self.assertEqual(stored_avatar, "rocket")

    def test_f03_systematic_touch_targets_48px_and_56px_primary_f17_req004(self) -> None:
        phone = self.open_device("phone_portrait", label="touch-audit")
        # Start Screen: >=48px all controls AND >=56px primary Start CTA
        assert_touch_targets(
            phone.page,
            min_size=48.0,
            primary_selector='role=button[name=/start center screen|phones-only|create room|join/i]',
            primary_min=56.0,
            label="phone Start Screen",
        )

        # Lobby: >=48px all controls AND >=56px primary game launch cards
        create_phones_only_room(phone.page, "Toby")
        assert_touch_targets(
            phone.page,
            min_size=48.0,
            primary_selector='[data-launch-game="ludo"], [data-launch-game="color-match"]',
            primary_min=56.0,
            label="phone Lobby",
        )

        # Card gameplay: >=48px all controls AND >=56px primary Draw CTA
        launch_game(phone.page, "color-match")
        assert_touch_targets(
            phone.page,
            min_size=48.0,
            primary_selector='role=button[name=/draw/i]',
            primary_min=56.0,
            exclude_selector="[data-card-id]",
            label="phone Color Match tabletop",
        )

        # Ludo gameplay: >=48px all controls AND >=56px primary Roll Die CTA
        return_to_lobby(phone.page)
        launch_game(phone.page, "ludo")
        assert_touch_targets(
            phone.page,
            min_size=48.0,
            primary_selector='role=button[name=/roll die/i]',
            primary_min=56.0,
            label="phone Ludo tabletop",
        )

    def test_f04_all_four_modals_dialog_role_aria_modal_and_escape_dismiss_f06(self) -> None:
        tv = self.open_device("tv_hd", label="modals-a11y")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "color-match")

        def _assert_dialog_and_escape(name: str) -> None:
            dlg = tv.page.locator('[role="dialog"][aria-modal="true"]').first
            self.assertTrue(
                dlg.is_visible(),
                f"{name} must expose role='dialog' and aria-modal='true' (F06)",
            )
            tv.page.keyboard.press("Escape")
            time.sleep(0.25)
            self.assertFalse(
                dlg.is_visible(),
                f"{name} must dismiss on Escape key press (F06)",
            )

        open_options(tv.page)
        _assert_dialog_and_escape("TableOptionsDrawer")

        open_diagnostics(tv.page)
        _assert_dialog_and_escape("DiagnosticsDrawer")

        open_qr_modal(tv.page)
        _assert_dialog_and_escape("QrModal")

        open_scoreboard(tv.page)
        _assert_dialog_and_escape("ScoreboardDrawer")

    def test_f05_center_screen_keyboard_shortcuts_q_s_plus_minus_h_space_f13(self) -> None:
        tv = self.open_device("tv_hd", label="shortcuts-tv")
        code = create_center_screen_room(tv.page)

        # Join 2 players & an observer table socket so Space shortcut produces observable turn advance
        s1 = self.open_socket()
        s2 = self.open_socket()
        self.assertTrue(s1.emit("room:join", {"code": code, "role": "player", "playerName": "KeyP1"})["ok"])
        self.assertTrue(s2.emit("room:join", {"code": code, "role": "player", "playerName": "KeyP2"})["ok"])
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])

        launch_game(tv.page, "color-match")
        initial_state = obs.wait_for_event("tabletop:state", predicate=lambda s: s.get("turnPlayerId") is not None)
        turn_before_space = initial_state["turnPlayerId"]

        # 'q' specifically opens QrModal, Escape closes
        tv.page.keyboard.press("q")
        time.sleep(0.25)
        q_dlg = tv.page.locator('[role="dialog"]').first
        self.assertTrue(q_dlg.is_visible(), "Pressing 'Q' on Center Screen must open QrModal (F13)")
        q_panel = resolve_modal_panel(tv.page, q_dlg)
        has_qr_content = "/join/" in q_panel.inner_text() or q_panel.locator("svg").count() > 0
        self.assertTrue(has_qr_content, "Pressing 'Q' must specifically open QrModal with QR / join link")
        tv.page.keyboard.press("Escape")
        time.sleep(0.2)

        # 's' specifically opens ScoreboardDrawer, Escape closes
        tv.page.keyboard.press("s")
        time.sleep(0.25)
        s_dlg = tv.page.locator('[role="dialog"]').first
        self.assertTrue(s_dlg.is_visible(), "Pressing 'S' on Center Screen must open ScoreboardDrawer (F13)")
        s_panel = resolve_modal_panel(tv.page, s_dlg)
        self.assertRegex(
            s_panel.inner_text(),
            re.compile(r"score|round|keyp1|keyp2|punkte", re.I),
            "Pressing 'S' must specifically open ScoreboardDrawer",
        )
        tv.page.keyboard.press("Escape")
        time.sleep(0.2)

        # '+' increases itemScale, '-' decreases itemScale
        before = float(tv.page.evaluate("() => window.localStorage.getItem('zark.pref.itemScale') || '1'"))
        tv.page.keyboard.press("+")
        time.sleep(0.2)
        after_plus = float(tv.page.evaluate("() => window.localStorage.getItem('zark.pref.itemScale') || '1'"))
        self.assertGreater(after_plus, before, "Pressing '+' on Center Screen must increase itemScale (F13)")
        tv.page.keyboard.press("-")
        time.sleep(0.2)
        after_minus = float(tv.page.evaluate("() => window.localStorage.getItem('zark.pref.itemScale') || '1'"))
        self.assertLess(after_minus, after_plus, "Pressing '-' on Center Screen must decrease itemScale (F13)")

        # 'h' toggles Clean/Zen mode
        back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
        tv.page.keyboard.press("h")
        time.sleep(0.2)
        self.assertFalse(back_btn.is_visible(), "Pressing 'H' must activate Zen Mode (F13)")
        tv.page.keyboard.press("h")
        time.sleep(0.2)
        self.assertTrue(back_btn.is_visible(), "Pressing 'H' again must exit Zen Mode (F13)")

        # 'Space' advances turn on Center Screen card tabletop (observable turnPlayerId transition)
        obs.drain_events(0.1)
        obs.events.clear()
        tv.page.keyboard.press("Space")
        after_space = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("turnPlayerId") is not None and s.get("turnPlayerId") != turn_before_space,
            timeout=4.0,
        )
        self.assertNotEqual(
            after_space["turnPlayerId"],
            turn_before_space,
            "Pressing 'Space' on Center Screen must advance turnPlayerId (F13)",
        )

    def test_f06_four_language_completeness_no_hardcoded_english_and_title_f07_f12(self) -> None:
        tv = self.open_device("tv_hd", label="i18n-tv")
        en_title = tv.page.title()

        # Check DE, ES, FR for document.title localization, DiagnosticsDrawer "Server & Proxy", and DieFace aria-label
        for locale in ("de", "es", "fr"):
            switch_language(tv.page, locale)
            time.sleep(0.15)
            loc_title = tv.page.title()
            self.assertNotEqual(
                loc_title,
                en_title,
                f"document.title remained frozen English ({en_title!r}) in locale {locale!r} (F07)",
            )

        # Verify DiagnosticsDrawer externalized "Server & Proxy" (ES/FR differ from English; DE legitimately uses loanwords)
        for loc in ("es", "fr"):
            switch_language(tv.page, loc)
            open_diagnostics(tv.page)
            diag_text = tv.page.locator("body").inner_text()
            self.assertNotIn(
                "Server & Proxy",
                diag_text,
                f"DiagnosticsDrawer still contains hardcoded English 'Server & Proxy' in {loc!r} locale (F07)",
            )
            close_active_modal(tv.page, via_escape=True)

        # Switch to German, create room, launch Sandbox -> DiceTrayWidget -> verify localized German DieFace aria-labels exist
        switch_language(tv.page, "de")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "sandbox")
        tv.page.get_by_role("button", name=re.compile(r"würfel|dice", re.I)).first.click()
        time.sleep(0.25)
        die_audit = tv.page.evaluate(
            """() => {
                const allLabels = Array.from(document.querySelectorAll('[aria-label]'))
                    .map((el) => el.getAttribute('aria-label') || '');
                const englishDies = allLabels.filter((lbl) => /^Die \\d+$/i.test(lbl));
                const germanDies = allLabels.filter((lbl) => /würfel.*\\d|\\d.*würfel/i.test(lbl));
                return { englishDies, germanDies };
            }"""
        )
        self.assertGreaterEqual(
            len(die_audit["germanDies"]),
            1,
            f"Expected >= 1 localized German DieFace aria-label (e.g. 'Würfel N') in DiceTrayWidget (F07/F12): {die_audit}",
        )
        self.assertEqual(
            die_audit["englishDies"],
            [],
            f"DieFace still renders hardcoded English 'Die N' aria-label in German locale (F07/F12): {die_audit}",
        )

    def test_f07_guided_card_throw_aim_and_table_edge_hand_counts(self) -> None:
        tv = self.open_device("tv_hd", label="tv-aim-counts")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="p1-aim-hand")
        p2 = self.open_device("phone_portrait", label="p2-aim-split")
        join_room_via_url(p1.page, self.base_url, code, "Alice")
        join_room_via_url(p2.page, self.base_url, code, "Bob")

        launch_game(tv.page, "canasta")
        p1.page.wait_for_selector('[data-private-hand-tray="true"]', timeout=6000)
        p2.page.wait_for_selector('[data-private-hand-tray="true"]', timeout=6000)
        time.sleep(0.4)

        # Verify unmistakable table-edge hand count badges (15 each for 2-player Canasta) on TV
        tv_counts = tv.page.locator("[data-seat-hand-count]")
        expect(tv_counts).to_have_count(2, timeout=5_000)
        self.assertEqual(
            [tv_counts.nth(i).get_attribute("data-seat-hand-count") for i in range(2)],
            ["15", "15"],
            "Expected both Canasta players to start with 15 cards on TV edge badges",
        )

        # Phones default to Split view even when paired with a TV
        self.assertEqual(
            p1.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
            "Expected Phone 1 to default to Split mode even with TV connected",
        )
        self.assertEqual(
            p2.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
            "Expected Phone 2 to default to Split mode even with TV connected",
        )

        # Switch phones to Hand-Only mode to test the opponent strip and ThrowAimPad
        p1.page.locator('[data-view-mode="hand"]').click()
        p2.page.locator('[data-view-mode="hand"]').click()
        p1_opp_strip = p1.page.locator('[data-hand-opponents-strip="true"]')
        p1_opp_strip.wait_for(state="visible", timeout=3000)
        self.assertTrue(p1_opp_strip.is_visible(), "Expected opponent hand-count strip in Hand-Only mode")
        self.assertIn("15", p1_opp_strip.inner_text())

        # Start steep upward drag on a card in Phone 1 Hand-Only mode -> reveals ThrowAimPad
        card1 = p1.page.locator('[data-hand-card-id]').first
        c1_box = card1.bounding_box()
        self.assertIsNotNone(c1_box)
        start_x = c1_box["x"] + min(22.0, c1_box["width"] * 0.45)
        start_y = c1_box["y"] + c1_box["height"] * 0.5

        p1.page.mouse.move(start_x, start_y)
        p1.page.mouse.down()
        p1.page.mouse.move(start_x, start_y - 90, steps=6)
        p1.page.wait_for_selector('[data-throw-aim-felt="true"]', timeout=3000)

        pad_felt = p1.page.locator('[data-throw-aim-felt="true"]')
        pad_box = pad_felt.bounding_box()
        self.assertIsNotNone(pad_box)

        # Move pointer onto the bottom Melds zone on the mini-table pad
        aim_x = pad_box["x"] + pad_box["width"] * 0.72
        aim_y = pad_box["y"] + pad_box["height"] * 0.74
        p1.page.mouse.move(aim_x, aim_y, steps=8)
        time.sleep(0.15)

        self.assertTrue(
            p1.page.locator('[data-throw-aim-reticle="true"]').is_visible(),
            "Expected live landing reticle on Phone ThrowAimPad",
        )
        tv.page.wait_for_selector('[data-table-aim-reticle]', timeout=3000)
        self.assertTrue(
            tv.page.locator('[data-table-aim-reticle]').first.is_visible(),
            "Expected live remote landing reticle on TV while Phone 1 aims",
        )

        # Release card -> TV reticle clears, Alice drops from 13 to 12 on TV and Bob's opponent strip
        p1.page.mouse.up()
        tv.page.wait_for_function(
            """() => document.querySelectorAll('[data-table-aim-reticle]').length === 0""",
            timeout=3000,
        )
        tv.page.wait_for_function(
            """() => {
                const counts = Array.from(document.querySelectorAll('[data-seat-hand-count]'))
                    .map((el) => el.getAttribute('data-seat-hand-count'));
                return counts.includes('14') && counts.includes('15');
            }""",
            timeout=4000,
        )
        p2.page.wait_for_function(
            """() => {
                const strip = document.querySelector('[data-hand-opponents-strip]');
                return Boolean(strip && strip.innerText.includes('14'));
            }""",
            timeout=4000,
        )

        # Switch Phone 2 to Split mode and drag directly onto visible Split felt
        p2.page.locator('[data-view-mode="split"]').click()
        p2.page.wait_for_selector('[data-community-felt="true"]', timeout=3000)
        time.sleep(0.25)

        card2 = p2.page.locator('[data-hand-card-id]').first
        c2_box = card2.bounding_box()
        self.assertIsNotNone(c2_box)
        felt_box = p2.page.locator('[data-community-felt="true"]').bounding_box()
        self.assertIsNotNone(felt_box)

        s2_x = c2_box["x"] + min(22.0, c2_box["width"] * 0.45)
        s2_y = c2_box["y"] + c2_box["height"] * 0.5
        p2.page.mouse.move(s2_x, s2_y)
        p2.page.mouse.down()
        p2.page.mouse.move(s2_x, s2_y - 90, steps=6)
        p2.page.mouse.move(
            felt_box["x"] + felt_box["width"] * 0.3,
            felt_box["y"] + felt_box["height"] * 0.72,
            steps=8,
        )
        p2.page.wait_for_selector('[data-table-aim-reticle]', timeout=3000)
        p2.page.mouse.up()

        tv.page.wait_for_function(
            """() => {
                const counts = Array.from(document.querySelectorAll('[data-seat-hand-count]'))
                    .map((el) => el.getAttribute('data-seat-hand-count'));
                return counts.length === 2 && counts.every((c) => c === '14');
            }""",
            timeout=4000,
        )

        assert_no_horizontal_overflow(tv.page, label="TV edge hand counts overflow")
        assert_no_horizontal_overflow(p1.page, label="Phone 1 Hand-Only overflow")
        assert_no_horizontal_overflow(p2.page, label="Phone 2 Split overflow")
        assert_touch_targets(tv.page, min_size=48.0, label="TV touch targets")
        assert_touch_targets(p1.page, min_size=48.0, label="Phone 1 touch targets")

