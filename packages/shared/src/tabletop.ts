import type { DiceState, LudoBoardState } from './board.js';
import type { GamePackId } from './gamePacks.js';
import type { PlayerAvatarId, TableEdge } from './room.js';
import type { SkyjoState } from './skyjo.js';
import type { TicketToRideState } from './ticketToRide.js';
import type { TileRummyState } from './tileRummy.js';
import type { WordAgentsState } from './wordAgents.js';
import type { YahtzeeState } from './yahtzee.js';

export type CardSuit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

export type CardRank =
  | 'A'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '10'
  | 'J'
  | 'Q'
  | 'K';

export const CARD_SUITS: readonly CardSuit[] = ['spades', 'hearts', 'clubs', 'diamonds'] as const;

export const STANDARD_52_RANKS: readonly CardRank[] = [
  'A',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
] as const;

export const SKAT_32_RANKS: readonly CardRank[] = [
  '7',
  '8',
  '9',
  '10',
  'J',
  'Q',
  'K',
  'A',
] as const;

export const DOPPELKOPF_RANKS: readonly CardRank[] = ['10', 'J', 'Q', 'K', 'A'] as const;

export type ColorCardColor = 'red' | 'blue' | 'green' | 'yellow' | 'wild';

export type ColorCardValue =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | 'skip'
  | 'reverse'
  | '+2'
  | 'wild'
  | '+4';

export type DeckPreset =
  | 'standard-52'
  | 'skat-32'
  | 'doppelkopf-40'
  | 'rummy-110'
  | 'canasta-108'
  | 'color-match-108'
  | 'wizard-60';

export type TeamId = 'A' | 'B' | 'C' | 'D';

export const TEAM_IDS: readonly TeamId[] = ['A', 'B', 'C', 'D'] as const;

export type CardBackStyle = 'obsidian' | 'crimson' | 'cobalt';

export interface StandardCardFace {
  kind: 'standard';
  suit: CardSuit;
  rank: CardRank;
}

export interface SpecialCardFace {
  kind: 'joker' | 'wizard' | 'jester';
  variant: number;
}

export interface ColorMatchCardFace {
  kind: 'color';
  color: ColorCardColor;
  value: ColorCardValue;
}

export type CardFace = StandardCardFace | SpecialCardFace | ColorMatchCardFace;

export interface CardLockInfo {
  playerId: string | null;
  accentId: string;
}

export type HoldemStage = 'preflop' | 'flop' | 'turn' | 'river';

export interface ScoreRoundEntry {
  round: number;
  deltas: Record<string, number>;
  bids?: Record<string, number | null>;
  tricks?: Record<string, number>;
}

/**
 * Projected card visible on the Community Table.
 * Zero-trust guarantee: `face` is ONLY populated when `faceUp === true`.
 */
export interface PublicCommunityCard {
  id: string;
  faceUp: boolean;
  face?: CardFace;
  backStyle: CardBackStyle;
  /** Normalized 0..1 position across the community surface width */
  x: number;
  /** Normalized 0..1 position across the community surface height */
  y: number;
  rotation: number;
  zIndex: number;
  lockedBy?: CardLockInfo;
  lastOriginEdge?: TableEdge;
  playedByPlayerId?: string;
}

/**
 * Projected card inside the requesting player's OWN private hand.
 * Always includes `face` so the owner recognizes their card even if toggled
 * to `faceUp: false` for a hidden (face-down) play onto the table.
 */
export interface PrivateHandCard {
  id: string;
  face: CardFace;
  backStyle: CardBackStyle;
  /** Controls whether the card lands face-up or face-down when swiped up */
  faceUp: boolean;
  handOrder: number;
}

/**
 * Personalized tabletop projection sent per-socket.
 * Never exposes other players' hand faces or face-down community cards.
 */
export interface TabletopClientState {
  activeGameId: GamePackId;
  deckPreset: DeckPreset;
  roundNumber: number;
  turnPlayerId: string | null;
  turnDirection: 1 | -1;
  communityCards: PublicCommunityCard[];
  myHand: PrivateHandCard[];
  /** Number of private cards held by each playerId */
  handCounts: Record<string, number>;
  /** Count of stacked face-down cards in the community draw zone */
  drawPileCount: number;
  /** Poker / betting chips state */
  chips: Record<string, number>;
  pot: number;
  playerBets: Record<string, number>;
  holdemStage: HoldemStage;
  /** Trick-taking & Wizard / standard scoring state */
  tricks: Record<string, number>;
  bids: Record<string, number | null>;
  scores: Record<string, number>;
  scoreHistory: ScoreRoundEntry[];
  /** Optional free-choice team assignments (Team A–D or null for Solo) */
  teams: Record<string, TeamId | null>;
  /** Reusable synced Dice primitive (Ludo + Yahtzee + Freeplay Sandbox) */
  dice: DiceState;
  /** Active Ludo / Mensch ärgere dich nicht board state (when activeGameId === 'ludo') */
  ludo: LudoBoardState | null;
  /** Active Yahtzee / Kniffel state (when activeGameId === 'yahtzee') */
  yahtzee: YahtzeeState | null;
  /** Active Word Agents state (when activeGameId === 'word-agents') */
  wordAgents: WordAgentsState | null;
  /** Active Tile Rummy state (when activeGameId === 'tile-rummy') */
  tileRummy: TileRummyState | null;
  /** Active Skyjo state (when activeGameId === 'skyjo') */
  skyjo: SkyjoState | null;
  /** Active Zug um Zug / Ticket to Ride state (when activeGameId === 'ticket-to-ride') */
  ticketToRide: TicketToRideState | null;
  updatedAt: number;
}

export type TabletopErrorCode =
  | 'NOT_IN_ROOM'
  | 'CARD_NOT_FOUND'
  | 'NOT_CARD_OWNER'
  | 'CARD_LOCKED'
  | 'PLAYER_NOT_FOUND'
  | 'NO_CARDS_AVAILABLE'
  | 'NO_SEATED_PLAYERS'
  | 'SEAT_REQUIRED'
  | 'INSUFFICIENT_CHIPS'
  | 'INVALID_MOVE';

export interface TabletopMutationOk {
  ok: true;
}

export interface TabletopMutationError {
  ok: false;
  error: TabletopErrorCode;
}

export type TabletopActionResponse = TabletopMutationOk | TabletopMutationError;

export interface LaunchGamePayload {
  gameId: GamePackId;
}

export interface SpawnDeckPayload {
  preset: DeckPreset;
  backStyle?: CardBackStyle;
}

export interface DealCardsPayload {
  countPerPlayer: number;
}

export interface CardDragStartPayload {
  cardId: string;
}

export interface CardDragMovePayload {
  cardId: string;
  x: number;
  y: number;
}

export interface CardDragEndPayload {
  cardId: string;
  x: number;
  y: number;
  rotation?: number;
}

export interface CardLiveMovedEvent {
  cardId: string;
  x: number;
  y: number;
  zIndex: number;
  lockedBy?: CardLockInfo;
}

export interface FlipCardPayload {
  cardId: string;
}

export interface SendToCommunityPayload {
  cardIds: string[];
  xHint?: number;
  yHint?: number;
  rotateToSeat?: boolean;
  targetX?: number;
  targetY?: number;
  targetZoneId?: string;
  faceUp?: boolean;
}

export interface ThrowAimPreviewPayload {
  active: boolean;
  x?: number;
  y?: number;
  zoneId?: string | null;
  cardCount?: number;
}

export interface ThrowAimUpdatedEvent {
  playerId: string;
  playerName: string;
  accentId: string;
  avatarId: PlayerAvatarId;
  active: boolean;
  x: number;
  y: number;
  zoneId?: string | null;
  cardCount: number;
}

export interface PullToHandPayload {
  cardId?: string;
  cardIds?: string[];
  targetPlayerId?: string;
}

export interface ReorderHandPayload {
  orderedCardIds: string[];
}

export interface AdvanceTurnPayload {
  playerId?: string;
}

export interface BetChipsPayload {
  amount: number;
  allIn?: boolean;
}

export interface AwardPotPayload {
  winnerPlayerId: string;
}

export interface ResetChipsPayload {
  startingChips?: number;
}

export interface ClaimTrickPayload {
  winnerPlayerId: string;
}

export interface SetBidPayload {
  playerId?: string;
  bid: number | null;
}

export interface AdjustScorePayload {
  playerId: string;
  delta: number;
}

export interface SetPlayerTeamPayload {
  playerId: string;
  team: TeamId | null;
}

export interface PullDiscardPilePayload {
  targetPlayerId?: string;
}

export const SUIT_SORT_ORDER: Readonly<Record<CardSuit, number>> = {
  spades: 0,
  hearts: 1,
  clubs: 2,
  diamonds: 3,
};

export const RANK_SORT_ORDER: Readonly<Record<CardRank, number>> = {
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  '10': 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export const COLOR_SORT_ORDER: Readonly<Record<ColorCardColor, number>> = {
  red: 0,
  amber: 1,
  yellow: 1,
  green: 2,
  blue: 3,
  wild: 4,
} as Record<ColorCardColor, number>;

export const COLOR_VALUE_SORT_ORDER: Readonly<Record<ColorCardValue, number>> = {
  '0': 0,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
  '5': 5,
  '6': 6,
  '7': 7,
  '8': 8,
  '9': 9,
  skip: 10,
  reverse: 11,
  '+2': 12,
  wild: 13,
  '+4': 14,
};

export function compareCardFaces(a: CardFace, b: CardFace): number {
  const kindOrder = (f: CardFace) => {
    switch (f.kind) {
      case 'jester':
        return 0;
      case 'standard':
        return 1;
      case 'color':
        return 2;
      case 'wizard':
        return 3;
      case 'joker':
        return 4;
    }
  };

  const kDiff = kindOrder(a) - kindOrder(b);
  if (kDiff !== 0) return kDiff;

  if (a.kind === 'standard' && b.kind === 'standard') {
    const suitDiff = SUIT_SORT_ORDER[a.suit] - SUIT_SORT_ORDER[b.suit];
    if (suitDiff !== 0) return suitDiff;
    return RANK_SORT_ORDER[a.rank] - RANK_SORT_ORDER[b.rank];
  }

  if (a.kind === 'color' && b.kind === 'color') {
    const cDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
    if (cDiff !== 0) return cDiff;
    return COLOR_VALUE_SORT_ORDER[a.value] - COLOR_VALUE_SORT_ORDER[b.value];
  }

  if (
    (a.kind === 'joker' || a.kind === 'wizard' || a.kind === 'jester') &&
    (b.kind === 'joker' || b.kind === 'wizard' || b.kind === 'jester')
  ) {
    return a.variant - b.variant;
  }

  return 0;
}
