import type { TableEdge } from './room.js';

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

export type DeckPreset = 'standard-52' | 'skat-32';
export type CardBackStyle = 'obsidian' | 'crimson' | 'cobalt';

export interface CardFace {
  suit: CardSuit;
  rank: CardRank;
}

export interface CardLockInfo {
  playerId: string | null;
  accentId: string;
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
  deckPreset: DeckPreset;
  communityCards: PublicCommunityCard[];
  myHand: PrivateHandCard[];
  /** Number of private cards held by each playerId */
  handCounts: Record<string, number>;
  /** Count of stacked face-down cards in the community draw zone */
  drawPileCount: number;
  updatedAt: number;
}

export type TabletopErrorCode =
  | 'NOT_IN_ROOM'
  | 'CARD_NOT_FOUND'
  | 'NOT_CARD_OWNER'
  | 'CARD_LOCKED'
  | 'PLAYER_NOT_FOUND'
  | 'NO_CARDS_AVAILABLE'
  | 'NO_SEATED_PLAYERS';

export interface TabletopMutationOk {
  ok: true;
}

export interface TabletopMutationError {
  ok: false;
  error: TabletopErrorCode;
}

export type TabletopActionResponse = TabletopMutationOk | TabletopMutationError;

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
  /** Optional normalized horizontal offset hint (-1..1) from flick direction */
  xHint?: number;
  /** Optional normalized vertical offset hint (-1..1) from flick speed */
  yHint?: number;
  /** Whether to orient card toward the player's seated edge (Flat Table Mode) */
  rotateToSeat?: boolean;
}

export interface PullToHandPayload {
  /** Omit cardId to draw the top card from the community draw pile */
  cardId?: string;
  /** Omit targetPlayerId to pull into the calling player's own hand */
  targetPlayerId?: string;
}

export interface ReorderHandPayload {
  orderedCardIds: string[];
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
