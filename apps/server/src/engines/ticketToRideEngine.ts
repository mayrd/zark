import crypto from 'node:crypto';
import {
  TICKET_TO_RIDE_INITIAL_HAND,
  TICKET_TO_RIDE_MARKET_SIZE,
  TICKET_TO_RIDE_MAX_PLAYERS,
  TRAIN_CARD_DISTRIBUTION,
  TRAIN_PLAYER_COLORS,
  TRAIN_ROUTE_POINTS,
  compareTrainCards,
  type DeviceRole,
  type TabletopActionResponse,
  type TicketToRideState,
  type TrainCard,
  type TrainPlayerColor,
  type TrainRouteLength,
  type TrainScoreLogEntry,
} from '@zark/shared';
import { clamp, shuffleInPlace } from './deckBuilder.js';

const SCORE_LOG_LIMIT = 40;

export interface PersistedTicketToRideState {
  playerOrder: string[];
  turnPlayerId: string | null;
  roundNumber: number;
  drawPile: TrainCard[];
  market: Array<TrainCard | null>;
  discardPile: TrainCard[];
  hands: Record<string, TrainCard[]>;
  playerColors: Record<string, TrainPlayerColor>;
  scores: Record<string, number>;
  drawnThisTurn: number;
  tookFaceUpJokerThisTurn: boolean;
  scoreLog: TrainScoreLogEntry[];
}

export function buildTicketToRideDeck(): TrainCard[] {
  const deck: TrainCard[] = [];
  let seq = 1;
  for (const entry of TRAIN_CARD_DISTRIBUTION) {
    for (let i = 0; i < entry.count; i++) {
      deck.push({ id: `ttr_${seq++}`, color: entry.color });
    }
  }
  shuffleInPlace(deck);
  return deck;
}

function isValidRouteLength(value: number): value is TrainRouteLength {
  return Number.isInteger(value) && value >= 1 && value <= 7;
}

function isValidPlayerColor(value: string): value is TrainPlayerColor {
  return (TRAIN_PLAYER_COLORS as readonly string[]).includes(value);
}

function cloneCard(card: TrainCard): TrainCard {
  return { id: card.id, color: card.color };
}

function cloneHands(hands: Record<string, TrainCard[]>): Record<string, TrainCard[]> {
  const out: Record<string, TrainCard[]> = {};
  for (const [pid, cards] of Object.entries(hands)) {
    out[pid] = cards.map(cloneCard);
  }
  return out;
}

function normalizeMarket(raw?: Array<TrainCard | null>): Array<TrainCard | null> {
  const out: Array<TrainCard | null> = [];
  for (let i = 0; i < TICKET_TO_RIDE_MARKET_SIZE; i++) {
    const item = raw?.[i];
    out.push(item ? cloneCard(item) : null);
  }
  return out;
}

export class TicketToRideEngine {
  private playerOrder: string[] = [];
  private turnPlayerId: string | null = null;
  private roundNumber = 1;
  private drawPile: TrainCard[] = [];
  private market: Array<TrainCard | null> = Array.from(
    { length: TICKET_TO_RIDE_MARKET_SIZE },
    () => null,
  );
  private discardPile: TrainCard[] = [];
  private hands: Record<string, TrainCard[]> = {};
  private playerColors: Record<string, TrainPlayerColor> = {};
  private scores: Record<string, number> = {};
  private drawnThisTurn = 0;
  private tookFaceUpJokerThisTurn = false;
  private scoreLog: TrainScoreLogEntry[] = [];

  constructor(persisted?: PersistedTicketToRideState) {
    if (persisted) {
      this.playerOrder = [...(persisted.playerOrder ?? [])];
      this.turnPlayerId = persisted.turnPlayerId ?? null;
      this.roundNumber = persisted.roundNumber ?? 1;
      this.drawPile = (persisted.drawPile ?? []).map(cloneCard);
      this.market = normalizeMarket(persisted.market);
      this.discardPile = (persisted.discardPile ?? []).map(cloneCard);
      this.hands = cloneHands(persisted.hands ?? {});
      this.playerColors = { ...(persisted.playerColors ?? {}) };
      this.scores = { ...(persisted.scores ?? {}) };
      this.drawnThisTurn = Math.max(0, Math.floor(persisted.drawnThisTurn ?? 0));
      this.tookFaceUpJokerThisTurn = Boolean(persisted.tookFaceUpJokerThisTurn);
      this.scoreLog = (persisted.scoreLog ?? []).map((entry) => ({ ...entry }));
    }
  }

  setup(seatedPlayerIds: string[]): void {
    const capped = seatedPlayerIds.slice(0, TICKET_TO_RIDE_MAX_PLAYERS);
    this.playerOrder = capped.length > 0 ? [...capped] : ['solo'];
    this.roundNumber = 1;
    this.playerColors = {};
    this.scores = {};
    this.scoreLog = [];
    this.drawnThisTurn = 0;
    this.tookFaceUpJokerThisTurn = false;

    this.playerOrder.forEach((pid, idx) => {
      this.playerColors[pid] = TRAIN_PLAYER_COLORS[idx % TRAIN_PLAYER_COLORS.length]!;
      this.scores[pid] = 0;
    });

    this.turnPlayerId = this.playerOrder[0] ?? null;
    this.dealFreshDeck();
  }

  startNewGame(): void {
    this.roundNumber += 1;
    const prevTurn = this.turnPlayerId;
    this.scores = {};
    this.scoreLog = [];
    this.drawnThisTurn = 0;
    this.tookFaceUpJokerThisTurn = false;

    for (const pid of this.playerOrder) {
      this.scores[pid] = 0;
      if (!this.playerColors[pid] || !isValidPlayerColor(this.playerColors[pid]!)) {
        this.playerColors[pid] = this.pickUnusedColor();
      }
    }

    if (this.playerOrder.length > 0) {
      const idx = prevTurn ? this.playerOrder.indexOf(prevTurn) : -1;
      this.turnPlayerId =
        idx !== -1
          ? this.playerOrder[(idx + 1) % this.playerOrder.length]!
          : this.playerOrder[0]!;
    } else {
      this.turnPlayerId = null;
    }

    this.dealFreshDeck();
  }

  ensurePlayer(playerId: string): void {
    if (this.hands[playerId]) {
      if (this.scores[playerId] === undefined) this.scores[playerId] = 0;
      if (!this.playerColors[playerId]) this.playerColors[playerId] = this.pickUnusedColor();
      if (!this.playerOrder.includes(playerId)) this.playerOrder.push(playerId);
      return;
    }

    // Migrate solo preview session cleanly to the first seated player
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') {
      const soloHand = this.hands.solo ?? [];
      const soloScore = this.scores.solo ?? 0;
      const soloColor = this.playerColors.solo ?? TRAIN_PLAYER_COLORS[0]!;
      this.playerOrder = [playerId];
      this.hands = { [playerId]: soloHand };
      this.scores = { [playerId]: soloScore };
      this.playerColors = { [playerId]: soloColor };
      if (this.turnPlayerId === 'solo') {
        this.turnPlayerId = playerId;
      }
      this.scoreLog = this.scoreLog.map((entry) =>
        entry.playerId === 'solo' ? { ...entry, playerId } : entry,
      );
      return;
    }

    if (this.playerOrder.length >= TICKET_TO_RIDE_MAX_PLAYERS) {
      return;
    }

    this.playerOrder.push(playerId);
    this.playerColors[playerId] = this.pickUnusedColor();
    this.scores[playerId] = 0;
    const dealt = this.drawPile.splice(0, TICKET_TO_RIDE_INITIAL_HAND);
    dealt.sort(compareTrainCards);
    this.hands[playerId] = dealt;
    if (!this.turnPlayerId) {
      this.turnPlayerId = playerId;
    }
  }

  handlePlayerRemoved(departingPlayerId: string): void {
    const idx = this.playerOrder.indexOf(departingPlayerId);
    if (idx === -1 && !this.hands[departingPlayerId]) return;

    const returned = this.hands[departingPlayerId] ?? [];
    if (returned.length > 0) {
      this.drawPile.push(...returned);
      shuffleInPlace(this.drawPile);
    }

    delete this.hands[departingPlayerId];
    delete this.scores[departingPlayerId];
    delete this.playerColors[departingPlayerId];

    if (idx !== -1) {
      this.playerOrder.splice(idx, 1);
    }

    if (this.turnPlayerId === departingPlayerId) {
      if (this.playerOrder.length === 0) {
        this.turnPlayerId = null;
      } else {
        const nextIdx = idx !== -1 ? idx % this.playerOrder.length : 0;
        this.turnPlayerId = this.playerOrder[nextIdx]!;
      }
      this.drawnThisTurn = 0;
      this.tookFaceUpJokerThisTurn = false;
    }
  }

  getRoundNumber(): number {
    return this.roundNumber;
  }

  getTurnPlayerId(): string | null {
    return this.turnPlayerId;
  }

  getScores(): Record<string, number> {
    return { ...this.scores };
  }

  drawFromPile(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    const card = this.drawPile.shift();
    if (!card) return { ok: false, error: 'NO_CARDS_AVAILABLE' };

    const hand = (this.hands[pid] ??= []);
    hand.push(card);

    if (pid === this.turnPlayerId) {
      this.drawnThisTurn += 1;
    }
    return { ok: true };
  }

  takeMarketCard(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= TICKET_TO_RIDE_MARKET_SIZE) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const card = this.market[slotIndex];
    if (!card) return { ok: false, error: 'NO_CARDS_AVAILABLE' };

    const hand = (this.hands[pid] ??= []);
    hand.push(card);

    // Immediately refill empty market slot from draw pile
    this.market[slotIndex] = this.drawPile.shift() ?? null;

    if (pid === this.turnPlayerId) {
      this.drawnThisTurn += 1;
      if (card.color === 'joker') {
        this.tookFaceUpJokerThisTurn = true;
      }
    }
    return { ok: true };
  }

  discardCards(
    actorPlayerId: string | null,
    cardIds: string[],
    routeLength?: TrainRouteLength,
  ): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    if (!Array.isArray(cardIds) || cardIds.length === 0) {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }

    if (routeLength !== undefined && !isValidRouteLength(routeLength)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const uniqueIds = Array.from(new Set(cardIds));
    const hand = this.hands[pid] ?? [];
    const byId = new Map(hand.map((c) => [c.id, c]));
    const cardsToDiscard: TrainCard[] = [];

    for (const id of uniqueIds) {
      const card = byId.get(id);
      if (!card) return { ok: false, error: 'CARD_NOT_FOUND' };
      cardsToDiscard.push(card);
    }

    const discardSet = new Set(uniqueIds);
    this.hands[pid] = hand.filter((c) => !discardSet.has(c.id));
    this.discardPile.push(...cardsToDiscard);

    if (routeLength !== undefined) {
      this.addScoreEntry(pid, TRAIN_ROUTE_POINTS[routeLength], routeLength);
    }
    return { ok: true };
  }

  takeTopDiscard(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    const top = this.discardPile.pop();
    if (!top) return { ok: false, error: 'NO_CARDS_AVAILABLE' };

    const hand = (this.hands[pid] ??= []);
    hand.push(top);
    return { ok: true };
  }

  /**
   * Anytime table option: takes ALL cards from the discard pile, turns them face-down,
   * merges & shuffles them into the draw pile, and immediately refills any empty market slots.
   */
  shuffleDiscardIntoDraw(): TabletopActionResponse {
    if (this.discardPile.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    this.drawPile.push(...this.discardPile);
    this.discardPile = [];
    shuffleInPlace(this.drawPile);
    this.refillEmptyMarketSlots();
    return { ok: true };
  }

  refreshMarket(): TabletopActionResponse {
    const hasMarketCards = this.market.some((c) => c !== null);
    if (!hasMarketCards && this.drawPile.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    for (let i = 0; i < TICKET_TO_RIDE_MARKET_SIZE; i++) {
      const card = this.market[i];
      if (card) {
        this.discardPile.push(card);
        this.market[i] = null;
      }
    }

    this.refillEmptyMarketSlots();
    return { ok: true };
  }

  sortHand(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    const hand = this.hands[pid];
    if (!hand) return { ok: false, error: 'PLAYER_NOT_FOUND' };
    hand.sort(compareTrainCards);
    return { ok: true };
  }

  setPlayerColor(
    actorPlayerId: string | null,
    color: TrainPlayerColor,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!isValidPlayerColor(color)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const pid =
      targetPlayerId && this.hands[targetPlayerId]
        ? targetPlayerId
        : this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    const previousColor = this.playerColors[pid] ?? this.pickUnusedColor();
    if (previousColor === color) {
      this.playerColors[pid] = color;
      return { ok: true };
    }

    const holder = this.playerOrder.find((id) => id !== pid && this.playerColors[id] === color);
    if (holder) {
      this.playerColors[holder] = previousColor;
    }
    this.playerColors[pid] = color;
    return { ok: true };
  }

  scoreRoute(
    actorPlayerId: string | null,
    routeLength: TrainRouteLength,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!isValidRouteLength(routeLength)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const pid =
      targetPlayerId && this.hands[targetPlayerId]
        ? targetPlayerId
        : this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    this.addScoreEntry(pid, TRAIN_ROUTE_POINTS[routeLength], routeLength);
    return { ok: true };
  }

  adjustScore(
    actorPlayerId: string | null,
    delta: number,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!Number.isFinite(delta)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    const safeDelta = clamp(Math.trunc(delta), -200, 200);
    if (safeDelta === 0) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const pid =
      targetPlayerId && this.hands[targetPlayerId]
        ? targetPlayerId
        : this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    this.addScoreEntry(pid, safeDelta);
    return { ok: true };
  }

  undoLastScore(actorPlayerId: string | null, targetPlayerId?: string): TabletopActionResponse {
    if (this.scoreLog.length === 0) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const filterPid =
      targetPlayerId && this.hands[targetPlayerId]
        ? targetPlayerId
        : actorPlayerId && this.hands[actorPlayerId]
          ? actorPlayerId
          : null;

    let removeIdx = -1;
    if (filterPid) {
      for (let i = this.scoreLog.length - 1; i >= 0; i--) {
        if (this.scoreLog[i]!.playerId === filterPid) {
          removeIdx = i;
          break;
        }
      }
    } else {
      removeIdx = this.scoreLog.length - 1;
    }

    if (removeIdx === -1) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const [entry] = this.scoreLog.splice(removeIdx, 1);
    if (!entry) return { ok: false, error: 'INVALID_MOVE' };

    this.scores[entry.playerId] = (this.scores[entry.playerId] ?? 0) - entry.delta;
    return { ok: true };
  }

  endTurn(): TabletopActionResponse {
    if (this.playerOrder.length === 0) {
      this.turnPlayerId = null;
      return { ok: false, error: 'NO_SEATED_PLAYERS' };
    }

    const currentIdx = this.turnPlayerId ? this.playerOrder.indexOf(this.turnPlayerId) : -1;
    const nextIdx = currentIdx === -1 ? 0 : (currentIdx + 1) % this.playerOrder.length;
    this.turnPlayerId = this.playerOrder[nextIdx]!;
    this.drawnThisTurn = 0;
    this.tookFaceUpJokerThisTurn = false;
    return { ok: true };
  }

  projectForClient(role: DeviceRole, viewerPlayerId?: string): TicketToRideState {
    const handCounts: Record<string, number> = {};
    for (const pid of this.playerOrder) {
      handCounts[pid] = this.hands[pid]?.length ?? 0;
    }

    const isSolo = this.playerOrder.length === 1 && this.playerOrder[0] === 'solo';
    const myHand: TrainCard[] =
      role === 'player'
        ? viewerPlayerId && this.hands[viewerPlayerId]
          ? this.hands[viewerPlayerId]!.map(cloneCard)
          : isSolo
            ? (this.hands.solo ?? []).map(cloneCard)
            : []
        : [];

    const discardTop =
      this.discardPile.length > 0
        ? cloneCard(this.discardPile[this.discardPile.length - 1]!)
        : null;

    return {
      playerOrder: [...this.playerOrder],
      turnPlayerId: this.turnPlayerId,
      roundNumber: this.roundNumber,
      drawCount: this.drawPile.length,
      market: this.market.map((c) => (c ? cloneCard(c) : null)),
      discardTop,
      recentDiscards: this.discardPile.slice(-3).map(cloneCard),
      discardCount: this.discardPile.length,
      myHand,
      handCounts,
      playerColors: { ...this.playerColors },
      scores: { ...this.scores },
      drawnThisTurn: this.drawnThisTurn,
      tookFaceUpJokerThisTurn: this.tookFaceUpJokerThisTurn,
      scoreLog: this.scoreLog.map((entry) => ({ ...entry })),
    };
  }

  serialize(): PersistedTicketToRideState {
    return {
      playerOrder: [...this.playerOrder],
      turnPlayerId: this.turnPlayerId,
      roundNumber: this.roundNumber,
      drawPile: this.drawPile.map(cloneCard),
      market: this.market.map((c) => (c ? cloneCard(c) : null)),
      discardPile: this.discardPile.map(cloneCard),
      hands: cloneHands(this.hands),
      playerColors: { ...this.playerColors },
      scores: { ...this.scores },
      drawnThisTurn: this.drawnThisTurn,
      tookFaceUpJokerThisTurn: this.tookFaceUpJokerThisTurn,
      scoreLog: this.scoreLog.map((entry) => ({ ...entry })),
    };
  }

  private dealFreshDeck(): void {
    this.drawPile = buildTicketToRideDeck();
    this.discardPile = [];
    this.hands = {};
    this.market = Array.from({ length: TICKET_TO_RIDE_MARKET_SIZE }, () => null);

    for (const pid of this.playerOrder) {
      const dealt = this.drawPile.splice(0, TICKET_TO_RIDE_INITIAL_HAND);
      dealt.sort(compareTrainCards);
      this.hands[pid] = dealt;
    }

    this.refillEmptyMarketSlots();
  }

  private refillEmptyMarketSlots(): void {
    for (let i = 0; i < TICKET_TO_RIDE_MARKET_SIZE; i++) {
      if (this.market[i] === null) {
        this.market[i] = this.drawPile.shift() ?? null;
      }
    }
  }

  private resolveActingPlayer(actorPlayerId: string | null): string | null {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') {
      return 'solo';
    }
    if (actorPlayerId && this.hands[actorPlayerId]) {
      return actorPlayerId;
    }
    if (actorPlayerId === null) {
      return this.turnPlayerId ?? this.playerOrder[0] ?? null;
    }
    return null;
  }

  private pickUnusedColor(): TrainPlayerColor {
    const used = new Set(Object.values(this.playerColors));
    const free = TRAIN_PLAYER_COLORS.find((c) => !used.has(c));
    return free ?? TRAIN_PLAYER_COLORS[this.playerOrder.length % TRAIN_PLAYER_COLORS.length]!;
  }

  private addScoreEntry(
    playerId: string,
    delta: number,
    routeLength?: TrainRouteLength,
  ): void {
    this.scores[playerId] = (this.scores[playerId] ?? 0) + delta;
    this.scoreLog.push({
      id: `ttrs_${crypto.randomBytes(4).toString('hex')}`,
      playerId,
      delta,
      routeLength,
      at: Date.now(),
    });
    if (this.scoreLog.length > SCORE_LOG_LIMIT) {
      this.scoreLog.splice(0, this.scoreLog.length - SCORE_LOG_LIMIT);
    }
  }
}
