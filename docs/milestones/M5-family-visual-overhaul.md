# Milestone 5 — All-Ages Family Visual & Ergonomics Overhaul (`REQ-004`)

**Status**: Completed

## Key Upgrades Implemented

### 1. Tactile Family Themes & Offline Rounded Typography
- **3 Switchable Per-Device Themes** (`ThemeProvider` + semantic CSS tokens):
  - **Walnut & Emerald Felt** *(Default)*: Warm walnut wood table rail, woven classic baize felt mat, warm ivory card stock, and honey-gold tactile buttons.
  - **Sunlit Maple & Cream** *(Daylight)*: High-contrast warm linen & natural oak mode ideal for bright daytime rooms, elders, and young kids.
  - **Midnight Velvet & Gold** *(Evening)*: Cozy deep navy velvet & champagne gold studio mode.
- **Offline-Ready Fonts**: Bundled `@fontsource/nunito` and `@fontsource/fredoka` directly inside `@zark/web` for warm, readable family typography even without internet access.

### 2. All-Ages Ergonomics (`>= 48px` Touch Targets) & Comfort Settings Drawer
- Upgraded interactive buttons, steppers, filter pills, seat claims, and modal controls to generous `48px–60px` tactile push-buttons (`btn-tactile`) with readable typography (`>= 13px–14px` floor).
- Added **`TableOptionsDrawer`** consolidating Theme Picker, Display Scale (`REQ-003`), Language Switcher, Table Sounds toggle, 4-Color Suit toggle, and Diagnostics so active game bars stay spacious and uncluttered.

### 3. Handcrafted Tabletop Graphics & Family Avatars
- **8 Playful Family Avatars (`PLAYER_AVATARS`)**: Fox, Owl, Bear, Cat, Turtle, Star, Crown, Rocket — synced via Socket.IO & persisted in SQLite (`RoomPlayer.avatarId`), selectable on Start Screen & Lobby, and displayed on seats, Ludo yards, phone headers, and scoreboards.
- **Illustrated Start Hero & 9 Game Box Covers (`GameCoverArt`)**: Bespoke multi-layered SVG artwork for every game in the Zark library.
- **Jumbo-Index Handcrafted Playing Cards (`PlayingCard`)**: Warm ivory linen card stock, custom SVG suits, jumbo corner indices, authentic symmetrical `2–10` pip layouts, royal medallions (`A`, `J`, `Q`, `K`), glossy UNO/Color-Match cards, illustrated Wizard/Jester/Joker cards, ornate filigree backs, and physical layered draw-deck thickness.
- **Carved Wooden Ludo Board & 3D Sculpted Pawns (`LudoBoardSurface`)**: Recessed track wells, cozy corner yards with avatars, 3D shaded glossy pawns, and celebratory `ConfettiBurst` overlay on victory.
- **3D Ivory Dice (`DieFace`) & Striped Clay Poker Chips (`PokerChipSvg`)**: Chunky beveled ivory dice with concave pips (ruby-red 1 & 6) and classic striped clay chips.
- **Optional Synthesized Family Table Sounds (`SoundProvider`)**: Crisp Web Audio API Foley effects (card flick, shuffle, dice clatter, pawn hop, capture, chip clink, victory chime) with 1-tap mute.

---

## Acceptance Criteria
- [x] 3 switchable per-device themes (Walnut & Felt default, Sunlit Maple daylight, Midnight Velvet) apply cleanly across all views.
- [x] Offline rounded typography (`Nunito` + `Fredoka`) bundled cleanly into production build.
- [x] Controls across Start Screen, Lobby, Card Tabletop, Ludo Board, Phone Controllers, and Drawers use generous `>= 48px` elder- & kid-friendly touch targets.
- [x] 8 family player avatars sync across clients and persist in SQLite room snapshots (verified by automated test).
- [x] Playing cards render jumbo indices, custom SVG suits, authentic `2–10` pip layouts, royal court medallions, and layered deck thickness.
- [x] Ludo board renders carved wood frame, recessed wells, 3D sculpted pawns, player avatars, and victory confetti.
- [x] Optional Web Audio Foley sounds play cleanly and can be muted in 1 tap.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` (19 tests across 5 suites) all pass cleanly.
