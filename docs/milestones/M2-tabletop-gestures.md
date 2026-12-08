# Milestone 2 — Universal Tabletop Engine & Cross-Device Gestures

**Status**: Completed

## Summary
Brings Zark's shared tabletop and private phone hands to life with a zero-trust authoritative card engine, simultaneous multi-touch dragging, crisp 3D vector playing cards, and natural cross-device gestures across Center Table Screens, non-touch TVs, and Phones-Only mode (`REQ-001`).

## Key Features Implemented
- **Authoritative Zero-Trust Tabletop Engine (`@zark/server`)**:
  - 52-card Standard French & 32-card Skat/Mau-Mau deck spawning (`crypto.randomInt` Fisher-Yates shuffle).
  - Round-robin dealing (`+1`, `+5`, `+7`), shuffle draw pile, recall all cards, sort hand, and hand reordering.
  - Per-socket zero-trust visibility projection (`projectForClient`): face-down community cards and other players' private hands NEVER leak face data over WebSockets.
  - Concurrent multi-pointer card locking with automatic lock release on disconnect, plus card recovery if a player leaves or is removed.
  - Full SQLite room snapshot persistence so active hands & tabletop layout survive container restarts.
- **Cross-Device Tactile Gestures (`@zark/web`)**:
  - **Swipe Up (Phone → Community)**: Drag/flick a card (or multi-selected bundle) upward from your private hand to launch it onto the Community Table from your seated edge.
  - **Swipe Down (Community → Secret Hand)**:
    - *Center Touch/Mouse*: Drag any community card onto a player's glowing Seat Edge Dock.
    - *Phone Top Edge Bar*: Swipe down (or tap) the glowing top Community Edge Bar to draw the top deck card straight into your private hand.
    - *Phones-Only Split Mode (`REQ-001`)*: Drag any community card down across the divider directly into your secret hand.
  - **Double Tap**: Flips community cards face-up ↔ face-down across all screens; in your phone hand, toggles hidden (face-down) play with a subtle owner-peek overlay.
  - **Simultaneous Multi-Touch**: Native per-`pointerId` pointer capture on the Community Table with throttled 30Hz volatile live position sync.
  - **Ergonomics & i18n**: Optional Flat Table Rotation toggle, Privacy Shield curtain in hand, haptic ticks, and full `EN` / `DE` / `ES` / `FR` translations.

## Acceptance Criteria
- [x] `pnpm build` compiles `@zark/shared`, `@zark/web`, and `@zark/server` cleanly.
- [x] `pnpm typecheck` passes across all packages including all 4 language dictionaries.
- [x] `pnpm test` passes all M0, M1, and M2 unit & Socket.IO integration tests (including zero-trust visibility, swipe up/down, flip, concurrent multi-pointer locking, and SQLite persistence).
