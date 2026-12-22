"""Resilient opaque-box Playwright page-object helpers bridging baseline & M2–M5 UX contracts."""

from __future__ import annotations

import re
import time

from playwright.sync_api import Locator, Page


ROOM_CODE_EXTRACT_RE = re.compile(r"\b([A-Z]{2,}-[A-Z]{2,}(?:-\d{2})?)\b")

# Regex patterns covering EN / DE / ES / FR across baseline + M2–M5 copy
RE_OPTIONS = re.compile(r"options|optionen|opciones", re.I)
RE_CLOSE = re.compile(r"\b(close|schließen|cerrar|fermer)\b", re.I)
RE_SCALE_TRIGGER = re.compile(
    r"\bAa\b|text & item size|text- & kartengröße|tamaño de texto|taille du texte|display size|anzeigegröße|tamaño de pantalla|taille d'affichage",
    re.I,
)
RE_CREATE_ROOM = re.compile(r"create room|raum erstellen|crear sala|créer une salle", re.I)
RE_START_CENTER = re.compile(
    r"start center screen|center (table )?screen|tisch[- ]?bildschirm|zentral\w*[- ]?bildschirm|pantalla central|écran central",
    re.I,
)
RE_PHONES_ONLY = re.compile(
    r"phones[- ]?only|play phones[- ]?only|nur[- ]?(?:mit[- ]?)?handys|solo (?:con )?móviles|sin pantalla central|jouer sur smartphones|smartphones seuls|sans écran central",
    re.I,
)
RE_PLAYER_DEVICE = re.compile(
    r"player device|spieler[- ]?gerät|teléfono de jugador|appareil joueur",
    re.I,
)
RE_JOIN_ROOM = re.compile(
    r"join (a )?room|join table|raum beitreten|tisch beitreten|unirse a (una sala|la mesa)|rejoindre (une salle|la table)",
    re.I,
)
RE_JOIN_SUBMIT = re.compile(r"^(join room|join table|beitreten|unirse|rejoindre)$", re.I)
RE_BACK_TO_LOBBY = re.compile(
    r"back to lobby|zurück zur lobby|volver a la sala|retour au salon|\blobby\b|^(?:←\s*)?(back|zurück|volver|retour|lobby|sala|salon)$",
    re.I,
)
RE_LOBBY_CONFIRM = re.compile(
    r"lobby|confirm|tap again|click again|nochmal|erneut|tippen|confirmar|toca|pulsa|confirmer|touchez|appuyez|encore|volver|sala|retour|salon|sure",
    re.I,
)
RE_RESUME_GAME = re.compile(
    r"resume|fortsetzen|weiterspielen|reanudar|reprendre",
    re.I,
)
RE_SCOREBOARD = re.compile(r"^(score|scores|punkte|puntos)$|scoreboard|punktestand", re.I)
RE_DIAGNOSTICS = re.compile(
    r"connection diagnostics|verbindungs-diagnose|diagnóstico de conexión|diagnostic réseau|diagnostics",
    re.I,
)
RE_TABLE_CONTROLS = re.compile(
    r"table tools|table controls|tisch-?menü|tisch-?steuerung|controles(?: de mesa)?|outils table|contrôles de table",
    re.I,
)
RE_QR_BUTTON = re.compile(r"qr|invite|einladen|invitar|inviter", re.I)

GAME_TITLE_REGEXES: dict[str, re.Pattern[str]] = {
    "ludo": re.compile(r"ludo|mensch ärgere|parchís|petits chevaux", re.I),
    "yahtzee": re.compile(r"yahtzee|kniffel|yams|generala", re.I),
    "word-agents": re.compile(r"word agents|wort-agenten|agentes|agents secrets", re.I),
    "tile-rummy": re.compile(r"tile rummy|zahlen-rommé|rummy de fichas|rami de tuiles", re.I),
    "skyjo": re.compile(r"\bskyjo\b", re.I),
    "ticket-to-ride": re.compile(r"zug um zug|ticket to ride|aventureros al tren|aventuriers du rail", re.I),
    "color-match": re.compile(r"color match|farbmatch", re.I),
    "texas-holdem": re.compile(r"texas hold'em|hold'em", re.I),
    "mau-mau": re.compile(r"mau-mau|crazy eights|ocho loco|8 américain", re.I),
    "rummy": re.compile(r"^(?!.*(tile|zahlen|fichas|tuiles)).*(rummy|rommé|rami)", re.I),
    "canasta": re.compile(r"canasta", re.I),
    "skat": re.compile(r"\bskat\b", re.I),
    "doppelkopf": re.compile(r"doppelkopf", re.I),
    "wizard": re.compile(r"wizard", re.I),
    "sandbox": re.compile(r"freeplay|freier kartentisch|mesa libre|table libre", re.I),
}

THEME_REGEXES: dict[str, re.Pattern[str]] = {
    "walnut": re.compile(r"walnut|walnuss|nogal|noyer", re.I),
    "sunlit": re.compile(r"sunlit|ahorn|arce|érable", re.I),
    "midnight": re.compile(r"midnight|mitternacht|terciopelo|velours", re.I),
}

PRESET_REGEXES: dict[str, re.Pattern[str]] = {
    "compact": re.compile(r"compact|kompakt|compacto", re.I),
    "default": re.compile(r"default|normal", re.I),
    "large": re.compile(r"^(large|groß|grande|grand)(?:\s|$)", re.I),
    "tv": re.compile(r"\btv\b", re.I),
}

AVATAR_REGEXES: dict[str, re.Pattern[str]] = {
    "fox": re.compile(r"^(fox|fuchs|zorro|renard)$", re.I),
    "owl": re.compile(r"^(owl|eule|búho|hibou)$", re.I),
    "bear": re.compile(r"^(bear|bär|oso|ours)$", re.I),
    "cat": re.compile(r"^(cat|katze|gato|chat)$", re.I),
    "turtle": re.compile(r"^(turtle|schildkröte|tortuga|tortue)$", re.I),
    "star": re.compile(r"^(star|stern|estrella|étoile)$", re.I),
    "crown": re.compile(r"^(crown|krone|corona|couronne)$", re.I),
    "rocket": re.compile(r"^(rocket|rakete|cohete|fusée)$", re.I),
}


def _find_visible(locator: Locator) -> Locator | None:
    count = locator.count()
    for idx in range(count):
        item = locator.nth(idx)
        try:
            if item.is_visible():
                return item
        except Exception:
            continue
    return None


def _nickname_input(page: Page) -> Locator:
    by_placeholder = page.locator(
        'input[placeholder*="Alex"], input[placeholder*="Lukas"], '
        'input[placeholder*="Sofía"], input[placeholder*="Camille"]'
    )
    found = _find_visible(by_placeholder)
    if found is not None:
        return found
    return page.get_by_label(re.compile(r"your name|dein name|tu nombre|votre prénom", re.I)).first


def _room_code_input(page: Page) -> Locator:
    by_placeholder = page.locator(
        'input[placeholder*="FOX"], input[placeholder*="FUCHS"], '
        'input[placeholder*="ZORRO"], input[placeholder*="RENARD"]'
    )
    found = _find_visible(by_placeholder)
    if found is not None:
        return found
    return page.get_by_label(
        re.compile(r"room code|raumcode|código de sala|code de la salle", re.I)
    ).first


def switch_language(page: Page, locale: str, *, require_direct_visible: bool = False) -> None:
    """Switch UI language to `'en' | 'de' | 'es' | 'fr'` via visible switcher (or Options fallback)."""
    code_upper = locale.upper()
    lang_re = re.compile(rf"(?:^|\(){code_upper}(?:\)|$)")
    direct_btn = _find_visible(page.get_by_role("button", name=lang_re))
    if direct_btn is not None:
        direct_btn.click()
        page.wait_for_function(
            f"() => document.documentElement.lang === {locale!r}",
            timeout=5000,
        )
        return

    if require_direct_visible:
        raise AssertionError(
            f"Expected directly visible LanguageSwitcher button {code_upper!r} without opening Options drawer"
        )

    drawer = open_options(page)
    opt_btn = _find_visible(drawer.get_by_role("button", name=lang_re))
    if opt_btn is None:
        opt_btn = _find_visible(page.get_by_role("button", name=lang_re))
    if opt_btn is None:
        raise AssertionError(f"Language button {code_upper!r} not found even inside Options drawer")
    opt_btn.click()
    page.wait_for_function(
        f"() => document.documentElement.lang === {locale!r}",
        timeout=5000,
    )
    close_active_modal(page)


def extract_room_code(page: Page) -> str:
    """Extract active spoken room code from URL `/room/<CODE>` or visible room badge."""
    m = re.search(r"/room/([A-Z]{2,}-[A-Z]{2,}(?:-\d{2})?)", page.url)
    if m:
        return m.group(1)
    body_text = page.locator("body").inner_text()
    m2 = ROOM_CODE_EXTRACT_RE.search(body_text)
    if m2:
        return m2.group(1)
    raise AssertionError(f"Could not extract room code from url={page.url!r}")


def wait_for_room_entered(page: Page, timeout_ms: int = 8000) -> str:
    """Wait until URL transitions to `/room/<CODE>` and return the canonical room code."""
    page.wait_for_function(
        r"() => /\/room\/[A-Z]{2,}-[A-Z]{2,}(?:-\d{2})?/.test(window.location.pathname)",
        timeout=timeout_ms,
    )
    return extract_room_code(page)


def create_center_screen_room(page: Page) -> str:
    """Create a new room as a Center Table Screen (`role === 'table'`) and return room code."""
    # Check if already on /room/<CODE> (e.g., auto-created by /table or /host route)
    if re.search(r"/room/[A-Z]{2,}-[A-Z]{2,}", page.url):
        return extract_room_code(page)

    # M3 1-tap "Start Center Screen" button if present
    direct_center = _find_visible(page.get_by_role("button", name=RE_START_CENTER))
    if direct_center is not None:
        direct_center.click()
        # Either immediately creates room OR opens a create form with Center Screen selected
        deadline = time.monotonic() + 2.5
        while time.monotonic() < deadline:
            if re.search(r"/room/[A-Z]{2,}-[A-Z]{2,}", page.url):
                return extract_room_code(page)
            submit = _find_visible(page.locator('form button[type="submit"]'))
            if submit is not None:
                submit.click()
                return wait_for_room_entered(page)
            time.sleep(0.1)
        return wait_for_room_entered(page)

    # Baseline 2-step Create Room flow
    create_btn = _find_visible(page.get_by_role("button", name=RE_CREATE_ROOM))
    if create_btn is None:
        raise AssertionError("Could not locate Create Room / Start Center Screen button on Start Screen")
    create_btn.click()

    # Ensure Center Table Screen role is selected if toggle is shown
    role_table = _find_visible(page.get_by_role("button", name=RE_START_CENTER))
    if role_table is not None:
        role_table.click()

    submit = _find_visible(page.locator('form button[type="submit"]'))
    if submit is None:
        submit = _find_visible(page.get_by_role("button", name=RE_CREATE_ROOM))
    if submit is None:
        raise AssertionError("Could not locate Create Room submit button")
    submit.click()
    return wait_for_room_entered(page)


def create_phones_only_room(
    page: Page,
    name: str,
    *,
    avatar: str | None = None,
) -> str:
    """Create a Phones-Only room (`role === 'player'`, `tableScreenCount === 0`) and return code."""
    phones_btn = _find_visible(page.get_by_role("button", name=RE_PHONES_ONLY))
    if phones_btn is not None:
        phones_btn.click()
    else:
        create_btn = _find_visible(page.get_by_role("button", name=RE_CREATE_ROOM))
        if create_btn is None:
            raise AssertionError("Could not locate Create Room / Phones-Only button")
        create_btn.click()
        role_player = _find_visible(page.get_by_role("button", name=RE_PLAYER_DEVICE))
        if role_player is not None:
            role_player.click()

    # If role selector still visible and not yet in player mode, select Player Device
    if _find_visible(page.locator('input[placeholder*="Alex"], input[placeholder*="Lukas"], input[placeholder*="Sofía"], input[placeholder*="Camille"]')) is None:
        role_player = _find_visible(page.get_by_role("button", name=RE_PLAYER_DEVICE))
        if role_player is not None:
            role_player.click()

    nick = _nickname_input(page)
    nick.fill(name)

    if avatar:
        av_btn = _find_visible(page.get_by_role("button", name=AVATAR_REGEXES[avatar]))
        if av_btn is None:
            raise AssertionError(f"Avatar button {avatar!r} not found")
        av_btn.click()

    submit = _find_visible(page.locator('form button[type="submit"]'))
    if submit is None:
        raise AssertionError("Could not locate submit button to create Phones-Only room")
    submit.click()
    return wait_for_room_entered(page)


def join_room_via_url(
    page: Page,
    base_url: str,
    code: str,
    name: str,
    *,
    path_prefix: str = "/join",
    spectate: bool = False,
    as_table: bool = False,
    avatar: str | None = None,
) -> str:
    """Navigate directly to `/join/:code` or `/room/:code` and complete join flow."""
    prefix = path_prefix.rstrip("/")
    page.goto(f"{base_url.rstrip('/')}{prefix}/{code}", wait_until="domcontentloaded")
    page.wait_for_selector("#root > *", timeout=8000)

    if as_table:
        switch_table = _find_visible(page.get_by_role("button", name=RE_START_CENTER))
        if switch_table is None:
            raise AssertionError("Could not find button to join as Center Table Screen")
        switch_table.click()
    else:
        nick = _nickname_input(page)
        nick.wait_for(state="visible", timeout=5000)
        nick.fill(name)
        if avatar:
            av_btn = _find_visible(page.get_by_role("button", name=AVATAR_REGEXES[avatar]))
            if av_btn is None:
                raise AssertionError(f"Avatar button {avatar!r} not found on Join form")
            av_btn.click()
        if spectate:
            checkbox = _find_visible(page.locator('input[type="checkbox"]'))
            if checkbox is None:
                raise AssertionError("Could not locate spectate checkbox on Join form")
            checkbox.check()

    submit = _find_visible(page.locator('form button[type="submit"]'))
    if submit is None:
        submit = _find_visible(page.get_by_role("button", name=RE_JOIN_SUBMIT))
    if submit is None:
        raise AssertionError("Could not locate Join submit button")
    submit.click()
    return wait_for_room_entered(page)


def join_room_manually(
    page: Page,
    raw_code: str,
    name: str,
    *,
    spectate: bool = False,
    as_table: bool = False,
    expect_success: bool = True,
) -> str | None:
    """From Start Screen (`/`), open Join Room form, enter `raw_code` + `name`, and submit."""
    join_card = _find_visible(page.get_by_role("button", name=RE_JOIN_ROOM))
    if join_card is not None:
        join_card.click()

    if as_table:
        role_table = _find_visible(page.get_by_role("button", name=RE_START_CENTER))
        if role_table is not None:
            role_table.click()

    code_input = _room_code_input(page)
    code_input.wait_for(state="visible", timeout=5000)
    code_input.fill(raw_code)

    if not as_table:
        nick = _nickname_input(page)
        nick.fill(name)
        if spectate:
            checkbox = _find_visible(page.locator('input[type="checkbox"]'))
            if checkbox is not None:
                checkbox.check()

    submit = _find_visible(page.locator('form button[type="submit"]'))
    if submit is None:
        raise AssertionError("Could not locate manual Join submit button")
    submit.click()

    if expect_success:
        return wait_for_room_entered(page)
    return None


def _wait_for_tabletop_active(page: Page, timeout_ms: int = 8000) -> None:
    """Wait until Lobby Game Library disappears AND a genuine tabletop-only marker is visible."""
    page.wait_for_function(
        """() => {
            const text = document.body.innerText || '';
            const hasLobbyLibrary = /game library|spiele-bibliothek|biblioteca de juegos|bibliothèque de jeux/i.test(text);
            if (hasLobbyLibrary) return false;
            if (document.querySelector('[data-ludo-board], [data-yahtzee-board], [data-word-agents-board], [data-tile-rummy-board], [data-skyjo-board], [data-yahtzee-phone], [data-word-agents-phone], [data-tile-rummy-phone], [data-skyjo-phone]')) return true;
            const hasTabletopCopy = /back to lobby|zurück zur lobby|volver a la sala|retour au salon|roll die|würfeln|lanzar dado|tirar dado|lancer le dé|next turn|nächster zug|\\bweiter\\b|siguiente|suivant|draw card|karte ziehen|robar carta|piocher|new round|neue runde|nueva ronda|nouvelle manche|sort hand|sortieren|ordenar|trier|table tools|table controls|tisch-?menü|tisch-?steuerung|controles(?: de mesa)?|outils table|contrôles de table/i.test(text);
            if (hasTabletopCopy) return true;
            const hasCompactBack = Array.from(document.querySelectorAll('button')).some((b) => {
                const r = b.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return false;
                const lbl = (b.innerText || b.getAttribute('aria-label') || '').trim();
                return /^(?:←\\s*)?(back|zurück|volver|retour|lobby|sala|salon)$/i.test(lbl);
            });
            if (hasCompactBack) return true;
            return Array.from(document.querySelectorAll('div')).some((el) => {
                const cls = String(el.className || '');
                const r = el.getBoundingClientRect();
                return r.width >= 120 && r.height >= 120 && cls.includes('aspect-square');
            });
        }""",
        timeout=timeout_ms,
    )


def resolve_modal_panel(page: Page, dialog: Locator) -> Locator:
    """If `dialog` is a full-viewport fixed backdrop wrapper, return its inner modal panel."""
    is_backdrop = dialog.evaluate(
        """(el) => {
            const st = window.getComputedStyle(el);
            const r = el.getBoundingClientRect();
            const fillsVp = r.width >= window.innerWidth - 4 && r.height >= window.innerHeight - 4;
            return st.position === 'fixed' && fillsVp && el.children.length > 0;
        }"""
    )
    if is_backdrop:
        zark_panel = _find_visible(dialog.locator(".zark-panel"))
        if zark_panel is not None:
            return zark_panel
        first_child = _find_visible(dialog.locator("> *"))
        if first_child is not None:
            return first_child
    return dialog


def launch_game(page: Page, game_id: str) -> None:
    """From LobbyView, click the game card for `game_id` and wait for tabletop phase."""
    if game_id not in GAME_TITLE_REGEXES:
        raise ValueError(f"Unknown game_id {game_id!r}")
    pattern = GAME_TITLE_REGEXES[game_id]
    # Make sure Game Library is shown (not seating mode)
    show_lib = _find_visible(
        page.get_by_role(
            "button",
            name=re.compile(r"show game library|spiele-bibliothek zeigen|ver biblioteca|voir les jeux", re.I),
        )
    )
    if show_lib is not None:
        show_lib.click()

    card = _find_visible(page.locator(f'[data-launch-game="{game_id}"]'))
    if card is None:
        all_btn = _find_visible(
            page.get_by_role("button", name=re.compile(r"all games|alle spiele|todos|tous les jeux", re.I))
        )
        if all_btn is not None:
            all_btn.click()
        card = _find_visible(page.locator(f'[data-launch-game="{game_id}"]'))
    if card is None:
        card = _find_visible(page.get_by_role("button", name=pattern))
    if card is None:
        raise AssertionError(f"Game launch card for {game_id!r} not found in Lobby")
    card.click()
    _wait_for_tabletop_active(page, timeout_ms=8000)
    time.sleep(0.2)


def open_options(page: Page) -> Locator:
    """Open `TableOptionsDrawer` via visible Options button and return its container Locator."""
    btn = _find_visible(page.get_by_role("button", name=RE_OPTIONS))
    if btn is None:
        # Mobile icon button fallback using title/aria-label
        btn = _find_visible(page.locator('button[title*="Option"], button[aria-label*="Option"]'))
    if btn is None:
        raise AssertionError("Could not find Options button")
    btn.click()
    page.wait_for_function(
        """() => {
            if (document.querySelector('[role="dialog"]')) return true;
            return /walnut|walnuss|nogal|noyer|sunlit|ahorn|arce|érable/i.test(document.body.innerText);
        }""",
        timeout=5000,
    )
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    overlay = _find_visible(
        page.locator(".fixed.inset-0").filter(
            has=page.get_by_role("button", name=THEME_REGEXES["walnut"])
        )
    )
    if overlay is not None:
        return resolve_modal_panel(page, overlay)
    return resolve_modal_panel(page, page.locator(".fixed.inset-0").last)


def close_active_modal(page: Page, *, via_escape: bool = False) -> None:
    """Close currently open modal/drawer via `Escape` or Close button."""
    if via_escape:
        page.keyboard.press("Escape")
        time.sleep(0.2)
        return
    close_btn = _find_visible(page.get_by_role("button", name=RE_CLOSE))
    if close_btn is not None:
        close_btn.click()
        time.sleep(0.2)
        return
    page.keyboard.press("Escape")
    time.sleep(0.2)


def select_theme(page: Page, theme: str, *, close_after: bool = True) -> None:
    """Switch theme (`walnut` | `sunlit` | `midnight`) via Options drawer."""
    if theme not in THEME_REGEXES:
        raise ValueError(f"Unknown theme {theme!r}")
    theme_btn = _find_visible(page.get_by_role("button", name=THEME_REGEXES[theme]))
    opened_here = False
    if theme_btn is None:
        drawer = open_options(page)
        opened_here = True
        theme_btn = _find_visible(drawer.get_by_role("button", name=THEME_REGEXES[theme]))
    if theme_btn is None:
        raise AssertionError(f"Theme button for {theme!r} not visible inside Options")
    theme_btn.click()
    page.wait_for_function(
        f"() => document.documentElement.dataset.theme === {theme!r}",
        timeout=5000,
    )
    if opened_here and close_after:
        close_active_modal(page)


def find_scale_trigger(page: Page) -> Locator | None:
    """Locate the visible `DisplayScaleControl` trigger button (by accessible name or `'Aa'` text)."""
    trigger = _find_visible(page.get_by_role("button", name=RE_SCALE_TRIGGER))
    if trigger is not None:
        return trigger
    return _find_visible(page.locator("button").filter(has_text=re.compile(r"\bAa\b")))


def open_scale_control(page: Page) -> Locator:
    """Open `DisplayScaleControl` popover via the universal `Aa` trigger button."""
    trigger = find_scale_trigger(page)
    if trigger is None:
        raise AssertionError("Could not find DisplayScaleControl trigger button ('Aa' / Text & Item Size)")
    trigger.click()
    # Wait specifically for the display-scale panel title or a visible scale dialog
    page.wait_for_function(
        """() => {
            const dlg = document.querySelector('[role="dialog"]');
            if (dlg && dlg.getBoundingClientRect().width > 0) return true;
            return /text & item size|text- & kartengröße|tamaño de texto|taille du texte/i.test(document.body.innerText);
        }""",
        timeout=4000,
    )
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    title = page.get_by_text(
        re.compile(r"text & item size|text- & kartengröße|tamaño de texto|taille du texte", re.I)
    ).first
    return title.locator("xpath=ancestor::div[contains(@class,'rounded')][1]")


def apply_scale_preset(page: Page, preset: str) -> None:
    """Apply `'compact' | 'default' | 'large' | 'tv'` preset via DisplayScaleControl or Options."""
    if preset not in PRESET_REGEXES:
        raise ValueError(f"Unknown preset {preset!r}")
    pattern = PRESET_REGEXES[preset]

    # Try DisplayScaleControl trigger first, fallback to Options drawer
    trigger = find_scale_trigger(page)
    opened_options = False
    if trigger is not None:
        container = open_scale_control(page)
    else:
        container = open_options(page)
        opened_options = True

    btn = _find_visible(container.get_by_role("button", name=pattern))
    if btn is None:
        raise AssertionError(f"Scale preset button {preset!r} not found inside scale container")
    btn.click()
    time.sleep(0.15)

    if opened_options:
        close_active_modal(page)
    elif trigger is not None:
        try:
            page.keyboard.press("Escape")
            time.sleep(0.1)
            if _find_visible(container.get_by_role("button", name=pattern)) is not None:
                trigger.click()
        except Exception:
            pass


def set_scale_extremes(
    page: Page,
    target_text_pct: int = 160,
    target_item_pct: int = 200,
) -> tuple[float, float]:
    """Use real UI `+`/`-` buttons inside DisplayScaleControl or Options to reach target scales."""
    trigger = find_scale_trigger(page)
    opened_options = False
    if trigger is not None:
        container = open_scale_control(page)
    else:
        container = open_options(page)
        opened_options = True

    bigger_re = re.compile(r"bigger|größer|más grande|plus grand|increase|vergrößern|aumentar|agrandir", re.I)
    smaller_re = re.compile(r"smaller|kleiner|más pequeño|plus petit|decrease|verkleinern|reducir|réduire", re.I)
    plus_sym_re = re.compile(r"^\+$")
    minus_sym_re = re.compile(r"^[-−]$")

    def _current_scales() -> tuple[float, float]:
        vals = page.evaluate(
            """() => ({
                text: parseFloat(window.localStorage.getItem('zark.pref.textScale') || '1'),
                item: parseFloat(window.localStorage.getItem('zark.pref.itemScale') || '1'),
            })"""
        )
        return float(vals["text"]), float(vals["item"])

    def _find_step_button(axis: str, increase: bool) -> Locator | None:
        btn_index = 0 if axis == "text" else 1
        primary = container.get_by_role("button", name=bigger_re if increase else smaller_re)
        if primary.count() >= 2:
            return primary.nth(btn_index)
        fallback = container.get_by_role("button", name=plus_sym_re if increase else minus_sym_re)
        if fallback.count() >= 2:
            return fallback.nth(btn_index)
        # Baseline TableOptionsDrawer fallback: 4 unlabeled icon-only <Minus>/<Plus> stepper buttons
        # ordered as [text-, text+, item-, item+] inside the drawer panel.
        unlabeled = container.locator("button:not([aria-label])").filter(has=page.locator("svg"))
        icon_only_indices: list[int] = []
        for idx in range(unlabeled.count()):
            cand = unlabeled.nth(idx)
            try:
                if not cand.is_visible():
                    continue
                if (cand.inner_text() or "").strip() == "":
                    icon_only_indices.append(idx)
            except Exception:
                continue
        if len(icon_only_indices) >= 4:
            slot = (0 if axis == "text" else 2) + (1 if increase else 0)
            return unlabeled.nth(icon_only_indices[slot])
        return None

    def _step_axis(axis: str, target_pct: int, stop_tol: int) -> None:
        cur_text, cur_item = _current_scales()
        cur_pct = round((cur_text if axis == "text" else cur_item) * 100)
        if abs(cur_pct - target_pct) <= stop_tol:
            return
        step_up = cur_pct < target_pct
        for _ in range(18):
            cur_text, cur_item = _current_scales()
            cur_pct = round((cur_text if axis == "text" else cur_item) * 100)
            if abs(cur_pct - target_pct) <= stop_tol:
                break
            if (step_up and cur_pct >= target_pct) or (not step_up and cur_pct <= target_pct):
                break
            btn = _find_step_button(axis, step_up)
            if btn is None or not btn.is_visible() or btn.is_disabled():
                break
            btn.click()
            next_text, next_item = _current_scales()
            next_pct = round((next_text if axis == "text" else next_item) * 100)
            if next_pct == cur_pct:
                break

    # Step textScale (first pair of Smaller/Bigger buttons inside container, 5% increments)
    text_tol = 0 if target_text_pct in (85, 160) else 2
    _step_axis("text", target_text_pct, stop_tol=text_tol)

    # Step itemScale (second pair of Smaller/Bigger buttons inside container, 15% increments);
    # stopping cleanly at the first reachable step >= target (or <= when decreasing) prevents 1.45<->1.60 oscillation.
    item_tol = 0 if target_item_pct in (75, 200) else 2
    _step_axis("item", target_item_pct, stop_tol=item_tol)

    final_scales = _current_scales()
    if opened_options:
        close_active_modal(page)
    elif trigger is not None:
        try:
            page.keyboard.press("Escape")
            time.sleep(0.1)
            if _find_visible(container.get_by_role("button", name=PRESET_REGEXES["tv"])) is not None:
                trigger.click()
        except Exception:
            pass

    final_text_pct = round(final_scales[0] * 100)
    final_item_pct = round(final_scales[1] * 100)
    if abs(final_text_pct - target_text_pct) > 6:
        raise AssertionError(
            f"set_scale_extremes failed to reach target textScale={target_text_pct}% "
            f"(got {final_text_pct}%, itemScale={final_item_pct}%)"
        )
    if abs(final_item_pct - target_item_pct) > 10:
        raise AssertionError(
            f"set_scale_extremes failed to reach target itemScale={target_item_pct}% "
            f"(got {final_item_pct}%, textScale={final_text_pct}%)"
        )
    return final_scales


def open_qr_modal(page: Page) -> Locator:
    """Open `QrModal` via visible QR/Invite button (or room code badge button)."""
    btn = _find_visible(page.get_by_role("button", name=RE_QR_BUTTON))
    if btn is None:
        btn = _find_visible(page.get_by_role("button", name=ROOM_CODE_EXTRACT_RE))
    if btn is None:
        raise AssertionError("Could not find QR / Invite button to open QrModal")
    btn.click()
    page.wait_for_function(
        """() => {
            const dlg = document.querySelector('[role="dialog"]');
            if (dlg && dlg.getBoundingClientRect().width > 0) return true;
            return Array.from(document.querySelectorAll('.fixed.inset-0')).some((el) => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return false;
                return Array.from(el.querySelectorAll('svg')).some((svg) => {
                    const sr = svg.getBoundingClientRect();
                    return sr.width >= 100 && sr.height >= 100;
                });
            });
        }""",
        timeout=5000,
    )
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    return resolve_modal_panel(page, page.locator(".fixed.inset-0").last)


def open_scoreboard(page: Page) -> Locator:
    """Open `ScoreboardDrawer` via Score button (works even with 0 completed rounds)."""
    btn = _find_visible(page.get_by_role("button", name=RE_SCOREBOARD))
    if btn is None:
        raise AssertionError("Could not find Score / Scoreboard button")
    btn.click()
    page.wait_for_function(
        """() => {
            const dlg = document.querySelector('[role="dialog"]');
            if (dlg && dlg.getBoundingClientRect().width > 0) return true;
            return Array.from(document.querySelectorAll('.fixed.inset-0')).some((el) => {
                const r = el.getBoundingClientRect();
                if (r.width === 0 || r.height === 0) return false;
                const heading = el.querySelector('h1, h2, h3');
                if (heading && /score|punkte|puntos|scores/i.test(heading.textContent || '')) return true;
                return Boolean(el.querySelector('button[aria-label*="close" i], button[aria-label*="schließen" i], button[aria-label*="cerrar" i], button[aria-label*="fermer" i]'));
            });
        }""",
        timeout=5000,
    )
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    return resolve_modal_panel(page, page.locator(".fixed.inset-0").last)


def increment_wizard_bid(page: Page, dialog: Locator) -> None:
    """Increment the first player's Wizard bid inside ScoreboardDrawer (accessible or icon-only button)."""
    accessible = _find_visible(
        dialog.get_by_role(
            "button",
            name=re.compile(r"^(\+|\+1)$|increase|plus|more|bigger|bid\s*\+|erhöhen|aumentar|augmenter", re.I),
        )
    )
    if accessible is not None:
        accessible.click()
        return

    # Fallback for icon-only <Plus /> Lucide button in the Wizard bid stepper row
    coords = dialog.evaluate(
        """(root) => {
            // Find rows/groups with a Bid label or a pair of icon-only stepper buttons flanking a small integer
            const buttons = Array.from(root.querySelectorAll('button')).filter((b) => {
                const st = window.getComputedStyle(b);
                const r = b.getBoundingClientRect();
                return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
            });
            // Look for an icon-only button pair inside the same parent (minus, value, plus)
            const byParent = new Map();
            for (const b of buttons) {
                const txt = (b.innerText || '').trim();
                const aria = (b.getAttribute('aria-label') || '').trim();
                if (/close|schließen|cerrar|fermer|\\+10|\\+50|-10|score round|runde werten/i.test(txt + ' ' + aria)) continue;
                if (txt === '' && b.querySelector('svg')) {
                    const p = b.parentElement;
                    if (!byParent.has(p)) byParent.set(p, []);
                    byParent.get(p).push(b);
                }
            }
            for (const [, group] of byParent.entries()) {
                if (group.length >= 2) {
                    const plusBtn = group[group.length - 1];
                    if (plusBtn && !plusBtn.disabled) {
                        const r = plusBtn.getBoundingClientRect();
                        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                    }
                }
            }
            return null;
        }"""
    )
    if coords is None:
        raise AssertionError("Could not find Wizard bid increment button inside ScoreboardDrawer")
    page.mouse.click(coords["x"], coords["y"])


def click_player_in_picker(page: Page, player_name: str) -> None:
    """Click a player name inside an open Award Pot / Claim Trick picker without seat pill interception."""
    pattern = re.compile(rf"\b{re.escape(player_name)}\b", re.I)
    dlg = _find_visible(page.get_by_role("dialog"))
    if dlg is not None:
        btn = _find_visible(dlg.get_by_role("button", name=pattern))
        if btn is not None:
            btn.click()
            return
    matches = page.get_by_role("button", name=pattern)
    count = matches.count()
    # Prefer the last visible non-seat button (picker popover/bar renders outside [data-seat-player-id])
    for idx in range(count - 1, -1, -1):
        cand = matches.nth(idx)
        try:
            if not cand.is_visible():
                continue
            in_seat = cand.evaluate("(el) => Boolean(el.closest('[data-seat-player-id]'))")
            if not in_seat:
                cand.click()
                return
        except Exception:
            continue
    raise AssertionError(f"Could not locate visible picker button for player {player_name!r}")


def open_diagnostics(page: Page) -> Locator:
    """Open `DiagnosticsDrawer` from Options drawer and return its container Locator."""
    drawer = open_options(page)
    diag_btn = _find_visible(drawer.get_by_role("button", name=RE_DIAGNOSTICS))
    if diag_btn is None:
        diag_btn = _find_visible(page.get_by_role("button", name=RE_DIAGNOSTICS))
    if diag_btn is None:
        raise AssertionError("Could not find Connection Diagnostics button inside Options drawer")
    diag_btn.click()
    page.wait_for_function(
        """() => /websocket|proxy|ping|sqlite/i.test(document.body.innerText)""",
        timeout=5000,
    )
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    return resolve_modal_panel(page, page.locator(".fixed.inset-0").last)


def return_to_lobby(page: Page) -> None:
    """Click Back to Lobby (handling optional 2-tap confirmation guard on mobile in M5)."""
    btn = _find_visible(page.get_by_role("button", name=RE_BACK_TO_LOBBY))
    if btn is None:
        raise AssertionError("Could not find Back to Lobby button")
    btn_box = btn.bounding_box()
    btn.click()
    # Wait briefly to see if Lobby renders; if mobile 2-tap guard is active, tap again!
    lobby_re = re.compile(r"game library|spiele-bibliothek|biblioteca de juegos|bibliothèque de jeux", re.I)
    deadline = time.monotonic() + 1.2
    while time.monotonic() < deadline:
        if _find_visible(page.get_by_text(lobby_re)) is not None:
            return
        time.sleep(0.1)

    # Second tap for 2-tap confirmation guard (prefer armed button via broad 4-locale regex or same position)
    confirm_btn = _find_visible(page.get_by_role("button", name=RE_LOBBY_CONFIRM))
    if confirm_btn is not None:
        confirm_btn.click()
    elif btn_box is not None:
        page.mouse.click(btn_box["x"] + btn_box["width"] / 2, btn_box["y"] + btn_box["height"] / 2)

    page.wait_for_function(
        """() => /game library|spiele-bibliothek|biblioteca de juegos|bibliothèque de jeux/i.test(document.body.innerText)""",
        timeout=6000,
    )


def resume_active_game(page: Page) -> None:
    """Click the M3 F09 'Resume Active Game' banner button in LobbyView."""
    btn = _find_visible(page.get_by_role("button", name=RE_RESUME_GAME))
    if btn is None:
        raise AssertionError("Expected 'Resume Active Game' button in LobbyView (F09)")
    btn.click()
    _wait_for_tabletop_active(page, timeout_ms=6000)


def open_table_controls(page: Page) -> Locator:
    """Open the M4 F11 'Table Controls' sheet on CommunityTableSurface."""
    btn = _find_visible(page.get_by_role("button", name=RE_TABLE_CONTROLS))
    if btn is None:
        raise AssertionError("Expected 'Table Controls' sheet trigger button (F11)")
    btn.click()
    time.sleep(0.2)
    dialog = _find_visible(page.get_by_role("dialog"))
    if dialog is not None:
        return resolve_modal_panel(page, dialog)
    return page.locator("body")
