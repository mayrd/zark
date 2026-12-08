# Milestone 1 — Room Lobby, QR Join, Adaptive 4-Edge Seating & Hybrid Tabletop Shell

**Status**: Completed

## Locked Design Decisions

### 1. Entry & Device Roles
- **Neutral Start Screen**: Every device (desktop, tablet, phone) lands on an equal **"Create Room"** and **"Join Room"** screen.
- **Role Selection**: Inside Create/Join, the user selects whether this device acts as a **Center Table Screen** or a **Player Device**.
- **QR Deep Link (`/join/<CODE>`)**: Scanning a QR code opens directly into the **Player Join** form (pre-filled with the room code), with a subtle **"Connect as Center Table Screen instead"** toggle.
- **M0 Diagnostics Retained**: A subtle connection/latency status pill in the header opens the WebSocket/NPM diagnostics drawer whenever needed.

### 2. Spoken Word-Pair Room Codes & QR Access
- **Code Format**: Family-friendly spoken word-pairs (e.g., `NEON-FOX`, `SOLAR-WOLF`, `AMBER-OWL`) generated from curated unambiguous adjective + noun lists (~60k+ combinations).
- **Forgiving Input**: Joining normalizes case and separators (`neon fox`, `NEON_FOX`, `neon-fox` all resolve to `NEON-FOX`).
- **Sharing**: Lobby displays a scannable SVG **QR Code** pointing to `${PUBLIC_URL}/join/<CODE>` (falling back to current browser origin if `PUBLIC_URL` is localhost) plus a 1-tap **"Copy Link"** button.
- **Mid-Session QR Access**: During an active tabletop session, a compact corner **Room Badge** (`NEON-FOX` + QR icon) expands on tap to show the full QR code and Copy Link for latecomers.
- **Public Exposure Safety**: Per-IP rate-limiting on room creation and join attempts; rooms auto-expire after `ROOM_TTL_MINUTES` of inactivity.

### 3. Player Profile, Reconnection & Mid-Game Join
- **Single-Step Player Join**: Nickname (remembered in `localStorage`) + auto-assigned neon accent color from `SEAT_ACCENTS` (tappable to change) + 2-letter initials badge.
- **Auto-Reconnect**: Server issues a persistent `playerToken` stored in `localStorage`. Refreshing, switching apps, or phone screen lock restores the player's exact seat and state seamlessly.
- **Disconnect / Away State**: Disconnecting marks the player as `away` (dimmed status dot, seat preserved indefinitely until removed or room expires). Any device can remove an `away` seat in 1 tap.
- **Mid-Game Join**: Latecomers scanning the QR while a tabletop is active can either **take an open seat live** (auto-seated immediately) or join as a **Spectator** (and sit down later in 1 tap).

### 4. Adaptive 4-Edge Rectangular Seating
- **Edges & Capacity**: Four rectangular edges matching physical tables/tablets/TVs:
  - `north` (top): up to 3 seats
  - `south` (bottom): up to 3 seats
  - `east` (right): up to 2 seats
  - `west` (left): up to 2 seats
  - **Total cap**: 8 seated players (+ unlimited spectators & mirrored table screens).
- **Auto-Seat + 1-Tap Move**: Joining players are automatically seated on the least-crowded edge (balancing North/South/East/West). Each non-full edge renders a glowing **`+ Sit here`** dock so players can move seats in 1 tap from either their phone or the Center Table screen.

### 5. Seamless Hybrid Mode (Optional Center Screen)
- **0+ Table Screens**: Rooms work with `0`, `1`, or multiple mirrored Center Table Screens joining or leaving mid-session without disrupting players.
- **Auto Community Toggle on Phones**: When `0` Table Screens are connected, player phones automatically display a **Community Table Split / Drawer** at the top of their screen. When a Table Screen connects, phones focus on their personal hand shell while keeping a manual **"Table View"** toggle.
- **Mobile Ergonomics**: Screen Wake Lock API enabled during active rooms (with clean fallback if unsupported).

### 6. Fully Democratic Controls & Minimal M1 Launch Flow
- **Democratic Authority**: Every connected phone and Center Table Screen has equal permission to launch the tabletop, return to lobby, or remove away players.
- **Instant Actions**: No confirmation dialogs — tapping **Launch Tabletop** or **Back to Lobby** transitions the room immediately across all connected devices.
- **M1 Scope (Minimal Launcher)**: Single **"Launch Tabletop"** button in the Lobby transitions the room from `lobby` → `tabletop` (Active Tabletop Shell displaying the 4-edge glowing seat docks on the Community Table and the Private Secret Hand Shell on phones, ready for Milestone 2's card physics & swipe gestures). The full multi-game catalog UI is deferred to Milestone 3.

### 7. Multi-Language Support (`i18n`)
- **Device Language Auto-Detection**: Automatically detects each device's preferred language via `navigator.languages` / `navigator.language`, falling back to English.
- **Included Languages**: Full, type-safe translations for **English (`en`)**, **German (`de`)**, **Spanish (`es`)**, and **French (`fr`)** covering all UI screens, buttons, edge labels, seat colors, and localized server error codes.
- **Per-Device Override**: Compact language switcher (`EN` / `DE` / `ES` / `FR`) in the header persisted in `localStorage` so each family member's phone or shared screen can use their preferred language independently.

---

## Technical Architecture & Protocol Contract

### Shared Types (`@zark/shared`)
- `TableEdge = 'north' | 'south' | 'east' | 'west'`
- `DeviceRole = 'table' | 'player'`
- `RoomPhase = 'lobby' | 'tabletop'`
- `PlayerPresence = 'online' | 'away'`
- `SeatPosition = { edge: TableEdge; slot: number }`
- `RoomPlayer`: `{ id, name, initials, accentId, seat: SeatPosition | null, presence, joinedAt }`
- `RoomState`: `{ code, phase, createdAt, updatedAt, players: RoomPlayer[], tableScreenCount: number }`

### Socket.IO Events
- **Client → Server**:
  - `room:create` (`{ role, playerName?, accentId? }`, ack → `{ ok, room, playerId?, playerToken? }`)
  - `room:join` (`{ code, role, playerName?, accentId?, playerToken?, spectate? }`, ack → `{ ok, room, playerId?, playerToken?, error? }`)
  - `room:claim_seat` (`{ edge, playerId? }`)
  - `room:leave_seat` (`{ playerId? }`)
  - `room:update_profile` (`{ name?, accentId? }`)
  - `room:remove_player` (`{ playerId }`)
  - `room:set_phase` (`{ phase: 'lobby' | 'tabletop' }`)
  - `room:leave` ()
- **Server → Client**:
  - `room:state` (`RoomState`) — broadcast on any room mutation to all sockets in that room
  - `room:closed` (`{ reason }`)

### Server Room Store (`apps/server`)
- In-memory `RoomManager` with periodic TTL sweeping (`ROOM_TTL_MINUTES`) and SQLite snapshot persistence (`rooms` table) so rooms survive container restarts.
- In-memory sliding-window rate limiter on room create/join endpoints.

---

## Acceptance Criteria
- [x] Neutral start screen shows equal "Create Room" and "Join Room" actions; `/join/<CODE>` deep-links directly to Player Join with a "Use as Table Screen" option.
- [x] Rooms generate spoken word-pair codes (`WORD-WORD`), display scannable QR codes + Copy Link, and normalize forgiving input (`word word` → `WORD-WORD`).
- [x] Joining players auto-seat onto the least-crowded edge and can move to any non-full edge (`north`/`south` max 3, `east`/`west` max 2, total max 8) with 1 tap.
- [x] Refreshing or disconnecting a phone marks the player `away` and auto-reconnects them into the exact same seat upon return.
- [x] Any connected device can democratically click **Launch Tabletop** or **Back to Lobby** with instant state sync across all screens (no confirmation prompts).
- [x] Disconnecting all Table Screens automatically activates the Community Table view on player phones; reconnecting a Table Screen restores focused hand mode with a manual toggle.
- [x] Automatic device language detection (`navigator.languages`) + manual switcher with complete, type-safe English (`en`), German (`de`), Spanish (`es`), and French (`fr`) translations.
- [x] Unit & integration tests cover word-pair generation, seating rules/caps, reconnect token flow, democratic phase switching, and hybrid `tableScreenCount` transitions.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` all pass cleanly.
