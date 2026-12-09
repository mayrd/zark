# Milestone 4 — Box Game Primitives: Reusable Board/Pawn Engine, Synced Dice & Ludo / Mensch ärgere dich nicht

**Status**: Completed

## Locked Design Decisions

### 1. New Box Game Pack: Ludo / Mensch ärgere dich nicht
- Added to the Room Lobby Game Library under a new **`board`** category (`2–4` players, `20–40 min`), localized natively:
  - **EN**: *Ludo*
  - **DE**: *Mensch ärgere dich nicht*
  - **ES**: *Parchís / Ludo*
  - **FR**: *Petits Chevaux / Ludo*
- **Classic 4-Player 11×11 Symmetrical Cross Board**:
  - 40-square outer track with glowing corner entry arrows.
  - 4 colored corner Home Bases (4 spots each: Rose/Red, Cyan/Blue, Emerald/Green, Amber/Yellow) + 4 colored 4-square Finish Lanes leading into the center trophy emblem.
  - **Smart 2–4 Player Corner Assignment**: 2 players are automatically placed diagonally opposite (Corner 0 & Corner 2); unused corners stay neatly empty.

### 2. Smart Snap + Assisted Highlight (House-Rules Friendly)
- **Server-Computed Legal Move Highlights**: After rolling the die, valid destination slots glow in the active player's color and valid pawns lift with a pulse.
- **1-Tap Assisted Hop**: Tapping a highlighted pawn (on the Center Screen OR via the Phone Controller) hops it cleanly to its target slot and automatically bumps any opponent pawn on that square back to their Home Base.
- **House-Rules Drag Override**: Anyone can freely drag any pawn on the board to any valid board slot (`home`, `track`, or `finish`) with smooth slot snapping—never hard-blocking regional family house rules.
- **Turn & Bonus Roll**: Rolling a `6` grants a bonus roll; turn auto-advances after a non-6 move (with a democratic `Next Turn` button always available); celebrates the winner when all 4 pawns reach the Finish Lane.

### 3. Mobile Phone Ludo Controller + Seamless Hybrid Board (`REQ-001`)
- **With Center Table Screen**: Each phone displays a team-colored **Personal Ludo Controller**:
  - Giant tactile **Die Pad** — **Tap or Swipe Up** to roll the synced die with haptic feedback.
  - **4 Pawn Status & Action Buttons** (`#1–#4`) showing location (Home / Track / Finish) and 1-tap Move / Exit Home / Capture actions when a die roll is active.
  - 1-tap **"Show Board"** toggle anytime.
- **Phones-Only Mode (`tableScreenCount === 0`)**: The interactive Ludo Board automatically expands right above the controller.

### 4. Reusable Synced Dice Primitive (Ludo + Freeplay Sandbox)
- Authoritative server-side `DiceState` (`crypto.randomInt(1, 7)`) supporting `1–6` dice, per-die `locked` (tap-to-hold), live roll counter, and tumbling roll animation.
- Used as the single giant die in **Ludo**, and exposed as a toggleable **1–6 Dice Roller Tray** (with tap-to-hold) inside the **Freeplay Card Table (Sandbox)**!

### 5. Per-Device Scaling (`REQ-003`) & Full-Viewport Support
- Pawns, dice, and board elements scale smoothly with `itemScale` and fill the full-viewport Community Screen cleanly.
- All board controls, statuses, pawn states, dice tray actions, and winner banners are fully localized across **EN**, **DE**, **ES**, and **FR**.

---

## Acceptance Criteria
- [x] Room Lobby Game Library includes the `board` category and **Ludo / Mensch ärgere dich nicht**, launching cleanly into the Board view across all connected devices.
- [x] Classic 40-step cross track, 4 corner bases, and 4 finish lanes render crisply in Modern Dark Studio style, placing 2 players diagonally opposite.
- [x] Rolling the synced die computes valid hops, highlights legal targets, hops pawns with automatic opponent capture back to Home, grants bonus roll on `6`, and detects victory when all 4 pawns finish.
- [x] Freeform drag-and-drop moves any pawn to any board slot cleanly with snap-to-slot and opponent capture.
- [x] Mobile phones show the Personal Ludo Controller (Swipe Up / Tap to Roll + 4 Pawn quick actions) and auto-expand the live Ludo Board in Phones-Only mode (`REQ-001`).
- [x] Freeplay Sandbox includes the toggleable reusable **1–6 Dice Tray** with tap-to-hold locks.
- [x] Board & Dice state persists across SQLite room snapshots.
- [x] `pnpm build`, `pnpm typecheck`, and `pnpm test` (including new M4 Ludo + Dice engine tests) all pass cleanly.
