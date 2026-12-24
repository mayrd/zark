"""Tier 4 — Real-World Multi-Step End-to-End Application Scenarios (S1–S8)."""

from __future__ import annotations

import re
import time

from playwright.sync_api import expect

from tests.e2e.harness.base import ZarkE2ETestCase
from tests.e2e.harness.geometry import (
    assert_clickable_via_element_from_point,
    assert_hand_first_and_last_unclipped,
    assert_ludo_square_and_single_viewport,
    assert_no_horizontal_overflow,
)
from tests.e2e.harness.wordlists import assert_code_matches_locale
from tests.e2e.harness.zark_flows import (
    apply_scale_preset,
    click_player_in_picker,
    close_active_modal,
    create_center_screen_room,
    create_phones_only_room,
    extract_room_code,
    join_room_manually,
    join_room_via_url,
    launch_game,
    open_scoreboard,
    open_table_controls,
    resume_active_game,
    return_to_lobby,
    select_theme,
    set_scale_extremes,
    switch_language,
)


class TestTier4RealWorldScenarios(ZarkE2ETestCase):
    def test_s1_full_living_room_game_night_tv_plus_3_phones(self) -> None:
        """S1: 1 TV (1920x1080) + 3 phones (390x844) play Ludo -> Hold'em -> Wizard -> Rummy."""
        tv = self.open_device("tv_fhd", label="s1-tv")
        code = create_center_screen_room(tv.page)

        p1 = self.open_device("phone_portrait", label="s1-p1")
        p2 = self.open_device("phone_portrait", label="s1-p2")
        p3 = self.open_device("phone_portrait", label="s1-p3")
        join_room_via_url(p1.page, self.base_url, code, "Mom", avatar="fox")
        join_room_via_url(p2.page, self.base_url, code, "Dad", avatar="bear")
        join_room_via_url(p3.page, self.base_url, code, "Kid", avatar="rocket")

        for name in ("Mom", "Dad", "Kid"):
            self.assertIn(name, tv.page.locator("body").inner_text())

        # 1) Ludo
        launch_game(tv.page, "ludo")
        time.sleep(0.4)
        assert_no_horizontal_overflow(tv.page, label="s1 TV Ludo")
        assert_ludo_square_and_single_viewport(tv.page, is_phones_only=False, label="s1 TV Ludo")
        tv.page.get_by_role("button", name=re.compile(r"roll die", re.I)).first.click()
        time.sleep(0.3)

        # 2) Texas Hold'em
        return_to_lobby(tv.page)
        launch_game(tv.page, "texas-holdem")
        time.sleep(0.4)
        p1.page.get_by_role("button", name=re.compile(r"\+25$")).first.click()
        p1.page.locator('[data-place-bet-button="true"]').click()
        p2.page.get_by_role("button", name=re.compile(r"\+25$")).first.click()
        p2.page.locator('[data-place-bet-button="true"]').click()
        for stage in (r"deal flop", r"deal turn", r"deal river"):
            tv.page.get_by_role("button", name=re.compile(stage, re.I)).first.click()
            time.sleep(0.2)
        tv.page.get_by_role("button", name=re.compile(r"award pot", re.I)).first.click()
        time.sleep(0.2)
        click_player_in_picker(tv.page, "Mom")
        time.sleep(0.3)
        self.assertIn("1,025", p1.page.locator("body").inner_text())

        # 3) Color Match (+10 score via scoreboard)
        return_to_lobby(tv.page)
        launch_game(tv.page, "color-match")
        time.sleep(0.4)
        dlg = open_scoreboard(tv.page)
        dlg.get_by_role("button", name=re.compile(r"(?:^|\s)\+10$")).first.click()
        time.sleep(0.3)
        close_active_modal(tv.page, via_escape=True)

        # 4) Canasta (3 phones -> 13 cards each unclipped)
        return_to_lobby(tv.page)
        launch_game(tv.page, "canasta")
        time.sleep(0.4)
        assert_no_horizontal_overflow(p1.page, label="s1 p1 Canasta")
        assert_hand_first_and_last_unclipped(p1.page, 13, label="s1 p1 Canasta 13 cards")

    def test_s2_full_remote_phones_only_family_session(self) -> None:
        """S2: 3 phones (360x667, 390x844, 667x375), zero TV: Color Match -> Lobby -> Resume -> Ludo."""
        p1 = self.open_device("phone_small", label="s2-p1-360")
        code = create_phones_only_room(p1.page, "Anna")

        # P2 joins via /room/:code (no stored session -> F08 direct Join prefill!)
        p2 = self.open_device("phone_portrait", label="s2-p2-390")
        join_room_via_url(p2.page, self.base_url, code, "Ben", path_prefix="/room")

        # P3 joins via /join/:code on landscape phone
        p3 = self.open_device("phone_landscape", label="s2-p3-land")
        join_room_via_url(p3.page, self.base_url, code, "Cara", path_prefix="/join")

        status, info = self.server.http_get_json(f"/api/rooms/{code}")
        self.assertEqual(status, 200)
        self.assertEqual(info["tableScreenCount"], 0)
        self.assertEqual(info["seatedCount"], 3)

        # Launch Color Match, play a card, verify zero overflow on all 3 phone form factors
        launch_game(p1.page, "color-match")
        time.sleep(0.4)
        for mp in (p1, p2, p3):
            assert_no_horizontal_overflow(mp.page, label=f"s2 {mp.label} color-match")

        # Return to Lobby -> Resume Active Game (F09)
        return_to_lobby(p1.page)
        resume_active_game(p1.page)
        time.sleep(0.3)

        # Switch to single-viewport Phones-Only Ludo (F16)
        return_to_lobby(p1.page)
        launch_game(p1.page, "ludo")
        time.sleep(0.4)
        assert_ludo_square_and_single_viewport(p1.page, is_phones_only=True, label="s2 p1 360 Ludo")
        assert_ludo_square_and_single_viewport(p2.page, is_phones_only=True, label="s2 p2 390 Ludo")
        assert_ludo_square_and_single_viewport(p3.page, is_phones_only=True, label="s2 p3 land Ludo")

    def test_s3_pure_center_screen_only_pass_and_play_session(self) -> None:
        """S3: 0 phones on /table -> 4-corner Ludo turn cycle & drag-to-win -> Sandbox -> DE & FR."""
        tv = self.open_device("tv_hd", path="/table", label="s3-tv-only")
        tv.page.wait_for_function(r"() => /\/room\/[A-Z]{2,}-[A-Z]{2,}/.test(window.location.pathname)", timeout=6000)
        code = extract_room_code(tv.page)

        # Launch 0-player Ludo -> verify 4-corner cycle & drag-to-win localized banner (F01/F16)
        launch_game(tv.page, "ludo")
        time.sleep(0.35)
        for _ in range(4):
            tv.page.get_by_role("button", name=re.compile(r"next turn", re.I)).first.click()
            time.sleep(0.2)
            self.assertNotIn("NO_SEATED_PLAYERS", tv.page.locator("body").inner_text())

        # Trigger corner-1 win via socket drag_pawn and check localized banner ("Blue", never "corner-1")
        sock = self.open_socket()
        self.assertTrue(sock.emit("room:join", {"code": code, "role": "table"})["ok"])
        state = sock.wait_for_event("tabletop:state", predicate=lambda s: s.get("ludo") is not None)
        c1_pawns = [p["id"] for p in state["ludo"]["pawns"] if p["corner"] == 1]
        for idx, pid in enumerate(c1_pawns):
            self.assertTrue(
                sock.emit("board:drag_pawn", {"pawnId": pid, "target": {"kind": "finish", "slot": idx}})["ok"]
            )
        win_state = sock.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("ludo") or {}).get("winnerCorner") == 1,
        )
        self.assertEqual(win_state["ludo"]["winnerCorner"], 1)
        time.sleep(0.3)
        self.assertIn("Blue", tv.page.locator("body").inner_text())
        self.assertNotIn("corner-1", tv.page.locator("body").inner_text())

        # Switch to Sandbox -> open Dice -> roll -> switch to 32 Skat deck in DE & FR
        return_to_lobby(tv.page)
        launch_game(tv.page, "sandbox")
        time.sleep(0.3)
        tv.page.get_by_role("button", name=re.compile(r"dice", re.I)).first.click()
        tv.page.get_by_role("button", name=re.compile(r"^roll$", re.I)).first.click()
        time.sleep(0.2)
        sheet = open_table_controls(tv.page)
        deck32 = sheet.get_by_role("button", name=re.compile(r"32 skat", re.I)).first
        self.assertTrue(deck32.is_visible())
        deck32.click()
        time.sleep(0.15)
        # 2nd tap to confirm destructive deck switch (F11)
        sheet.get_by_role("button", name=re.compile(r"32 skat|confirm|tap again", re.I)).first.click()
        close_active_modal(tv.page, via_escape=True)

        # Verify German and French locales work cleanly on the pass-and-play Center Screen
        switch_language(tv.page, "de")
        assert_no_horizontal_overflow(tv.page, label="s3 DE sandbox")
        switch_language(tv.page, "fr")
        assert_no_horizontal_overflow(tv.page, label="s3 FR sandbox")

    def test_s4_elder_friendly_accessibility_session_all_9_games(self) -> None:
        """S4: TV / Big (130%/165%) + Sunlit theme + max 160%/200% zoom across all 9 remaining built-in game packs."""
        tv = self.open_device("tv_fhd", label="s4-elder-tv")
        code = create_center_screen_room(tv.page)
        select_theme(tv.page, "sunlit")
        apply_scale_preset(tv.page, "tv")

        # Verify Lobby displays exactly the 10 remaining built-in games & hides empty categories
        all_games = (
            "ludo",
            "yahtzee",
            "tile-rummy",
            "skyjo",
            "ticket-to-ride",
            "color-match",
            "texas-holdem",
            "mau-mau",
            "canasta",
            "sandbox",
        )
        removed_games = ("wizard", "doppelkopf", "skat", "word-agents", "rummy")
        status, packs_info = self.server.http_get_json("/api/packs")
        self.assertEqual(status, 200)
        built_in_ids = [p["id"] for p in packs_info["builtIn"]]
        self.assertEqual(built_in_ids, list(all_games))
        lobby_ids = tv.page.locator("[data-game-pack-id]").evaluate_all(
            "(els) => els.map((e) => e.getAttribute('data-game-pack-id'))"
        )
        self.assertEqual(lobby_ids, list(all_games))
        for gid in removed_games:
            self.assertNotIn(gid, lobby_ids)
        lobby_text = tv.page.locator("body").inner_text()
        self.assertNotRegex(lobby_text, re.compile(r"\b(party|trick-taking|stichspiele)\b", re.I))

        # Join 4 players via sockets so all 10 games deal full hands
        for idx in range(1, 5):
            s = self.open_socket()
            self.assertTrue(s.emit("room:join", {"code": code, "role": "player", "playerName": f"Fam{idx}"})["ok"])

        set_scale_extremes(tv.page, 160, 200)
        for game_id in all_games:
            launch_game(tv.page, game_id)
            time.sleep(0.3)
            assert_no_horizontal_overflow(tv.page, label=f"s4 sunlit 160/200 {game_id}")
            back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
            assert_clickable_via_element_from_point(tv.page, back_btn, label=f"s4 {game_id} back btn")
            return_to_lobby(tv.page)

    def test_s5_mixed_language_family_session(self) -> None:
        """S5: German creator -> French /join/:code joiner + Spanish forgiving manual entry joiner."""
        de_tv = self.open_device("tv_hd", label="s5-de-tv")
        switch_language(de_tv.page, "de")
        code = create_center_screen_room(de_tv.page)
        assert_code_matches_locale(code, "de")

        fr_phone = self.open_device("phone_portrait", label="s5-fr-phone")
        switch_language(fr_phone.page, "fr")
        joined_fr = join_room_via_url(fr_phone.page, self.base_url, code, "Camille", path_prefix="/join")
        self.assertEqual(joined_fr, code)

        es_phone = self.open_device("phone_small", label="s5-es-phone")
        switch_language(es_phone.page, "es", require_direct_visible=True)
        forgiving = f"  {code.lower().replace('-', '_')}  "
        joined_es = join_room_manually(es_phone.page, forgiving, "Mateo")
        self.assertEqual(joined_es, code)

        # Launch Color Match from German TV and verify all 3 localized UIs stay synchronized
        launch_game(de_tv.page, "color-match")
        time.sleep(0.35)
        self.assertEqual(de_tv.page.evaluate("() => document.documentElement.lang"), "de")
        self.assertEqual(fr_phone.page.evaluate("() => document.documentElement.lang"), "fr")
        self.assertEqual(es_phone.page.evaluate("() => document.documentElement.lang"), "es")
        for mp in (de_tv, fr_phone, es_phone):
            assert_no_horizontal_overflow(mp.page, label=f"s5 {mp.label}")

    def test_s6_disconnection_reconnection_and_eviction_recovery_session(self) -> None:
        """S6: Away player evicted -> orphaned turn auto-advances -> evicted phone notified cleanly."""
        tv = self.open_device("tv_hd", label="s6-tv")
        code = create_center_screen_room(tv.page)

        p1 = self.open_device("phone_portrait", label="s6-p1-evict")
        p2 = self.open_device("phone_portrait", label="s6-p2-stay")
        join_room_via_url(p1.page, self.base_url, code, "EvictMe")
        join_room_via_url(p2.page, self.base_url, code, "StayHere")

        launch_game(tv.page, "color-match")
        time.sleep(0.35)

        # Monitor via table socket to locate EvictMe's playerId and verify turn recovery
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        room_state = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        evict_player = next(p for p in room_state["players"] if p["name"] == "EvictMe")
        stay_player = next(p for p in room_state["players"] if p["name"] == "StayHere")

        # Give turn explicitly to EvictMe, then remove EvictMe
        self.assertTrue(obs.emit("tabletop:advance_turn", {"playerId": evict_player["id"]})["ok"])
        obs.wait_for_event("tabletop:state", predicate=lambda s: s.get("turnPlayerId") == evict_player["id"])

        self.assertTrue(obs.emit("room:remove_player", {"playerId": evict_player["id"]})["ok"])

        # 1) Turn MUST auto-advance to StayHere (F02)
        recovered = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("turnPlayerId") == stay_player["id"],
            timeout=4.0,
        )
        self.assertEqual(recovered["turnPlayerId"], stay_player["id"])

        # 2) Evicted phone browser MUST receive room:removed, clear session, and display eviction notice (F03)
        time.sleep(0.6)
        p1_text = p1.page.locator("body").inner_text()
        self.assertRegex(
            p1_text,
            re.compile(r"removed|evicted|entfernt|eliminado|retiré", re.I),
            f"Evicted phone should display clear removal banner/notice (F03), got: {p1_text[:300]!r}",
        )
        stored_session = p1.page.evaluate(f"() => window.localStorage.getItem('zark.session.{code}')")
        self.assertIsNone(stored_session, "Evicted phone must clear its stored room session (F03)")

    def test_s7_card_club_night_mau_mau_and_canasta(self) -> None:
        """S7: 3-player Mau-Mau (5 cards) -> 4th player joins -> 4-player Canasta (11 cards @ 1.5x + score)."""
        tv = self.open_device("tv_hd", label="s7-tv")
        code = create_center_screen_room(tv.page)

        p1 = self.open_device("phone_portrait", label="s7-p1")
        p2 = self.open_device("phone_small", label="s7-p2")
        join_room_via_url(p1.page, self.base_url, code, "Karl")
        join_room_via_url(p2.page, self.base_url, code, "Greta")
        s3 = self.open_socket()
        self.assertTrue(s3.emit("room:join", {"code": code, "role": "player", "playerName": "Fritz"})["ok"])

        # 1) Mau-Mau (5 cards per player + starter discard)
        launch_game(tv.page, "mau-mau")
        time.sleep(0.4)
        assert_hand_first_and_last_unclipped(p1.page, 5, label="s7 Mau-Mau p1 5 cards")

        # 2) Return to Lobby, seat 4th player (Helga) for 4-player Canasta (11 cards each)
        return_to_lobby(tv.page)
        s4 = self.open_socket()
        self.assertTrue(s4.emit("room:join", {"code": code, "role": "player", "playerName": "Helga"})["ok"])
        time.sleep(0.25)

        launch_game(tv.page, "canasta")
        time.sleep(0.4)
        set_scale_extremes(p2.page, 100, 150)
        time.sleep(0.3)
        assert_hand_first_and_last_unclipped(p2.page, 11, label="s7 Canasta p2 360px @ 1.5x")

        dlg = open_scoreboard(tv.page)
        dlg.get_by_role("button", name=re.compile(r"(?:^|\s)\+10$")).first.click()
        time.sleep(0.25)
        self.assertIn("10", dlg.inner_text())
        close_active_modal(tv.page, via_escape=True)

    def test_s8_hybrid_midgame_tv_arrival_and_departure(self) -> None:
        """S8: 2 phones start Phones-Only Color Match -> TV joins 0->1 -> TV leaves 1->0 -> phones finish."""
        p1 = self.open_device("phone_portrait", label="s8-p1")
        code = create_phones_only_room(p1.page, "Eli")
        p2 = self.open_device("phone_small", label="s8-p2")
        join_room_via_url(p2.page, self.base_url, code, "Faye")

        launch_game(p1.page, "color-match")
        time.sleep(0.4)
        assert_no_horizontal_overflow(p1.page, label="s8 p1 initial Phones-Only")
        assert_no_horizontal_overflow(p2.page, label="s8 p2 initial Phones-Only")

        # TV arrives mid-game (0 -> 1): non-disruptive toast, pinned phone view preserved (F13)
        tv = self.open_device("tv_fhd", label="s8-tv-midgame")
        join_room_via_url(tv.page, self.base_url, code, "", as_table=True)
        time.sleep(0.7)
        self.assertRegex(
            p1.page.locator("body").inner_text(),
            re.compile(r"center screen|table screen|connected|joined|tv", re.I),
            "Expected non-disruptive toast on phone when TV joins mid-game (0 -> 1, F13)",
        )
        assert_no_horizontal_overflow(tv.page, label="s8 TV joined mid-game")

        # TV departs mid-game (1 -> 0): phones auto-expand community table + toast (F13)
        self.browser_session.close_page(tv)
        self._managed_pages.remove(tv)
        time.sleep(0.8)
        self.assertRegex(
            p1.page.locator("body").inner_text(),
            re.compile(r"center screen|table screen|disconnected|phones-only", re.I),
            "Expected auto-expand toast on phone when TV leaves mid-game (1 -> 0, F13)",
        )

        # Phones continue playing and finish round cleanly without Center Screen
        p1.page.get_by_role("button", name=re.compile(r"next turn|end turn", re.I)).first.click()
        time.sleep(0.3)
        p2.page.get_by_role("button", name=re.compile(r"draw", re.I)).first.click()
        time.sleep(0.3)
        assert_no_horizontal_overflow(p1.page, label="s8 p1 finish")
        assert_no_horizontal_overflow(p2.page, label="s8 p2 finish")

    def test_s9_passive_tv_zero_click_and_phone_remote_dealer_flow(self) -> None:
        """S9: Zero-click /tv passive display controlled 100% by phones (seats, Dealer, TV Remote, overlays, 360px DE 160%)."""
        tv = self.open_device("tv_fhd", path="/tv", label="s9-passive-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)

        # Zero dead interactive buttons & no top header on Passive TV Lobby
        self.assertEqual(tv.page.locator("header").count(), 0, "Passive TV lobby must not render top header")
        self.assertEqual(
            tv.page.locator('[data-tv-passive-lobby="true"] button').count(),
            0,
            "Passive TV lobby must contain zero dead clickable buttons",
        )
        assert_no_horizontal_overflow(tv.page, label="s9 Passive TV Lobby")

        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()
        self.assertTrue(len(code) >= 3, f"Expected room code on Passive TV lobby, got {code!r}")
        pair_el = tv.page.locator('[data-tv-pair-code]').first
        self.assertTrue(pair_el.is_visible(), "Expected 4-digit TV pair code on empty standby TV")
        pair_code = pair_el.get_attribute("data-tv-pair-code") or ""
        self.assertRegex(pair_code, r"^\d{4}$", f"Expected 4-digit pair code, got {pair_code!r}")

        # 2 phones join via QR URL (zero clicks on TV)
        p1 = self.open_device("phone_portrait", label="s9-p1")
        p2 = self.open_device("phone_small", label="s9-p2")
        join_room_via_url(p1.page, self.base_url, code, "Oma", avatar="owl")
        join_room_via_url(p2.page, self.base_url, code, "Leo", avatar="fox")
        time.sleep(0.4)

        # Pair code disappears once players join; player names appear on passive TV
        expect(tv.page.locator('[data-tv-pair-code]')).to_have_count(0, timeout=5_000)
        tv_lobby_text = tv.page.locator("body").inner_text()
        self.assertIn("Oma", tv_lobby_text)
        self.assertIn("Leo", tv_lobby_text)

        # Cooperative phone seat assignment in Lobby: p1 moves Leo to East
        p1.page.get_by_role("button", name=re.compile(r"move seat.*leo", re.I)).first.click()
        time.sleep(0.15)
        p1.page.get_by_role("button", name=re.compile(r"east", re.I)).first.click()
        time.sleep(0.3)

        # p1 launches Texas Hold'em -> passive TV enters clean full-bleed tabletop automatically
        launch_game(p1.page, "texas-holdem")
        tv.page.locator('[data-tv-passive-badge="true"]').wait_for(state="visible", timeout=8_000)
        self.assertEqual(tv.page.locator('[data-zen-mode="true"]').count(), 1)
        self.assertEqual(tv.page.locator('[data-zen-restore="true"]').count(), 0)
        self.assertTrue(tv.page.locator('[data-turn-spotlight="true"]').is_visible())
        assert_no_horizontal_overflow(tv.page, label="s9 Passive TV Holdem")

        # p1 stays in Hand view and uses TV & Dealer sheet to Deal Flop & control TV display
        p1.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        sheet = p1.page.locator('[data-phone-tv-dealer-sheet="true"]')
        sheet.wait_for(state="visible", timeout=5_000)

        sheet.locator('[data-dealer-action="deal_holdem_stage"]').click()
        time.sleep(0.35)
        # Switch to TV Remote tab and verify remote theme, zoom, language & QR overlay on passive TV
        sheet.locator('[data-sheet-tab="tv"]').click()
        time.sleep(0.15)
        sheet.locator('[data-tv-remote-theme="midnight"]').click()
        sheet.locator('[data-tv-remote-zoom-in="true"]').click()
        sheet.locator('[data-tv-remote-locale="de"]').click()
        time.sleep(0.45)

        self.assertEqual(
            tv.page.evaluate("() => document.documentElement.dataset.theme"),
            "midnight",
            "Phone TV Remote must switch passive TV theme to midnight",
        )
        self.assertEqual(
            tv.page.evaluate("() => document.documentElement.lang"),
            "de",
            "Phone TV Remote must switch passive TV language to de",
        )
        self.assertIn("140%", sheet.locator('[data-tv-remote-item-scale="true"]').inner_text())

        # Toggle remote 10-foot read-only QR overlay on TV & dismiss remotely
        sheet.locator('[data-tv-remote-qr="true"]').click()
        tv.page.locator('[data-tv-overlay="qr"]').wait_for(state="visible", timeout=5_000)
        self.assertEqual(
            tv.page.locator('[data-tv-overlay="qr"] button').count(),
            0,
            "Read-only TV QR overlay must not show dead interactive buttons",
        )
        sheet.locator('[data-tv-remote-qr="true"]').click()
        tv.page.locator('[data-tv-overlay="qr"]').wait_for(state="hidden", timeout=5_000)
        close_active_modal(p1.page, via_escape=True)

        # Switch to Color Match from phone & verify remote 10-foot read-only Scoreboard overlay on TV
        return_to_lobby(p1.page)
        launch_game(p1.page, "color-match")
        time.sleep(0.4)
        p1.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        sheet = p1.page.locator('[data-phone-tv-dealer-sheet="true"]')
        sheet.wait_for(state="visible", timeout=5_000)
        sheet.locator('[data-sheet-tab="tv"]').click()
        sheet.locator('[data-tv-remote-scoreboard="true"]').click()
        tv.page.locator('[data-tv-overlay="scoreboard"]').wait_for(state="visible", timeout=5_000)
        self.assertEqual(
            tv.page.locator('[data-tv-overlay="scoreboard"] button').count(),
            0,
            "Read-only TV Scoreboard overlay must not show dead interactive buttons",
        )
        sheet.locator('[data-tv-remote-scoreboard="true"]').click()
        tv.page.locator('[data-tv-overlay="scoreboard"]').wait_for(state="hidden", timeout=5_000)
        close_active_modal(p1.page, via_escape=True)

        # Layout stress check: 360x667 German @ 160% text scale with top bar & TV/Dealer sheet open
        switch_language(p2.page, "de")
        set_scale_extremes(p2.page, 160, 100)
        time.sleep(0.3)
        assert_no_horizontal_overflow(p2.page, label="s9 p2 360px DE 160% top bar")
        tv_btn = p2.page.locator('[data-phone-tv-dealer-btn="true"]')
        assert_clickable_via_element_from_point(p2.page, tv_btn, label="s9 p2 TV & Dealer btn")
        tv_btn.click()
        p2_sheet = p2.page.locator('[data-phone-tv-dealer-sheet="true"]')
        p2_sheet.wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(p2.page, label="s9 p2 360px DE 160% Dealer sheet")
        p2_sheet.locator('[data-sheet-tab="tv"]').click()
        time.sleep(0.2)
        assert_no_horizontal_overflow(p2.page, label="s9 p2 360px DE 160% TV Remote sheet")

    def test_s10_phones_only_link_passive_tv_by_pair_code_and_ludo_restart(self) -> None:
        """S10: Phones-Only Ludo links a standby /tv screen mid-game via 4-digit TV Pair Code and restarts via phone Dealer."""
        p1 = self.open_device("phone_portrait", label="s10-p1")
        code = create_phones_only_room(p1.page, "Maya")
        p2 = self.open_device("phone_small", label="s10-p2")
        join_room_via_url(p2.page, self.base_url, code, "Ben")

        launch_game(p1.page, "ludo")
        time.sleep(0.4)
        _, before_info = self.server.http_get_json(f"/api/rooms/{code}")
        self.assertEqual(before_info["tableScreenCount"], 0)

        # Open standby passive TV on /tv and read its 4-digit pair code (zero clicks on TV)
        tv = self.open_device("tv_hd", path="/tv", label="s10-standby-tv")
        pair_el = tv.page.locator('[data-tv-pair-code]').first
        pair_el.wait_for(state="visible", timeout=10_000)
        standby_code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()
        pair_code = pair_el.get_attribute("data-tv-pair-code") or ""
        self.assertRegex(pair_code, r"^\d{4}$")

        # From Maya's phone during active Ludo, link the TV via the 4-digit pair code
        p1.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        sheet = p1.page.locator('[data-phone-tv-dealer-sheet="true"]')
        sheet.wait_for(state="visible", timeout=5_000)
        sheet.locator('[data-sheet-tab="tv"]').click()
        sheet.locator('[data-connect-tv-input="true"]').fill(pair_code)
        sheet.locator('[data-connect-tv-submit="true"]').click()

        # TV immediately switches straight into Maya's live Ludo board in clean passive mode
        tv.page.locator('[data-ludo-board="true"]').wait_for(state="visible", timeout=8_000)
        tv.page.locator('[data-ludo-passive-hud="true"]').wait_for(state="visible", timeout=5_000)
        self.assertIn(code, tv.page.url)
        _, after_info = self.server.http_get_json(f"/api/rooms/{code}")
        self.assertEqual(after_info["tableScreenCount"], 1)
        _, standby_info = self.server.http_get_json(f"/api/rooms/{standby_code}")
        self.assertFalse(
            standby_info["exists"],
            "Empty standby TV room must be cleaned up after tv:claim",
        )
        assert_ludo_square_and_single_viewport(tv.page, is_phones_only=False, label="s10 Linked Passive TV Ludo")

        # Mid-game Ludo restart from Phone Dealer tab (2-tap confirmed) without touching TV
        sheet.locator('[data-sheet-tab="dealer"]').click()
        new_round_btn = sheet.locator('[data-dealer-action="new_round"]')
        new_round_btn.click()
        time.sleep(0.15)
        new_round_btn.click()
        time.sleep(0.35)
        assert_no_horizontal_overflow(tv.page, label="s10 Linked Passive TV Ludo after restart")

    def test_s11_saved_games_and_game_night_leaderboard_flow(self) -> None:
        """S11: Save table snapshot, switch games, resume snapshot, log current scores, check Leaderboard & DE mobile overflow."""
        tv = self.open_device("tv_hd", label="s11-tv")
        code = create_center_screen_room(tv.page)

        p1 = self.open_device("phone_portrait", label="s11-p1")
        join_room_via_url(p1.page, self.base_url, code, "Clara")

        # Open History modal from desktop Lobby bar & save a color-match game mid-session
        launch_game(tv.page, "color-match")
        time.sleep(0.35)
        tv.page.get_by_role("button", name=re.compile(r"options|optionen|opciones", re.I)).first.click()
        tv.page.locator('[data-open-history-btn="options"]').click()
        modal = tv.page.locator('[data-history-modal="true"]')
        modal.wait_for(state="visible", timeout=5_000)

        save_input = modal.locator('input[type="text"]').first
        save_input.fill("Dinner Break")
        modal.locator('[data-save-game-submit="true"]').click()
        modal.locator('[data-saved-game-item]').first.wait_for(state="visible", timeout=5_000)
        self.assertIn("Dinner Break", modal.inner_text())
        assert_no_horizontal_overflow(tv.page, label="s11 TV history modal saves")
        close_active_modal(tv.page, via_escape=True)

        # Switch to Ludo, verify Ludo is active, then resume Dinner Break snapshot
        return_to_lobby(tv.page)
        launch_game(tv.page, "ludo")
        tv.page.locator('[data-ludo-board="true"]').wait_for(state="visible", timeout=5_000)

        return_to_lobby(tv.page)
        tv.page.locator('[data-open-history-btn="lobby"]').click()
        modal = tv.page.locator('[data-history-modal="true"]')
        modal.wait_for(state="visible", timeout=5_000)
        modal.locator('[data-load-save-id]').first.click()
        modal.wait_for(state="hidden", timeout=5_000)

        # Confirm Color Match was restored (Ludo board is gone)
        expect(tv.page.locator('[data-ludo-board="true"]')).to_have_count(0, timeout=5_000)

        # Log current scores & verify Leaderboard tab displays the match
        tv.page.get_by_role("button", name=re.compile(r"options|optionen|opciones", re.I)).first.click()
        tv.page.locator('[data-open-history-btn="options"]').click()
        modal = tv.page.locator('[data-history-modal="true"]')
        modal.wait_for(state="visible", timeout=5_000)
        modal.locator('[data-history-tab="leaderboard"]').click()
        modal.locator('[data-log-history-btn="true"]').click()
        time.sleep(0.35)
        self.assertIn("Clara", modal.inner_text())
        close_active_modal(tv.page, via_escape=True)

        # Verify mobile phone (360x667) German History modal via TV & Dealer sheet has zero horizontal overflow
        p_small = self.open_device("phone_small", label="s11-p-small-de")
        join_room_via_url(p_small.page, self.base_url, code, "Jonas")
        switch_language(p_small.page, "de")
        time.sleep(0.25)
        p_small.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        sheet = p_small.page.locator('[data-phone-tv-dealer-sheet="true"]')
        sheet.wait_for(state="visible", timeout=5_000)
        sheet.locator('[data-open-history-btn="sheet"]').click()
        p_modal = p_small.page.locator('[data-history-modal="true"]')
        p_modal.wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(p_small.page, label="s11 phone 360px DE saves tab")
        p_modal.locator('[data-history-tab="leaderboard"]').click()
        time.sleep(0.2)
        assert_no_horizontal_overflow(p_small.page, label="s11 phone 360px DE leaderboard tab")
        close_active_modal(p_small.page, via_escape=True)

    def test_s12_yahtzee_kniffel_passive_tv_and_phone_scoring(self) -> None:
        """S12: Yahtzee/Kniffel on passive /tv + phone roll, hold die, score category, live TV update, DE 360px overflow."""
        tv = self.open_device("tv_fhd", path="/tv", label="s12-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)
        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()

        p1 = self.open_device("phone_portrait", label="s12-p1")
        p2 = self.open_device("phone_small", label="s12-p2-de")
        join_room_via_url(p1.page, self.base_url, code, "Oma")
        join_room_via_url(p2.page, self.base_url, code, "Leo")
        switch_language(p2.page, "de")
        time.sleep(0.3)

        launch_game(p1.page, "yahtzee")
        tv.page.locator('[data-yahtzee-board="true"]').wait_for(state="visible", timeout=8_000)
        self.assertEqual(
            tv.page.locator('[data-yahtzee-board="true"] button').count(),
            0,
            "Passive TV Yahtzee board must contain zero dead clickable buttons",
        )
        assert_no_horizontal_overflow(tv.page, label="s12 Passive TV Yahtzee")
        assert_no_horizontal_overflow(p1.page, label="s12 p1 EN Yahtzee")
        assert_no_horizontal_overflow(p2.page, label="s12 p2 DE 360px Yahtzee")

        # Determine active phone player via socket to avoid race on random/join ordering
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        ts = obs.wait_for_event("tabletop:state", predicate=lambda s: bool(s.get("yahtzee")))
        active_pid = ts["yahtzee"]["currentPlayerId"]
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        active_name = next(p["name"] for p in rm["players"] if p["id"] == active_pid)
        active_page = p1.page if active_name == "Oma" else p2.page

        # Roll 1, lock first die, roll 2, score Chance
        active_page.locator('[data-yahtzee-roll="true"]').click()
        time.sleep(0.3)
        first_die = active_page.locator('[data-yahtzee-die]').first
        first_die.click()
        time.sleep(0.2)
        self.assertEqual(first_die.get_attribute("aria-pressed"), "true")

        active_page.locator('[data-yahtzee-roll="true"]').click()
        time.sleep(0.3)
        active_page.locator('[data-yahtzee-cat="chance"]').click()
        time.sleep(0.4)

        # Turn should advance and scored value should appear on TV
        updated = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("yahtzee", {}).get("currentPlayerId") != active_pid,
            timeout=5.0,
        )
        scored_val = updated["yahtzee"]["sheets"][active_pid]["chance"]
        self.assertGreater(scored_val, 0)
        self.assertIn(str(scored_val), tv.page.locator('[data-yahtzee-board="true"]').inner_text())

    def test_s14_tile_rummy_rack_scroll_melds_undo_and_how_to_play_i18n(self) -> None:
        """S14: Tile Rummy 360px rack scroll (14 tiles unclipped), meld + undo, zero-trust TV, and HowToPlayModal EN/DE/ES/FR."""
        tv = self.open_device("tv_fhd", path="/tv", label="s14-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)
        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()

        p1 = self.open_device("phone_small", label="s14-p1-360")
        p2 = self.open_device("phone_portrait", label="s14-p2")
        join_room_via_url(p1.page, self.base_url, code, "Clara")
        join_room_via_url(p2.page, self.base_url, code, "Ben")
        time.sleep(0.3)

        # Test How-to-Play modal from Lobby `?` button in EN/DE/ES/FR + Escape close
        for locale in ("en", "de", "es", "fr"):
            switch_language(p1.page, locale)
            p1.page.locator('[data-rules-game="tile-rummy"]').click()
            dlg = p1.page.locator('[data-how-to-play-modal="true"]')
            dlg.wait_for(state="visible", timeout=5_000)
            self.assertEqual(dlg.get_attribute("role"), "dialog")
            self.assertEqual(dlg.get_attribute("aria-modal"), "true")
            self.assertEqual(dlg.get_attribute("data-how-to-play-game"), "tile-rummy")
            assert_no_horizontal_overflow(p1.page, label=f"s14 HowToPlay 360px {locale}")
            close_active_modal(p1.page, via_escape=True)
            dlg.wait_for(state="hidden", timeout=5_000)

        switch_language(p1.page, "en")
        launch_game(p1.page, "tile-rummy")
        tv.page.locator('[data-tile-rummy-board="true"]').wait_for(state="visible", timeout=8_000)

        # Zero-trust check: TV socket receives empty myRack & Passive TV renders 0 buttons
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        tv_ts = obs.wait_for_event("tabletop:state", predicate=lambda s: bool(s.get("tileRummy")))
        self.assertEqual(tv_ts["tileRummy"]["myRack"], [])
        self.assertEqual(tv.page.locator('[data-tile-rummy-board="true"] button').count(), 0)
        initial_bag_count = tv_ts["tileRummy"]["bagCount"]

        # Determine active phone player
        active_pid = tv_ts["tileRummy"]["turnPlayerId"]
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        active_name = next(p["name"] for p in rm["players"] if p["id"] == active_pid)
        active_page = p1.page if active_name == "Clara" else p2.page

        # Verify 14 tiles on 360px p1 rack with first & last tile accessible via scrolling
        rack = p1.page.locator('[data-tile-rack-scroll="true"]')
        rack.wait_for(state="visible", timeout=5_000)
        chips = rack.locator('[data-tile-chip]')
        expect(chips).to_have_count(14, timeout=5_000)
        p1.page.locator('[data-tile-layout-toggle="true"]').click()  # switch to single strip
        time.sleep(0.15)
        rack.evaluate("(el) => { el.scrollLeft = 0; }")
        first_box = chips.first.bounding_box()
        rack_box = rack.bounding_box()
        self.assertIsNotNone(first_box)
        self.assertIsNotNone(rack_box)
        self.assertGreaterEqual(first_box["x"], rack_box["x"] - 2)
        rack.evaluate("(el) => { el.scrollLeft = el.scrollWidth; }")
        last_box = chips.last.bounding_box()
        self.assertIsNotNone(last_box)
        self.assertLessEqual(last_box["x"] + last_box["width"], rack_box["x"] + rack_box["width"] + 2)
        p1.page.locator('[data-tile-sort="number"]').click()
        p1.page.locator('[data-tile-sort="color"]').click()
        time.sleep(0.25)

        # Verify 360px bottom thumb bar touch targets >= 48px and no clipping in EN & DE
        for locale in ("en", "de"):
            switch_language(p1.page, locale)
            time.sleep(0.15)
            bar_buttons = p1.page.locator('[data-tile-thumb-bar="true"] button:visible')
            self.assertEqual(bar_buttons.count(), 3)
            for idx in range(bar_buttons.count()):
                box = bar_buttons.nth(idx).bounding_box()
                self.assertIsNotNone(box)
                self.assertGreaterEqual(box["width"], 47.5, f"{locale} button {idx} width < 48px: {box}")
                self.assertGreaterEqual(box["height"], 47.5, f"{locale} button {idx} height < 48px: {box}")
                self.assertLessEqual(box["x"] + box["width"], 360.5, f"{locale} button {idx} clips 360px: {box}")
            assert_no_horizontal_overflow(p1.page, label=f"s14 Tile Rummy 360px {locale}")
        switch_language(p1.page, "en")

        # Draw tile adds 1 tile (14 -> 15) WITHOUT changing turnPlayerId
        act_chips = active_page.locator('[data-tile-rack-scroll="true"] [data-tile-chip]')
        expect(act_chips).to_have_count(14, timeout=5_000)
        active_page.locator('[data-tile-draw="true"]').click()
        expect(act_chips).to_have_count(15, timeout=5_000)
        ts_after_draw = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("tileRummy") or {}).get("bagCount") == initial_bag_count - 1,
            timeout=5.0,
        )
        self.assertEqual(ts_after_draw["tileRummy"]["turnPlayerId"], active_pid)

        # Play 3 tiles as a meld -> select 2 more -> tap visual meld carousel directly (5 tiles on TV!)
        tile_ids = [act_chips.nth(i).get_attribute("data-tile-chip") for i in range(3)]
        for tid in tile_ids:
            active_page.locator(f'[data-tile-rack-scroll="true"] [data-tile-chip="{tid}"]').click()
        expect(
            active_page.locator('[data-tile-rack-scroll="true"] [data-tile-chip][aria-pressed="true"]'),
        ).to_have_count(3, timeout=5_000)
        active_page.locator('[data-tile-play-meld="true"]').click()
        tv.page.locator('[data-tile-meld]').first.wait_for(state="visible", timeout=5_000)
        expect(act_chips).to_have_count(12, timeout=5_000)

        add_ids = [act_chips.nth(i).get_attribute("data-tile-chip") for i in range(2)]
        for tid in add_ids:
            active_page.locator(f'[data-tile-rack-scroll="true"] [data-tile-chip="{tid}"]').click()
        expect(
            active_page.locator('[data-tile-rack-scroll="true"] [data-tile-chip][aria-pressed="true"]'),
        ).to_have_count(2, timeout=5_000)
        carousel_target = active_page.locator('[data-tile-melds-carousel="true"] [data-tile-add-to-meld]').first
        carousel_target.wait_for(state="visible", timeout=5_000)
        carousel_target.click()
        expect(act_chips).to_have_count(10, timeout=5_000)
        expect(tv.page.locator('[data-tile-meld]').first.locator('[data-tile-chip]')).to_have_count(
            5,
            timeout=5_000,
        )

        # Undo restores 14 tiles, 0 melds, and original bagCount
        active_page.locator('[data-tile-undo="true"]').click()
        expect(tv.page.locator('[data-tile-meld]')).to_have_count(0, timeout=5_000)
        expect(act_chips).to_have_count(14, timeout=5_000)
        self.assertEqual(
            tv.page.locator('[data-tile-bag-count="true"]').inner_text().strip(),
            str(initial_bag_count),
        )

        # Discard 1 tile -> visible on TV & phone discard pile -> tap discard pile to take it back
        discard_id = act_chips.first.get_attribute("data-tile-chip")
        active_page.locator(f'[data-tile-rack-scroll="true"] [data-tile-chip="{discard_id}"]').click()
        active_page.locator('[data-tile-discard="true"]').click()
        expect(act_chips).to_have_count(13, timeout=5_000)
        expect(tv.page.locator('[data-tile-board-discard="true"] [data-tile-chip]')).to_have_count(
            1,
            timeout=5_000,
        )
        active_page.locator('[data-tile-discard-pile="true"]').click()
        expect(act_chips).to_have_count(14, timeout=5_000)
        expect(tv.page.locator('[data-tile-board-discard="true"] [data-tile-chip]')).to_have_count(
            0,
            timeout=5_000,
        )

        # Explicit End Turn advances turnPlayerId to the other player
        active_page.locator('[data-tile-end-turn="true"]').click()
        ts_after_end = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("tileRummy") or {}).get("turnPlayerId") != active_pid,
            timeout=5.0,
        )
        self.assertNotEqual(ts_after_end["tileRummy"]["turnPlayerId"], active_pid)
        assert_no_horizontal_overflow(p1.page, label="s14 Tile Rummy 360px phone")
        assert_no_horizontal_overflow(tv.page, label="s14 Tile Rummy passive TV")

    def test_s15_canasta_free_table_teams_take_discard_and_free_rules(self) -> None:
        """S15: Canasta on passive /tv + 2 phones (360px DE 5-button bar), Take Discard, hint pill, Team Totals, and free-table Yahtzee."""
        tv = self.open_device("tv_fhd", path="/tv", label="s15-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)
        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()

        p1 = self.open_device("phone_portrait", label="s15-p1-en")
        p2 = self.open_device("phone_small", label="s15-p2-360-de")
        join_room_via_url(p1.page, self.base_url, code, "Oma")
        join_room_via_url(p2.page, self.base_url, code, "Leo")
        switch_language(p2.page, "de")
        time.sleep(0.3)

        launch_game(p1.page, "canasta")
        tv.page.locator('[data-tv-passive-badge="true"]').wait_for(state="visible", timeout=8_000)
        time.sleep(0.4)

        # Zero horizontal overflow on TV, EN phone, and 360px DE phone (5-button HandActionBar)
        assert_no_horizontal_overflow(tv.page, label="s15 Passive TV Canasta")
        assert_no_horizontal_overflow(p1.page, label="s15 p1 EN Canasta")
        assert_no_horizontal_overflow(p2.page, label="s15 p2 360px DE Canasta")

        # Verify every visible button in 360px DE HandActionBar has >= 48px targets and stays within 360px viewport
        bar_buttons = p2.page.locator('[data-hand-thumb-bar="true"] button:visible')
        self.assertGreaterEqual(bar_buttons.count(), 4)
        for idx in range(bar_buttons.count()):
            box = bar_buttons.nth(idx).bounding_box()
            self.assertIsNotNone(box)
            self.assertGreaterEqual(box["width"], 47.5, f"Button {idx} width < 48px: {box}")
            self.assertGreaterEqual(box["height"], 47.5, f"Button {idx} height < 48px: {box}")
            self.assertLessEqual(box["x"] + box["width"], 360.5, f"Button {idx} clips 360px viewport: {box}")

        # Verify 2-player Canasta deals 15 cards each
        expect(p1.page.locator('[data-hand-card-id]')).to_have_count(15, timeout=5_000)
        expect(p2.page.locator('[data-hand-card-id]')).to_have_count(15, timeout=5_000)

        # 1-tap Take Discard Pile on p1 -> hand becomes 16 cards
        p1.page.locator('[data-hand-take-discard="true"]').click()
        expect(p1.page.locator('[data-hand-card-id]')).to_have_count(16, timeout=5_000)

        # Select 3 cards on p1 (tap exposed left index strip of each fanned card) -> NO auto hint pill -> Send Up
        p1_cards = p1.page.locator('[data-hand-card-id]')
        p1_cards.first.evaluate("el => { const sc = el.closest('.overflow-x-auto'); if (sc) sc.scrollLeft = 0; }")
        for idx in range(3):
            p1_cards.nth(idx).click(position={"x": 14, "y": 36})
            time.sleep(0.1)
        expect(p1.page.locator('[data-canasta-selection-hint="true"]')).to_have_count(0, timeout=2_000)
        p1.page.get_by_role("button", name=re.compile(r"send up", re.I)).first.click()
        expect(p1.page.locator('[data-hand-card-id]')).to_have_count(13, timeout=5_000)
        expect(tv.page.locator('[data-tv-passive-badge="true"]')).to_have_count(1, timeout=5_000)

        # Resolve player IDs via socket so Scoreboard team assignment targets exact rows
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        oma_pid = next(p["id"] for p in rm["players"] if p["name"] == "Oma")
        leo_pid = next(p["id"] for p in rm["players"] if p["name"] == "Leo")

        # Open Scoreboard on p1 -> Oma -> Team A, Leo -> Team B -> Oma +100 -> Team Totals summary
        dlg = open_scoreboard(p1.page)
        dlg.locator(f'[data-team-cycle-player="{oma_pid}"]').click()
        time.sleep(0.15)
        leo_cycle = dlg.locator(f'[data-team-cycle-player="{leo_pid}"]')
        leo_cycle.click()
        time.sleep(0.15)
        leo_cycle.click()
        time.sleep(0.2)
        dlg.get_by_role("button", name=re.compile(r"\+100$")).first.click()
        time.sleep(0.35)

        team_totals = dlg.locator('[data-scoreboard-team-totals="true"]')
        team_totals.wait_for(state="visible", timeout=5_000)
        self.assertIn("100", team_totals.locator('[data-team-total-row="A"]').inner_text())
        self.assertIn("0", team_totals.locator('[data-team-total-row="B"]').inner_text())
        close_active_modal(p1.page, via_escape=True)

        # Passive TV displays Team A and Team B badges beside seats
        tv.page.locator('[data-player-team-badge="A"]').wait_for(state="visible", timeout=5_000)
        tv.page.locator('[data-player-team-badge="B"]').wait_for(state="visible", timeout=5_000)

        # Remote read-only TV scoreboard overlay shows Team Totals with zero buttons
        p1.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        sheet = p1.page.locator('[data-phone-tv-dealer-sheet="true"]')
        sheet.wait_for(state="visible", timeout=5_000)
        sheet.locator('[data-sheet-tab="tv"]').click()
        sheet.locator('[data-tv-remote-scoreboard="true"]').click()
        tv_overlay = tv.page.locator('[data-tv-overlay="scoreboard"]')
        tv_overlay.wait_for(state="visible", timeout=5_000)
        self.assertEqual(tv_overlay.locator("button").count(), 0)
        self.assertTrue(tv_overlay.locator('[data-scoreboard-team-totals="true"]').is_visible())
        sheet.locator('[data-tv-remote-scoreboard="true"]').click()
        tv_overlay.wait_for(state="hidden", timeout=5_000)
        close_active_modal(p1.page, via_escape=True)

        # Switch to Yahtzee -> verify unguided '—' boxes (no live +N previews) & free rolls
        return_to_lobby(p1.page)
        launch_game(p1.page, "yahtzee")
        tv.page.locator('[data-yahtzee-board="true"]').wait_for(state="visible", timeout=8_000)
        ts_y = obs.wait_for_event("tabletop:state", predicate=lambda s: bool(s.get("yahtzee")))
        active_y_pid = ts_y["yahtzee"]["currentPlayerId"]
        off_page = p2.page if active_y_pid == oma_pid else p1.page

        off_roll = off_page.locator('[data-yahtzee-roll="true"]')
        self.assertFalse(off_roll.is_disabled())
        for _ in range(4):
            off_roll.click()
            time.sleep(0.2)
        self.assertIn("—", off_page.locator('[data-yahtzee-cat="chance"]').inner_text())
        self.assertNotIn("+", off_page.locator('[data-yahtzee-cat="chance"]').inner_text())
        first_die = off_page.locator('[data-yahtzee-die]').first
        first_die.click()
        expect(first_die).to_have_attribute("aria-pressed", "true", timeout=5_000)
        ts_after = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("yahtzee") or {}).get("rollsUsed", 0) >= 4,
            timeout=5.0,
        )
        self.assertGreaterEqual(ts_after["yahtzee"]["rollsUsed"], 4)

        # Switch to Ludo -> roll -> verify ZERO pulsing target wells or glowing pawn-ready hints
        return_to_lobby(p1.page)
        launch_game(p1.page, "ludo")
        tv.page.locator('[data-ludo-board="true"]').wait_for(state="visible", timeout=8_000)
        p1.page.get_by_role("button", name=re.compile(r"roll die", re.I)).first.click()
        time.sleep(0.3)
        expect(tv.page.locator('[data-ludo-board="true"] .animate-pulse')).to_have_count(0, timeout=3_000)
        expect(tv.page.locator('[data-ludo-board="true"] .pawn-ready')).to_have_count(0, timeout=3_000)

    def test_s16_skyjo_setup_zero_trust_play_and_passive_tv(self) -> None:
        """S16: Skyjo How-to-Play EN/DE/ES/FR, passive TV 0 buttons, zero-trust draw/grid, setup flips, draw/swap/discard, and 360px DE targets."""
        tv = self.open_device("tv_fhd", path="/tv", label="s16-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)
        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()

        p1 = self.open_device("phone_small", label="s16-p1-360-de")
        p2 = self.open_device("phone_portrait", label="s16-p2-en")
        join_room_via_url(p1.page, self.base_url, code, "Oma")
        join_room_via_url(p2.page, self.base_url, code, "Leo")
        time.sleep(0.3)

        # Verify How-to-Play modal for Skyjo across all 4 locales at 360px
        for locale in ("en", "de", "es", "fr"):
            switch_language(p1.page, locale)
            p1.page.locator('[data-rules-game="skyjo"]').click()
            dlg = p1.page.locator('[data-how-to-play-modal="true"]')
            dlg.wait_for(state="visible", timeout=5_000)
            self.assertEqual(dlg.get_attribute("data-how-to-play-game"), "skyjo")
            assert_no_horizontal_overflow(p1.page, label=f"s16 Skyjo HowToPlay 360px {locale}")
            close_active_modal(p1.page, via_escape=True)
            dlg.wait_for(state="hidden", timeout=5_000)

        switch_language(p1.page, "de")
        launch_game(p1.page, "skyjo")
        tv.page.locator('[data-skyjo-board="true"]').wait_for(state="visible", timeout=8_000)
        p1.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)
        p2.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)

        # Passive TV invariant: ZERO buttons inside SkyjoBoardSurface
        self.assertEqual(tv.page.locator('[data-skyjo-board="true"] button').count(), 0)

        # Zero-trust check via raw Socket.IO: all face-down slots have value None
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        tv_ts = obs.wait_for_event("tabletop:state", predicate=lambda s: bool(s.get("skyjo")))
        for pid, grid in tv_ts["skyjo"]["grids"].items():
            self.assertEqual(len(grid), 12, f"Expected 12 slots for {pid}")
            for slot in grid:
                self.assertIsNone(slot["value"])

        # Phones default to Split view even when paired with passive TV; Skyjo de-duplicates own grid
        self.assertEqual(
            p1.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
            "Expected phone_small p1 to default to Split mode with passive TV",
        )
        self.assertEqual(
            p1.page.locator('[data-skyjo-board="true"]').get_attribute("data-skyjo-split-opponents"),
            "true",
            "Expected Skyjo Split board pane to show opponents only (no duplicate own grid)",
        )
        self.assertEqual(
            p1.page.locator('[data-skyjo-board="true"] [data-skyjo-player-panel]').count(),
            1,
            "Expected only the 1 opponent panel in 2-player Skyjo Split board pane",
        )

        # Verify 360px DE grid buttons >= 48px, inside 667px viewport, and zero horizontal overflow
        assert_no_horizontal_overflow(p1.page, label="s16 Skyjo 360px DE setup")
        assert_no_horizontal_overflow(tv.page, label="s16 Skyjo passive TV")
        p1_slots = p1.page.locator('[data-skyjo-my-grid="true"] button[data-skyjo-slot]')
        self.assertEqual(p1_slots.count(), 12)
        for idx in range(12):
            box = p1_slots.nth(idx).bounding_box()
            self.assertIsNotNone(box)
            self.assertGreaterEqual(box["width"], 47.5, f"Slot {idx} width < 48px: {box}")
            self.assertGreaterEqual(box["height"], 47.5, f"Slot {idx} height < 48px: {box}")
            self.assertGreaterEqual(box["y"], -0.5, f"Slot {idx} clipped above viewport: {box}")
            self.assertLessEqual(
                box["y"] + box["height"],
                668.0,
                f"Slot {idx} overflows 667px viewport height: {box}",
            )

        # Both players flip 2 cards to finish setup -> transitions to 'playing'
        p1_slots.nth(0).click()
        p1_slots.nth(1).click()
        p2_slots = p2.page.locator('[data-skyjo-my-grid="true"] button[data-skyjo-slot]')
        p2_slots.nth(0).click()
        p2_slots.nth(1).click()

        playing_ts = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("skyjo") or {}).get("phase") == "playing",
            timeout=5.0,
        )
        active_pid = playing_ts["skyjo"]["turnPlayerId"]
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        active_name = next(p["name"] for p in rm["players"] if p["id"] == active_pid)
        active_page = p1.page if active_name == "Oma" else p2.page

        # Active player draws from pile -> TV sees heldCard.value === None (Strict Zero-Trust!)
        active_page.locator('[data-skyjo-draw="true"]').click()
        active_page.locator('[data-skyjo-card="held"]').wait_for(state="visible", timeout=5_000)
        held_tv = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: bool((s.get("skyjo") or {}).get("heldCard")),
            timeout=5.0,
        )
        self.assertIsNone(held_tv["skyjo"]["heldCard"]["value"])
        self.assertEqual(held_tv["skyjo"]["heldCard"]["source"], "draw")

        # Swap drawn card into slot 2 -> turn advances cleanly to the other player
        active_page.locator('[data-skyjo-my-grid="true"] [data-skyjo-slot="2"]').click()
        after_swap = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("skyjo") or {}).get("turnPlayerId") != active_pid,
            timeout=5.0,
        )
        self.assertNotEqual(after_swap["skyjo"]["turnPlayerId"], active_pid)
        self.assertEqual(tv.page.locator('[data-skyjo-board="true"] button').count(), 0)
        assert_no_horizontal_overflow(p1.page, label="s16 Skyjo 360px DE playing")
        assert_no_horizontal_overflow(tv.page, label="s16 Skyjo passive TV playing")

    def test_s17_skyjo_phones_only_sync_and_tablet_fit(self) -> None:
        """S17: Phones-only Skyjo sync for Player 1 and full 4x3 grid fit on tablet portrait/landscape in Split and Hand views."""
        def assert_grid_fits(page, max_h: float, label: str) -> None:
            grid = page.locator('[data-skyjo-my-grid="true"]')
            grid.wait_for(state="visible", timeout=8_000)
            slots = page.locator('[data-skyjo-my-grid="true"] button[data-skyjo-slot]')
            self.assertEqual(slots.count(), 12, f"{label}: expected 12 slots")
            assert_no_horizontal_overflow(page, label=label)
            for idx in range(12):
                box = slots.nth(idx).bounding_box()
                self.assertIsNotNone(box, f"{label}: slot {idx} missing box")
                self.assertGreaterEqual(
                    box["width"], 47.5, f"{label}: slot {idx} width < 48px: {box}"
                )
                self.assertGreaterEqual(
                    box["height"], 47.5, f"{label}: slot {idx} height < 48px: {box}"
                )
                self.assertGreaterEqual(
                    box["y"], -0.5, f"{label}: slot {idx} clipped above viewport: {box}"
                )
                self.assertLessEqual(
                    box["y"] + box["height"],
                    max_h + 1.0,
                    f"{label}: slot {idx} overflows viewport height {max_h}: {box}",
                )

        p1 = self.open_device("phone_portrait", label="s17-p1-phone-de")
        code = create_phones_only_room(p1.page, name="Spieler1")
        switch_language(p1.page, "de")

        p2 = self.open_device("tablet_portrait", label="s17-p2-tablet-portrait-de")
        join_room_via_url(p2.page, self.base_url, code, "Spieler2")
        switch_language(p2.page, "de")
        time.sleep(0.3)

        launch_game(p2.page, "skyjo")

        # Player 1 on phone sees Skyjo grid (never generic card empty-hand swipe prompt)
        for mode in ("split", "hand"):
            p1.page.locator(f'[data-view-mode="{mode}"]').click()
            p1.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)
            body_text = p1.page.locator("body").inner_text()
            self.assertNotIn("leuchtenden Kante", body_text, f"P1 saw card swipe hint in {mode}")
            assert_grid_fits(p1.page, 844, f"s17 P1 phone_portrait {mode}")

        # Player 2 on tablet portrait (768x1024) fits all 12 slots in both Split and Hand views
        for mode in ("split", "hand"):
            p2.page.locator(f'[data-view-mode="{mode}"]').click()
            time.sleep(0.15)
            assert_grid_fits(p2.page, 1024, f"s17 P2 tablet_portrait {mode}")

        # Player 3 joins mid-game on tablet landscape (1024x768) -> gets 12-slot grid & side-by-side Split
        p3 = self.open_device("tablet_landscape", label="s17-p3-tablet-landscape-de")
        join_room_via_url(p3.page, self.base_url, code, "Spieler3")
        p3.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)
        assert_grid_fits(p3.page, 768, "s17 P3 tablet_landscape split")
        board_box = p3.page.locator('[data-skyjo-board="true"]').bounding_box()
        phone_box = p3.page.locator('[data-skyjo-phone="true"]').bounding_box()
        self.assertIsNotNone(board_box)
        self.assertIsNotNone(phone_box)
        self.assertLessEqual(
            board_box["x"] + board_box["width"],
            phone_box["x"] + 2.0,
            f"Expected side-by-side split on tablet_landscape: board={board_box} phone={phone_box}",
        )

        p3.page.locator('[data-view-mode="hand"]').click()
        time.sleep(0.15)
        assert_grid_fits(p3.page, 768, "s17 P3 tablet_landscape hand")

    def test_s18_smart_split_default_phone_and_tablet_layouts(self) -> None:
        """S18: Universal Split default with TV connected, Skyjo de-duplication, and smart tablet_landscape orientation."""
        def assert_skyjo_split_fit(page, max_h: float, label: str, expected_opponents: int) -> None:
            shell = page.locator('[data-mobile-view-mode]')
            shell.wait_for(state="visible", timeout=8_000)
            self.assertEqual(
                shell.get_attribute("data-mobile-view-mode"),
                "split",
                f"{label}: expected default view mode 'split' even with TV connected",
            )
            board = page.locator('[data-skyjo-board="true"]')
            board.wait_for(state="visible", timeout=8_000)
            self.assertEqual(
                board.get_attribute("data-skyjo-split-opponents"),
                "true",
                f"{label}: expected opponents-only de-duplicated Skyjo Split board",
            )
            self.assertEqual(
                board.locator('[data-skyjo-player-panel]').count(),
                expected_opponents,
                f"{label}: expected {expected_opponents} opponent panels (no duplicate own grid)",
            )
            scroll_check = page.evaluate(
                """() => {
                    const b = document.querySelector('[data-skyjo-board="true"]');
                    if (!b) return null;
                    const br = b.getBoundingClientRect();
                    const panels = [...b.querySelectorAll('[data-skyjo-player-panel]')].map((el) => {
                        const r = el.getBoundingClientRect();
                        return { x: r.x, y: r.y, bottom: r.bottom, right: r.right };
                    });
                    return {
                        scrollH: b.scrollHeight,
                        clientH: b.clientHeight,
                        boardBottom: br.bottom,
                        boardRight: br.right,
                        panels,
                    };
                }"""
            )
            self.assertIsNotNone(scroll_check, f"{label}: missing board metrics")
            self.assertLessEqual(
                scroll_check["scrollH"],
                scroll_check["clientH"] + 1.5,
                f"{label}: Skyjo Split board scrolls vertically: {scroll_check}",
            )
            for idx, pbox in enumerate(scroll_check["panels"]):
                self.assertLessEqual(
                    pbox["bottom"],
                    scroll_check["boardBottom"] + 1.5,
                    f"{label}: opponent panel {idx} clipped vertically: {pbox} vs {scroll_check['boardBottom']}",
                )
            slots = page.locator('[data-skyjo-my-grid="true"] button[data-skyjo-slot]')
            self.assertEqual(slots.count(), 12, f"{label}: expected 12 personal slots")
            assert_no_horizontal_overflow(page, label=label)
            for idx in range(12):
                box = slots.nth(idx).bounding_box()
                self.assertIsNotNone(box, f"{label}: slot {idx} missing box")
                self.assertGreaterEqual(
                    box["width"], 47.5, f"{label}: slot {idx} width < 48px: {box}"
                )
                self.assertGreaterEqual(
                    box["height"], 47.5, f"{label}: slot {idx} height < 48px: {box}"
                )
                self.assertGreaterEqual(
                    box["y"], -0.5, f"{label}: slot {idx} clipped above viewport: {box}"
                )
                self.assertLessEqual(
                    box["y"] + box["height"],
                    max_h + 1.0,
                    f"{label}: slot {idx} overflows viewport height {max_h}: {box}",
                )

        tv = self.open_device("tv_fhd", label="s18-tv")
        code = create_center_screen_room(tv.page)

        p1 = self.open_device("phone_small", label="s18-p1-phone-small")
        p2 = self.open_device("phone_portrait", label="s18-p2-phone-portrait")
        p3 = self.open_device("tablet_portrait", label="s18-p3-tablet-portrait")
        p4 = self.open_device("tablet_landscape", label="s18-p4-tablet-landscape")
        join_room_via_url(p1.page, self.base_url, code, "Mia")
        join_room_via_url(p2.page, self.base_url, code, "Noa")
        join_room_via_url(p3.page, self.base_url, code, "Ben")
        join_room_via_url(p4.page, self.base_url, code, "Lea")
        time.sleep(0.35)

        # 1) Skyjo: all 4 devices default to Split, de-duplicate own grid, fit 12 cards in single viewport
        launch_game(tv.page, "skyjo")
        assert_skyjo_split_fit(p1.page, 667, "s18 Skyjo phone_small", expected_opponents=3)
        assert_skyjo_split_fit(p2.page, 844, "s18 Skyjo phone_portrait", expected_opponents=3)
        assert_skyjo_split_fit(p3.page, 1024, "s18 Skyjo tablet_portrait", expected_opponents=3)
        assert_skyjo_split_fit(p4.page, 768, "s18 Skyjo tablet_landscape", expected_opponents=3)

        self.assertEqual(
            p3.page.locator('[data-split-orientation]').get_attribute("data-split-orientation"),
            "stacked",
            "Expected stacked Split orientation on tablet_portrait",
        )
        self.assertEqual(
            p4.page.locator('[data-split-orientation]').get_attribute("data-split-orientation"),
            "side-by-side",
            "Expected side-by-side Split orientation on tablet_landscape for Skyjo",
        )
        skyjo_board_box = p4.page.locator('[data-skyjo-board="true"]').bounding_box()
        skyjo_phone_box = p4.page.locator('[data-skyjo-phone="true"]').bounding_box()
        self.assertIsNotNone(skyjo_board_box)
        self.assertIsNotNone(skyjo_phone_box)
        self.assertLessEqual(
            skyjo_board_box["x"] + skyjo_board_box["width"],
            skyjo_phone_box["x"] + 2.0,
            f"Expected Skyjo board left of controller on tablet_landscape: {skyjo_board_box} vs {skyjo_phone_box}",
        )

        # 2) Ludo: tablet_landscape renders side-by-side Split
        return_to_lobby(tv.page)
        launch_game(tv.page, "ludo")
        p4.page.locator('[data-ludo-board="true"]').wait_for(state="visible", timeout=8_000)
        self.assertEqual(
            p4.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
        )
        self.assertEqual(
            p4.page.locator('[data-split-orientation]').get_attribute("data-split-orientation"),
            "side-by-side",
            "Expected side-by-side Split orientation on tablet_landscape for Ludo",
        )
        assert_no_horizontal_overflow(p4.page, label="s18 Ludo tablet_landscape split")
        ludo_board_box = p4.page.locator('[data-ludo-board="true"]').bounding_box()
        ludo_ctrl_box = p4.page.locator('[data-ludo-controller="docked"]').bounding_box()
        self.assertIsNotNone(ludo_board_box)
        self.assertIsNotNone(ludo_ctrl_box)
        self.assertLessEqual(
            ludo_board_box["x"] + ludo_board_box["width"],
            ludo_ctrl_box["x"] + 4.0,
            f"Expected Ludo board left of controller on tablet_landscape: {ludo_board_box} vs {ludo_ctrl_box}",
        )

        # 3) Card game (Canasta): tablet_landscape keeps wide stacked top/bottom Split
        return_to_lobby(tv.page)
        launch_game(tv.page, "canasta")
        p4.page.locator('[data-community-felt="true"]').wait_for(state="visible", timeout=8_000)
        self.assertEqual(
            p4.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
        )
        self.assertEqual(
            p4.page.locator('[data-split-orientation]').get_attribute("data-split-orientation"),
            "stacked",
            "Expected stacked top/bottom Split orientation on tablet_landscape for card games",
        )
        assert_no_horizontal_overflow(p4.page, label="s18 Canasta tablet_landscape split")
        felt_box = p4.page.locator('[data-community-felt="true"]').bounding_box()
        scroller_box = p4.page.locator('[data-hand-scroller]').first.bounding_box()
        self.assertIsNotNone(felt_box)
        self.assertIsNotNone(scroller_box)
        self.assertLessEqual(
            felt_box["y"] + felt_box["height"],
            scroller_box["y"] + 8.0,
            f"Expected Canasta felt above hand on tablet_landscape: {felt_box} vs {scroller_box}",
        )

    def test_s17_ticket_to_ride_cards_scoring_reshuffle_and_passive_tv(self) -> None:
        """S17: Zug um Zug How-to-Play EN/DE/ES/FR, passive TV 0 buttons, zero-trust deck, color switch, draws, discard, 1-7 route scoring, and reshuffle."""
        tv = self.open_device("tv_fhd", path="/tv", label="s17-tv")
        tv.page.locator('[data-tv-passive-lobby="true"]').wait_for(state="visible", timeout=10_000)
        code = tv.page.locator('[data-tv-room-code="true"]').inner_text().strip()

        p1 = self.open_device("phone_small", label="s17-p1-360-de")
        p2 = self.open_device("phone_portrait", label="s17-p2-en")
        join_room_via_url(p1.page, self.base_url, code, "Oma")
        join_room_via_url(p2.page, self.base_url, code, "Leo")
        time.sleep(0.3)

        # Verify How-to-Play modal for Ticket to Ride across all 4 locales at 360px
        for locale in ("en", "de", "es", "fr"):
            switch_language(p1.page, locale)
            p1.page.locator('[data-rules-game="ticket-to-ride"]').click()
            dlg = p1.page.locator('[data-how-to-play-modal="true"]')
            dlg.wait_for(state="visible", timeout=5_000)
            self.assertEqual(dlg.get_attribute("data-how-to-play-game"), "ticket-to-ride")
            assert_no_horizontal_overflow(p1.page, label=f"s17 TTR HowToPlay 360px {locale}")
            close_active_modal(p1.page, via_escape=True)
            dlg.wait_for(state="hidden", timeout=5_000)

        switch_language(p1.page, "de")
        launch_game(p1.page, "ticket-to-ride")
        tv.page.locator('[data-ttr-board="true"]').wait_for(state="visible", timeout=8_000)
        p1.page.locator('[data-ttr-phone="true"]').wait_for(state="visible", timeout=8_000)
        p2.page.locator('[data-ttr-phone="true"]').wait_for(state="visible", timeout=8_000)

        # Passive TV invariant: ZERO buttons inside TicketToRideBoardSurface
        self.assertEqual(tv.page.locator('[data-ttr-board="true"] button').count(), 0)
        tv.page.locator('[data-ttr-perimeter-track="full"]').wait_for(state="visible", timeout=5_000)
        self.assertEqual(tv.page.locator('[data-ttr-market-slot]').count(), 5)
        self.assertEqual(tv.page.locator('[data-ttr-draw-count="true"]').inner_text().strip(), "97")

        # Zero-trust check via raw Socket.IO
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])
        tv_ts = obs.wait_for_event("tabletop:state", predicate=lambda s: bool(s.get("ticketToRide")))
        self.assertEqual(tv_ts["ticketToRide"]["myHand"], [])
        self.assertNotIn("drawPile", tv_ts["ticketToRide"])

        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        p1_pid = next(p["id"] for p in rm["players"] if p["name"] == "Oma")

        assert_no_horizontal_overflow(p1.page, label="s17 TTR 360px DE initial")
        assert_no_horizontal_overflow(tv.page, label="s17 TTR passive TV initial")

        # Switch p1 player color to black
        p1.page.locator('[data-ttr-color-picker-toggle="true"]').click()
        p1.page.locator('[data-ttr-pick-color="black"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("playerColors") or {}).get(p1_pid)
            == "black",
            timeout=5.0,
        )

        # Draw 1 card from open market (slot 0) and 1 card from draw pile (via Split board pane)
        p1.page.locator('[data-ttr-market-slot="0"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("drawCount") == 96),
            timeout=5.0,
        )
        p1.page.locator('[data-ttr-board-draw="true"]').click()
        after_draw = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("drawCount") == 95),
            timeout=5.0,
        )
        self.assertEqual(after_draw["ticketToRide"]["handCounts"][p1_pid], 6)
        self.assertEqual(after_draw["ticketToRide"]["drawnThisTurn"], 2)
        p1.page.wait_for_function(
            "() => document.querySelectorAll('[data-ttr-hand-card]').length === 6",
            timeout=5000,
        )
        self.assertEqual(p1.page.locator('[data-ttr-hand-card]').count(), 6)
        self.assertEqual(tv.page.locator('[data-ttr-market-slot]').count(), 5)

        # Select 2 hand cards and discard them onto discard pile
        hand_cards = p1.page.locator('[data-ttr-hand-card]')
        hand_cards.nth(0).click()
        hand_cards.nth(1).click()
        p1.page.locator('[data-ttr-discard-selected="true"]').click()
        after_discard = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("discardCount") == 2),
            timeout=5.0,
        )
        self.assertEqual(after_discard["ticketToRide"]["handCounts"][p1_pid], 4)

        # Open route scorer and score a 4-train route (+7 pts)
        p1.page.locator('[data-ttr-toggle-scorer="true"]').click()
        p1.page.locator('[data-ttr-scorer-panel="true"]').wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(p1.page, label="s17 TTR 360px DE scorer open")
        p1.page.locator('[data-ttr-score-route="4"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("scores") or {}).get(p1_pid) == 7,
            timeout=5.0,
        )
        p1.page.wait_for_function(
            "() => (document.querySelector('[data-ttr-my-score=\"true\"]')?.textContent || '').includes('7')",
            timeout=5000,
        )
        self.assertIn("7", p1.page.locator('[data-ttr-my-score="true"]').inner_text())
        tv.page.wait_for_function(
            "(pid) => (document.querySelector(`[data-ttr-score=\"${pid}\"]`)?.textContent || '').includes('7')",
            arg=p1_pid,
            timeout=5000,
        )
        self.assertIn("7", tv.page.locator(f'[data-ttr-score="{p1_pid}"]').inner_text())
        tv.page.locator(f'[data-ttr-track-cell="7"] [data-ttr-track-marker="{p1_pid}"]').wait_for(
            state="visible", timeout=5_000
        )

        # Anytime discard-to-draw reshuffle via Split board button
        p1.page.locator('[data-ttr-shuffle-discard="true"]').click()
        after_shuffle = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("discardCount") == 0),
            timeout=5.0,
        )
        self.assertEqual(after_shuffle["ticketToRide"]["drawCount"], 97)

        # Discard 1 card again and reshuffle via DealerControlsTab
        p1.page.locator('[data-ttr-hand-card]').nth(0).click()
        p1.page.locator('[data-ttr-discard-selected="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("discardCount") == 1),
            timeout=5.0,
        )
        p1.page.locator('[data-phone-tv-dealer-btn="true"]').click()
        p1.page.locator('[data-dealer-action="ttr_shuffle_discard"]').wait_for(
            state="visible", timeout=5_000
        )
        p1.page.locator('[data-dealer-action="ttr_shuffle_discard"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: ((s.get("ticketToRide") or {}).get("discardCount") == 0),
            timeout=5.0,
        )

        self.assertEqual(tv.page.locator('[data-ttr-board="true"] button').count(), 0)
        assert_no_horizontal_overflow(p1.page, label="s17 TTR 360px DE final")
        assert_no_horizontal_overflow(tv.page, label="s17 TTR passive TV final")

    def test_s19_full_viewport_edge_to_edge_ux(self) -> None:
        """S19: Full-viewport edge-to-edge UX on TV FHD, tablet landscape, and phone portrait."""
        # 1) TV FHD (1920x1080) Ludo: edge-to-edge shell, right-side HUD, board >= 78% viewport height
        tv = self.open_device("tv_fhd", label="s19-tv")
        code = create_center_screen_room(tv.page)
        launch_game(tv.page, "ludo")
        tv.page.locator('[data-ludo-board="true"]').wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(tv.page, label="s19 TV FHD Ludo")

        ludo_metrics = tv.page.evaluate(
            """() => {
                const shell = document.querySelector('[data-zen-mode]');
                const board = document.querySelector('[data-ludo-board="true"]');
                const hud = document.querySelector('[data-ludo-toolbar="true"]');
                const sr = shell ? shell.getBoundingClientRect() : null;
                const br = board ? board.getBoundingClientRect() : null;
                const hr = hud ? hud.getBoundingClientRect() : null;
                return {
                    vw: window.innerWidth,
                    vh: window.innerHeight,
                    shellW: sr ? sr.width : 0,
                    boardW: br ? br.width : 0,
                    boardH: br ? br.height : 0,
                    boardRight: br ? br.right : 0,
                    hudLeft: hr ? hr.left : 0,
                };
            }"""
        )
        self.assertGreaterEqual(
            ludo_metrics["shellW"],
            ludo_metrics["vw"] - 20,
            f"Expected edge-to-edge TV shell width: {ludo_metrics}",
        )
        self.assertGreaterEqual(
            ludo_metrics["boardH"],
            ludo_metrics["vh"] * 0.78,
            f"Expected TV FHD Ludo board height >= 78% vh: {ludo_metrics}",
        )
        self.assertGreaterEqual(
            ludo_metrics["hudLeft"],
            ludo_metrics["boardRight"] - 2,
            f"Expected Ludo toolbar on the right side on TV FHD: {ludo_metrics}",
        )

        # 2) Tablet Landscape (1024x768) Skyjo: full-width shell & uncapped own 4x3 grid
        tab = self.open_device("tablet_landscape", label="s19-tab")
        join_room_via_url(tab.page, self.base_url, code, "Alice")
        p_phone = self.open_device("phone_portrait", label="s19-phone")
        join_room_via_url(p_phone.page, self.base_url, code, "Bob")
        return_to_lobby(tv.page)
        launch_game(tv.page, "skyjo")
        tab.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(tab.page, label="s19 tablet landscape Skyjo")

        skyjo_metrics = tab.page.evaluate(
            """() => {
                const shell = document.querySelector('[data-mobile-view-mode]');
                const grid = document.querySelector('[data-skyjo-my-grid="true"]');
                const sr = shell ? shell.getBoundingClientRect() : null;
                const gr = grid ? grid.getBoundingClientRect() : null;
                return {
                    vw: window.innerWidth,
                    shellW: sr ? sr.width : 0,
                    gridW: gr ? gr.width : 0,
                    gridH: gr ? gr.height : 0,
                };
            }"""
        )
        self.assertGreaterEqual(
            skyjo_metrics["shellW"],
            skyjo_metrics["vw"] - 20,
            f"Expected edge-to-edge tablet Split shell width: {skyjo_metrics}",
        )
        self.assertGreater(
            skyjo_metrics["gridW"],
            520,
            f"Expected uncapped tablet landscape Skyjo grid > 520px wide: {skyjo_metrics}",
        )

        # 3) Tile Rummy Split: single [data-tile-melds-carousel="true"] inside board pane (no duplicate)
        return_to_lobby(tv.page)
        launch_game(tv.page, "tile-rummy")
        p_phone.page.locator('[data-tile-rummy-board="true"]').wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(p_phone.page, label="s19 phone portrait Tile Rummy Split")
        self.assertEqual(
            p_phone.page.locator('[data-tile-melds-carousel="true"]').count(),
            1,
            "Expected exactly one melds carousel in Tile Rummy Split mode",
        )
        self.assertEqual(
            p_phone.page.locator('[data-tile-rummy-phone="true"] [data-tile-melds-carousel="true"]').count(),
            0,
            "Expected no duplicate melds carousel inside TileRummyPhoneController in Split mode",
        )

        # 4) Yahtzee Portrait Split: compact standings cards + 2-column category grid
        return_to_lobby(tv.page)
        launch_game(tv.page, "yahtzee")
        p_phone.page.locator('[data-yahtzee-standings="true"]').wait_for(state="visible", timeout=5_000)
        assert_no_horizontal_overflow(p_phone.page, label="s19 phone portrait Yahtzee Split")
        cat_cols = p_phone.page.evaluate(
            """() => {
                const btn = document.querySelector('[data-yahtzee-cat="ones"]');
                const grid = btn ? btn.parentElement : null;
                if (!grid) return 0;
                const cols = getComputedStyle(grid).gridTemplateColumns.trim().split(/\\s+/).filter(Boolean);
                return cols.length;
            }"""
        )
        self.assertEqual(cat_cols, 2, f"Expected 2-column Yahtzee category grid in Split, got {cat_cols}")

    def test_s20_holdem_2p_check_call_raise_fold_and_new_round(self) -> None:
        """S20: 2P Hold'em (360px DE + 390px EN + TV): no generic End Turn, Check, Raise, 1-tap Call, Next Street, zero-trust Fold auto-win, 1-tap New Round, >= 48px targets & 0px overflow."""
        tv = self.open_device("tv_hd", label="s20-tv")
        code = create_center_screen_room(tv.page)
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])

        p1 = self.open_device("phone_small", label="s20-p1-360-de")
        p2 = self.open_device("phone_portrait", label="s20-p2-390-en")
        join_room_via_url(p1.page, self.base_url, code, "Elena")
        join_room_via_url(p2.page, self.base_url, code, "Max")
        switch_language(p1.page, "de")
        switch_language(p2.page, "en")

        launch_game(tv.page, "texas-holdem")
        p1.page.locator('[data-poker-chip-tray="true"]').wait_for(state="visible", timeout=8_000)
        p2.page.locator('[data-poker-chip-tray="true"]').wait_for(state="visible", timeout=8_000)

        # Generic End Turn button must be hidden in Hold'em
        self.assertEqual(p1.page.locator('[data-hand-end-turn="true"]').count(), 0)
        self.assertEqual(p2.page.locator('[data-hand-end-turn="true"]').count(), 0)
        self.assertTrue(p1.page.locator('[data-poker-turn-banner="true"]').is_visible())
        self.assertTrue(p2.page.locator('[data-poker-turn-banner="true"]').is_visible())

        assert_no_horizontal_overflow(p1.page, label="s20 Hold'em 360px DE preflop")
        assert_no_horizontal_overflow(p2.page, label="s20 Hold'em 390px EN preflop")
        assert_no_horizontal_overflow(tv.page, label="s20 Hold'em TV preflop")

        # Verify >= 48px touch targets on primary action row for both phones
        for label, page in (("360px DE", p1.page), ("390px EN", p2.page)):
            for sel in ('[data-poker-fold-button="true"]', '[data-poker-check-button="true"]', '[data-all-in-button="true"]'):
                box = page.locator(sel).bounding_box()
                self.assertIsNotNone(box, f"Missing {sel} on {label}")
                self.assertGreaterEqual(box["height"], 47.5, f"{sel} height < 48px on {label}: {box}")
                self.assertGreaterEqual(box["width"], 47.5, f"{sel} width < 48px on {label}: {box}")

        # Determine initial turn player
        init_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("activeGameId") == "texas-holdem" and s.get("turnPlayerId") is not None,
            timeout=5.0,
        )
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 2)
        p1_id = next(p["id"] for p in rm["players"] if p["name"] == "Elena")
        p2_id = next(p["id"] for p in rm["players"] if p["name"] == "Max")
        first_page, second_page = (
            (p1.page, p2.page) if init_state["turnPlayerId"] == p1_id else (p2.page, p1.page)
        )
        first_id, second_id = (
            (p1_id, p2_id) if init_state["turnPlayerId"] == p1_id else (p2_id, p1_id)
        )

        # First player checks -> turn auto-advances to second player
        first_page.locator('[data-poker-check-button="true"]').click()
        checked_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("turnPlayerId") == second_id and first_id in s.get("checkedPlayerIds", []),
            timeout=5.0,
        )
        self.assertEqual(checked_state["pot"], 0)

        # Second player stages +25 and commits to pot -> turn auto-advances back to first player
        second_page.get_by_role("button", name=re.compile(r"\+25$")).first.click()
        time.sleep(0.15)
        second_page.locator('[data-place-bet-button="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("pot") == 25 and s.get("turnPlayerId") == first_id,
            timeout=5.0,
        )

        # First player sees prominent to-call amount 25 and uses 1-tap Call -> Pot = 50 & settled
        expect(first_page.locator('[data-poker-to-call-amount="25"]')).to_be_visible(timeout=5_000)
        first_page.locator('[data-poker-call-button="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("pot") == 50
            and first_id in s.get("checkedPlayerIds", [])
            and second_id in s.get("checkedPlayerIds", []),
            timeout=5.0,
        )

        # Quick Next Street button deals Flop (3 face-up cards)
        first_page.locator('[data-poker-next-street="true"]').wait_for(state="visible", timeout=5_000)
        first_page.locator('[data-poker-next-street="true"]').click()
        flop_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("holdemStage") == "flop",
            timeout=5.0,
        )
        self.assertEqual(len([c for c in flop_state["communityCards"] if c.get("faceUp")]), 3)
        self.assertEqual(flop_state["pot"], 50)

        # First player bets +25 on Flop, second player Folds -> zero-trust muck & auto pot award
        first_page.get_by_role("button", name=re.compile(r"\+25$")).first.click()
        time.sleep(0.15)
        first_page.locator('[data-place-bet-button="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("pot") == 75 and s.get("turnPlayerId") == second_id,
            timeout=5.0,
        )

        second_page.locator('[data-poker-fold-button="true"]').click()
        won_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("potAwardedWinnerId") == first_id,
            timeout=5.0,
        )
        self.assertEqual(won_state["pot"], 0)
        self.assertEqual(won_state["chips"][first_id], 1025)
        self.assertEqual(won_state["chips"][second_id], 975)
        self.assertEqual(won_state["handCounts"].get(second_id, 0), 0)
        # Only the 3 Flop cards are face-up on table — folded cards were never revealed
        self.assertEqual(len([c for c in won_state["communityCards"] if c.get("playedByPlayerId")]), 0)

        # Winner banner & 1-tap New Round button visible on both phones and TV
        expect(first_page.locator('[data-poker-winner-banner="true"]')).to_be_visible(timeout=5_000)
        expect(second_page.locator('[data-poker-winner-banner="true"]')).to_be_visible(timeout=5_000)
        expect(tv.page.locator('[data-holdem-winner-banner="true"]')).to_be_visible(timeout=5_000)

        # Tap 1-tap New Round -> Round 2 starts with fresh 2 hole cards each & empty pot
        first_page.locator('[data-holdem-new-round="true"]').click()
        r2_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("roundNumber") == 2 and s.get("potAwardedWinnerId") is None,
            timeout=5.0,
        )
        self.assertEqual(r2_state["holdemStage"], "preflop")
        self.assertEqual(r2_state["pot"], 0)
        self.assertEqual(r2_state["foldedPlayerIds"], [])
        self.assertEqual(r2_state["checkedPlayerIds"], [])
        self.assertEqual(r2_state["handCounts"].get(p1_id), 2)
        self.assertEqual(r2_state["handCounts"].get(p2_id), 2)
        assert_no_horizontal_overflow(p1.page, label="s20 Hold'em 360px DE round 2")
        assert_no_horizontal_overflow(p2.page, label="s20 Hold'em 390px EN round 2")

    def test_s21_skyjo_split_3p_4p_5p_no_scroll_and_stable_header(self) -> None:
        """S21: Skyjo Split for 3P (2 opp), 4P (3 opp in 1 row), and 5P (4 opp in 2x2) with zero vertical scroll, stable headers on draw, unclipped mini cards, and >=48px own slots."""
        def inspect_split(page, expected_opponents: int, max_h: float, label: str):
            metrics = page.evaluate(
                """() => {
                    const board = document.querySelector('[data-skyjo-board="true"]');
                    const doc = document.documentElement;
                    if (!board) return null;
                    const br = board.getBoundingClientRect();
                    const panels = [...board.querySelectorAll('[data-skyjo-player-panel]')].map((el) => {
                        const r = el.getBoundingClientRect();
                        const hdr = el.querySelector('[data-skyjo-panel-header]');
                        const hr = hdr ? hdr.getBoundingClientRect() : null;
                        const grid = el.querySelector('[data-skyjo-opponent-grid]');
                        const gr = grid ? grid.getBoundingClientRect() : null;
                        const cards = grid ? [...grid.children].map((c) => {
                            const cr = c.getBoundingClientRect();
                            return { x: cr.x, y: cr.y, w: cr.width, h: cr.height, bottom: cr.bottom, right: cr.right };
                        }) : [];
                        return {
                            id: el.getAttribute('data-skyjo-player-panel'),
                            x: r.x, y: r.y, w: r.width, h: r.height, bottom: r.bottom, right: r.right,
                            headerH: hr ? hr.height : 0,
                            gridY: gr ? gr.y : 0,
                            cardCount: cards.length,
                            cardsClipped: cards.filter(
                                (c) => c.bottom > r.bottom + 1.5 || c.right > r.right + 1.5 || c.y < r.y - 1.5 || c.x < r.x - 1.5
                            ).length,
                        };
                    });
                    const ownSlots = [...document.querySelectorAll('[data-skyjo-my-grid="true"] [data-skyjo-slot]')].map((el) => {
                        const r = el.getBoundingClientRect();
                        return { y: r.y, w: r.width, h: r.height, bottom: r.bottom };
                    });
                    return {
                        boardScrollH: board.scrollHeight,
                        boardClientH: board.clientHeight,
                        boardBottom: br.bottom,
                        docScrollH: doc.scrollHeight,
                        winH: window.innerHeight,
                        cols: board.getAttribute('data-skyjo-opponent-cols'),
                        panels,
                        ownSlots,
                    };
                }"""
            )
            self.assertIsNotNone(metrics, f"{label}: missing board metrics")
            assert_no_horizontal_overflow(page, label=label)
            self.assertEqual(
                len(metrics["panels"]),
                expected_opponents,
                f"{label}: expected {expected_opponents} opponent panels",
            )
            self.assertLessEqual(
                metrics["boardScrollH"],
                metrics["boardClientH"] + 1.5,
                f"{label}: board scrolls vertically: {metrics['boardScrollH']} > {metrics['boardClientH']}",
            )
            self.assertLessEqual(
                metrics["docScrollH"],
                metrics["winH"] + 1.5,
                f"{label}: page scrolls vertically: {metrics['docScrollH']} > {metrics['winH']}",
            )
            for p in metrics["panels"]:
                self.assertLessEqual(
                    p["bottom"],
                    metrics["boardBottom"] + 1.5,
                    f"{label}: panel {p['id']} clipped vertically: {p}",
                )
                self.assertEqual(p["cardCount"], 12, f"{label}: panel {p['id']} != 12 cards")
                self.assertEqual(p["cardsClipped"], 0, f"{label}: panel {p['id']} clipped cards: {p}")
            self.assertEqual(len(metrics["ownSlots"]), 12, f"{label}: expected 12 own slots")
            for idx, s in enumerate(metrics["ownSlots"]):
                self.assertGreaterEqual(s["w"], 47.5, f"{label}: own slot {idx} width < 48px: {s}")
                self.assertGreaterEqual(s["h"], 47.5, f"{label}: own slot {idx} height < 48px: {s}")
                self.assertLessEqual(s["bottom"], max_h + 1.0, f"{label}: own slot {idx} overflows {max_h}: {s}")
            return metrics

        tv = self.open_device("tv_fhd", label="s21-tv")
        code = create_center_screen_room(tv.page)
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])

        p1 = self.open_device("phone_small", label="s21-p1-360-de")
        p2 = self.open_device("phone_portrait", label="s21-p2-390-en")
        p3 = self.open_device("phone_portrait", label="s21-p3-en")
        join_room_via_url(p1.page, self.base_url, code, "Katharina")
        join_room_via_url(p2.page, self.base_url, code, "Maximilian")
        join_room_via_url(p3.page, self.base_url, code, "Alexander")
        switch_language(p1.page, "de")
        switch_language(p2.page, "en")

        # --- 3 Players (2 opponents side-by-side in 1 row) ---
        launch_game(tv.page, "skyjo")
        p1.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)
        p2.page.locator('[data-skyjo-my-grid="true"]').wait_for(state="visible", timeout=8_000)
        m3_de = inspect_split(p1.page, 2, 667, "s21 3P 360px DE setup")
        m3_en = inspect_split(p2.page, 2, 844, "s21 3P 390px EN setup")
        self.assertEqual(m3_de["cols"], "2")
        self.assertLessEqual(abs(m3_de["panels"][0]["y"] - m3_de["panels"][1]["y"]), 2.0)
        self.assertLessEqual(abs(m3_en["panels"][0]["y"] - m3_en["panels"][1]["y"]), 2.0)

        # Finish setup flips and let an opponent of p1 draw a card -> verify header & gridY don't shift
        for page in (p1.page, p2.page, p3.page):
            slots = page.locator('[data-skyjo-my-grid="true"] button[data-skyjo-slot]')
            slots.nth(0).click()
            slots.nth(1).click()
        play_state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("skyjo") or {}).get("phase") == "playing",
            timeout=5.0,
        )
        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 3)
        id_to_page = {
            next(p["id"] for p in rm["players"] if p["name"] == "Katharina"): p1.page,
            next(p["id"] for p in rm["players"] if p["name"] == "Maximilian"): p2.page,
            next(p["id"] for p in rm["players"] if p["name"] == "Alexander"): p3.page,
        }
        p1_id = next(p["id"] for p in rm["players"] if p["name"] == "Katharina")
        if play_state["skyjo"]["turnPlayerId"] == p1_id:
            # Draw & discard & flip slot 2 to pass turn to an opponent
            p1.page.locator('[data-skyjo-draw="true"]').click()
            discard_btn = p1.page.locator('[data-skyjo-discard-held="true"]')
            discard_btn.wait_for(state="visible", timeout=5_000)
            discard_btn.click()
            p1.page.locator('[data-skyjo-my-grid="true"] [data-skyjo-slot="2"]').click()
            play_state = obs.wait_for_event(
                "tabletop:state",
                predicate=lambda s: (s.get("skyjo") or {}).get("turnPlayerId") not in (None, p1_id),
                timeout=8.0,
            )
            self.assertIsNotNone(play_state, "Expected turn to advance to an opponent after p1 turn")
        opp_id = play_state["skyjo"]["turnPlayerId"]
        before_hold = inspect_split(p1.page, 2, 667, "s21 3P before opp hold")
        id_to_page[opp_id].locator('[data-skyjo-draw="true"]').click()
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("skyjo") or {}).get("heldByPlayerId") == opp_id,
            timeout=5.0,
        )
        after_hold = inspect_split(p1.page, 2, 667, "s21 3P after opp hold")
        before_p = next(p for p in before_hold["panels"] if p["id"] == opp_id)
        after_p = next(p for p in after_hold["panels"] if p["id"] == opp_id)
        self.assertLessEqual(
            abs(before_p["headerH"] - after_p["headerH"]),
            1.0,
            f"Opponent header height shifted on draw: {before_p['headerH']} -> {after_p['headerH']}",
        )
        self.assertLessEqual(
            abs(before_p["gridY"] - after_p["gridY"]),
            1.0,
            f"Opponent grid shifted vertically on draw: {before_p['gridY']} -> {after_p['gridY']}",
        )

        # --- 4 Players (3 opponents side-by-side in 1 single row!) ---
        p4 = self.open_device("phone_portrait", label="s21-p4-en")
        join_room_via_url(p4.page, self.base_url, code, "Sophie")
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: len((s.get("skyjo") or {}).get("playerOrder", [])) == 4,
            timeout=5.0,
        )
        time.sleep(0.2)
        m4_de = inspect_split(p1.page, 3, 667, "s21 4P 360px DE")
        m4_en = inspect_split(p2.page, 3, 844, "s21 4P 390px EN")
        self.assertEqual(m4_de["cols"], "3")
        self.assertEqual(m4_en["cols"], "3")
        for m, label in ((m4_de, "360px DE"), (m4_en, "390px EN")):
            y0 = m["panels"][0]["y"]
            for p in m["panels"]:
                self.assertLessEqual(
                    abs(p["y"] - y0),
                    2.0,
                    f"4P {label}: opponent {p['id']} wrapped to second row: {m['panels']}",
                )

        # --- 5 Players (4 opponents in symmetric 2x2 grid without scrolling!) ---
        p5 = self.open_device("phone_portrait", label="s21-p5-en")
        join_room_via_url(p5.page, self.base_url, code, "Lukas")
        obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: len((s.get("skyjo") or {}).get("playerOrder", [])) == 5,
            timeout=5.0,
        )
        time.sleep(0.2)
        m5_de = inspect_split(p1.page, 4, 667, "s21 5P 360px DE")
        m5_en = inspect_split(p2.page, 4, 844, "s21 5P 390px EN")
        self.assertEqual(m5_de["cols"], "2")
        self.assertEqual(m5_en["cols"], "2")

    def test_s22_canasta_per_player_edge_meld_zones(self) -> None:
        """S22: Canasta shows 4 non-overlapping per-player edge meld zones (south/north/west/east) on TV & phone Split, routing 3-card melds to each player's own edge and 1-card discards to center."""
        tv = self.open_device("tv_hd", label="s22-tv")
        code = create_center_screen_room(tv.page)
        obs = self.open_socket()
        self.assertTrue(obs.emit("room:join", {"code": code, "role": "table"})["ok"])

        p1 = self.open_device("phone_portrait", label="s22-p1-de")
        p2 = self.open_device("phone_portrait", label="s22-p2-en")
        p3 = self.open_device("phone_small", label="s22-p3-de")
        p4 = self.open_device("phone_small", label="s22-p4-en")
        join_room_via_url(p1.page, self.base_url, code, "Oma")
        join_room_via_url(p2.page, self.base_url, code, "Leo")
        join_room_via_url(p3.page, self.base_url, code, "Mia")
        join_room_via_url(p4.page, self.base_url, code, "Ben")
        switch_language(p1.page, "de")

        launch_game(tv.page, "canasta")
        tv.page.locator('[data-community-felt="true"]').wait_for(state="visible", timeout=8_000)
        p1.page.locator('[data-community-felt="true"]').wait_for(state="visible", timeout=8_000)
        time.sleep(0.35)

        def check_zones_non_overlapping(page, label: str) -> list[dict]:
            boxes = page.evaluate(
                """() => {
                    const felt = document.querySelector('[data-community-felt="true"]');
                    if (!felt) return [];
                    return [...felt.querySelectorAll('[data-zone-id]')].map((el) => {
                        const r = el.getBoundingClientRect();
                        return {
                            id: el.getAttribute('data-zone-id'),
                            owner: el.getAttribute('data-player-meld-zone'),
                            edge: el.getAttribute('data-meld-edge'),
                            left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                        };
                    });
                }"""
            )
            meld_zones = [b for b in boxes if b["owner"]]
            self.assertEqual(len(meld_zones), 4, f"{label}: expected 4 player meld zones, got {boxes}")
            for i in range(len(boxes)):
                for j in range(i + 1, len(boxes)):
                    a, b = boxes[i], boxes[j]
                    ox = min(a["right"], b["right"]) - max(a["left"], b["left"])
                    oy = min(a["bottom"], b["bottom"]) - max(a["top"], b["top"])
                    self.assertFalse(
                        ox > 1.5 and oy > 1.5,
                        f"{label}: overlapping zones {a['id']} and {b['id']} ({ox:.1f}x{oy:.1f}px)",
                    )
            return meld_zones

        tv_melds = check_zones_non_overlapping(tv.page, "s22 TV Canasta")
        check_zones_non_overlapping(p1.page, "s22 phone Split Canasta DE")
        assert_no_horizontal_overflow(tv.page, label="s22 TV Canasta")
        assert_no_horizontal_overflow(p1.page, label="s22 phone Split Canasta DE")
        assert_no_horizontal_overflow(p3.page, label="s22 360px DE Canasta Split")

        rm = obs.wait_for_event("room:state", predicate=lambda r: len(r.get("players", [])) == 4)
        p1_id = next(p["id"] for p in rm["players"] if p["name"] == "Oma")
        p2_id = next(p["id"] for p in rm["players"] if p["name"] == "Leo")
        p1_edge = next(z["edge"] for z in tv_melds if z["owner"] == p1_id)
        p2_edge = next(z["edge"] for z in tv_melds if z["owner"] == p2_id)
        self.assertNotEqual(p1_edge, p2_edge)

        # P1 selects 3 cards and sends -> lands in P1's own edge meld zone
        for idx in range(3):
            p1.page.locator('[data-hand-card-id]').nth(idx).click(position={"x": 8, "y": 24})
        p1.page.get_by_role("button", name=re.compile(r"send up|ausspielen", re.I)).first.click()

        # P2 selects 3 cards and sends -> lands in P2's own edge meld zone
        for idx in range(3):
            p2.page.locator('[data-hand-card-id]').nth(idx).click(position={"x": 8, "y": 24})
        p2.page.get_by_role("button", name=re.compile(r"send up|ausspielen", re.I)).first.click()

        # P1 selects 1 card and discards -> lands in central discard zone (0.58, 0.5)
        p1.page.locator('[data-hand-card-id]').first.click(position={"x": 8, "y": 24})
        p1.page.get_by_role("button", name=re.compile(r"send up|ausspielen", re.I)).first.click()

        state = obs.wait_for_event(
            "tabletop:state",
            predicate=lambda s: len([c for c in s.get("communityCards", []) if c.get("playedByPlayerId")]) == 7,
            timeout=5.0,
        )
        p1_played = [c for c in state["communityCards"] if c.get("playedByPlayerId") == p1_id]
        p2_played = [c for c in state["communityCards"] if c.get("playedByPlayerId") == p2_id]
        self.assertEqual(len(p1_played), 4)
        self.assertEqual(len(p2_played), 3)

        # 1 discarded card sits in central discard pile; 3 melds each sit outside center discard
        discard_cards = [
            c for c in state["communityCards"]
            if c.get("faceUp") and abs(c["x"] - 0.58) <= 0.1 and abs(c["y"] - 0.5) <= 0.145
        ]
        self.assertEqual(len(discard_cards), 2, f"Expected starter + 1 discard in center, got {discard_cards}")



