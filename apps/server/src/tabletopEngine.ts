import crypto from 'node:crypto';
import {
  CARD_SUITS,
  RANK_SORT_ORDER,
  SKAT_32_RANKS,
  STANDARD_52_RANKS,
  SUIT_SORT_ORDER,
  type CardBackStyle,
  type CardFace,
  type CardLiveMovedEvent,
  type DeckPreset,
  type DeviceRole,
  type PrivateHandCard,
  type PublicCommunityCard,
  type TableEdge,
  type TabletopActionResponse,
  type TabletopClientState,
} from '@zark/shared';

export interface InternalCard {
  id: string;
  face: CardFace;
  backStyle: CardBackStyle;
  zone: 'community' | 'hand';
  ownerPlayerId: string | null;
  faceUp: boolean;
  x: number;
  y: number;
  rotation: number;
  zIndex: number;
  handOrder: number;
  lastOriginEdge?: TableEdge;
  lockedBySocketId?: string;
  lockedByPlayerId?: string | null;
  lockedByAccentId?: string;
}

export interface PersistedTabletopState {
  deckPreset: DeckPreset;
  backStyle: CardBackStyle;
  nextZIndex: number;
  updatedAt: number;
  cards: Array<Omit<InternalCard, 'lockedBySocketId' | 'lockedByPlayerId' | 'lockedByAccentId'>>;
}

const DRAW_PILE_X = 0.24;
const DRAW_PILE_Y = 0.5;
const DRAW_PILE_RADIUS = 0.14;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function organicJitter(maxAbsDeg: number = 4): number {
  return (crypto.randomInt(maxAbsDeg * 20 + 1) - maxAbsDeg * 10) / 10;
}

function edgeBaseRotation(edge: TableEdge | null | undefined, rotateToSeat: boolean): number {
  if (!rotateToSeat || !edge) return 0;
  switch (edge) {
    case 'north':
      return 180;
    case 'east':
      return -90;
    case 'west':
      return 90;
    case 'south':
    default:
      return 0;
  }
}

export class TabletopEngine {
  private deckPreset: DeckPreset = 'standard-52';
  private backStyle: CardBackStyle = 'obsidian';
  private nextZIndex = 1;
  private updatedAt = Date.now();
  private cards = new Map<string, InternalCard>();

  constructor(persisted?: PersistedTabletopState) {
    if (persisted) {
      this.deckPreset = persisted.deckPreset;
      this.backStyle = persisted.backStyle;
      this.nextZIndex = persisted.nextZIndex;
      this.updatedAt = persisted.updatedAt;
      for (const card of persisted.cards) {
        this.cards.set(card.id, { ...card, face: { ...card.face } });
      }
    }
  }

  hasCards(): boolean {
    return this.cards.size > 0;
  }

  spawnDeck(preset: DeckPreset = 'standard-52', backStyle: CardBackStyle = 'obsidian'): void {
    this.deckPreset = preset;
    this.backStyle = backStyle;
    this.cards.clear();
    this.nextZIndex = 1;

    const ranks = preset === 'skat-32' ? SKAT_32_RANKS : STANDARD_52_RANKS;
    const rawFaces: CardFace[] = [];
    for (const suit of CARD_SUITS) {
      for (const rank of ranks) {
        rawFaces.push({ suit, rank });
      }
    }

    this.shuffleInPlace(rawFaces);

    rawFaces.forEach((face, idx) => {
      const id = `c_${idx + 1}_${face.suit}_${face.rank}`;
      const stackOffset = Math.min(idx, 12) * 0.0008;
      this.cards.set(id, {
        id,
        face,
        backStyle,
        zone: 'community',
        ownerPlayerId: null,
        faceUp: false,
        x: DRAW_PILE_X - stackOffset,
        y: DRAW_PILE_Y - stackOffset,
        rotation: 0,
        zIndex: this.nextZIndex++,
        handOrder: 0,
      });
    });

    this.updatedAt = Date.now();
  }

  dealCards(seatedPlayerIds: string[], countPerPlayer: number): TabletopActionResponse {
    if (seatedPlayerIds.length === 0) {
      return { ok: false, error: 'NO_SEATED_PLAYERS' };
    }

    const safeCount = clamp(Math.floor(countPerPlayer), 1, 13);
    const drawCandidates = this.getDrawCandidates();
    if (drawCandidates.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    let dealtAny = false;
    for (let round = 0; round < safeCount; round++) {
      for (const playerId of seatedPlayerIds) {
        const card = drawCandidates.shift();
        if (!card) break;

        card.zone = 'hand';
        card.ownerPlayerId = playerId;
        card.faceUp = true;
        card.lastOriginEdge = undefined;
        this.clearLock(card);
        card.handOrder = this.getNextHandOrder(playerId);
        dealtAny = true;
      }
    }

    if (!dealtAny) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  shuffleDrawPile(): TabletopActionResponse {
    const faceDownCommunity = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'community' && !c.faceUp && !c.lockedBySocketId,
    );

    if (faceDownCommunity.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    // Prefer shuffling cards already near the draw pile; if none there, gather all face-down community cards
    const pileCards = faceDownCommunity.filter((c) => this.isNearDrawPile(c));
    const target = pileCards.length > 0 ? pileCards : faceDownCommunity;

    this.shuffleInPlace(target);
    target.forEach((card, idx) => {
      const stackOffset = Math.min(idx, 12) * 0.0008;
      card.x = DRAW_PILE_X - stackOffset;
      card.y = DRAW_PILE_Y - stackOffset;
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.lastOriginEdge = undefined;
    });

    this.updatedAt = Date.now();
    return { ok: true };
  }

  recallAll(): void {
    if (this.cards.size === 0) {
      this.spawnDeck(this.deckPreset, this.backStyle);
      return;
    }

    const allCards = Array.from(this.cards.values());
    this.shuffleInPlace(allCards);
    this.nextZIndex = 1;

    allCards.forEach((card, idx) => {
      const stackOffset = Math.min(idx, 12) * 0.0008;
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = false;
      card.x = DRAW_PILE_X - stackOffset;
      card.y = DRAW_PILE_Y - stackOffset;
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.handOrder = 0;
      card.lastOriginEdge = undefined;
      this.clearLock(card);
    });

    this.updatedAt = Date.now();
  }

  returnPlayerCardsToTable(playerId: string): boolean {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    if (owned.length === 0) return false;

    for (const card of owned) {
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = false;
      card.x = DRAW_PILE_X;
      card.y = DRAW_PILE_Y;
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.handOrder = 0;
      card.lastOriginEdge = undefined;
      this.clearLock(card);
    }

    this.updatedAt = Date.now();
    return true;
  }

  lockCard(
    cardId: string,
    socketId: string,
    playerId: string | null,
    accentId: string,
  ): { ok: true; event: CardLiveMovedEvent } | { ok: false; error: 'CARD_NOT_FOUND' | 'CARD_LOCKED' } {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) {
      return { ok: false, error: 'CARD_LOCKED' };
    }

    card.lockedBySocketId = socketId;
    card.lockedByPlayerId = playerId;
    card.lockedByAccentId = accentId;
    card.zIndex = this.nextZIndex++;
    this.updatedAt = Date.now();

    return {
      ok: true,
      event: {
        cardId: card.id,
        x: card.x,
        y: card.y,
        zIndex: card.zIndex,
        lockedBy: { playerId, accentId },
      },
    };
  }

  moveLockedCard(cardId: string, socketId: string, x: number, y: number): CardLiveMovedEvent | null {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') return null;
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) return null;

    card.x = clamp(x, 0.06, 0.94);
    card.y = clamp(y, 0.08, 0.92);

    return {
      cardId: card.id,
      x: card.x,
      y: card.y,
      zIndex: card.zIndex,
      lockedBy: card.lockedByAccentId
        ? { playerId: card.lockedByPlayerId ?? null, accentId: card.lockedByAccentId }
        : undefined,
    };
  }

  releaseCard(
    cardId: string,
    socketId: string,
    x: number,
    y: number,
    rotation?: number,
  ): TabletopActionResponse {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) {
      return { ok: false, error: 'CARD_LOCKED' };
    }

    card.x = clamp(x, 0.06, 0.94);
    card.y = clamp(y, 0.08, 0.92);
    if (typeof rotation === 'number' && Number.isFinite(rotation)) {
      card.rotation = rotation;
    }
    this.clearLock(card);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  releaseLocksForSocket(socketId: string): boolean {
    let released = false;
    for (const card of this.cards.values()) {
      if (card.lockedBySocketId === socketId) {
        this.clearLock(card);
        released = true;
      }
    }
    if (released) {
      this.updatedAt = Date.now();
    }
    return released;
  }

  flipCard(
    actorRole: DeviceRole,
    actorPlayerId: string | undefined,
    cardId: string,
  ): TabletopActionResponse {
    const card = this.cards.get(cardId);
    if (!card) {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }

    if (card.zone === 'hand') {
      if (actorRole !== 'player' || !actorPlayerId || card.ownerPlayerId !== actorPlayerId) {
        return { ok: false, error: 'NOT_CARD_OWNER' };
      }
      card.faceUp = !card.faceUp;
      this.updatedAt = Date.now();
      return { ok: true };
    }

    // Community card: democratic flip + raise to top
    card.faceUp = !card.faceUp;
    card.zIndex = this.nextZIndex++;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  sendToCommunity(
    playerId: string,
    edge: TableEdge | null,
    cardIds: string[],
    xHint: number = 0,
    yHint: number = 0,
    rotateToSeat: boolean = false,
  ): TabletopActionResponse {
    if (cardIds.length === 0) {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }

    const cardsToMove: InternalCard[] = [];
    for (const id of cardIds) {
      const card = this.cards.get(id);
      if (!card) return { ok: false, error: 'CARD_NOT_FOUND' };
      if (card.zone !== 'hand' || card.ownerPlayerId !== playerId) {
        return { ok: false, error: 'NOT_CARD_OWNER' };
      }
      cardsToMove.push(card);
    }

    const clampedXHint = clamp(xHint, -1, 1);
    const clampedYHint = clamp(yHint, -1, 1);

    // Seat-aware landing anchor on the community surface (leaving left draw pile clear)
    let baseX = 0.56;
    let baseY = 0.5;
    switch (edge) {
      case 'south':
        baseX = 0.56 + clampedXHint * 0.22;
        baseY = 0.62 - clampedYHint * 0.16;
        break;
      case 'north':
        baseX = 0.56 - clampedXHint * 0.22;
        baseY = 0.36 + clampedYHint * 0.16;
        break;
      case 'west':
        baseX = 0.44 + clampedYHint * 0.16;
        baseY = 0.5 + clampedXHint * 0.2;
        break;
      case 'east':
        baseX = 0.68 - clampedYHint * 0.16;
        baseY = 0.5 - clampedXHint * 0.2;
        break;
      default:
        baseX = 0.56 + clampedXHint * 0.2;
        baseY = 0.52 - clampedYHint * 0.12;
        break;
    }

    const spreadStep = cardsToMove.length > 1 ? 0.055 : 0;
    const startOffset = -((cardsToMove.length - 1) * spreadStep) / 2;

    cardsToMove.forEach((card, index) => {
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.x = clamp(baseX + startOffset + index * spreadStep, 0.12, 0.88);
      card.y = clamp(baseY + (index % 2 === 0 ? -0.008 : 0.008), 0.14, 0.86);
      card.rotation = edgeBaseRotation(edge, rotateToSeat) + organicJitter(4);
      card.zIndex = this.nextZIndex++;
      card.lastOriginEdge = edge ?? 'south';
      this.clearLock(card);
    });

    this.repackHandOrder(playerId);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  pullToHand(targetPlayerId: string, cardId?: string): TabletopActionResponse {
    let card: InternalCard | undefined;

    if (cardId) {
      card = this.cards.get(cardId);
      if (!card || card.zone !== 'community') {
        return { ok: false, error: 'CARD_NOT_FOUND' };
      }
    } else {
      // Draw top card from draw pile (preferring face-down pile, fallback to topmost community card)
      const candidates = this.getDrawCandidates();
      card = candidates[0];
      if (!card) {
        const anyCommunity = Array.from(this.cards.values())
          .filter((c) => c.zone === 'community')
          .sort((a, b) => b.zIndex - a.zIndex);
        card = anyCommunity[0];
      }
      if (!card) {
        return { ok: false, error: 'NO_CARDS_AVAILABLE' };
      }
    }

    card.zone = 'hand';
    card.ownerPlayerId = targetPlayerId;
    // Always reveal newly drawn/pulled cards to the owner in their private hand
    card.faceUp = true;
    card.lastOriginEdge = undefined;
    this.clearLock(card);
    card.handOrder = this.getNextHandOrder(targetPlayerId);

    this.updatedAt = Date.now();
    return { ok: true };
  }

  reorderHand(playerId: string, orderedCardIds: string[]): TabletopActionResponse {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    const ownedMap = new Map(owned.map((c) => [c.id, c]));

    let order = 0;
    const seen = new Set<string>();
    for (const id of orderedCardIds) {
      const card = ownedMap.get(id);
      if (card && !seen.has(id)) {
        card.handOrder = order++;
        seen.add(id);
      }
    }
    for (const card of owned) {
      if (!seen.has(card.id)) {
        card.handOrder = order++;
      }
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  sortHand(playerId: string): TabletopActionResponse {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    owned.sort((a, b) => {
      const suitDiff = SUIT_SORT_ORDER[a.face.suit] - SUIT_SORT_ORDER[b.face.suit];
      if (suitDiff !== 0) return suitDiff;
      return RANK_SORT_ORDER[a.face.rank] - RANK_SORT_ORDER[b.face.rank];
    });

    owned.forEach((card, index) => {
      card.handOrder = index;
    });

    this.updatedAt = Date.now();
    return { ok: true };
  }

  /**
   * Zero-trust client projection.
   * - Table screens NEVER receive private hand card faces or face-down community faces.
   * - Player phones ONLY receive faces for their own hand + face-up community cards.
   */
  projectForClient(role: DeviceRole, viewerPlayerId?: string): TabletopClientState {
    const communityCards: PublicCommunityCard[] = [];
    const myHand: PrivateHandCard[] = [];
    const handCounts: Record<string, number> = {};
    let drawPileCount = 0;

    for (const card of this.cards.values()) {
      if (card.zone === 'community') {
        if (!card.faceUp && this.isNearDrawPile(card)) {
          drawPileCount++;
        }
        const projected: PublicCommunityCard = {
          id: card.id,
          faceUp: card.faceUp,
          backStyle: card.backStyle,
          x: card.x,
          y: card.y,
          rotation: card.rotation,
          zIndex: card.zIndex,
          lastOriginEdge: card.lastOriginEdge,
        };
        if (card.faceUp) {
          projected.face = { ...card.face };
        }
        if (card.lockedByAccentId) {
          projected.lockedBy = {
            playerId: card.lockedByPlayerId ?? null,
            accentId: card.lockedByAccentId,
          };
        }
        communityCards.push(projected);
      } else if (card.ownerPlayerId) {
        handCounts[card.ownerPlayerId] = (handCounts[card.ownerPlayerId] ?? 0) + 1;
        if (role === 'player' && viewerPlayerId && card.ownerPlayerId === viewerPlayerId) {
          myHand.push({
            id: card.id,
            face: { ...card.face },
            backStyle: card.backStyle,
            faceUp: card.faceUp,
            handOrder: card.handOrder,
          });
        }
      }
    }

    communityCards.sort((a, b) => a.zIndex - b.zIndex);
    myHand.sort((a, b) => a.handOrder - b.handOrder);

    return {
      deckPreset: this.deckPreset,
      communityCards,
      myHand,
      handCounts,
      drawPileCount,
      updatedAt: this.updatedAt,
    };
  }

  serialize(): PersistedTabletopState {
    return {
      deckPreset: this.deckPreset,
      backStyle: this.backStyle,
      nextZIndex: this.nextZIndex,
      updatedAt: this.updatedAt,
      cards: Array.from(this.cards.values()).map((c) => ({
        id: c.id,
        face: { ...c.face },
        backStyle: c.backStyle,
        zone: c.zone,
        ownerPlayerId: c.ownerPlayerId,
        faceUp: c.faceUp,
        x: c.x,
        y: c.y,
        rotation: c.rotation,
        zIndex: c.zIndex,
        handOrder: c.handOrder,
        lastOriginEdge: c.lastOriginEdge,
      })),
    };
  }

  private getDrawCandidates(): InternalCard[] {
    const faceDown = Array.from(this.cards.values())
      .filter((c) => c.zone === 'community' && !c.faceUp && !c.lockedBySocketId)
      .sort((a, b) => b.zIndex - a.zIndex);

    const inPile = faceDown.filter((c) => this.isNearDrawPile(c));
    return inPile.length > 0 ? inPile : faceDown;
  }

  private isNearDrawPile(card: InternalCard): boolean {
    const dx = card.x - DRAW_PILE_X;
    const dy = card.y - DRAW_PILE_Y;
    return Math.hypot(dx, dy) <= DRAW_PILE_RADIUS;
  }

  private getNextHandOrder(playerId: string): number {
    let maxOrder = -1;
    for (const card of this.cards.values()) {
      if (card.zone === 'hand' && card.ownerPlayerId === playerId && card.handOrder > maxOrder) {
        maxOrder = card.handOrder;
      }
    }
    return maxOrder + 1;
  }

  private repackHandOrder(playerId: string): void {
    const owned = Array.from(this.cards.values())
      .filter((c) => c.zone === 'hand' && c.ownerPlayerId === playerId)
      .sort((a, b) => a.handOrder - b.handOrder);
    owned.forEach((card, index) => {
      card.handOrder = index;
    });
  }

  private clearLock(card: InternalCard): void {
    card.lockedBySocketId = undefined;
    card.lockedByPlayerId = undefined;
    card.lockedByAccentId = undefined;
  }

  private shuffleInPlace<T>(items: T[]): void {
    for (let i = items.length - 1; i > 0; i--) {
      const j = crypto.randomInt(i + 1);
      const tmp = items[i]!;
      items[i] = items[j]!;
      items[j] = tmp;
    }
  }
}
