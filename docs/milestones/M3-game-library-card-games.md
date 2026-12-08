# Milestone 3 — Main Screen Game Library, Game Pack Engine & First Family Card Games

**Status**: Completed

## Locked Design Decisions

### 1. Declarative Game Pack Architecture (Assisted Tabletop — House-Rules Friendly)
- Games are defined declaratively as `GamePack` specs in `@zark/shared`, combining:
  - **Custom Deck Generator**: `standard-52`, `skat-32`, `doppelkopf-40`, `rummy-110` (double 52 + 6 Jokers), `color-match-108` (Red/Blue/Green/Yellow 0–9 + Skip, Reverse, +2, Wild, Wild +4), and `wizard-60` (52 + 4 Wizards + 4 Jesters).
  - **Table Mat Zones**: Glowing named zones rendered directly on the Community Table (e.g., Draw, Discard, Flop/Turn/River, Skat Blind, Trump Card, Center Trick, Open Melds).
  - **1-Tap Auto Setup / New Round**: Automatically spawns the right deck, deals the game's starting hands, flips starter/trump cards or places the Skat blind, and resets per-round counters.
  - **House-Rules Friendly**: Assisted modules never hard-block card movement — families can always play regional house rules freely.

### 2. Flagship Card Games Included in Milestone 3
1. **Color Match (UNO-style)** — 108-card Color + Action deck, Draw + Discard zones, 7-card deal + 1 face-up starter, Turn Spotlight + Reverse Direction.
2. **Texas Hold'em Poker** — 52-card deck, Flop/Turn/River + Center Pot zones, 2 hole cards + 1,000 starting chips per player, tactile Phone Chip Tray (`+10 / +25 / +100 / +500 / All-In`), 1-tap `Deal Flop / Turn / River`, and 1-tap `Award Pot → Winner`.
3. **Mau-Mau / Crazy Eights** — 32-card deck (switchable to 52), Draw + Discard zones, 5-card deal + 1 starter, Turn Spotlight + Reverse + Score Sheet.
4. **Rummy / Rommé** — 110-card double deck + 6 Jokers, Draw + Discard + Open Melds zone, 13-card deal, Turn Spotlight + Score Sheet.
5. **Skat** — 32-card deck, 10-card deal + 2 face-down cards in Skat Blind zone, Center Trick zone + Trick Sweeper + Score Sheet.
6. **Doppelkopf** — 40-card double 10/J/Q/K/A/9-or-A deck (two copies of 9, 10, J, Q, K, A minus 9s = 40 cards, standard 40-card Doppelkopf without 9s: 2×[10,J,Q,K,A] across 4 suits = 40 cards!), 10-card deal, Center Trick zone + Trick Sweeper + Score Sheet.
7. **Wizard / Oh Hell** — 60-card deck (52 + 4 Wizards + 4 Jesters), Round `N` auto-deal + Trump card zone, Center Trick zone + Trick Sweeper + Wizard Bid & Auto-Scoring Sheet (`+20 + 10×tricks` on exact bid, `-10×|bid - tricks|` otherwise).
8. **Freeplay Card Sandbox** — Open 52/32 card table with no fixed zones.

### 3. Main Screen Game Library Flow (Inside Room Lobby)
- Replaces the single M1 **"Launch Tabletop"** button inside `LobbyView` with a sleek, filterable **Game Library Grid** (filter pills: All, Action, Casino, Trick-Taking, Classic, Sandbox) showing player counts, duration, and 1-tap Launch.
- Everyone scans the QR code **once per game night** and stays connected while switching seamlessly between games via **Back to Lobby**.

### 4. Card Artwork & 4-Color Suit Accessibility Toggle
- Crisp vector fronts for French suits (`♠ ♥ ♣ ♦`), vibrant Color Match cards (Red/Blue/Green/Yellow + Black Wilds), Jokers, Wizards, and Jesters.
- **1-tap 4-Color Suit Toggle** (`♠` dark slate, `♥` rose-red, `♦` electric blue, `♣` emerald green) stored per-device in `localStorage` so phones and TVs choose classic 2-color or 4-color readability independently.

### 5. Reusable Assisted Tabletop Modules
- **Turn Spotlight & Direction**: Active player's Seat Dock pulses with an animated neon halo + compact `Next Turn` and `Reverse` buttons.
- **Poker Chip Tray & Center Pot**: Per-player chip stacks, center pot total, tactile phone chip buttons (`+10`, `+25`, `+100`, `+500`, `All-In`), `Deal Flop / Turn / River`, and `Award Pot → Winner` + `Reset Stacks`.
- **Trick Sweeper**: `Claim Trick → Player` gathers face-up center trick cards off the table and increments that player's round trick count.
- **Slide-Out Score & Bid Sheet**: Works in both Standard mode (manual `+/-` score deltas per round) and Wizard mode (live per-player Bids + Actual Tricks + auto-calculated round scores + `Next Round` button).

### 6. Multi-Language (`EN`, `DE`, `ES`, `FR`)
- Full translations across English, German, Spanish, and French for every game title, description, zone label, chip button, trick sweeper, Wizard bid/score sheet, and 4-color toggle.

---

## Acceptance Criteria
- [x] Room Lobby displays the filterable 8-item Game Library grid and launches any game seamlessly across all connected screens & phones.
- [x] All custom deck types (`standard-52`, `skat-32`, `doppelkopf-40`, `rummy-110`, `color-match-108`, `wizard-60`) generate accurate card counts, render crisp vector fronts, and respect zero-trust visibility.
- [x] Game-specific glowing Table Mat Zones render cleanly on both Center Screens and Phones-Only Split Views (`REQ-001`).
- [x] Texas Hold'em Chip Tray, Center Pot, `Deal Flop / Turn / River`, and `Award Pot` sync in real time across devices.
- [x] Turn Spotlight, Reverse Direction, Trick Sweeper, and Slide-Out Score/Bid Sheet (including Wizard auto-scoring) work democratically from any device and persist across SQLite snapshots.
- [x] Per-device 4-Color Suit toggle updates French suit rendering immediately.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` (including new M3 Game Pack, Chips/Pot, Trick Sweeper & Wizard scoring tests) all pass cleanly.
