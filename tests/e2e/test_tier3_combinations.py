"""Tier 3 — Cross-Feature Pairwise Combination E2E Tests (10 combinations)."""

from __future__ import annotations

import re
import time

from tests.e2e.harness.base import ZarkE2ETestCase
from tests.e2e.harness.geometry import (
    assert_hand_first_and_last_unclipped,
    assert_inside_viewport,
    assert_no_horizontal_overflow,
)
from tests.e2e.harness.wordlists import assert_code_matches_locale
from tests.e2e.harness.zark_flows import (
    RE_BACK_TO_LOBBY,
    RE_LOBBY_CONFIRM,
    apply_scale_preset,
    click_player_in_picker,
    close_active_modal,
    create_center_screen_room,
    create_phones_only_room,
    join_room_via_url,
    launch_game,
    open_diagnostics,
    open_options,
    open_qr_modal,
    open_scale_control,
    open_scoreboard,
    open_table_controls,
    resume_active_game,
    return_to_lobby,
    select_theme,
    set_scale_extremes,
    switch_language,
)


class TestTier3CrossFeatureCombinations(ZarkE2ETestCase):
    def test_c01_phones_only_160_200_scale_and_german_locale(self) -> None:
        phone = self.open_device("phone_small", label="c01-de-max")
        switch_language(phone.page, "de", require_direct_visible=True)
        code = create_phones_only_room(phone.page, "Lukas", avatar="turtle")
        assert_code_matches_locale(code, "de")

        set_scale_extremes(phone.page, 160, 200)
        assert_no_horizontal_overflow(phone.page, label="c01 DE lobby @ 160%/200%")

        pop = open_scale_control(phone.page)
        assert_inside_viewport(phone.page, pop, label="c01 DE 360px popover @ 160%/200%")
        close_active_modal(phone.page, via_escape=True)

        launch_game(phone.page, "color-match")
        assert_no_horizontal_overflow(phone.page, label="c01 DE Phones-Only Color Match @ 160%/200%")

    def test_c02_hybrid_tv_disconnect_1to0_auto_expand_and_reconnect_0to1_non_disruptive(self) -> None:
        tv = self.open_device("tv_hd", label="c02-tv")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="c02-p1")
        p2 = self.open_device("phone_portrait", label="c02-p2")
        join_room_via_url(p1.page, self.base_url, code, "Alice")
        join_room_via_url(p2.page, self.base_url, code, "Bob")

        launch_game(tv.page, "color-match")
        time.sleep(0.35)

        # Phones default to Split view even when TV is paired; switch to Hand to test 1->0 auto-expand
        self.assertEqual(
            p1.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
            "Expected paired phone to default to Split view",
        )
        p1.page.locator('[data-view-mode="hand"]').click()
        p1.page.wait_for_function(
            """() => document.querySelector('[data-mobile-view-mode]')?.getAttribute('data-mobile-view-mode') === 'hand'""",
            timeout=3000,
        )

        # Disconnect TV -> tableScreenCount transitions 1 -> 0:
        # Phones MUST auto-expand community table (Split) AND show TV-disconnected toast (F13)
        self.browser_session.close_page(tv)
        self._managed_pages.remove(tv)
        time.sleep(0.8)

        p1_text = p1.page.locator("body").inner_text()
        self.assertRegex(
            p1_text,
            re.compile(r"center screen|table screen|disconnected|phones-only|split", re.I),
            f"Expected 1->0 TV disconnect auto-expand/toast on phone (F13), got text snippet: {p1_text[:300]!r}",
        )
        # Verify community table controls are visible on phone after TV drops
        community_re = re.compile(
            r"next turn|table tools|table controls|tisch-?menü|tisch-?steuerung|controles(?: de mesa)?|outils table|contrôles de table",
            re.I,
        )
        self.assertTrue(
            p1.page.get_by_role("button", name=community_re).first.is_visible(),
            "Phone should auto-expand community table when last TV disconnects (1 -> 0)",
        )

        # Now TV reconnects (0 -> 1): phone stays in its pinned view and gets non-disruptive toast (F13)
        tv2 = self.open_device("tv_hd", label="c02-tv2")
        join_room_via_url(tv2.page, self.base_url, code, "", as_table=True)
        time.sleep(0.8)

        # Community view must NOT abruptly vanish without user action when TV joins mid-game
        self.assertTrue(
            p1.page.get_by_role("button", name=community_re).first.is_visible(),
            "TV reconnecting (0 -> 1) must NOT disruptively collapse pinned phone view (F13)",
        )
        p1_after_reconnect = p1.page.locator("body").inner_text()
        self.assertRegex(
            p1_after_reconnect,
            re.compile(r"center screen|table screen|connected|joined|tv", re.I),
            "Expected non-disruptive TV-connected toast on phone (F13)",
        )

    def test_c03_sunlit_theme_all_four_modals_and_escape_dismissal(self) -> None:
        tv = self.open_device("tv_hd", label="c03-sunlit")
        create_center_screen_room(tv.page)
        select_theme(tv.page, "sunlit")
        launch_game(tv.page, "color-match")

        self.assertEqual(tv.page.evaluate("() => document.documentElement.dataset.theme"), "sunlit")
        self.assertFalse(tv.page.evaluate("() => document.documentElement.classList.contains('dark')"))

        for name, opener in (
            ("TableOptionsDrawer", open_options),
            ("DiagnosticsDrawer", open_diagnostics),
            ("QrModal", open_qr_modal),
            ("ScoreboardDrawer", open_scoreboard),
        ):
            opener(tv.page)
            dlg = tv.page.locator('[role="dialog"][aria-modal="true"]').first
            self.assertTrue(dlg.is_visible(), f"{name} missing role='dialog' aria-modal='true' in sunlit theme")
            tv.page.keyboard.press("Escape")
            time.sleep(0.2)
            self.assertFalse(dlg.is_visible(), f"{name} did not close on Escape in sunlit theme")

    def test_c04_center_screen_flat_table_rotate_holdem_live_bets_2tap_allin_award_pot(self) -> None:
        tv = self.open_device("tv_hd", label="c04-tv")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="c04-p1")
        p2 = self.open_device("phone_portrait", label="c04-p2")
        join_room_via_url(p1.page, self.base_url, code, "Viktor")
        join_room_via_url(p2.page, self.base_url, code, "Sofia")

        launch_game(tv.page, "texas-holdem")
        time.sleep(0.4)

        # Toggle Flat Table Rotate on Center Screen (via Table Controls sheet or direct toggle)
        sheet = open_table_controls(tv.page)
        rot_btn = sheet.get_by_role("button", name=re.compile(r"flat table rotate", re.I)).first
        self.assertTrue(rot_btn.is_visible())
        rot_btn.click()
        close_active_modal(tv.page, via_escape=True)

        # Deal Flop -> Turn -> River
        for stage in (r"deal flop", r"deal turn", r"deal river"):
            tv.page.get_by_role("button", name=re.compile(stage, re.I)).first.click()
            time.sleep(0.25)

        # P1 stages +100 and places bet -> verify live bet HUD on TV shows bet amount
        p1.page.get_by_role("button", name=re.compile(r"\+100")).first.click()
        time.sleep(0.15)
        p1.page.locator('[data-place-bet-button="true"]').click()
        time.sleep(0.35)
        self.assertIn("100", tv.page.locator("body").inner_text())

        # P2 uses 2-tap All-In: first tap arms confirmation without changing chips
        p2_allin = p2.page.get_by_role("button", name=re.compile(r"all-in", re.I)).first
        p2_allin.click()
        time.sleep(0.25)
        self.assertIn("1,000", p2.page.locator("body").inner_text(), "First All-In tap must not deduct chips (F15)")
        p2.page.get_by_role("button", name=re.compile(r"all-in|confirm|tap again", re.I)).first.click()
        time.sleep(0.35)
        self.assertIn("1,100", tv.page.locator("body").inner_text())

        # Award Pot to Viktor on TV (scoped to picker / last matching button so seat pills don't intercept)
        tv.page.get_by_role("button", name=re.compile(r"award pot", re.I)).first.click()
        time.sleep(0.2)
        click_player_in_picker(tv.page, "Viktor")
        time.sleep(0.35)
        self.assertIn("2,000", p1.page.locator("body").inner_text(), "Awarding 1,100 pot should bring Viktor from 900 to 2,000")

    def test_c05_scoreboard_back_to_lobby_and_resume_preserves_state(self) -> None:
        tv = self.open_device("tv_hd", label="c05-tv")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="c05-p1")
        p2 = self.open_device("phone_portrait", label="c05-p2")
        p3 = self.open_device("phone_portrait", label="c05-p3")
        join_room_via_url(p1.page, self.base_url, code, "W1")
        join_room_via_url(p2.page, self.base_url, code, "W2")
        join_room_via_url(p3.page, self.base_url, code, "W3")

        launch_game(tv.page, "color-match")
        time.sleep(0.4)

        # Open Scoreboard, add +10 score, return to Lobby, and Resume Active Game -> score preserved!
        dlg = open_scoreboard(tv.page)
        dlg.get_by_role("button", name=re.compile(r"(?:^|\s)\+10$")).first.click()
        time.sleep(0.25)
        close_active_modal(tv.page, via_escape=True)

        return_to_lobby(tv.page)
        resume_active_game(tv.page)
        time.sleep(0.3)
        resumed_dlg = open_scoreboard(tv.page)
        self.assertIn(
            "10",
            resumed_dlg.inner_text(),
            "Resuming game from Lobby must preserve recorded score (F09)",
        )
        close_active_modal(tv.page, via_escape=True)

    def test_c06_center_screen_zen_mode_and_keyboard_shortcuts_combined(self) -> None:
        tv = self.open_device("tv_fhd", label="c06-zen-keys")
        code = create_center_screen_room(tv.page)
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])

        launch_game(tv.page, "ludo")
        state_before = obs.wait_for_event("tabletop:state", predicate=lambda s: s.get("ludo") is not None)
        roll_nonce_before = (state_before.get("dice") or {}).get("rollNonce", 0)

        # Toggle Zen mode ON ('h')
        back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
        tv.page.keyboard.press("h")
        time.sleep(0.2)
        self.assertFalse(back_btn.is_visible(), "Zen Mode ('H') should hide top bar")

        # '+' still scales items while in Zen mode, 'Space' rolls die in Ludo, 'h' restores top bar
        before_scale = float(tv.page.evaluate("() => localStorage.getItem('zark.pref.itemScale') || '1'"))
        tv.page.keyboard.press("+")
        time.sleep(0.2)
        after_scale = float(tv.page.evaluate("() => localStorage.getItem('zark.pref.itemScale') || '1'"))
        self.assertGreater(after_scale, before_scale)

        obs.drain_events(0.1)
        obs.events.clear()
        tv.page.keyboard.press("Space")
        ludo_after_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("dice") or {}).get("rollNonce", 0) > roll_nonce_before,
            timeout=4.0,
        )
        dice_after = ludo_after_state.get("dice") or {}
        self.assertGreater(
            dice_after.get("rollNonce", 0),
            roll_nonce_before,
            "Pressing 'Space' in Ludo Zen Mode must increment dice.rollNonce (observable state change, F13)",
        )
        self.assertIn(
            dice_after.get("activeRollValue"),
            range(1, 7),
            "Pressing 'Space' in Ludo Zen Mode must roll a valid die value 1..6 (F13)",
        )

        tv.page.keyboard.press("h")
        time.sleep(0.2)
        self.assertTrue(back_btn.is_visible(), "Pressing 'H' again should restore top bar")

        # 'q' opens QrModal, Escape closes
        tv.page.keyboard.press("q")
        time.sleep(0.2)
        self.assertTrue(tv.page.locator('[role="dialog"]').first.is_visible())
        tv.page.keyboard.press("Escape")
        time.sleep(0.2)
        self.assertFalse(tv.page.locator('[role="dialog"]').first.is_visible())

    def test_c07_phones_only_2tap_destructive_table_controls_and_mobile_back_guard(self) -> None:
        phone = self.open_device("phone_portrait", label="c07-2tap")
        create_phones_only_room(phone.page, "Guard")
        launch_game(phone.page, "texas-holdem")
        time.sleep(0.35)

        # Stage +100 and place bet so chips drop to 900
        phone.page.get_by_role("button", name=re.compile(r"\+100")).first.click()
        time.sleep(0.15)
        phone.page.locator('[data-place-bet-button="true"]').click()
        time.sleep(0.25)
        self.assertIn("900", phone.page.locator("body").inner_text())

        # Open Table Controls -> first click on Reset Chips MUST NOT reset chips yet (2-tap guard!)
        sheet = open_table_controls(phone.page)
        reset_btn = sheet.get_by_role("button", name=re.compile(r"reset chips", re.I)).first
        self.assertTrue(reset_btn.is_visible())
        reset_btn.click()
        time.sleep(0.25)
        self.assertIn("900", phone.page.locator("body").inner_text(), "First tap on Reset Chips must require confirmation (F11)")

        # Second click executes reset -> chips back to 1,000
        sheet.get_by_role("button", name=re.compile(r"reset chips|confirm|tap again", re.I)).first.click()
        time.sleep(0.3)
        close_active_modal(phone.page, via_escape=True)
        self.assertIn("1,000", phone.page.locator("body").inner_text())

        # Mobile 2-tap Back to Lobby guard (F13): single click should NOT immediately exit tabletop!
        back_btn = phone.page.get_by_role("button", name=RE_BACK_TO_LOBBY).first
        back_box = back_btn.bounding_box()
        back_btn.click()
        time.sleep(0.3)
        in_lobby_after_1 = phone.page.get_by_text(re.compile(r"game library", re.I)).first.is_visible()
        self.assertFalse(
            in_lobby_after_1,
            "Single tap on mobile Back to Lobby must arm 2-tap confirmation guard instead of exiting immediately (F13)",
        )
        # Second tap directly on the armed confirmation button returns to Lobby
        armed_btn = phone.page.get_by_role("button", name=RE_LOBBY_CONFIRM).first
        if armed_btn.count() > 0 and armed_btn.is_visible():
            armed_btn.click()
        elif back_box is not None:
            phone.page.mouse.click(back_box["x"] + back_box["width"] / 2, back_box["y"] + back_box["height"] / 2)
        phone.page.wait_for_function(
            """() => /game library/i.test(document.body.innerText)""",
            timeout=6000,
        )

    def test_c08_midnight_theme_4color_suits_spanish_rummy_13card_sort_and_privacy_shield(self) -> None:
        phone = self.open_device("phone_portrait", label="c08-es-mid")
        switch_language(phone.page, "es")
        select_theme(phone.page, "midnight")
        code = create_phones_only_room(phone.page, "Sofía")
        assert_code_matches_locale(code, "es")

        launch_game(phone.page, "canasta")
        time.sleep(0.4)

        # Enable 4-Color Suits in Options
        open_options(phone.page)
        four_col = phone.page.get_by_role("button", name=re.compile(r"4 colores|4-color", re.I)).first
        self.assertTrue(four_col.is_visible())
        four_col.click()
        close_active_modal(phone.page, via_escape=True)
        self.assertEqual(
            phone.page.evaluate("() => window.localStorage.getItem('zark.pref.fourColorSuits')"),
            "true",
        )

        # Verify 15-card hand unclipped, sort, and Hide Hand privacy shield in Spanish
        assert_hand_first_and_last_unclipped(phone.page, 15, label="c08 ES Canasta 15 cards")
        phone.page.get_by_role("button", name=re.compile(r"ordenar|sort", re.I)).first.click()
        time.sleep(0.2)
        phone.page.get_by_role("button", name=re.compile(r"^(ocultar|ocultar mano|hide hand|hide)$", re.I)).first.click()
        time.sleep(0.25)
        self.assertRegex(
            phone.page.locator("body").inner_text(),
            re.compile(r"ocult|proteg|toca|shield", re.I),
        )

    def test_c09_multi_device_independent_scale_theme_locale_isolation_in_live_room(self) -> None:
        tv = self.open_device("tv_fhd", label="c09-tv-en-walnut")
        code = create_center_screen_room(tv.page)
        apply_scale_preset(tv.page, "tv")

        p1 = self.open_device("phone_portrait", label="c09-p1-de-sunlit")
        switch_language(p1.page, "de")
        select_theme(p1.page, "sunlit")
        apply_scale_preset(p1.page, "compact")
        join_room_via_url(p1.page, self.base_url, code, "Hans")

        p2 = self.open_device("phone_small", label="c09-p2-fr-midnight")
        switch_language(p2.page, "fr")
        select_theme(p2.page, "midnight")
        apply_scale_preset(p2.page, "large")
        join_room_via_url(p2.page, self.base_url, code, "Chloe")

        launch_game(tv.page, "color-match")
        time.sleep(0.4)

        # Verify complete per-device isolation across all 3 live connected devices!
        for mp, exp_lang, exp_theme, exp_scale in (
            (tv, "en", "walnut", "1.65"),
            (p1, "de", "sunlit", "0.9"),
            (p2, "fr", "midnight", "1.3"),
        ):
            prefs = mp.page.evaluate(
                """() => ({
                    lang: document.documentElement.lang,
                    theme: document.documentElement.dataset.theme,
                    itemScale: window.localStorage.getItem('zark.pref.itemScale') || '1',
                })"""
            )
            self.assertEqual(prefs["lang"], exp_lang, f"Locale leaked on {mp.label}")
            self.assertEqual(prefs["theme"], exp_theme, f"Theme leaked on {mp.label}")
            self.assertAlmostEqual(float(prefs["itemScale"]), float(exp_scale), delta=0.05, msg=f"Scale leaked on {mp.label}")

    def test_c10_host_seat_reassignment_lobby_readiness_pills_and_away_player_removal(self) -> None:
        tv = self.open_device("tv_fhd", label="c10-tv-host")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="c10-p1")
        p2 = self.open_device("phone_portrait", label="c10-p2")
        join_room_via_url(p1.page, self.base_url, code, "Nina")
        join_room_via_url(p2.page, self.base_url, code, "Omar")
        time.sleep(0.35)

        # F09: Lobby Game Cards display player-count readiness pills (e.g., Ready / Needs 3+ players)
        lobby_text = tv.page.locator("body").inner_text()
        self.assertRegex(
            lobby_text,
            re.compile(r"ready|needs \d+|solo|bereit|braucht", re.I),
            "Expected F09 player-count readiness pills on TV Lobby game cards",
        )

        # F09: Host seat reassignment from Center Screen Lobby (Arrange Seats -> move Nina to another edge)
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        initial_room = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        nina_before = next(p for p in initial_room["players"] if p["name"] == "Nina")
        initial_edge = nina_before.get("seat")

        arrange_btn = tv.page.get_by_role("button", name=re.compile(r"arrange seats", re.I)).first
        self.assertTrue(arrange_btn.is_visible(), "Expected Arrange Seats button on TV Lobby (F09)")
        arrange_btn.click()
        time.sleep(0.25)

        # Select Nina (if host seat-assignment selects player first) and click a different edge (North/East/West/South)
        nina_btn = tv.page.get_by_role("button", name=re.compile(r"Nina", re.I)).first
        if nina_btn.count() > 0 and nina_btn.is_visible():
            nina_btn.click()
            time.sleep(0.15)

        candidate_edges = [e for e in ("east", "west", "north", "south") if e != initial_edge]
        obs.drain_events(0.1)
        obs.events.clear()
        edge_clicked = False
        for target_edge in candidate_edges:
            edge_btn = tv.page.get_by_role("button", name=re.compile(rf"\b{target_edge}\b", re.I)).first
            if edge_btn.count() > 0 and edge_btn.is_visible():
                edge_btn.click()
                edge_clicked = True
                break
        self.assertTrue(edge_clicked, "Expected clickable seat edge button in Arrange Seats mode (F09)")
        reassigned_room = obs.wait_for_event(
            "room:state",
            predicate=lambda r: any(
                p["name"] == "Nina" and p.get("seat") != initial_edge
                for p in r.get("players", [])
            ),
            timeout=4.0,
        )
        nina_after = next(p for p in reassigned_room["players"] if p["name"] == "Nina")
        self.assertNotEqual(
            nina_after.get("seat"),
            initial_edge,
            f"Host seat reassignment should move Nina from edge {initial_edge!r} (F09)",
        )

        # Disconnect Omar so he becomes Away in Lobby, then remove Omar directly from TV Lobby (F09)
        self.browser_session.close_page(p2)
        self._managed_pages.remove(p2)
        time.sleep(0.6)
        self.assertIn("Away", tv.page.locator("body").inner_text())

        # Remove away player Omar via remove button in Lobby (or Arrange Seats)
        remove_btn = tv.page.get_by_role("button", name=re.compile(r"remove", re.I)).first
        self.assertTrue(remove_btn.is_visible(), "Expected Remove Away Player button on Center Screen Lobby (F09)")
        remove_btn.click()
        time.sleep(0.35)
        self.assertNotIn("Omar", tv.page.locator("body").inner_text(), "Removed away player Omar should disappear from Lobby")

    def test_c11_holdem_no_draw_staged_bets_tocall_and_showdown_reveal(self) -> None:
        tv = self.open_device("tv_hd", label="c11-tv")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="c11-p1")
        p2 = self.open_device("phone_portrait", label="c11-p2")
        join_room_via_url(p1.page, self.base_url, code, "Elena")
        join_room_via_url(p2.page, self.base_url, code, "Max")

        # Connect observer table socket and read Elena's session token from localStorage
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        token_info = p1.page.evaluate(
            """(roomCode) => {
              const raw = localStorage.getItem('zark.session.' + roomCode);
              return raw ? JSON.parse(raw) : null;
            }""",
            code,
        )
        self.assertIsNotNone(token_info)

        launch_game(tv.page, "texas-holdem")
        time.sleep(0.45)

        # 1. No Draw button on phone and no Take Card button on table
        self.assertEqual(p1.page.get_by_role("button", name=re.compile(r"draw card", re.I)).count(), 0)
        self.assertEqual(tv.page.get_by_role("button", name=re.compile(r"take card", re.I)).count(), 0)
        p1_table = self.open_socket()
        res_join = p1_table.emit(
            "room:join",
            {"code": code, "role": "player", "playerToken": token_info["playerToken"]},
        )
        self.assertTrue(res_join["ok"])
        pull_res = p1_table.emit("tabletop:pull_to_hand", {})
        self.assertEqual(pull_res, {"ok": False, "error": "INVALID_MOVE"})

        # 2. P1 stages +25 twice, takes back 25, then places 25 onto the table
        p1_25 = p1.page.get_by_role("button", name=re.compile(r"\+25")).first
        p1_25.click()
        p1_25.click()
        time.sleep(0.15)
        self.assertIn("1,000", p1.page.locator("body").inner_text())
        p1.page.locator('[data-remove-staged-chip="25"]').click()
        time.sleep(0.15)
        p1.page.locator('[data-place-bet-button="true"]').click()
        time.sleep(0.35)

        # TV shows High Bet 25 and Max needs +25 to call
        self.assertEqual(tv.page.locator('[data-table-high-bet="25"]').count(), 1)
        self.assertEqual(tv.page.locator('[data-player-to-call="25"]').count(), 1)

        # P2 phone shows To call +25 and per-player bet strip; uses quick-match + raises +25 to 50
        self.assertIn("25", p2.page.locator('[data-poker-call-status="true"]').inner_text())
        self.assertTrue(p2.page.locator('[data-poker-bets-strip="true"]').is_visible())
        p2.page.locator('[data-stage-call-button="true"]').click()
        time.sleep(0.15)
        p2.page.get_by_role("button", name=re.compile(r"\+25")).first.click()
        time.sleep(0.15)
        p2.page.locator('[data-place-bet-button="true"]').click()
        time.sleep(0.35)

        # P1 now sees +25 to call and calls -> both matched, Pot = 100
        self.assertIn("25", p1.page.locator('[data-poker-call-status="true"]').inner_text())
        p1.page.locator('[data-stage-call-button="true"]').click()
        time.sleep(0.15)
        p1.page.locator('[data-place-bet-button="true"]').click()
        time.sleep(0.35)
        self.assertEqual(tv.page.locator('[data-player-to-call]').count(), 0)
        self.assertIn("100", tv.page.locator("body").inner_text())

        # 3. Deal Flop -> street bets reset to 0 while Pot stays 100
        tv.page.get_by_role("button", name=re.compile(r"deal flop", re.I)).first.click()
        flop_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("holdemStage") == "flop",
            timeout=4.0,
        )
        self.assertEqual(flop_state["pot"], 100)
        self.assertTrue(all(v == 0 for v in flop_state["playerBets"].values()))

        # Deal Turn & River
        for stage in (r"deal turn", r"deal river"):
            tv.page.get_by_role("button", name=re.compile(stage, re.I)).first.click()
            time.sleep(0.25)

        # 4. P1 lays cards face-down -> owner badge on TV, zero-trust hidden face
        p1.page.locator('[data-holdem-play-facedown="true"]').click()
        down_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: len([c for c in s.get("communityCards", []) if c.get("playedByPlayerId")]) == 2,
            timeout=4.0,
        )
        p1_down_cards = [c for c in down_state["communityCards"] if c.get("playedByPlayerId")]
        self.assertTrue(all(not c["faceUp"] and "face" not in c for c in p1_down_cards))
        self.assertEqual(tv.page.locator('[data-card-owner-badge="Elena"]').count(), 2)

        # P1 flips their face-down table cards face-up from phone
        p1.page.locator('[data-holdem-reveal-table-cards="true"]').click()
        revealed_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: all(
                c.get("faceUp") and c.get("face") is not None
                for c in s.get("communityCards", [])
                if c.get("playedByPlayerId")
            ) and len([c for c in s.get("communityCards", []) if c.get("playedByPlayerId")]) == 2,
            timeout=4.0,
        )
        self.assertEqual(len([c for c in revealed_state["communityCards"] if c.get("playedByPlayerId")]), 2)

        # P2 lays cards face-up directly onto the center table
        p2.page.locator('[data-holdem-play-faceup="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: len([c for c in s.get("communityCards", []) if c.get("playedByPlayerId")]) == 4,
            timeout=4.0,
        )
        time.sleep(0.25)
        self.assertEqual(tv.page.locator('[data-card-owner-badge="Max"]').count(), 2)

        assert_no_horizontal_overflow(tv.page, label="c11 tv holdem showdown")
        assert_no_horizontal_overflow(p1.page, label="c11 p1 holdem showdown")
        assert_no_horizontal_overflow(p2.page, label="c11 p2 holdem showdown")
