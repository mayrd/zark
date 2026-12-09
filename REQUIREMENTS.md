# Zark Requirements

> A family-friendly digital play box.

## Gameplay & Display Modes

### REQ-001: Play Without a Center Screen (Remote / Phone-Only Mode)

It must be possible to play games without a dedicated shared center screen (such as a TV or monitor).

- **Remote participation:** Players must be able to join and play remotely using only their phones.
- **Community view on phone:** Participants on mobile devices must be able to see the shared/community view (game state, prompts, timers, scores, and other shared content normally displayed on a center screen) alongside their personal player view.
- **Community controls on phone:** Participants must be able to control community/session actions (e.g., starting/advancing rounds, managing lobby/game controls) directly from their phone when no center screen is present.

## Localization & Room Access

### REQ-002: Localized Room / QR Code Words

The spoken word-pair room code generated for a game session (and encoded in its QR join link) must use words in the language selected by the creator of the game.

- **Creator's selected language:** When a room is created, the word-pair room code (e.g., adjective + noun) must be generated from a curated, family-friendly word list matching the creator's currently selected UI language (falling back to English if an unsupported language is provided).
- **Consistent QR & manual join:** The localized room code must be used consistently in the displayed room badge, the QR code join URL (`/join/<CODE>`), and manual room-code entry across all joining devices regardless of each joiner's own UI language.
- **URL-safe & forgiving entry:** Localized word lists and room-code normalization must work cleanly in URLs/QR codes and tolerate forgiving user input (case-insensitivity, spaces/underscores vs. hyphens, and common diacritic/accent variations where applicable).

## Accessibility & Ergonomics

### REQ-003: Per-Device Text & Tabletop Item Scaling

On any connected device (Center Community Screen, tablet, laptop, or mobile phone), users must be able to scale text and tabletop items (cards, tokens, tiles, boards) smaller or bigger independently.

- **Per-device preference:** Scaling is stored locally per device so each player's phone and the shared Community Screen can be sized independently without affecting other devices.
- **Community screen readability:** Especially on the shared Community Screen (e.g., a living-room TV or large monitor viewed from across the room), users must have quick, direct controls to make cards, items, and text significantly larger (up to 200% for tabletop items).
- **Independent or preset controls:** Support both quick presets (e.g., Compact, Default, Large, Living-Room TV) and fine-grained smaller/bigger (`-` / `+`) controls for text and tabletop items.

### REQ-004: All-Ages Family Graphics & Generous Touch Ergonomics

Zark's visual craft and controls must feel welcoming, joyful, and effortlessly usable for all generations—children, parents, and elders alike.

- **Generous touch targets:** Every interactive control must use comfortable, forgiving touch sizing (`>= 48px` standard toolbar controls, `56px–60px` primary actions) with clear tactile button depth and plain-language labels paired with icons.
- **High-contrast, switchable themes:** Provide warm, all-ages tabletop themes (**Walnut & Emerald Felt** default, **Sunlit Maple & Cream** high-contrast daylight mode, and **Midnight Velvet & Gold**) with offline-bundled rounded display typography.
- **Handcrafted game pieces & player avatars:** Render authentic, joyful game pieces (jumbo-index playing cards with pip layouts and royal medallions, 3D ivory dice, striped clay poker chips, carved wooden Ludo board with 3D pawns, illustrated game box covers, and 8 playful family player avatars so color is never the sole identifier).
