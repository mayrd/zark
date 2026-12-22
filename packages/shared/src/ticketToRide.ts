export type TrainCardColor =
  | 'orange'
  | 'white'
  | 'green'
  | 'violet'
  | 'black'
  | 'yellow'
  | 'blue'
  | 'red'
  | 'joker';

export const TRAIN_CARD_COLORS: readonly TrainCardColor[] = [
  'orange',
  'white',
  'green',
  'violet',
  'black',
  'yellow',
  'blue',
  'red',
  'joker',
] as const;

/**
 * Official 110-card Zug um Zug (Ticket to Ride) deck distribution:
 * - 12× each of 8 wagon colors (orange, white, green, violet, black, yellow, blue, red) = 96
 * - 14× Locomotive / Joker = 14
 * Total = 110 cards
 */
export const TRAIN_CARD_DISTRIBUTION: ReadonlyArray<{ color: TrainCardColor; count: number }> = [
  { color: 'orange', count: 12 },
  { color: 'white', count: 12 },
  { color: 'green', count: 12 },
  { color: 'violet', count: 12 },
  { color: 'black', count: 12 },
  { color: 'yellow', count: 12 },
  { color: 'blue', count: 12 },
  { color: 'red', count: 12 },
  { color: 'joker', count: 14 },
] as const;

export type TrainPlayerColor = 'blue' | 'yellow' | 'red' | 'green' | 'black';

export const TRAIN_PLAYER_COLORS: readonly TrainPlayerColor[] = [
  'blue',
  'yellow',
  'red',
  'green',
  'black',
] as const;

export type TrainRouteLength = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export const TRAIN_ROUTE_LENGTHS: readonly TrainRouteLength[] = [1, 2, 3, 4, 5, 6, 7] as const;

/**
 * Official Zug um Zug route-length scoring table (1–7 trains).
 */
export const TRAIN_ROUTE_POINTS: Readonly<Record<TrainRouteLength, number>> = {
  1: 1,
  2: 2,
  3: 4,
  4: 7,
  5: 10,
  6: 15,
  7: 18,
} as const;

export const TICKET_TO_RIDE_INITIAL_HAND = 4;
export const TICKET_TO_RIDE_MARKET_SIZE = 5;
export const TICKET_TO_RIDE_MAX_PLAYERS = 5;
export const TICKET_TO_RIDE_TRACK_LENGTH = 100;

export interface TrainCard {
  id: string;
  color: TrainCardColor;
}

export interface TrainScoreLogEntry {
  id: string;
  playerId: string;
  delta: number;
  routeLength?: TrainRouteLength;
  at: number;
}

export interface TicketToRideState {
  playerOrder: string[];
  turnPlayerId: string | null;
  roundNumber: number;
  /** Zero-trust: only count of remaining draw pile cards is exposed */
  drawCount: number;
  /** Always length 5 (TICKET_TO_RIDE_MARKET_SIZE); null when draw pile is empty */
  market: Array<TrainCard | null>;
  discardTop: TrainCard | null;
  /** Up to last 3 face-up discarded cards, oldest → newest */
  recentDiscards: TrainCard[];
  discardCount: number;
  /** Zero-trust: ONLY populated for role === 'player' && viewerPlayerId */
  myHand: TrainCard[];
  handCounts: Record<string, number>;
  playerColors: Record<string, TrainPlayerColor>;
  scores: Record<string, number>;
  drawnThisTurn: number;
  tookFaceUpJokerThisTurn: boolean;
  scoreLog: TrainScoreLogEntry[];
}

export interface TtrMarketSlotPayload {
  slotIndex: number;
}

export interface TtrDiscardCardsPayload {
  cardIds: string[];
  routeLength?: TrainRouteLength;
}

export interface TtrSetPlayerColorPayload {
  color: TrainPlayerColor;
  playerId?: string;
}

export interface TtrScoreRoutePayload {
  routeLength: TrainRouteLength;
  playerId?: string;
}

export interface TtrAdjustScorePayload {
  delta: number;
  playerId?: string;
}

export interface TtrUndoScorePayload {
  playerId?: string;
}

const TRAIN_COLOR_ORDER: Readonly<Record<TrainCardColor, number>> = {
  orange: 0,
  white: 1,
  green: 2,
  violet: 3,
  black: 4,
  yellow: 5,
  blue: 6,
  red: 7,
  joker: 8,
};

export function compareTrainCards(a: TrainCard, b: TrainCard): number {
  const colorDiff = TRAIN_COLOR_ORDER[a.color] - TRAIN_COLOR_ORDER[b.color];
  if (colorDiff !== 0) return colorDiff;
  return a.id.localeCompare(b.id, 'en', { numeric: true });
}
