import type { SeatPosition, SupportedLocale, TableEdge } from './room.js';
import type { DeckPreset } from './tabletop.js';

export type BuiltInGamePackId =
  | 'ludo'
  | 'yahtzee'
  | 'tile-rummy'
  | 'skyjo'
  | 'ticket-to-ride'
  | 'color-match'
  | 'texas-holdem'
  | 'mau-mau'
  | 'canasta'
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
  /** Optional metadata for per-player edge meld zones */
  ownerPlayerId?: string;
  ownerName?: string;
  ownerAccentId?: string;
  ownerEdge?: TableEdge;
}

export interface GamePackModules {
  mode?: 'cards' | 'ludo' | 'yahtzee' | 'tile-rummy' | 'skyjo' | 'ticket-to-ride';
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
  playerMelds?: boolean;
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
      { id: 'draw', kind: 'draw', x: 0.42, y: 0.5, w: 0.13, h: 0.26 },
      { id: 'discard', kind: 'discard', x: 0.58, y: 0.5, w: 0.14, h: 0.26 },
    ],
    modules: {
      mode: 'cards',
      turnTracker: true,
      scoreSheet: 'standard',
      allowTeams: true,
      takeDiscardPile: true,
      canastaHints: true,
      playerMelds: true,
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
    zones: [{ id: 'draw', kind: 'draw', x: 0.42, y: 0.5, w: 0.14, h: 0.26 }],
    modules: {
      mode: 'cards',
      turnTracker: true,
      diceTray: true,
      scoreSheet: 'standard',
      playerMelds: true,
    },
  },
] as const;

export interface SeatedMeldPlayer {
  id: string;
  seat: SeatPosition | null;
  name?: string;
  accentId?: string;
}

export function getPlayerMeldZoneId(playerId: string): string {
  return `meld:${playerId}`;
}

export function buildPlayerMeldZones(players: readonly SeatedMeldPlayer[]): TableZoneDef[] {
  const byEdge: Record<TableEdge, SeatedMeldPlayer[]> = {
    north: [],
    south: [],
    west: [],
    east: [],
  };

  for (const player of players) {
    if (!player.seat) continue;
    byEdge[player.seat.edge].push(player);
  }

  for (const edge of ['north', 'south', 'west', 'east'] as const) {
    byEdge[edge].sort((a, b) => (a.seat?.slot ?? 0) - (b.seat?.slot ?? 0));
  }

  const hasWest = byEdge.west.length > 0;
  const hasEast = byEdge.east.length > 0;
  const zones: TableZoneDef[] = [];

  const pushHorizontalEdge = (edge: 'north' | 'south', y: number) => {
    const list = byEdge[edge];
    if (list.length === 0) return;
    const leftBound = hasWest ? 0.28 : 0.06;
    const rightBound = hasEast ? 0.72 : 0.94;
    const gap = 0.02;
    const zoneW = Number(
      ((rightBound - leftBound - gap * (list.length - 1)) / list.length).toFixed(4),
    );
    list.forEach((p, idx) => {
      const zoneX = Number((leftBound + zoneW / 2 + idx * (zoneW + gap)).toFixed(4));
      zones.push({
        id: getPlayerMeldZoneId(p.id),
        kind: 'melds',
        x: zoneX,
        y,
        w: zoneW,
        h: 0.21,
        ownerPlayerId: p.id,
        ownerName: p.name,
        ownerAccentId: p.accentId,
        ownerEdge: edge,
      });
    });
  };

  const pushVerticalEdge = (edge: 'west' | 'east', x: number) => {
    const list = byEdge[edge];
    if (list.length === 0) return;
    const topBound = 0.08;
    const bottomBound = 0.92;
    const gap = 0.03;
    const zoneH = Number(
      ((bottomBound - topBound - gap * (list.length - 1)) / list.length).toFixed(4),
    );
    list.forEach((p, idx) => {
      const zoneY = Number((topBound + zoneH / 2 + idx * (zoneH + gap)).toFixed(4));
      zones.push({
        id: getPlayerMeldZoneId(p.id),
        kind: 'melds',
        x,
        y: zoneY,
        w: 0.23,
        h: zoneH,
        ownerPlayerId: p.id,
        ownerName: p.name,
        ownerAccentId: p.accentId,
        ownerEdge: edge,
      });
    });
  };

  pushHorizontalEdge('north', 0.165);
  pushHorizontalEdge('south', 0.835);
  pushVerticalEdge('west', 0.145);
  pushVerticalEdge('east', 0.855);

  return zones;
}

export function getEffectivePackZones(
  pack: GamePackDef,
  players: readonly SeatedMeldPlayer[],
): TableZoneDef[] {
  return [...pack.zones, ...(pack.modules.playerMelds ? buildPlayerMeldZones(players) : [])];
}

export function getGamePack(id: GamePackId, extraPacks?: readonly GamePackDef[]): GamePackDef {
  return (
    extraPacks?.find((p) => p.id === id) ??
    GAME_PACKS.find((p) => p.id === id) ??
    GAME_PACKS[GAME_PACKS.length - 1]!
  );
}
