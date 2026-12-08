# Zark — Multi-Device Family Card & Box Games Platform

## 1. Vision & Core Concept

**Zark** brings classic family card and box games to digital life without losing the physical, around-the-table social experience. Instead of forcing everyone onto isolated screens or locking gameplay into rigid video-game rules, Zark turns your devices into a **physical-feeling hybrid tabletop**:

- **Optional Shared Center Screen ("Community Table")**: A tablet laid flat, a touchscreen monitor, a laptop, or a living-room TV displays the shared game table (board, community cards, discard piles, dice tray, chips). Anyone can reach in via touch or mouse—supporting **simultaneous multi-touch** so multiple players can move pieces at once.
- **Personal Mobile Devices ("Private Hand & Secrets")**: Players scan a QR code or enter a short room code on their phones to hold private items—fanned cards, tile racks, hidden money, secret role cards, or dice cups. Zero app installation (instant PWA).
- **Phones-Only Mode (No Center Screen Required)**: If no shared screen is available, every phone seamlessly adapts to a split/collapsible view (Community Table on top, Private Hand on the bottom), with the exact same swipe-up / swipe-down gestures across the divider. A center screen can join or leave at any time mid-session.
- **House-Rules Friendly ("Tabletop First, Rules Optional")**: Rather than hard-coding every regional variation of every game, Zark starts with a universal tabletop object engine (cards, decks, tiles, chips, dice, boards) paired with **declarative Game Packs** and optional assisted rules (auto-deal, turn markers, score sheets, optional move validation).

---

## 2. System & Multi-Device Topology

```mermaid
flowchart TB
    subgraph LivingRoom["Living Room / Players"]
        Table["Center Screen (Optional)<br/>Tablet / Touch Monitor / TV"]
        P1["Player 1 Phone<br/>(Seat: South)"]
        P2["Player 2 Phone<br/>(Seat: North)"]
        P3["Player 3 Phone<br/>(Seat: East)"]
        P4["Player 4 Phone<br/>(Seat: West)"]
    end

    subgraph Hosting["Self-Hosted Docker Server"]
        NPM["Nginx Proxy Manager<br/>HTTPS + WSS + Let's Encrypt"]
        subgraph ZarkStack["Zark Compose Stack"]
            App["Zark Server (Node.js + TS)<br/>Serves PWA Static Assets +<br/>Authoritative WebSocket Engine"]
            DB[("SQLite Volume<br/>/data/zark.db +<br/>Custom Game Packs")]
        end
    end

    Table <-->|"HTTPS / WSS"| NPM
    P1 <-->|"HTTPS / WSS"| NPM
    P2 <-->|"HTTPS / WSS"| NPM
    P3 <-->|"HTTPS / WSS"| NPM
    P4 <-->|"HTTPS / WSS"| NPM
    NPM <-->|"HTTP / WS (Internal Network)"| App
    App <--> DB
```

### Why an Authoritative Server Matters
Secret items (hand cards, hidden roles, private tiles) are **filtered per-client on the server**:
- **Player 1's Phone** receives full face data for Player 1's hand, and only `{ id, count, backStyle }` for other players.
- **Community Screen** receives full face data *only* for face-up community objects, and only card-back metadata for face-down stacks or hidden hands.
- **Zero-trust fairness**: Even if someone opens DevTools, hidden cards are never leaked over the wire.

---

## 3. Core Screens & User Flows

### A. Main Screen (Launcher & Game Lobby)
1. **Game Library Home**: Visual grid of available games (Card Games, Box/Board Games, Tile/Dice Games, Party/Bluff, Open Sandbox) with player count, typical duration, and quick-launch presets.
2. **Persistent Room Header**: Displays a **QR Code** + short **4-character Room Code** (e.g., `K7M2`) + join URL (`https://zark.yourdomain.com/join/K7M2`).
3. **Interactive Table Seat Ring**: As phones connect, players appear in the lobby and tap a seat around the virtual table perimeter (North, South, East, West, or radial seats for up to 8–10 players). Each seat gets a distinct color and edge dock on the Community Screen.
4. **Seamless Game Switching**: Players scan the QR code **once per game night**. Returning to the Main Screen keeps everyone connected in the room so you can switch from *Mau-Mau* to *Codenames* to *Yahtzee* in seconds without re-joining.

### B. Mobile Client (Personal Secret Controller)
- **Zero-Friction Join**: Scan QR → enter nickname & pick color/avatar → pick seat around the table → immediately ready.
- **Auto-Reconnect**: Session token stored in `localStorage` so locking the phone or switching apps restores the exact seat and hand on return.
- **Game Night Ergonomics**:
  - **Screen Wake Lock API** to keep phones from sleeping during turns.
  - **Haptic Feedback** (`navigator.vibrate`) on card flick, flip, draw, and turn notifications.
  - **Overscroll / Pull-to-Refresh Lock** (`overscroll-behavior: none` + `touch-action: none`) so swiping down never accidentally refreshes the mobile browser!
- **Peek / Privacy Shield**: Quick toggle (or tilt/cover gesture) to blur/hide your hand when someone walks behind you.

---

## 4. Cross-Device Gesture Language

Designing gestures that feel intuitive on both **touch tables** and **non-touch TVs + phones** is the heart of Zark:

| Gesture | Where | Action | Details & Edge Cases |
| :--- | :--- | :--- | :--- |
| **Swipe Up** | Mobile Phone | **Send to Community** | Flicking a card/tile/chip off the top edge launches it onto the Community Table from that player's seat edge. Flick angle/speed guides landing position (or snaps into an active Discard/Play zone). |
| **Swipe Down (Touch Table)** | Community Screen | **Deal / Pull to Secret** | Dragging or flicking an object toward a player's colored **Seat Edge Dock** pulls it off the shared screen and animates it sliding into the top of that player's phone. |
| **Swipe Down (Mobile Phone)** | Mobile Phone Top Edge | **Draw / Claim from Community** | Essential when the center screen is a non-touch TV or in Phones-Only mode: swiping down from the top "Community Edge Bar" draws from the active deck (or pulls a highlighted community item) straight into your private hand. |
| **Double Tap** | Phone or Community | **Flip / Reveal / Roll** | Flips a card or tile face-up ↔ face-down. On a die, rolls it. On a deck, draws 1 card. Flipping face-down *before* swiping up lets you play a hidden card (great for Poker, Bluff/BS, Secret Roles). |
| **Drag & Drop** | Phone or Community | **Arrange / Move / Stack** | Reorder cards in your fan on mobile; freely move, stack, or snap objects to zones on the Community Table. Supports simultaneous multi-finger dragging by multiple people. |
| **Long Press** | Phone or Community | **Context Ring Menu** | Opens a lightweight radial menu: *Shuffle*, *Deal N to All*, *Split Stack*, *Sort Hand*, *Recall All*, *Return to Deck*. |
| **Pinch / Spread** | Community or Phone | **Fan / Zoom** | Spread a stack into a fan on the table, or pinch-zoom large boards (like Monopoly/Catan-style maps). |

### Cross-Device Transfer Flow

```mermaid
sequenceDiagram
    participant Phone as Player Phone (South)
    participant Server as Zark Authoritative Server
    participant Table as Community Screen

    Note over Phone,Table: 1. Swipe Up (Phone -> Community)
    Phone->>Phone: Optimistic slide-out animation + haptic tick
    Phone->>Server: transfer_to_community(itemId, faceUp, velocity, angle)
    Server->>Server: Validate ownership & move item to community zone
    Server-->>Phone: confirm_remove(itemId)
    Server-->>Table: item_entered(item, fromSeat="south", velocity, angle)
    Table->>Table: Animate card gliding in from South edge

    Note over Phone,Table: 2. Swipe Down (Community -> Secret)
    Table->>Server: transfer_to_player(itemId, targetSeat="south")
    Server->>Server: Validate & assign item to Player South private hand
    Server-->>Table: item_removed_to_seat(itemId, targetSeat="south")
    Server-->>Phone: item_received_private(fullItemData)
    Phone->>Phone: Animate card sliding down from top edge + haptic pulse
```

---

## 5. Recommended Technical Stack

*(Proposed defaults — to be finalized during our Milestone 0 `/grill-me` session)*

- **Language**: **TypeScript** end-to-end in a single monorepo (`apps/server`, `apps/web`, `packages/shared`, `packages/game-packs`).
- **Frontend (`apps/web`)**: **React 19 + Vite + TypeScript + PWA (`vite-plugin-pwa`)**
  - **Styling**: Tailwind CSS for clean launcher/lobby/HUD chrome.
  - **Tabletop Rendering & Gestures**: Pointer Events (`@use-gesture/react`) + GPU-accelerated transforms (or Konva/PixiJS for heavy board/token scenes — we will decide the rendering layer in `/grill-me`).
  - **Multi-touch**: Per-`pointerId` object locking on the Community Screen so two family members can drag different cards simultaneously without fighting over one cursor.
- **Backend (`apps/server`)**: **Node.js 22 + Fastify + Socket.IO**
  - Serves both the compiled PWA static bundle and the Socket.IO WebSocket gateway on a **single port (`3000`)**.
  - Why single port / single origin? Zero CORS issues, single Proxy Host in Nginx Proxy Manager, seamless `https://` → `wss://` upgrade.
- **Persistence**: **SQLite (`better-sqlite3` + Drizzle ORM)** stored in a mounted `/data` volume for game-night history, saved/paused games, and custom game pack metadata. Active room state lives in fast server memory with periodic snapshots to SQLite so container restarts don't ruin a 2-hour board game!
- **Assets**: Vector SVG card decks (French 52-card, German/Skat 32-card, UNO-style color/number, Dominoes, Mahjong/Rummikub tiles) so cards look razor-sharp on 4K TVs and Retina phones with tiny bundle sizes.

---

## 6. Docker Compose & Nginx Proxy Manager (NPM) Setup

Because Zark runs behind **Nginx Proxy Manager**, we package the frontend + backend into a **single unified container** connected to your existing NPM Docker network.

### `docker-compose.yml`

```yaml
services:
  zark:
    build:
      context: .
      dockerfile: Dockerfile
    # Once you publish images, you can swap `build:` for:
    # image: ghcr.io/mayrd/zark:latest
    container_name: zark
    restart: unless-stopped
    environment:
      NODE_ENV: production
      PORT: 3000
      # External HTTPS URL configured in Nginx Proxy Manager (used for QR codes)
      PUBLIC_URL: https://zark.yourdomain.com
      # Trust X-Forwarded-* headers from Nginx Proxy Manager
      TRUST_PROXY: "true"
      # SQLite database & custom game packs path inside container
      DATA_DIR: /data
      # Optional: idle room cleanup in minutes (default 8 hours)
      ROOM_TTL_MINUTES: 480
      # Optional: set a lobby PIN if exposing publicly on the internet
      # LOBBY_PIN: "1234"
    volumes:
      - zark_data:/data
      # Optional: bind-mount a folder for drop-in custom Game Packs
      # - ./custom-packs:/data/packs:ro
    networks:
      - npm_network
    # Uncomment ONLY if you also want direct LAN access without NPM:
    # ports:
    #   - "3000:3000"
    healthcheck:
      test: ["CMD", "wget", "--no-verbose", "--tries=1", "--spider", "http://127.0.0.1:3000/api/health"]
      interval: 30s
      timeout: 5s
      retries: 3
      start_period: 10s
    security_opt:
      - no-new-privileges:true
    logging:
      driver: json-file
      options:
        max-size: "10m"
        max-file: "3"

volumes:
  zark_data:
    driver: local

networks:
  # Match the existing Docker network used by your Nginx Proxy Manager container
  # (Inspect with: docker inspect <npm-container> --format '{{json .NetworkSettings.Networks}}')
  npm_network:
    external: true
    name: npm_default
```

### Nginx Proxy Manager (NPM) Configuration Checklist

1. **Add Proxy Host → Details Tab**:
   - **Domain Names**: `zark.yourdomain.com`
   - **Scheme**: `http`
   - **Forward Hostname / IP**: `zark` *(Docker service name on the shared network)*
   - **Forward Port**: `3000`
   - **Cache Assets**: `OFF` *(recommended during active development; enable later if desired)*
   - **Block Common Exploits**: `ON`
   - **Websockets Support**: **`ON` (Required!)**
2. **SSL Tab**:
   - Request a **Let's Encrypt** certificate (or select your wildcard cert).
   - Enable **Force SSL**, **HTTP/2 Support**, and **HSTS**.
   - *Why HTTPS is mandatory*: Mobile browsers restrict **PWA install**, **Screen Wake Lock**, **Fullscreen API**, and **Camera QR scanning** to secure (`https://`) origins.
3. **Advanced Tab** *(optional, recommended for long game nights so idle WebSockets don't drop)*:
   ```nginx
   proxy_read_timeout 86400s;
   proxy_send_timeout 86400s;
   proxy_connect_timeout 60s;
   client_max_body_size 25M;
   ```
4. **Network Tip**: Make sure `networks.npm_network.name` in `docker-compose.yml` matches the exact network name your NPM container uses (often `npm_default`, `nginx-proxy-manager_default`, or `proxy`).

---

## 7. Milestone Roadmap & `/grill-me` Refinement Workflow

### How We Refine Each Milestone with `/grill-me`

Instead of over-specifying every detail upfront (and discovering edge cases too late), we follow a repeatable **5-step loop** for every milestone:

```mermaid
flowchart LR
    A["1. Select Milestone<br/>(from Roadmap)"] --> B["2. Run /grill-me<br/>Interactive Design Interview"]
    B --> C["3. Lock Milestone Spec<br/>docs/milestones/M-X.md"]
    C --> D["4. Implement & Verify<br/>Tests + Docker Build"]
    D --> E["5. Live Playtest<br/>Phone + Screen Check"]
    E -->|"Feedback / Next"| A
```

1. **Trigger `/grill-me` before coding a milestone**: Start a turn with `/grill-me Milestone <N>: <Title>` (for example: `/grill-me Milestone 1: Launcher, Lobby & QR Join`).
2. **Structured Decision Interview**: During `/grill-me`, I will walk down each branch of that milestone's design tree—asking focused questions on UX interactions, edge cases, data contracts, and trade-offs—and offer concrete recommendations for each choice.
3. **Lock a Written Milestone Spec**: Once every ambiguity is resolved, we save a concise spec in `docs/milestones/M<N>-<slug>.md` containing:
   - Finalized decisions & non-goals
   - State/protocol schemas & UI state transitions
   - Concrete **Acceptance Criteria** & manual multi-device test checklist
4. **Build & Verify**: Implement strictly against the locked spec, run automated tests, and verify the Docker image builds cleanly.
5. **Playtest & Retro**: Test on real phones + a center screen behind NPM, note any gesture tweaks, and carry lessons into the next milestone's `/grill-me`.

---

### Milestone Breakdown & Pre-Build `/grill-me` Topics

#### Milestone 0 — Project Foundation, Monorepo & Docker/NPM Pipeline
- **Goal**: Bootable full-stack TypeScript skeleton running in Docker behind Nginx Proxy Manager with verified `https://` + `wss://` round-trip latency readout.
- **Deliverables**: Monorepo workspace (`pnpm`), Vite React PWA shell, Fastify + Socket.IO server, `/api/health`, multi-stage `Dockerfile`, `docker-compose.yml`, basic CI/lint/typecheck.
- **`/grill-me` Questions to Resolve**:
  - Confirm tech choices (React vs Svelte/Vue, Socket.IO vs raw WS, Tailwind, SQLite schema).
  - Exact NPM network name, domain/QR URL conventions, and whether LAN-only or public-internet auth (Lobby PIN) is needed.
  - Visual aesthetic direction (modern tactile felt table, light/dark themes, family-friendly iconography).

#### Milestone 1 — Main Screen Launcher, Lobby, QR Join & Spatial Seating
- **Goal**: Launch a room on the center screen, scan QR from multiple phones, pick seats around the table, survive phone lock/reconnect, and switch between games without kicking players.
- **Deliverables**: Main Screen Game Catalog UI, Room Manager, QR + 4-char code overlay, Mobile Join PWA flow, Interactive Seat Ring (2–10 players), Phones-Only mode toggle, Wake Lock & reconnect handling.
- **`/grill-me` Questions to Resolve**:
  - Host permissions vs democratic controls (can anyone launch/reset a game, or only the table/host?).
  - How seat orientation works (fixed 4-edge N/S/E/W vs radial circular seating for 6–8 players).
  - Phones-Only mode UX: how players create a room on a phone and toggle/split the Community Table.
  - Mid-game join/leave rules (spectator vs take-over seat vs AI/empty seat).

#### Milestone 2 — Universal Tabletop Engine & Cross-Device Gestures
- **Goal**: The signature tactile experience — moving, flipping, fanning, and flinging cards seamlessly between phones and the shared center screen.
- **Deliverables**: Authoritative Tabletop State Engine, Deck/Card primitives, simultaneous multi-touch drag on Community Screen, Mobile fanned hand, **Swipe Up (Phone → Community)**, **Swipe Down / Edge Pull (Community → Secret)**, **Double-Tap Flip**, radial long-press menu (shuffle/deal/stack), haptic feedback, and anti-cheat visibility filtering.
- **`/grill-me` Questions to Resolve**:
  - Rendering engine choice: DOM + CSS/Framer Motion vs HTML5 Canvas (Konva/PixiJS) for simultaneous multi-touch performance.
  - Swipe-up nuances: free physics fling vs snapping to zones; face-up vs face-down send; multi-card select & play (e.g., playing a pair or meld).
  - Swipe-down from Community on non-touch TVs (how a phone selects *which* community card or deck to pull down).
  - Card orientation on a flat table (should cards auto-rotate toward the player who dragged them, or stay upright?).

#### Milestone 3 — Game Pack Architecture & First Family Card Games
- **Goal**: Turn the engine into a real family game night with a declarative **Game Pack** format and 3 polished starter card games.
- **Deliverables**: `GamePack` JSON schema & loader, Crisp SVG card decks (52-card French, 32-card German/Skat, UNO-style color/action deck), Game Setup auto-dealer, Turn indicator & Score pad, plus 3 flagship card games (e.g., **Mau-Mau / Crazy Eights / UNO-style**, **Texas Hold'em Poker** with chips, and **Freeplay 52/32 Card Sandbox**).
- **`/grill-me` Questions to Resolve**:
  - Which exact 3–4 card games are top priority for your family? (e.g., UNO, Mau-Mau, Skat, Doppelkopf, Wizard, Phase 10, Poker, Skip-Bo, Rummy, Durak?)
  - Rules depth per game: pure tabletop sandbox vs assisted helpers (turn highlights, auto-deal, score calculator) vs strict rule enforcement.
  - Deck artwork preferences (international French suits, Bavarian/German suits, custom color-blind friendly symbols).

#### Milestone 4 — Box Game Primitives (Boards, Tiles, Dice, Money & Hidden Roles)
- **Goal**: Expand Zark from card games into full box & party games.
- **Deliverables**: Interactive boards with snap zones & pinch-zoom, Tile Racks (for Scrabble/Rummikub-style games), Animated Dice & private Dice Cups (Yahtzee / Liar's Dice), Play Money & Bank module, Secret Role / Spymaster asymmetric phone views (Codenames / Werewolf).
- **`/grill-me` Questions to Resolve**:
  - First 2–3 box/party games to build (e.g., **Codenames**, **Yahtzee / Kniffel**, **Rummikub**, **Liar's Dice**, **Werewolf**, **Ludo / Mensch ärgere dich nicht**).
  - Zoom/pan ergonomics on a shared flat tablet vs TV.
  - Asymmetric roles UX (e.g., Spymaster seeing the keycard on their phone while the center screen shows the public word grid).

#### Milestone 5 — Game Night Polish, Persistence & Custom Game Packs
- **Goal**: Long-term usability, save/resume, custom community packs, and living-room polish.
- **Deliverables**: Pause & Resume saved games (SQLite snapshots), Game Night Scoreboard & Session History, Drop-in custom Game Packs via `/data/packs`, Sound effects pack (card deal/flip/shuffle/dice roll, center-screen-only audio), Table themes (classic green felt, walnut wood, slate), and Tablet Kiosk / Fullscreen mode.
- **`/grill-me` Questions to Resolve**:
  - Custom Game Pack import UX (folder mount vs web upload UI).
  - Audio preferences & family profiles / persistent player stats.
  - Accessibility (large-print cards, color-blind palettes, kid-friendly simplified controls).

---

## 8. Suggested Next Step

1. Review this master plan and let me know if any core concept, gesture, or deployment detail needs adjustment.
2. When you're ready to start building, run **`/grill-me Milestone 0`** to lock in our tech stack, visual direction, and Docker/NPM configuration, and we'll scaffold the repository and get your first container live behind Nginx Proxy Manager!
