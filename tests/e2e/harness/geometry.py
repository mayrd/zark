"""Pure opaque-box DOM & bounding-box geometry assertion helpers."""

from __future__ import annotations

from typing import Any

from playwright.sync_api import Locator, Page


def assert_no_horizontal_overflow(page: Page, label: str = "") -> None:
    """Assert `document.documentElement.scrollWidth <= window.innerWidth + 1`."""
    metrics = page.evaluate(
        """() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            innerWidth: window.innerWidth,
            bodyScrollWidth: document.body ? document.body.scrollWidth : 0,
        })"""
    )
    prefix = f"[{label}] " if label else ""
    if metrics["scrollWidth"] > metrics["innerWidth"] + 1:
        raise AssertionError(
            f"{prefix}Horizontal overflow detected: "
            f"scrollWidth={metrics['scrollWidth']}px > innerWidth={metrics['innerWidth']}px "
            f"(clientWidth={metrics['clientWidth']}px, bodyScrollWidth={metrics['bodyScrollWidth']}px)"
        )


def assert_touch_targets(
    page: Page,
    selector_or_scope: str | Locator | None = None,
    *,
    min_size: float = 48.0,
    primary_selector: str | None = None,
    primary_min: float = 56.0,
    exclude_selector: str | None = None,
    tolerance: float = 0.75,
    label: str = "",
) -> None:
    """Assert visible interactive controls meet REQ-004 / F17 touch target minimums (>=48px / >=56px)."""
    scope_expr = (
        selector_or_scope
        if isinstance(selector_or_scope, str)
        else None
    )
    if isinstance(selector_or_scope, Locator):
        raw_items: list[dict[str, Any]] = selector_or_scope.evaluate(
            """(root, args) => {
                const { excludeSel } = args;
                const nodes = Array.from(root.querySelectorAll('button, a[href], [role="button"], input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"])'));
                return nodes.map((el) => {
                    if (excludeSel && el.closest(excludeSel)) return null;
                    const style = window.getComputedStyle(el);
                    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return null;
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) return null;
                    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
                    return {
                        tag: el.tagName.toLowerCase(),
                        text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 60),
                        width: r.width,
                        height: r.height,
                        disabled: Boolean(el.disabled),
                    };
                }).filter(Boolean);
            }""",
            {"excludeSel": exclude_selector},
        )
    else:
        query = scope_expr or 'button, a[href], [role="button"]'
        raw_items = page.evaluate(
            """(args) => {
                const { query, excludeSel } = args;
                const nodes = Array.from(document.querySelectorAll(query));
                return nodes.map((el) => {
                    if (excludeSel && el.closest(excludeSel)) return null;
                    const style = window.getComputedStyle(el);
                    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return null;
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) return null;
                    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) return null;
                    return {
                        tag: el.tagName.toLowerCase(),
                        text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || '').trim().slice(0, 60),
                        width: r.width,
                        height: r.height,
                        disabled: Boolean(el.disabled),
                    };
                }).filter(Boolean);
            }""",
            {"query": query, "excludeSel": exclude_selector},
        )

    prefix = f"[{label}] " if label else ""
    if not raw_items:
        raise AssertionError(f"{prefix}No visible interactive targets found for touch-target check")

    violations: list[str] = []
    for item in raw_items:
        if item["height"] < min_size - tolerance or item["width"] < min_size - tolerance:
            violations.append(
                f"<{item['tag']}> {item['text']!r}: {item['width']:.1f}x{item['height']:.1f}px (min {min_size}px)"
            )

    if primary_selector:
        primary_loc = page.locator(primary_selector)
        count = primary_loc.count()
        checked_primary = 0
        for idx in range(count):
            el = primary_loc.nth(idx)
            if not el.is_visible():
                continue
            box = el.bounding_box()
            if not box:
                continue
            checked_primary += 1
            if box["height"] < primary_min - tolerance:
                txt = (el.inner_text() or el.get_attribute("aria-label") or "").strip()[:50]
                violations.append(
                    f"PRIMARY {txt!r}: height={box['height']:.1f}px (min {primary_min}px)"
                )
        if checked_primary == 0:
            violations.append(f"Primary selector {primary_selector!r} matched 0 visible elements")

    if violations:
        raise AssertionError(
            f"{prefix}Touch target size violations ({len(violations)}):\n  - "
            + "\n  - ".join(violations[:12])
        )


def assert_inside_viewport(
    page: Page,
    locator: Locator,
    *,
    margin: float = 2.0,
    label: str = "",
) -> dict[str, float]:
    """Assert a visible locator's bounding box stays completely inside the browser viewport."""
    if not locator.is_visible():
        raise AssertionError(f"[{label}] Element is not visible")
    box = locator.bounding_box()
    if box is None:
        raise AssertionError(f"[{label}] Element has no bounding box")
    vp = page.evaluate("() => ({ width: window.innerWidth, height: window.innerHeight })")
    left = box["x"]
    top = box["y"]
    right = box["x"] + box["width"]
    bottom = box["y"] + box["height"]
    prefix = f"[{label}] " if label else ""
    errors: list[str] = []
    if left < -margin:
        errors.append(f"left={left:.1f} < -{margin}")
    if top < -margin:
        errors.append(f"top={top:.1f} < -{margin}")
    if right > vp["width"] + margin:
        errors.append(f"right={right:.1f} > viewport.width={vp['width']} + {margin}")
    if bottom > vp["height"] + margin:
        errors.append(f"bottom={bottom:.1f} > viewport.height={vp['height']} + {margin}")
    if errors:
        raise AssertionError(
            f"{prefix}Element clipped outside viewport ({vp['width']}x{vp['height']}): "
            + ", ".join(errors)
            + f" (box={box})"
        )
    return box


def assert_clickable_via_element_from_point(
    page: Page,
    locator: Locator,
    label: str = "",
) -> None:
    """Probe `document.elementFromPoint` at element center to ensure no z-index occlusion."""
    prefix = f"[{label}] " if label else ""
    if not locator.is_visible():
        raise AssertionError(f"{prefix}Target element is not visible for elementFromPoint probe")
    result = locator.evaluate(
        """(el) => {
            const r = el.getBoundingClientRect();
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const hit = document.elementFromPoint(cx, cy);
            const ok = Boolean(hit && (hit === el || el.contains(hit) || hit.contains(el) && window.getComputedStyle(hit).pointerEvents === 'none'));
            const strictOk = Boolean(hit && (hit === el || el.contains(hit)));
            return {
                strictOk,
                ok,
                cx,
                cy,
                rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
                targetText: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 60),
                hitTag: hit ? hit.tagName.toLowerCase() : null,
                hitClass: hit ? String(hit.className || '').slice(0, 80) : null,
                hitText: hit ? (hit.innerText || hit.getAttribute('aria-label') || '').trim().slice(0, 60) : null,
                hitZIndex: hit ? window.getComputedStyle(hit).zIndex : null,
            };
        }"""
    )
    if not result["strictOk"]:
        raise AssertionError(
            f"{prefix}Element {result['targetText']!r} is occluded at center "
            f"({result['cx']:.1f}, {result['cy']:.1f}) by <{result['hitTag']} "
            f"class={result['hitClass']!r} z-index={result['hitZIndex']!r} text={result['hitText']!r}>"
        )


def assert_no_sibling_overlap(
    page: Page,
    container_locator: Locator,
    *,
    selector: str = "button",
    tolerance: float = 1.5,
    label: str = "",
) -> None:
    """Assert visible sibling buttons inside `container_locator` do not overlap each other."""
    overlaps = container_locator.evaluate(
        """(root, args) => {
            const { sel, tol } = args;
            const els = Array.from(root.querySelectorAll(sel)).filter((el) => {
                const st = window.getComputedStyle(el);
                if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
                const r = el.getBoundingClientRect();
                return r.width > 1 && r.height > 1;
            });
            const rects = els.map((el) => {
                const r = el.getBoundingClientRect();
                return {
                    text: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 40),
                    left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                };
            });
            const pairs = [];
            for (let i = 0; i < rects.length; i++) {
                for (let j = i + 1; j < rects.length; j++) {
                    const a = rects[i], b = rects[j];
                    const xOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                    const yOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                    if (xOverlap > tol && yOverlap > tol) {
                        pairs.push(`${a.text} overlaps ${b.text} by ${xOverlap.toFixed(1)}x${yOverlap.toFixed(1)}px`);
                    }
                }
            }
            return pairs;
        }""",
        {"sel": selector, "tol": tolerance},
    )
    prefix = f"[{label}] " if label else ""
    if overlaps:
        raise AssertionError(
            f"{prefix}Sibling overlap detected ({len(overlaps)} pairs):\n  - "
            + "\n  - ".join(overlaps[:8])
        )


def assert_hand_first_and_last_unclipped(
    page: Page,
    expected_min_cards: int,
    *,
    label: str = "",
) -> dict[str, Any]:
    """Verify multi-card private hand scrolls to card #1 and last card with zero clipping (F14).

    Specifically catches the `justify-center + overflow-x-auto` left-clipping bug and top-clearance
    clipping at high `itemScale` (1.0x and 1.5x).
    """
    prefix = f"[{label}] " if label else ""
    result = page.evaluate(
        """(minCards) => {
            // Find the horizontal scrollable container holding hand cards.
            const candidates = Array.from(document.querySelectorAll('div, section')).filter((el) => {
                const st = window.getComputedStyle(el);
                const ox = st.overflowX;
                if (ox !== 'auto' && ox !== 'scroll') return false;
                const r = el.getBoundingClientRect();
                return r.width > 120 && r.height >= 70;
            });

            let scroller = null;
            let cards = [];
            for (const cand of candidates) {
                // Cards inside PrivateHandTray are positioned/clickable elements inside the scroller.
                const directItems = Array.from(cand.querySelectorAll('[data-card-id], [role="button"], button')).filter((c) => {
                    const cr = c.getBoundingClientRect();
                    return cr.width >= 40 && cr.height >= 60;
                });
                // Fallback: direct children of an inner flex wrapper (like `w-max flex`)
                let found = directItems;
                if (found.length < minCards) {
                    const inner = cand.firstElementChild && cand.children.length === 1 ? cand.firstElementChild : cand;
                    found = Array.from(inner.children).filter((c) => {
                        const cr = c.getBoundingClientRect();
                        return cr.width >= 40 && cr.height >= 60;
                    });
                }
                if (found.length >= minCards && found.length > cards.length) {
                    scroller = cand;
                    cards = found;
                }
            }

            if (!scroller || cards.length < minCards) {
                return {
                    ok: false,
                    reason: `Could not locate horizontal hand scroller with >= ${minCards} cards (best found: ${cards.length})`,
                };
            }

            const sr = scroller.getBoundingClientRect();
            const handContainer = scroller.closest('section') || scroller.parentElement || scroller;
            const hr = handContainer.getBoundingClientRect();
            const scrollerOverflowY = window.getComputedStyle(scroller).overflowY;
            const topLimit = scrollerOverflowY === 'visible' ? Math.min(sr.top, hr.top) : sr.top;

            // 1) Scroll all the way to the left (0) and inspect card #1
            scroller.scrollLeft = 0;
            const first = cards[0];
            const r1 = first.getBoundingClientRect();
            const firstLeftOk = r1.left >= sr.left - 2;
            const firstTopOk = r1.top >= topLimit - 2;
            const c1x = Math.max(sr.left + 4, Math.min(sr.right - 4, r1.left + Math.min(r1.width * 0.35, 24)));
            const c1y = r1.top + r1.height * 0.5;
            const hit1 = document.elementFromPoint(c1x, c1y);
            const firstClickable = Boolean(hit1 && (hit1 === first || first.contains(hit1)));

            // 2) Scroll all the way to the right and inspect the last card
            const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
            scroller.scrollLeft = maxScroll;
            const last = cards[cards.length - 1];
            const rN = last.getBoundingClientRect();
            const lastRightOk = rN.right <= sr.right + 2;
            const lastTopOk = rN.top >= topLimit - 2;
            const cNx = Math.max(sr.left + 4, Math.min(sr.right - 4, rN.left + rN.width * 0.5));
            const cNy = rN.top + rN.height * 0.5;
            const hitN = document.elementFromPoint(cNx, cNy);
            const lastClickable = Boolean(hitN && (hitN === last || last.contains(hitN)));

            // Check touch-action on first card so horizontal scrolling isn't trapped
            const firstTouchAction = window.getComputedStyle(first).touchAction;

            return {
                ok: firstLeftOk && firstTopOk && firstClickable && lastRightOk && lastTopOk && lastClickable,
                cardCount: cards.length,
                scrollWidth: scroller.scrollWidth,
                clientWidth: scroller.clientWidth,
                maxScroll,
                scrollerOverflowY,
                topLimit,
                scrollerRect: { left: sr.left, right: sr.right, top: sr.top, bottom: sr.bottom },
                firstRect: { left: r1.left, right: r1.right, top: r1.top, bottom: r1.bottom, width: r1.width, height: r1.height },
                lastRect: { left: rN.left, right: rN.right, top: rN.top, bottom: rN.bottom, width: rN.width, height: rN.height },
                firstLeftOk,
                firstTopOk,
                firstClickable,
                lastRightOk,
                lastTopOk,
                lastClickable,
                firstTouchAction,
            };
        }""",
        expected_min_cards,
    )
    if not result.get("ok"):
        raise AssertionError(f"{prefix}Multi-card hand clipping/scrollability failure: {result}")
    return result


def assert_ludo_square_and_single_viewport(
    page: Page,
    *,
    is_phones_only: bool = True,
    label: str = "",
) -> dict[str, Any]:
    """Verify Ludo 11x11 board is 1:1 square and (in Phones-Only) fits cleanly in single viewport."""
    prefix = f"[{label}] " if label else ""
    info = page.evaluate(
        r"""() => {
            // Find the 11x11 Ludo board square grid (has grid-cols-11 or aspect-square containing 4 home corners)
            const grids = Array.from(document.querySelectorAll('div')).filter((el) => {
                const cls = String(el.className || '');
                const st = window.getComputedStyle(el);
                const r = el.getBoundingClientRect();
                if (r.width < 120 || r.height < 120) return false;
                if (cls.includes('aspect-square')) return true;
                if (st.display === 'grid' && st.gridTemplateColumns.split(' ').length === 11) return true;
                return false;
            });
            // Prefer the largest visible square Ludo board container
            grids.sort((a, b) => {
                const ra = a.getBoundingClientRect();
                const rb = b.getBoundingClientRect();
                return (rb.width * rb.height) - (ra.width * ra.height);
            });
            const board = grids[0] || null;
            const br = board ? board.getBoundingClientRect() : null;

            // Count visible Roll Die & Next Turn buttons to detect duplicate toolbars (F16)
            const allButtons = Array.from(document.querySelectorAll('button')).filter((b) => {
                const st = window.getComputedStyle(b);
                const r = b.getBoundingClientRect();
                return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
            });
            const rollRe = /roll die|würfeln|lanzar dado|lancer le dé|tirar dado/i;
            const nextTurnRe = /next turn|nächster zug|\bweiter\b|siguiente|tour suivant|suivant/i;
            const rollButtons = allButtons.filter((b) => rollRe.test((b.innerText || b.getAttribute('aria-label') || '').trim()));
            const nextTurnButtons = allButtons.filter((b) => nextTurnRe.test((b.innerText || b.getAttribute('aria-label') || '').trim()));

            return {
                found: Boolean(br),
                innerWidth: window.innerWidth,
                innerHeight: window.innerHeight,
                scrollHeight: document.documentElement.scrollHeight,
                scrollWidth: document.documentElement.scrollWidth,
                boardRect: br ? { left: br.left, top: br.top, right: br.right, bottom: br.bottom, width: br.width, height: br.height } : null,
                rollButtonCount: rollButtons.length,
                nextTurnButtonCount: nextTurnButtons.length,
                rollBottoms: rollButtons.map((b) => b.getBoundingClientRect().bottom),
            };
        }"""
    )
    if not info["found"] or info["boardRect"] is None:
        raise AssertionError(f"{prefix}Ludo 11x11 board not found on page")

    br = info["boardRect"]
    aspect_diff = abs(br["width"] - br["height"])
    if aspect_diff > 3.5:
        raise AssertionError(
            f"{prefix}Ludo board is not 1:1 square: width={br['width']:.1f}px, height={br['height']:.1f}px (diff={aspect_diff:.1f}px)"
        )

    if is_phones_only:
        if info["rollButtonCount"] > 1:
            raise AssertionError(
                f"{prefix}Duplicate Roll Die controls in Phones-Only Ludo: found {info['rollButtonCount']} visible Roll Die buttons (expected <= 1)"
            )
        if info["nextTurnButtonCount"] > 1:
            raise AssertionError(
                f"{prefix}Duplicate Next Turn controls in Phones-Only Ludo: found {info['nextTurnButtonCount']} visible Next Turn buttons (expected <= 1)"
            )
        # Single-viewport fit: entire Ludo play area should not require deep vertical scrolling
        if info["scrollHeight"] > info["innerHeight"] + 28:
            raise AssertionError(
                f"{prefix}Phones-Only Ludo overflows single viewport vertically: "
                f"scrollHeight={info['scrollHeight']}px > innerHeight={info['innerHeight']}px "
                f"(board={br['width']:.0f}x{br['height']:.0f}px)"
            )
        if info["innerHeight"] > info["innerWidth"]:
            # Portrait phone: board height should stay compact (<= 58% of viewport) leaving room for controller
            if br["height"] > info["innerHeight"] * 0.58:
                raise AssertionError(
                    f"{prefix}Phones-Only portrait Ludo board too tall ({br['height']:.1f}px > 58% of {info['innerHeight']}px)"
                )

    return info
