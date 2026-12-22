import type { SupportedLocale } from './room.js';
import type { DeckPreset } from './tabletop.js';

export type BuiltInGamePackId =
  | 'ludo'
  | 'yahtzee'
  | 'word-agents'
  | 'tile-rummy'
  | 'skyjo'
  | 'ticket-to-ride'
  | 'color-match'
  | 'texas-holdem'
  | 'mau-mau'
  | 'rummy'
  | 'canasta'
  | 'skat'
  | 'doppelkopf'
  | 'wizard'
  | 'sandbox';

export type GamePackId = BuiltInGamePackId | (string & {});

export type GameCategory =
  | 'board'
  | 'dice'
  | 'party'
  | 'action'
  | 'casino'
  | 'classic'
  | 'trick-taking'
  | 'sandbox';

export type TableZoneKind =
  | 'draw'
  | 'discard'
  | 'flop'
  | 'turn'
  | 'river'
  | 'pot'
  | 'blind'
  | 'trump'
  | 'trick'
  | 'melds';

export interface TableZoneDef {
  id: string;
  kind: TableZoneKind;
  /** Center X normalized 0..1 */
  x: number;
  /** Center Y normalized 0..1 */
  y: number;
  /** Width normalized 0..1 */
  w: number;
  /** Height normalized 0..1 */
  h: number;
}

export interface GamePackModules {
  mode?: 'cards' | 'ludo' | 'yahtzee' | 'word-agents' | 'tile-rummy' | 'skyjo' | 'ticket-to-ride';
  turnTracker?: boolean;
  reverseDirection?: boolean;
  chipsPot?: boolean;
  holdemBoard?: boolean;
  trickSweeper?: boolean;
  diceTray?: boolean;
  scoreSheet?: 'standard' | 'wizard-bids';
  allowTeams?: boolean;
  takeDiscardPile?: boolean;
  canastaHints?: boolean;
  disablePlayerDraw?: boolean;
}

export interface GamePackDef {
  id: GamePackId;
  category: GameCategory;
  accentId: string;
  minPlayers: number;
  maxPlayers: number;
  durationMinutes: string;
  deckPreset: DeckPreset;
  /** Initial cards dealt per seated player (0 = none; -1 = Wizard round-based; -2 = Canasta 15/13/11) */
  initialDealCount: number;
  flipStarterToDiscard?: boolean;
  dealSkatBlind?: boolean;
  flipTrumpCard?: boolean;
  startingChips?: number;
  zones: readonly TableZoneDef[];
  modules: GamePackModules;
}

export interface CustomGamePackLocalizedText {
  title?: string;
  description?: string;
  rulesSummary?: string;
  rulesSteps?: string[];
}

export interface CustomGamePackDef extends GamePackDef {
  isCustom: true;
  title: string;
  description: string;
  localized?: Partial<Record<SupportedLocale, CustomGamePackLocalizedText>>;
  rulesSummary?: string;
  rulesSteps?: string[];
}

export const GAME_PACKS: readonly GamePackDef[] = [
  {
    id: 'ludo',
    category: 'board',
    accentId: 'rose',
    minPlayers: 2,
    maxPlayers: 4,
    durationMinutes: '20–40',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'ludo',
      turnTracker: true,
    },
  },
  {
    id: 'yahtzee',
    category: 'dice',
    accentId: 'amber',
    minPlayers: 1,
    maxPlayers: 6,
    durationMinutes: '15–30',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'yahtzee',
      turnTracker: true,
    },
  },
  {
    id: 'word-agents',
    category: 'party',
    accentId: 'sky',
    minPlayers: 4,
    maxPlayers: 8,
    durationMinutes: '15–25',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'word-agents',
    },
  },
  {
    id: 'tile-rummy',
    category: 'board',
    accentId: 'emerald',
    minPlayers: 2,
    maxPlayers: 4,
    durationMinutes: '20–45',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'tile-rummy',
      turnTracker: true,
    },
  },
  {
    id: 'skyjo',
    category: 'classic',
    accentId: 'sky',
    minPlayers: 2,
    maxPlayers: 8,
    durationMinutes: '20–30',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'skyjo',
      turnTracker: true,
    },
  },
  {
    id: 'ticket-to-ride',
    category: 'board',
    accentId: 'amber',
    minPlayers: 2,
    maxPlayers: 5,
    durationMinutes: '30–60',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [],
    modules: {
      mode: 'ticket-to-ride',
      turnTracker: true,
    },
  },
  {
    id: 'color-match',
    category: 'action',
    accentId: 'rose',
    minPlayers: 2,
    maxPlayers: 8,
    durationMinutes: '15–30',
    deckPreset: 'color-match-108',
    initialDealCount: 7,
    flipStarterToDiscard: true,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.32, y: 0.5, w: 0.16, h: 0.36 },
      { id: 'discard', kind: 'discard', x: 0.66, y: 0.5, w: 0.22, h: 0.42 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      reverseDirection: true,
      scoreSheet: 'standard',
    },
  },
  {
    id: 'texas-holdem',
    category: 'casino',
    accentId: 'amber',
    minPlayers: 2,
    maxPlayers: 8,
    durationMinutes: '30–60',
    deckPreset: 'standard-52',
    initialDealCount: 2,
    startingChips: 1000,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.12, y: 0.39, w: 0.13, h: 0.34 },
      { id: 'flop', kind: 'flop', x: 0.44, y: 0.39, w: 0.4, h: 0.36 },
      { id: 'turn', kind: 'turn', x: 0.73, y: 0.39, w: 0.13, h: 0.36 },
      { id: 'river', kind: 'river', x: 0.87, y: 0.39, w: 0.13, h: 0.36 },
      { id: 'pot', kind: 'pot', x: 0.5, y: 0.86, w: 0.46, h: 0.15 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      chipsPot: true,
      holdemBoard: true,
      disablePlayerDraw: true,
    },
  },
  {
    id: 'mau-mau',
    category: 'classic',
    accentId: 'cyan',
    minPlayers: 2,
    maxPlayers: 6,
    durationMinutes: '10–20',
    deckPreset: 'skat-32',
    initialDealCount: 5,
    flipStarterToDiscard: true,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.32, y: 0.5, w: 0.16, h: 0.36 },
      { id: 'discard', kind: 'discard', x: 0.66, y: 0.5, w: 0.22, h: 0.42 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      reverseDirection: true,
      scoreSheet: 'standard',
    },
  },
  {
    id: 'rummy',
    category: 'classic',
    accentId: 'emerald',
    minPlayers: 2,
    maxPlayers: 6,
    durationMinutes: '25–45',
    deckPreset: 'rummy-110',
    initialDealCount: 13,
    flipStarterToDiscard: true,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.18, y: 0.32, w: 0.14, h: 0.32 },
      { id: 'discard', kind: 'discard', x: 0.4, y: 0.32, w: 0.16, h: 0.32 },
      { id: 'melds', kind: 'melds', x: 0.5, y: 0.72, w: 0.84, h: 0.38 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      scoreSheet: 'standard',
    },
  },
  {
    id: 'canasta',
    category: 'classic',
    accentId: 'amber',
    minPlayers: 2,
    maxPlayers: 6,
    durationMinutes: '30–60',
    deckPreset: 'canasta-108',
    initialDealCount: -2,
    flipStarterToDiscard: true,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.34, y: 0.36, w: 0.14, h: 0.3 },
      { id: 'discard', kind: 'discard', x: 0.66, y: 0.36, w: 0.16, h: 0.3 },
      { id: 'melds', kind: 'melds', x: 0.5, y: 0.72, w: 0.84, h: 0.38 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      scoreSheet: 'standard',
      allowTeams: true,
      takeDiscardPile: true,
      canastaHints: true,
    },
  },
  {
    id: 'skat',
    category: 'trick-taking',
    accentId: 'sky',
    minPlayers: 3,
    maxPlayers: 4,
    durationMinutes: '20–40',
    deckPreset: 'skat-32',
    initialDealCount: 10,
    dealSkatBlind: true,
    zones: [
      { id: 'trick', kind: 'trick', x: 0.44, y: 0.54, w: 0.46, h: 0.56 },
      { id: 'blind', kind: 'blind', x: 0.82, y: 0.34, w: 0.2, h: 0.36 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      trickSweeper: true,
      scoreSheet: 'standard',
    },
  },
  {
    id: 'doppelkopf',
    category: 'trick-taking',
    accentId: 'lime',
    minPlayers: 4,
    maxPlayers: 4,
    durationMinutes: '30–60',
    deckPreset: 'doppelkopf-40',
    initialDealCount: 10,
    zones: [{ id: 'trick', kind: 'trick', x: 0.5, y: 0.5, w: 0.56, h: 0.62 }],
    modules: {
      mode: 'cards',
      turnTracker: true,
      trickSweeper: true,
      scoreSheet: 'standard',
    },
  },
  {
    id: 'wizard',
    category: 'trick-taking',
    accentId: 'violet',
    minPlayers: 3,
    maxPlayers: 6,
    durationMinutes: '30–50',
    deckPreset: 'wizard-60',
    initialDealCount: -1,
    flipTrumpCard: true,
    zones: [
      { id: 'draw', kind: 'draw', x: 0.16, y: 0.5, w: 0.14, h: 0.34 },
      { id: 'trick', kind: 'trick', x: 0.5, y: 0.54, w: 0.4, h: 0.56 },
      { id: 'trump', kind: 'trump', x: 0.83, y: 0.36, w: 0.18, h: 0.36 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      trickSweeper: true,
      scoreSheet: 'wizard-bids',
    },
  },
  {
    id: 'sandbox',
    category: 'sandbox',
    accentId: 'fuchsia',
    minPlayers: 1,
    maxPlayers: 8,
    durationMinutes: '∞',
    deckPreset: 'standard-52',
    initialDealCount: 0,
    zones: [{ id: 'draw', kind: 'draw', x: 0.24, y: 0.5, w: 0.16, h: 0.36 }],
    modules: {
      mode: 'cards',
      turnTracker: true,
      diceTray: true,
      scoreSheet: 'standard',
    },
  },
] as const;

export function getGamePack(id: GamePackId, extraPacks?: readonly GamePackDef[]): GamePackDef {
  return (
    extraPacks?.find((p) => p.id === id) ??
    GAME_PACKS.find((p) => p.id === id) ??
    GAME_PACKS[GAME_PACKS.length - 1]!
  );
}
