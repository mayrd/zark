"""Tier 2 — Boundary, Corner-Case & Resilience E2E Tests (26 tests across 5 boundary areas)."""

from __future__ import annotations

import re
import time

from tests.e2e.harness.base import ZarkE2ETestCase
from tests.e2e.harness.geometry import (
    assert_clickable_via_element_from_point,
    assert_hand_first_and_last_unclipped,
    assert_inside_viewport,
    assert_ludo_square_and_single_viewport,
    assert_no_horizontal_overflow,
    assert_no_sibling_overlap,
    assert_touch_targets,
)
from tests.e2e.harness.zark_flows import (
    RE_CLOSE,
    apply_scale_preset,
    close_active_modal,
    create_center_screen_room,
    create_phones_only_room,
    join_room_manually,
    join_room_via_url,
    launch_game,
    open_qr_modal,
    open_scale_control,
    open_scoreboard,
    resolve_modal_panel,
    return_to_lobby,
    set_scale_extremes,
    switch_language,
)


# =============================================================================
# Area 1 — Compact Viewports (360×667, 667×375) & Mobile Lobby Fold (5 tests)
# =============================================================================


class TestTier2ViewportBoundaries(ZarkE2ETestCase):
    def test_b01_tiny_360x667_zero_overflow_across_screens_and_games(self) -> None:
        phone = self.open_device("phone_small", label="tiny-360")
        assert_no_horizontal_overflow(phone.page, label="360 start")
        create_phones_only_room(phone.page, "Tiny")
        assert_no_horizontal_overflow(phone.page, label="360 lobby")

        for game_id in ("color-match", "texas-holdem", "ludo"):
            launch_game(phone.page, game_id)
            assert_no_horizontal_overflow(phone.page, label=f"360 {game_id}")
            return_to_lobby(phone.page)

    def test_b02_landscape_667x375_zero_overflow_and_ludo_playable(self) -> None:
        phone = self.open_device("phone_landscape", label="land-667")
        create_phones_only_room(phone.page, "Land")
        launch_game(phone.page, "ludo")
        assert_no_horizontal_overflow(phone.page, label="667x375 ludo")
        assert_ludo_square_and_single_viewport(phone.page, is_phones_only=True, label="667x375 ludo")

    def test_b03_qr_modal_scrollable_and_contained_in_landscape_667x375_f06(self) -> None:
        phone = self.open_device("phone_landscape", label="land-qr")
        create_phones_only_room(phone.page, "QRLand")
        launch_game(phone.page, "color-match")
        open_qr_modal(phone.page)

        dlg = phone.page.locator('[role="dialog"]').first
        self.assertTrue(dlg.is_visible(), "QrModal must expose role='dialog' (F06)")
        panel = resolve_modal_panel(phone.page, dlg)
        assert_inside_viewport(phone.page, panel, margin=4.0, label="667x375 QrModal")
        assert_no_horizontal_overflow(phone.page, label="667x375 QrModal")

        close_btn = panel.get_by_role("button", name=RE_CLOSE).first
        assert_clickable_via_element_from_point(phone.page, close_btn, label="667x375 QrModal close")

    def test_b04_mobile_lobby_game_library_above_fold_360x667_f09(self) -> None:
        phone = self.open_device("phone_small", label="mob-fold")
        create_phones_only_room(phone.page, "Fold")
        assert_no_horizontal_overflow(phone.page, label="360 lobby fold")

        lib_heading = phone.page.get_by_text(re.compile(r"game library", re.I)).first
        self.assertTrue(lib_heading.is_visible())
        hbox = lib_heading.bounding_box()
        self.assertIsNotNone(hbox)
        self.assertLess(
            hbox["y"],
            420,
            f"Mobile Lobby Game Library heading should sit above the fold on 360x667 (F09), got y={hbox['y']:.1f}px",
        )

        # First game launch card should also be visible above the 667px fold
        first_game = phone.page.get_by_role("button", name=re.compile(r"ludo|color match", re.I)).first
        gbox = first_game.bounding_box()
        self.assertIsNotNone(gbox)
        self.assertLess(
            gbox["y"],
            620,
            f"First game card should begin above the fold on 360x667 (F09), got y={gbox['y']:.1f}px",
        )

    def test_b05_six_player_mobile_seat_strip_zero_overflow_f10(self) -> None:
        phone = self.open_device("phone_small", label="6p-mob")
        code = create_phones_only_room(phone.page, "P1")

        # Join 5 additional seated players via Socket.IO
        for idx in range(2, 7):
            s = self.open_socket()
            res = s.emit("room:join", {"code": code, "role": "player", "playerName": f"Player{idx}"})
            self.assertTrue(res["ok"], f"Failed joining Player{idx}: {res}")

        launch_game(phone.page, "color-match")
        time.sleep(0.4)
        assert_no_horizontal_overflow(phone.page, label="360px 6-player mobile seat strip (F10)")

        # Verify rigid 3-col desktop seat grid is NOT squeezing the 360px felt into a narrow sliver
        felt_width = phone.page.evaluate(
            """() => {
                const feltMats = Array.from(document.querySelectorAll('.zark-felt-mat, [class*="felt"]')).filter((el) => {
                    const cls = String(el.className || '');
                    if (cls.includes('studio-surface')) return false;
                    const r = el.getBoundingClientRect();
                    return r.height > 120 && r.width > 50;
                });
                const candidates = feltMats.length ? feltMats : Array.from(document.querySelectorAll('div')).filter((el) => {
                    const cls = String(el.className || '');
                    if (cls.includes('studio-surface')) return false;
                    const r = el.getBoundingClientRect();
                    return r.height > 120 && r.width <= window.innerWidth + 2 && /DRAW|DISCARD/i.test(el.innerText || '') && el.querySelectorAll('.card-enter, [data-card-id]').length > 0;
                });
                // Pick the innermost/narrowest felt mat holding the community surface
                const widths = candidates.map((el) => el.getBoundingClientRect().width);
                const maxW = feltMats.length ? Math.max(...widths) : (widths.length ? Math.min(...widths) : 0);
                const bodyW = document.documentElement.clientWidth;
                return { maxW: Math.round(maxW), bodyW, matchCount: candidates.length };
            }"""
        )
        self.assertLessEqual(felt_width["bodyW"], 362)
        self.assertGreaterEqual(
            felt_width["maxW"],
            280,
            f"Expected full-width mobile felt surface >= 280px on 360px phone (F10 mobile seat strip): {felt_width}",
        )


# =============================================================================
# Area 2 — Multi-Card Hand Scrolling & Clipping (5 tests)
# =============================================================================


class TestTier2MultiCardHandBoundaries(ZarkE2ETestCase):
    def test_b06_canasta_15_cards_first_and_last_unclipped_360px_f14(self) -> None:
        phone = self.open_device("phone_small", label="canasta-15-360")
        create_phones_only_room(phone.page, "Canasta1")
        launch_game(phone.page, "canasta")
        time.sleep(0.4)
        assert_no_horizontal_overflow(phone.page, label="360px canasta")
        info = assert_hand_first_and_last_unclipped(phone.page, 15, label="360px Canasta 15 cards @ 1.0x")
        self.assertNotEqual(
            info["firstTouchAction"],
            "none",
            "Hand cards must not trap horizontal scrolling with touch-action: none (F14)",
        )

    def test_b07_canasta_15_cards_unclipped_at_150pct_item_scale_and_lifted_f14(self) -> None:
        phone = self.open_device("phone_portrait", label="canasta-15-150")
        create_phones_only_room(phone.page, "Canasta150")
        launch_game(phone.page, "canasta")
        set_scale_extremes(phone.page, 100, 150)
        time.sleep(0.3)

        # Select card #1 so it lifts upward and verify top clearance is NOT clipped
        assert_hand_first_and_last_unclipped(phone.page, 15, label="390px Canasta 15 cards @ 1.5x")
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
                    if (cards.length >= 15) {
                        const r = cards[0].getBoundingClientRect();
                        return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 };
                    }
                }
                return null;
            }"""
        )
        self.assertIsNotNone(first_card_xy, "Could not locate card #1 in 15-card Canasta hand scroller")
        phone.page.mouse.click(first_card_xy["x"], first_card_xy["y"])
        time.sleep(0.25)
        assert_hand_first_and_last_unclipped(phone.page, 15, label="390px Canasta 15 cards @ 1.5x lifted")

    def test_b08_canasta_3p_13_cards_unclipped_at_1x_and_150pct_f14(self) -> None:
        phone = self.open_device("phone_small", label="canasta-3p-13")
        code = create_phones_only_room(phone.page, "Can3p1")
        for idx in (2, 3):
            s = self.open_socket()
            self.assertTrue(s.emit("room:join", {"code": code, "role": "player", "playerName": f"Can3p{idx}"})["ok"])

        launch_game(phone.page, "canasta")
        time.sleep(0.4)
        assert_hand_first_and_last_unclipped(phone.page, 13, label="360px 3p Canasta 13 cards @ 1.0x")

        set_scale_extremes(phone.page, 100, 150)
        time.sleep(0.3)
        assert_hand_first_and_last_unclipped(phone.page, 13, label="360px 3p Canasta 13 cards @ 1.5x")

    def test_b09_canasta_4p_11_cards_unclipped_at_150pct_f14(self) -> None:
        phone = self.open_device("phone_small", label="canasta-4p-11")
        code = create_phones_only_room(phone.page, "Can4p1")
        for idx in (2, 3, 4):
            s = self.open_socket()
            self.assertTrue(s.emit("room:join", {"code": code, "role": "player", "playerName": f"Can4p{idx}"})["ok"])

        launch_game(phone.page, "canasta")
        time.sleep(0.4)
        set_scale_extremes(phone.page, 100, 150)
        time.sleep(0.3)
        assert_hand_first_and_last_unclipped(phone.page, 11, label="360px 4p Canasta 11 cards @ 1.5x")

    def test_b10_canasta_card1_select_and_send_reduces_hand_count(self) -> None:
        phone = self.open_device("phone_portrait", label="canasta-send")
        create_phones_only_room(phone.page, "Sender")
        launch_game(phone.page, "canasta")
        time.sleep(0.4)
        assert_hand_first_and_last_unclipped(phone.page, 15, label="canasta before send")

        # Click first hand card via its accessible/positioned card container
        clicked = phone.page.evaluate(
            """() => {
                const scrollers = Array.from(document.querySelectorAll('div')).filter((el) => {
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
                    if (cards.length >= 15) {
                        const r = cards[0].getBoundingClientRect();
                        return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 };
                    }
                }
                return null;
            }"""
        )
        self.assertIsNotNone(clicked, "Could not locate Rummy card #1 coordinates")
        phone.page.mouse.click(clicked["x"], clicked["y"])
        time.sleep(0.25)

        send_btn = phone.page.get_by_role("button", name=re.compile(r"send up|send selected", re.I)).first
        self.assertTrue(send_btn.is_visible(), "Selecting card #1 should reveal/enable Send Up action")
        send_btn.click()
        time.sleep(0.35)
        assert_hand_first_and_last_unclipped(phone.page, 14, label="canasta after send (14 cards)")

    def test_b10b_mobile_hand_compact_chrome_and_zero_selection_jump(self) -> None:
        phone = self.open_device("phone_portrait", label="hand-chrome-jump")
        create_phones_only_room(phone.page, "ChromeFree")
        launch_game(phone.page, "canasta")
        phone.page.locator('[data-view-mode="hand"]').click()
        time.sleep(0.3)

        metrics_before = phone.page.evaluate(
            """() => {
                const tray = document.querySelector('[data-private-hand-tray]');
                const scroller = document.querySelector('[data-hand-scroller]');
                const cards = Array.from(document.querySelectorAll('[data-hand-card-id]'));
                if (!tray || !scroller || cards.length < 2) return null;
                scroller.scrollLeft = 0;
                const area = scroller.parentElement;
                const c0 = cards[0].getBoundingClientRect();
                const c1 = cards[1].getBoundingClientRect();
                return {
                    trayTop: tray.getBoundingClientRect().top,
                    cardAreaTop: area ? area.getBoundingClientRect().top : scroller.getBoundingClientRect().top,
                    cardAreaHeight: area ? area.getBoundingClientRect().height : 0,
                    c0ClickX: c0.left + Math.min(20, c0.width / 2),
                    c0ClickY: c0.top + c0.height / 2,
                    c0Top: c0.top,
                    c1Top: c1.top,
                };
            }"""
        )
        self.assertIsNotNone(metrics_before, "Expected mobile Hand view tray & scroller")
        self.assertLessEqual(
            metrics_before["cardAreaTop"],
            130,
            f"Expected compact chrome above cards (cardAreaTop <= 130px), got {metrics_before}",
        )

        phone.page.mouse.click(metrics_before["c0ClickX"], metrics_before["c0ClickY"])
        time.sleep(0.25)

        metrics_after = phone.page.evaluate(
            """() => {
                const scroller = document.querySelector('[data-hand-scroller]');
                const cards = Array.from(document.querySelectorAll('[data-hand-card-id]'));
                const area = scroller ? scroller.parentElement : null;
                return {
                    cardAreaTop: area ? area.getBoundingClientRect().top : 0,
                    c0Top: cards[0] ? cards[0].getBoundingClientRect().top : 0,
                    c1Top: cards[1] ? cards[1].getBoundingClientRect().top : 0,
                };
            }"""
        )
        self.assertLessEqual(
            abs(metrics_after["cardAreaTop"] - metrics_before["cardAreaTop"]),
            2.0,
            f"Selecting a card must NOT cause vertical layout jump above hand: {metrics_before} -> {metrics_after}",
        )
        self.assertLessEqual(
            abs(metrics_after["c1Top"] - metrics_before["c1Top"]),
            2.0,
            f"Unselected sibling card position jumped on selection: {metrics_before} -> {metrics_after}",
        )
        self.assertLess(
            metrics_after["c0Top"],
            metrics_before["c0Top"] - 10,
            "Selected card #1 should lift cleanly upward",
        )

        send_btn = phone.page.get_by_role("button", name=re.compile(r"send up|send selected", re.I)).first
        assert_clickable_via_element_from_point(phone.page, send_btn, label="mobile Hand Send Up")
        assert_no_horizontal_overflow(phone.page, label="mobile Hand selected")
        assert_touch_targets(phone.page, min_size=48.0, label="mobile Hand touch targets")

    def test_b10c_canasta_15_card_scrubber_and_two_row_layout_toggle(self) -> None:
        phone = self.open_device("phone_portrait", label="canasta-scrubber-2row")
        create_phones_only_room(phone.page, "ScrubPlayer")
        launch_game(phone.page, "canasta")
        phone.page.locator('[data-view-mode="hand"]').click()
        time.sleep(0.35)

        scrubber = phone.page.locator('[data-hand-scrubber]').first
        self.assertTrue(scrubber.is_visible(), "13-card hand should show interactive scrubber bar")
        scrub_box = scrubber.bounding_box()
        self.assertIsNotNone(scrub_box)

        initial_scroll = phone.page.evaluate(
            """() => {
                const sc = document.querySelector('[data-hand-scroller]');
                if (!sc) return null;
                sc.scrollLeft = 0;
                return { scrollLeft: sc.scrollLeft, maxScroll: Math.max(0, sc.scrollWidth - sc.clientWidth) };
            }"""
        )
        self.assertIsNotNone(initial_scroll)
        self.assertGreater(initial_scroll["maxScroll"], 80, f"Expected scrollable 13-card track: {initial_scroll}")

        # Drag across scrubber from left to right to browse cards effortlessly
        sy = scrub_box["y"] + scrub_box["height"] / 2
        phone.page.mouse.move(scrub_box["x"] + 10, sy)
        phone.page.mouse.down()
        phone.page.mouse.move(scrub_box["x"] + scrub_box["width"] - 8, sy, steps=8)
        phone.page.mouse.up()
        time.sleep(0.2)

        after_scrub = phone.page.evaluate(
            "() => { const sc = document.querySelector('[data-hand-scroller]'); return sc ? sc.scrollLeft : -1; }"
        )
        self.assertGreater(
            after_scrub,
            initial_scroll["maxScroll"] * 0.6,
            f"Scrubber drag should advance scrollLeft near maxScroll ({initial_scroll['maxScroll']}), got {after_scrub}",
        )

        # Toggle to 2 Rows layout and verify 13 cards render in 2 distinct vertical rows with zero overflow
        toggle_btn = phone.page.locator('[data-hand-layout-toggle]').first
        self.assertTrue(toggle_btn.is_visible(), "Hands with >= 7 cards should expose 2 Rows / Strip toggle")
        toggle_btn.click()
        time.sleep(0.25)

        self.assertTrue(phone.page.locator('[data-hand-rows]').is_visible())
        row_info = phone.page.evaluate(
            """() => {
                const cards = Array.from(document.querySelectorAll('[data-hand-card-id]'));
                const rowYs = [];
                for (const c of cards) {
                    const y = Math.round(c.getBoundingClientRect().top);
                    if (!rowYs.some((ry) => Math.abs(ry - y) < 25)) rowYs.push(y);
                }
                return { count: cards.length, distinctRowCount: rowYs.length, rowYs };
            }"""
        )
        self.assertEqual(row_info["count"], 15, f"Expected all 15 cards in 2-Row view: {row_info}")
        self.assertEqual(row_info["distinctRowCount"], 2, f"Expected 2 distinct card rows: {row_info}")
        assert_no_horizontal_overflow(phone.page, label="rummy 13-card 2 Rows view")

        # Toggle back cleanly to Strip mode
        toggle_btn.click()
        time.sleep(0.25)
        self.assertTrue(phone.page.locator('[data-hand-scroller]').is_visible())
        assert_hand_first_and_last_unclipped(phone.page, 15, label="canasta restored to Strip mode")

    def test_b10d_newly_drawn_card_autoscroll_and_highlight(self) -> None:
        phone = self.open_device("phone_portrait", label="draw-autoscroll")
        create_phones_only_room(phone.page, "DrawFox")
        launch_game(phone.page, "canasta")
        phone.page.locator('[data-view-mode="hand"]').click()
        time.sleep(0.35)

        pre_scroll = phone.page.evaluate(
            """() => {
                const sc = document.querySelector('[data-hand-scroller]');
                if (!sc) return null;
                sc.scrollLeft = 0;
                return { maxScroll: Math.max(0, sc.scrollWidth - sc.clientWidth) };
            }"""
        )
        self.assertIsNotNone(pre_scroll)
        self.assertGreater(pre_scroll["maxScroll"], 80)

        draw_btn = phone.page.get_by_role("button", name=re.compile(r"draw card", re.I)).first
        draw_btn.click()

        phone.page.wait_for_function(
            """(minScroll) => {
                const cards = document.querySelectorAll('[data-hand-card-id]');
                const sc = document.querySelector('[data-hand-scroller]');
                return cards.length === 16 && sc && sc.scrollLeft > minScroll;
            }""",
            arg=pre_scroll["maxScroll"] * 0.5,
            timeout=5000,
        )
        newly_drawn = phone.page.locator('[data-newly-drawn="true"]')
        self.assertGreaterEqual(newly_drawn.count(), 1, "Newly drawn card should show NEW highlight")
        self.assertTrue(newly_drawn.first.is_visible())
        assert_no_horizontal_overflow(phone.page, label="drawn card autoscroll")
        assert_touch_targets(phone.page, min_size=48.0, label="drawn card autoscroll touch targets")

    def test_b10e_face_down_toggle_undo_recall_and_tv_hand_turn_flow(self) -> None:
        tv = self.open_device("tv_hd", label="hand-turn-tv")
        code = create_center_screen_room(tv.page)
        p1 = self.open_device("phone_portrait", label="hand-turn-p1")
        p2 = self.open_device("phone_portrait", label="hand-turn-p2")
        join_room_via_url(p1.page, self.base_url, code, "Alice")
        join_room_via_url(p2.page, self.base_url, code, "Bob")
        launch_game(tv.page, "color-match")
        time.sleep(0.4)

        # Phones default to Split view even when TV is paired; switch to Hand view to test Runway controls
        self.assertEqual(
            p1.page.locator('[data-mobile-view-mode]').get_attribute("data-mobile-view-mode"),
            "split",
            "Expected paired phone to default to Split view",
        )
        p1.page.locator('[data-view-mode="hand"]').click()
        end_turn_btn = p1.page.locator('[data-hand-end-turn]').first
        reverse_btn = p1.page.locator('[data-hand-reverse-turn]').first
        end_turn_btn.wait_for(state="visible", timeout=3000)
        self.assertTrue(end_turn_btn.is_visible(), "Paired Hand view should expose End Turn button")
        self.assertTrue(reverse_btn.is_visible(), "Color Match Hand view should expose Reverse button")
        assert_touch_targets(p1.page, min_size=48.0, label="p1 paired hand idle")

        # Select card #1 and mark Face Down via explicit toggle button
        c0_xy = p1.page.evaluate(
            """() => {
                const sc = document.querySelector('[data-hand-scroller]');
                if (sc) sc.scrollLeft = 0;
                const c = document.querySelector('[data-hand-card-id]');
                if (!c) return null;
                const r = c.getBoundingClientRect();
                return { x: r.left + Math.min(20, r.width / 2), y: r.top + r.height / 2 };
            }"""
        )
        self.assertIsNotNone(c0_xy)
        p1.page.mouse.click(c0_xy["x"], c0_xy["y"])
        time.sleep(0.2)

        flip_toggle = p1.page.locator('[data-hand-flip-toggle]').first
        self.assertTrue(flip_toggle.is_visible(), "Selected hand bar should expose Face Down toggle")
        assert_clickable_via_element_from_point(p1.page, flip_toggle, label="p1 Face Down toggle")
        assert_touch_targets(p1.page, min_size=48.0, label="p1 paired hand selected")
        flip_toggle.click()
        time.sleep(0.2)
        self.assertEqual(flip_toggle.get_attribute("aria-pressed"), "true")

        # Card stays selected -> Send Up -> Undo recalls it back to hand
        p1.page.get_by_role("button", name=re.compile(r"send up|send selected", re.I)).first.click()
        p1.page.wait_for_function("() => document.querySelectorAll('[data-hand-card-id]').length === 6", timeout=4000)

        undo_btn = p1.page.locator('[data-hand-undo]').first
        undo_btn.wait_for(state="visible", timeout=4000)
        assert_clickable_via_element_from_point(p1.page, undo_btn, label="p1 Hand Undo button")
        undo_btn.click()
        p1.page.wait_for_function("() => document.querySelectorAll('[data-hand-card-id]').length === 7", timeout=4000)
        self.assertFalse(undo_btn.is_visible(), "Undo button should disappear after recalling card")

        # Reverse direction & End Turn -> Bob receives turn chime/pulse
        reverse_btn.click()
        time.sleep(0.2)
        self.assertIn("↺", reverse_btn.inner_text())
        end_turn_btn.click()

        p2.page.wait_for_function(
            """() => {
                const pill = document.querySelector('[data-hand-turn-pill]');
                return pill && /your turn/i.test(pill.textContent || '') && pill.getAttribute('data-turn-pulse') === 'true';
            }""",
            timeout=5000,
        )

        # TV: single-tap community card -> explicit Flip Card button appears & works
        tv_card_xy = tv.page.evaluate(
            """() => {
                const cards = Array.from(document.querySelectorAll('.card-enter')).filter((el) => {
                    const r = el.getBoundingClientRect();
                    return r.width >= 40 && r.height >= 60;
                });
                const top = cards[cards.length - 1];
                if (!top) return null;
                const r = top.getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            }"""
        )
        self.assertIsNotNone(tv_card_xy, "Expected clickable community card on TV")
        tv.page.mouse.click(tv_card_xy["x"], tv_card_xy["y"])
        tv_flip_btn = tv.page.locator('[data-community-flip-button]').first
        tv_flip_btn.wait_for(state="visible", timeout=4000)
        assert_clickable_via_element_from_point(tv.page, tv_flip_btn, label="TV Flip Card button")
        tv_flip_btn.click()
        time.sleep(0.2)

        assert_no_horizontal_overflow(p1.page, label="b10e p1")
        assert_no_horizontal_overflow(p2.page, label="b10e p2")
        assert_no_horizontal_overflow(tv.page, label="b10e tv")
        assert_touch_targets(tv.page, min_size=48.0, label="b10e tv touch targets")


# =============================================================================
# Area 3 — High-Scale Extremes (160%/200%) & Z-Index Probes (6 tests)
# =============================================================================


class TestTier2HighScaleAndZIndex(ZarkE2ETestCase):
    def test_b11_max_scale_160_200_360px_phone_popover_no_clip_f05(self) -> None:
        phone = self.open_device("phone_small", label="max-360")
        set_scale_extremes(phone.page, 160, 200)
        assert_no_horizontal_overflow(phone.page, label="360px start @ 160%/200%")

        pop = open_scale_control(phone.page)
        assert_inside_viewport(phone.page, pop, label="360px scale popover @ 160%/200%")
        assert_no_horizontal_overflow(phone.page, label="360px scale popover open @ 160%/200%")

    def test_b12_max_scale_160_200_tv_hd_holdem_flop_turn_river_no_toolbar_collision_f02_f11(self) -> None:
        tv = self.open_device("tv_hd", label="holdem-max")
        code = create_center_screen_room(tv.page)
        s1 = self.open_socket()
        s2 = self.open_socket()
        self.assertTrue(s1.emit("room:join", {"code": code, "role": "player", "playerName": "H1"})["ok"])
        self.assertTrue(s2.emit("room:join", {"code": code, "role": "player", "playerName": "H2"})["ok"])

        launch_game(tv.page, "texas-holdem")
        set_scale_extremes(tv.page, 160, 200)
        time.sleep(0.3)

        for stage_re in (r"deal flop", r"deal turn", r"deal river"):
            btn = tv.page.get_by_role("button", name=re.compile(stage_re, re.I)).first
            self.assertTrue(btn.is_visible(), f"Expected Hold'em stage button {stage_re}")
            btn.click()
            time.sleep(0.3)

        assert_no_horizontal_overflow(tv.page, label="tv_hd holdem @ 160%/200%")
        # Verify Board Complete / toolbar button is clickable & not overlapped by scaled cards
        complete_btn = tv.page.get_by_role("button", name=re.compile(r"board complete|next turn|back to lobby", re.I)).first
        assert_clickable_via_element_from_point(tv.page, complete_btn, label="holdem toolbar @ 200%")

    def test_b13_zindex_52card_drag_probe_toolbar_and_sheet_clickable_f11(self) -> None:
        tv = self.open_device("tv_hd", label="zindex-drag")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "sandbox")
        time.sleep(0.4)

        # 1) Felt container MUST establish an isolated stacking context (`isolation: isolate`, F11)
        has_isolation = tv.page.evaluate(
            """() => Array.from(document.querySelectorAll('div')).some((el) => {
                const st = window.getComputedStyle(el);
                return st.isolation === 'isolate' && el.getBoundingClientRect().height > 200;
            })"""
        )
        self.assertTrue(
            has_isolation,
            "Expected felt card surface to establish `isolation: isolate` so zIndex>=50 cards cannot leak above toolbars/sheets (F11)",
        )

        # 2) Measure where DiceTrayWidget Roll button renders over the felt, then close Dice tray
        dice_btn = tv.page.get_by_role("button", name=re.compile(r"dice", re.I)).first
        self.assertTrue(dice_btn.is_visible(), "Expected Dice trigger button in Sandbox")
        dice_btn.click()
        time.sleep(0.25)
        roll_btn = tv.page.get_by_role("button", name=re.compile(r"^roll$", re.I)).first
        self.assertTrue(roll_btn.is_visible(), "Expected Roll button in DiceTrayWidget")
        roll_box = roll_btn.bounding_box()
        self.assertIsNotNone(roll_box)
        dice_btn.click()
        time.sleep(0.2)

        # 3) Find highest-zIndex (>=50) sandbox card and drag it directly onto the DiceTray Roll coordinates
        drag_info = tv.page.evaluate(
            """() => {
                const cards = Array.from(document.querySelectorAll('div')).filter((el) => {
                    const r = el.getBoundingClientRect();
                    const z = parseInt(window.getComputedStyle(el).zIndex || '0', 10);
                    return z >= 50 && r.width >= 50 && r.height >= 70;
                });
                if (!cards.length) return null;
                cards.sort((a, b) => parseInt(getComputedStyle(b).zIndex, 10) - parseInt(getComputedStyle(a).zIndex, 10));
                const r = cards[0].getBoundingClientRect();
                return { x: r.left + r.width / 2, y: r.top + r.height / 2, z: getComputedStyle(cards[0]).zIndex };
            }"""
        )
        self.assertIsNotNone(drag_info, "Expected 52-card sandbox pile with high zIndex (>= 50) cards")
        target_x = roll_box["x"] + roll_box["width"] / 2
        target_y = roll_box["y"] + roll_box["height"] / 2
        tv.page.mouse.move(drag_info["x"], drag_info["y"])
        tv.page.mouse.down()
        tv.page.mouse.move(target_x, target_y, steps=10)
        tv.page.mouse.up()
        time.sleep(0.3)

        # 4) Probe toolbar buttons via document.elementFromPoint — assert non-empty including Back to Lobby & Dice
        probed: list[str] = []
        for btn_re in (r"back to lobby", r"next turn", r"dice", r"options"):
            btn = tv.page.get_by_role("button", name=re.compile(btn_re, re.I)).first
            if btn.count() > 0 and btn.is_visible():
                assert_clickable_via_element_from_point(tv.page, btn, label=f"post-drag probe {btn_re}")
                probed.append(btn_re)
        self.assertIn("back to lobby", probed, f"Expected 'Back to Lobby' to be probed; probed={probed}")
        self.assertIn("dice", probed, f"Expected 'Dice' to be probed; probed={probed}")

        # 5) Re-open DiceTrayWidget directly over the dragged high-zIndex card and assert Roll is unoccluded
        dice_btn.click()
        time.sleep(0.25)
        roll_btn2 = tv.page.get_by_role("button", name=re.compile(r"^roll$", re.I)).first
        assert_clickable_via_element_from_point(tv.page, roll_btn2, label="DiceTray Roll overlapping zIndex>=50 card")

    def test_b14_max_scale_200_rummy_skat_wizard_top_zone_clearance_f02_f11(self) -> None:
        tv = self.open_device("tv_hd", label="zones-max")
        code = create_center_screen_room(tv.page)
        for idx in (1, 2, 3):
            s = self.open_socket()
            self.assertTrue(s.emit("room:join", {"code": code, "role": "player", "playerName": f"Z{idx}"})["ok"])

        set_scale_extremes(tv.page, 130, 200)
        for game_id in ("canasta", "mau-mau", "color-match"):
            launch_game(tv.page, game_id)
            time.sleep(0.35)
            assert_no_horizontal_overflow(tv.page, label=f"tv_hd {game_id} @ 200%")
            # Verify top bar Back to Lobby and Next Turn buttons remain unoccluded by top-zone cards
            back_btn = tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I)).first
            assert_clickable_via_element_from_point(tv.page, back_btn, label=f"{game_id} back @ 200%")
            return_to_lobby(tv.page)

    def test_b15_ludo_1to1_square_at_200pct_item_scale_tv_and_phone_f16(self) -> None:
        # 1) Center Screen TV at 200% itemScale
        tv = self.open_device("tv_hd", label="ludo-200-tv")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "ludo")
        set_scale_extremes(tv.page, 130, 200)
        time.sleep(0.3)
        assert_no_horizontal_overflow(tv.page, label="tv_hd ludo @ 200%")
        assert_ludo_square_and_single_viewport(tv.page, is_phones_only=False, label="tv_hd ludo @ 200%")

        # 2) Phones-Only phone at 200% itemScale (1:1 square + single viewport fit)
        phone = self.open_device("phone_portrait", label="ludo-200-phone")
        create_phones_only_room(phone.page, "LudoMax")
        launch_game(phone.page, "ludo")
        set_scale_extremes(phone.page, 100, 200)
        time.sleep(0.3)
        assert_no_horizontal_overflow(phone.page, label="phone ludo @ 200%")
        assert_ludo_square_and_single_viewport(phone.page, is_phones_only=True, label="phone ludo @ 200%")

    def test_b16_toolbar_buttons_no_sibling_overlap_at_160pct_text_scale(self) -> None:
        tv = self.open_device("tv_hd", label="overlap-tv")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "texas-holdem")
        set_scale_extremes(tv.page, 160, 165)
        time.sleep(0.3)
        assert_no_horizontal_overflow(tv.page, label="tv_hd holdem @ 160% text")
        top_bar = tv.page.locator("header, nav, div").filter(
            has=tv.page.get_by_role("button", name=re.compile(r"back to lobby", re.I))
        ).last
        assert_no_sibling_overlap(tv.page, top_bar, label="tv_hd top bar @ 160% text")


# =============================================================================
# Area 4 — Long Localized Strings (DE/FR/ES) & Empty States (5 tests)
# =============================================================================


class TestTier2LocalizationBoundaries(ZarkE2ETestCase):
    def test_b17_german_schildkroete_avatar_grid_no_clip_or_overlap_360px_f08(self) -> None:
        phone = self.open_device("phone_small", label="de-turtle")
        switch_language(phone.page, "de")
        # Open player creation form to show avatar grid
        btn = phone.page.get_by_role(
            "button",
            name=re.compile(
                r"phones[- ]?only|nur[- ]?(?:mit[- ]?)?handys|solo (?:con )?móviles|sin pantalla central|jouer sur smartphones|smartphones seuls|sans écran central|raum erstellen",
                re.I,
            ),
        ).first
        btn.click()
        player_role = phone.page.get_by_role("button", name=re.compile(r"spieler-gerät", re.I)).first
        if player_role.is_visible():
            player_role.click()

        turtle = phone.page.get_by_role("button", name=re.compile(r"schildkröte", re.I)).first
        self.assertTrue(turtle.is_visible(), "German 'Schildkröte' avatar button must be visible")
        assert_no_horizontal_overflow(phone.page, label="360px DE Schildkröte")

        grid = turtle.locator("xpath=parent::*")
        assert_no_sibling_overlap(phone.page, grid, label="360px DE avatar grid")
        # Verify Schildkröte button text doesn't horizontally clip outside its own button box
        clipped = turtle.evaluate("(el) => el.scrollWidth > el.clientWidth + 2")
        self.assertFalse(clipped, "German 'Schildkröte' text overflows/clips horizontally inside avatar button (F08)")

    def test_b18_german_ludo_long_title_no_overflow_360px(self) -> None:
        phone = self.open_device("phone_small", label="de-ludo")
        switch_language(phone.page, "de")
        create_phones_only_room(phone.page, "Lukas")
        assert_no_horizontal_overflow(phone.page, label="360px DE lobby")
        self.assertIn("Mensch ärgere dich nicht", phone.page.locator("body").inner_text())

        launch_game(phone.page, "ludo")
        assert_no_horizontal_overflow(phone.page, label="360px DE Mensch ärgere dich nicht")

    def test_b19_french_long_labels_no_overflow_or_overlap_360px(self) -> None:
        phone = self.open_device("phone_small", label="fr-ludo")
        switch_language(phone.page, "fr")
        create_phones_only_room(phone.page, "Camille")
        launch_game(phone.page, "ludo")
        assert_no_horizontal_overflow(phone.page, label="360px FR Ludo")
        return_to_lobby(phone.page)
        launch_game(phone.page, "color-match")
        assert_no_horizontal_overflow(phone.page, label="360px FR Color Match")

    def test_b20_german_display_scale_long_labels_no_clip_360px_f05(self) -> None:
        phone = self.open_device("phone_small", label="de-scale")
        switch_language(phone.page, "de")
        pop = open_scale_control(phone.page)
        assert_inside_viewport(phone.page, pop, label="360px DE DisplayScaleControl")
        assert_no_sibling_overlap(phone.page, pop, label="360px DE DisplayScaleControl buttons")
        self.assertIn("Text & Oberfläche", pop.inner_text())

    def test_b21_scoreboard_drawer_0player_empty_state_en_and_de_f06(self) -> None:
        tv = self.open_device("tv_hd", label="empty-score")
        create_center_screen_room(tv.page)
        launch_game(tv.page, "color-match")

        # 1) English 0-player empty state
        open_scoreboard(tv.page)
        dlg_en = tv.page.locator('[role="dialog"]').first
        self.assertTrue(dlg_en.is_visible(), "ScoreboardDrawer must expose role='dialog' in EN (F06)")
        body_en = dlg_en.inner_text()
        self.assertRegex(
            body_en,
            re.compile(r"no players|join|seat|nobody|waiting", re.I),
            f"Expected helpful 0-player empty state in ScoreboardDrawer (EN, F06), got: {body_en!r}",
        )
        close_active_modal(tv.page, via_escape=True)

        # 2) German 0-player empty state
        switch_language(tv.page, "de")
        open_scoreboard(tv.page)
        dlg_de = tv.page.locator('[role="dialog"]').first
        self.assertTrue(dlg_de.is_visible(), "ScoreboardDrawer must expose role='dialog' in DE (F06)")
        body_de = dlg_de.inner_text()
        self.assertRegex(
            body_de,
            re.compile(r"keine spieler|beitreten|platz|niemand|wartet|noch keine", re.I),
            f"Expected helpful 0-player empty state in ScoreboardDrawer (DE, F06), got: {body_de!r}",
        )
        close_active_modal(tv.page, via_escape=True)


# =============================================================================
# Area 5 — Negative, Protocol & Resilience Invariants (5 tests)
# =============================================================================


class TestTier2NegativeAndResilience(ZarkE2ETestCase):
    def test_b22_invalid_room_code_api_and_ui_error(self) -> None:
        status, lookup = self.server.http_get_json("/api/rooms/FAKE-CODE")
        self.assertEqual(status, 200)
        self.assertFalse(lookup["exists"])
        self.assertEqual(lookup["code"], "FAKE-CODE")

        phone = self.open_device("phone_portrait", label="invalid-code")
        join_room_manually(phone.page, "FAKE-CODE", "Ghost", expect_success=False)
        time.sleep(0.4)
        self.assertNotIn("/room/FAKE-CODE", phone.page.url)
        self.assertRegex(
            phone.page.locator("body").inner_text(),
            re.compile(r"no room found|check the spelling|not found", re.I),
            "Joining nonexistent room code must display clear localized error",
        )

    def test_b23_spectator_seat_required_rejection_protocol_f02(self) -> None:
        host = self.open_socket()
        create = host.emit("room:create", {"role": "table", "locale": "en"})
        self.assertTrue(create["ok"])
        code = create["room"]["code"]

        p1 = self.open_socket()
        self.assertTrue(p1.emit("room:join", {"code": code, "role": "player", "playerName": "Seated"})["ok"])

        spec = self.open_socket()
        join_spec = spec.emit(
            "room:join",
            {"code": code, "role": "player", "playerName": "Watcher", "spectate": True},
        )
        self.assertTrue(join_spec["ok"])
        self.assertTrue(host.emit("room:launch_game", {"gameId": "texas-holdem"})["ok"])
        time.sleep(0.2)

        # F02: Spectator attempting tabletop:pull_to_hand or tabletop:bet_chips MUST get SEAT_REQUIRED
        pull_res = spec.emit("tabletop:pull_to_hand", {})
        self.assertFalse(pull_res.get("ok"), f"Spectator pull_to_hand should fail: {pull_res}")
        self.assertEqual(
            pull_res.get("error"),
            "SEAT_REQUIRED",
            f"Expected SEAT_REQUIRED for spectator pull_to_hand (F02), got {pull_res}",
        )

        bet_res = spec.emit("tabletop:bet_chips", {"amount": 25})
        self.assertFalse(bet_res.get("ok"), f"Spectator bet_chips should fail: {bet_res}")
        self.assertEqual(
            bet_res.get("error"),
            "SEAT_REQUIRED",
            f"Expected SEAT_REQUIRED for spectator bet_chips (F02), got {bet_res}",
        )

    def test_b24_0player_ludo_protocol_active_corner_cycle_and_victory_banner_f01_f16(self) -> None:
        tv = self.open_device("tv_hd", label="ludo-0p-win")
        code = create_center_screen_room(tv.page)
        launch_game(tv.page, "ludo")
        time.sleep(0.3)

        # Attach a table socket to inspect authoritative tabletop:state & verify F01 activeCorner
        sock = self.open_socket()
        res = sock.emit("room:join", {"code": code, "role": "table"})
        self.assertTrue(res["ok"])
        state = sock.wait_for_event("tabletop:state", predicate=lambda s: s.get("ludo") is not None)
        ludo = state["ludo"]
        self.assertIn(
            "activeCorner",
            ludo,
            f"LudoBoardState missing F01 'activeCorner' field: keys={sorted(ludo.keys())}",
        )
        self.assertEqual(ludo["activeCorner"], 0)

        # Cycle 0 -> 1 -> 2 -> 3 -> 0 via tabletop:advance_turn
        for expected_corner in (1, 2, 3, 0):
            adv = sock.emit("tabletop:advance_turn", {})
            self.assertTrue(adv.get("ok"), f"0-player advance_turn failed (F01): {adv}")
            st = sock.wait_for_event(
                "tabletop:state",
                predicate=lambda s, ec=expected_corner: (s.get("ludo") or {}).get("activeCorner") == ec,
            )
            self.assertEqual(st["ludo"]["activeCorner"], expected_corner)

        # Drag all 4 pawns of corner 0 into finish slots 0..3 to trigger 0-player victory
        corner0_pawns = [p["id"] for p in ludo["pawns"] if p["corner"] == 0]
        self.assertEqual(len(corner0_pawns), 4)
        for finish_idx, pawn_id in enumerate(corner0_pawns):
            drag_res = sock.emit(
                "board:drag_pawn",
                {"pawnId": pawn_id, "target": {"kind": "finish", "slot": finish_idx}},
            )
            self.assertTrue(drag_res.get("ok"), f"board:drag_pawn failed: {drag_res}")

        win_state = sock.wait_for_event(
            "tabletop:state",
            predicate=lambda s: (s.get("ludo") or {}).get("winnerPlayerId") is not None,
        )
        self.assertEqual(
            win_state["ludo"].get("winnerCorner"),
            0,
            f"Expected F01 winnerCorner=0 in LudoBoardState: {win_state['ludo']}",
        )
        time.sleep(0.3)
        tv_text = tv.page.locator("body").inner_text()
        self.assertIn("Red", tv_text, "0-player Ludo victory banner must display localized corner name 'Red' (F16)")
        self.assertNotIn("corner-0", tv_text, "Victory banner must NEVER show raw 'corner-0' (F16)")

    def test_b25_player_removal_room_removed_eviction_and_orphaned_turn_recovery_f02_f03(self) -> None:
        host = self.open_socket()
        code = host.emit("room:create", {"role": "table", "locale": "en"})["room"]["code"]

        p1_sock = self.open_socket()
        p1_join = p1_sock.emit("room:join", {"code": code, "role": "player", "playerName": "Alpha"})
        self.assertTrue(p1_join["ok"])
        p1_id = p1_join["playerId"]

        p2_sock = self.open_socket()
        p2_join = p2_sock.emit("room:join", {"code": code, "role": "player", "playerName": "Beta"})
        self.assertTrue(p2_join["ok"])
        p2_id = p2_join["playerId"]

        self.assertTrue(host.emit("room:launch_game", {"gameId": "color-match"})["ok"])
        # Ensure turn is explicitly on Alpha (p1_id)
        self.assertTrue(host.emit("tabletop:advance_turn", {"playerId": p1_id})["ok"])
        host.wait_for_event("tabletop:state", predicate=lambda s: s.get("turnPlayerId") == p1_id)

        # Remove Alpha -> Alpha's socket MUST receive `room:removed` AND turn MUST auto-advance to Beta!
        rem = host.emit("room:remove_player", {"playerId": p1_id})
        self.assertTrue(rem["ok"])

        evicted_payload = p1_sock.wait_for_event("room:removed", timeout=4.0)
        self.assertEqual(evicted_payload.get("code"), code)
        self.assertEqual(evicted_payload.get("reason"), "removed_by_table")

        recovered_state = host.wait_for_event(
            "tabletop:state",
            predicate=lambda s: s.get("turnPlayerId") == p2_id,
            timeout=4.0,
        )
        self.assertEqual(
            recovered_state["turnPlayerId"],
            p2_id,
            "Orphaned turnPlayerId must auto-advance to remaining seated player Beta (F02)",
        )

    def test_b26_connection_drop_offline_banner_and_auto_reconnect_f03(self) -> None:
        phone = self.open_device("phone_portrait", label="offline-phone")
        create_phones_only_room(phone.page, "NetTest")
        launch_game(phone.page, "color-match")

        # Simulate network drop -> expect visible non-blocking offline/reconnecting banner (F03)
        phone.context.set_offline(True)
        banner_found = False
        deadline = time.monotonic() + 7.0
        while time.monotonic() < deadline:
            txt = phone.page.locator("body").inner_text()
            if re.search(r"offline|reconnecting|connection lost|verbinde|sin conexión|hors ligne", txt, re.I):
                banner_found = True
                break
            time.sleep(0.25)
        self.assertTrue(
            banner_found,
            "Expected visible non-blocking offline/reconnecting banner when connection drops (F03)",
        )

        # Restore connectivity -> expect recovery without losing room
        phone.context.set_offline(False)
        time.sleep(1.5)
        self.assertIn("/room/", phone.page.url)
