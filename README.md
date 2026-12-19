# Zark — Multi-Device Family Card & Box Games Platform

**Zark** brings classic family card and box games to digital life using a **shared optional center screen** (touch table, tablet, laptop, or TV) paired with **personal mobile phones** for secret hands, tiles, roles, and dice cups.

- **Swipe up** on your phone → sends a card/item onto the Community Table.
- **Swipe down** from the Community Table → pulls an item into your private secret hand.
- **Double tap** → flips cards/tiles, rolls dice, or draws.

---

## Display Modes

Zark adapts seamlessly to how your family plays around the room:

- **Interactive Center Screen (`/table` or `/host`)**: Put a tablet, touchscreen monitor, or laptop in the middle of the table for simultaneous multi-touch play alongside phones (or standalone 0-player pass-and-play).
- **Passive Living-Room TV (`/tv` or `/display`)**: Zero-click 10-foot clutter-free display with a giant QR code, spoken room code, and 4-digit **TV Pair Code** so an existing Phones-Only room can link a TV mid-game. Every phone gets a unified **TV & Dealer** bottom sheet to deal, roll, toggle Clean TV Mode, switch themes/scales/language, or display QR/Scoreboard overlays remotely.
- **Phones + Center Screen**: Scan the QR code (or enter the localized word-pair code) on any phone for secret hands, tile racks, and personal controllers.
- **Phones-Only Mode (`REQ-001`)**: No shared screen needed—every phone gets a Split / Table / Hand switcher and full dealer controls.

## Built-In Game Library (12 Games + Rules)

Every game card and tabletop screen includes an accessible **`?` How to Play** rules modal localized across all languages with Phone, Touch Table, and Passive TV guides.

- **Board & Family**: *Ludo / Mensch ärgere dich nicht*, *Tile Rummy* (106-tile color-blind accessible rack & live meld validator)
- **Dice**: *Yahtzee / Kniffel* (3-roll cap, tap-to-hold dice, 13-category scorecard with `+35` upper bonus)
- **Party**: *Word Agents* (zero-trust TV 5×5 grid & Spymaster keycard with Privacy Shield, 140+ family-friendly words per locale)
- **Action & Classic Cards**: *Color Match* (108-card), *Mau-Mau / Crazy Eights*, *Rummy*
- **Casino**: *Texas Hold'em Poker* (chips, pot, Flop/Turn/River)
- **Trick-Taking**: *Skat*, *Doppelkopf*, *Wizard* (with bid & trick scoreboard)
- **Freeplay Sandbox**: Open 52/32-card table with synced 1–6 Dice Tray

Full localization in **English, Deutsch, Español, and Français** (including localized word-pair room codes), 3 switchable family themes (**Walnut & Emerald**, **Sunlit Maple**, **Midnight Velvet**), 8 playful avatars, and per-device text/item scaling (`85%–160%` text, `75%–200%` items).

## Custom Packs, Saved Games & Host PIN

- **Drop-In Custom Game Packs**: Place valid `*.json` pack definitions in `/data/packs/` (inside `DATA_DIR`) to extend the Lobby catalog automatically (`GET /api/packs`).
- **Saved Games & Game-Night Leaderboard**: SQLite v3 persists mid-game snapshots (`Save Snapshot` / `Resume`) and auto-records finished match winners for *Ludo*, *Yahtzee / Kniffel*, *Word Agents*, and *Tile Rummy*.
- **Optional Host PIN (`LOBBY_PIN`)**: Set `LOBBY_PIN` in `.env` to require a PIN when creating new rooms (players joining existing rooms by code/QR never need the PIN).

---

## Quick Start (Local Development)

```bash
pnpm install
pnpm dev
```

- **Web App (Vite Dev + Proxy)**: `http://localhost:5173`
- **API & WebSocket Server**: `http://localhost:3000` (`GET /api/health`)

## Testing & Verification

```bash
pnpm lint
pnpm build
pnpm typecheck
pnpm test
python3 tests/e2e/run_e2e.py
```

## Hosting Behind Nginx Proxy Manager (Docker Compose)

You can pull the prebuilt multi-arch (`linux/amd64` + `linux/arm64`) image **`ghcr.io/mayrd/zark:latest`** or build locally from source.

1. Copy `.env.example` to `.env` and update `PUBLIC_URL` and `NPM_NETWORK` to match your Nginx Proxy Manager container's Docker network:
   ```bash
   cp .env.example .env
   # Find your NPM network name:
   docker inspect <npm-container-name> --format '{{json .NetworkSettings.Networks}}'
   ```
2. Build and start Zark:
   ```bash
   docker compose up -d --build
   ```
   *(Or replace `build:` in `docker-compose.yml` with `image: ghcr.io/mayrd/zark:latest`.)*
3. In **Nginx Proxy Manager**, create a new **Proxy Host**:
   - **Domain Names**: `zark.yourdomain.com`
   - **Scheme**: `http`
   - **Forward Hostname / IP**: `zark`
   - **Forward Port**: `3000`
   - **Websockets Support**: **ON** *(required for real-time game sync)*
   - **SSL**: Request Let's Encrypt certificate + enable **Force SSL** & **HTTP/2** *(required for PWA install, Wake Lock, and camera QR scanning)*
   - **Advanced Tab** *(recommended so idle game-night connections stay open)*:
     ```nginx
     proxy_read_timeout 86400s;
     proxy_send_timeout 86400s;
     proxy_connect_timeout 60s;
     client_max_body_size 25M;
     ```

### Testing Docker Locally (Without NPM)
```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml up --build
```

---

## Architecture & Milestone Roadmap

- Full concept & roadmap: [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md)
- Locked Milestone Specs: [`docs/milestones/`](docs/milestones/)
- Refinement workflow: Before starting each milestone, run `/grill-me Milestone <N>` to resolve all design & UX edge cases into a locked spec before writing code.
