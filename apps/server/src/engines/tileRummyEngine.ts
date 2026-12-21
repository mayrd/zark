import {
  TILE_COLORS,
  isCompleteFourColorGroup,
  sortMeldTiles,
  validateTileMeld,
  type DeviceRole,
  type TabletopActionResponse,
  type TileColor,
  type TileItem,
  type TileMeld,
  type TileRummyState,
} from '@zark/shared';
import { shuffleInPlace } from './deckBuilder.js';

interface InternalMeld {
  id: string;
  tiles: TileItem[];
}

interface TurnSnapshot {
  bag?: TileItem[];
  discardPile?: TileItem[];
  melds: InternalMeld[];
  clearedMelds?: InternalMeld[];
  racks: Record<string, TileItem[]>;
}

export interface PersistedTileRummyState {
  playerOrder: string[];
  turnPlayerId: string | null;
  bag: TileItem[];
  discardPile?: TileItem[];
  melds: InternalMeld[];
  clearedMelds?: InternalMeld[];
  racks: Record<string, TileItem[]>;
  turnSnapshot: TurnSnapshot | null;
  hasActedThisTurn: boolean;
  roundNumber: number;
  winnerPlayerId: string | null;
  scores: Record<string, number>;
  nextMeldSeq: number;
}

const COLOR_SORT_ORDER: Readonly<Record<TileColor | 'joker', number>> = {
  red: 0,
  blue: 1,
  amber: 2,
  black: 3,
  joker: 4,
};

function buildTileBag(): TileItem[] {
  const bag: TileItem[] = [];
  let seq = 1;
  for (let copy = 0; copy < 2; copy++) {
    for (const color of TILE_COLORS) {
      for (let value = 1; value <= 13; value++) {
        bag.push({
          id: `tile_${seq++}`,
          color,
          value,
          isJoker: false,
        });
      }
    }
  }
  bag.push({ id: `tile_${seq++}`, color: 'joker', value: 0, isJoker: true });
  bag.push({ id: `tile_${seq}`, color: 'joker', value: 0, isJoker: true });
  shuffleInPlace(bag);
  return bag;
}

function cloneMelds(melds: readonly InternalMeld[]): InternalMeld[] {
  return melds.map((m) => ({
    id: m.id,
    tiles: m.tiles.map((t) => ({ ...t })),
  }));
}

function cloneRacks(racks: Record<string, TileItem[]>): Record<string, TileItem[]> {
  const out: Record<string, TileItem[]> = {};
  for (const [pid, tiles] of Object.entries(racks)) {
    out[pid] = tiles.map((t) => ({ ...t }));
  }
  return out;
}

function projectMeld(meld: InternalMeld): TileMeld {
  const check = validateTileMeld(meld.tiles);
  return {
    id: meld.id,
    tiles: meld.tiles.map((t) => ({ ...t })),
    valid: check.valid,
    kind: check.kind,
  };
}

export class TileRummyEngine {
  private playerOrder: string[] = [];
  private turnPlayerId: string | null = null;
  private bag: TileItem[] = [];
  private discardPile: TileItem[] = [];
  private melds: InternalMeld[] = [];
  private clearedMelds: InternalMeld[] = [];
  private racks: Record<string, TileItem[]> = {};
  private turnSnapshot: TurnSnapshot | null = null;
  private hasActedThisTurn = false;
  private roundNumber = 1;
  private winnerPlayerId: string | null = null;
  private scores: Record<string, number> = {};
  private nextMeldSeq = 1;

  constructor(persisted?: PersistedTileRummyState) {
    if (persisted) {
      this.playerOrder = [...(persisted.playerOrder ?? [])];
      this.turnPlayerId = persisted.turnPlayerId ?? null;
      this.bag = (persisted.bag ?? []).map((t) => ({ ...t }));
      this.discardPile = (persisted.discardPile ?? []).map((t) => ({ ...t }));
      this.melds = cloneMelds(persisted.melds ?? []);
      this.clearedMelds = cloneMelds(persisted.clearedMelds ?? []);
      this.racks = cloneRacks(persisted.racks ?? {});
      this.turnSnapshot = persisted.turnSnapshot
        ? {
            bag: persisted.turnSnapshot.bag
              ? persisted.turnSnapshot.bag.map((t) => ({ ...t }))
              : undefined,
            discardPile: persisted.turnSnapshot.discardPile
              ? persisted.turnSnapshot.discardPile.map((t) => ({ ...t }))
              : undefined,
            melds: cloneMelds(persisted.turnSnapshot.melds ?? []),
            clearedMelds: persisted.turnSnapshot.clearedMelds
              ? cloneMelds(persisted.turnSnapshot.clearedMelds)
              : undefined,
            racks: cloneRacks(persisted.turnSnapshot.racks ?? {}),
          }
        : null;
      this.hasActedThisTurn = Boolean(persisted.hasActedThisTurn);
      this.roundNumber = persisted.roundNumber ?? 1;
      this.winnerPlayerId = persisted.winnerPlayerId ?? null;
      this.scores = { ...(persisted.scores ?? {}) };
      this.nextMeldSeq = persisted.nextMeldSeq ?? 1;
    }
  }

  setup(seatedPlayerIds: string[]): void {
    this.bag = buildTileBag();
    this.discardPile = [];
    this.melds = [];
    this.clearedMelds = [];
    this.racks = {};
    this.scores = {};
    this.playerOrder = seatedPlayerIds.length > 0 ? [...seatedPlayerIds] : ['solo'];
    this.turnPlayerId = this.playerOrder[0] ?? 'solo';
    this.roundNumber = 1;
    this.winnerPlayerId = null;
    this.hasActedThisTurn = false;
    this.nextMeldSeq = 1;

    for (const pid of this.playerOrder) {
      const hand = this.bag.splice(0, 14);
      this.sortTileList(hand, 'color');
      this.racks[pid] = hand;
      this.scores[pid] = 0;
    }
    this.captureSnapshot();
  }

  getWinnerInfo(): { winnerPlayerId: string | null; scores: Record<string, number> } {
    return { winnerPlayerId: this.winnerPlayerId, scores: { ...this.scores } };
  }

  private captureSnapshot(): void {
    this.turnSnapshot = {
      bag: this.bag.map((t) => ({ ...t })),
      discardPile: this.discardPile.map((t) => ({ ...t })),
      melds: cloneMelds(this.melds),
      clearedMelds: cloneMelds(this.clearedMelds),
      racks: cloneRacks(this.racks),
    };
  }

  private pruneAndArchiveMelds(): void {
    const active: InternalMeld[] = [];
    for (const meld of this.melds) {
      if (meld.tiles.length === 0) continue;
      meld.tiles = sortMeldTiles(meld.tiles);
      if (isCompleteFourColorGroup(meld.tiles)) {
        this.clearedMelds.push({
          id: meld.id,
          tiles: meld.tiles.map((t) => ({ ...t })),
        });
      } else {
        active.push(meld);
      }
    }
    this.melds = active;
  }

  private sortTileList(tiles: TileItem[], mode: 'color' | 'number'): void {
    tiles.sort((a, b) => {
      if (mode === 'number') {
        if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
        if (a.value !== b.value) return a.value - b.value;
        return COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
      }
      const cDiff = COLOR_SORT_ORDER[a.color] - COLOR_SORT_ORDER[b.color];
      if (cDiff !== 0) return cDiff;
      return a.value - b.value;
    });
  }

  private resolveActingPlayer(actorPlayerId: string | null): string | null {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') return 'solo';
    if (actorPlayerId && this.racks[actorPlayerId]) return actorPlayerId;
    return this.turnPlayerId;
  }

  drawTile(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.bag.length === 0 && this.discardPile.length > 1) {
      const top = this.discardPile.pop()!;
      this.bag.push(...this.discardPile);
      shuffleInPlace(this.bag);
      this.discardPile = [top];
    }
    if (this.bag.length === 0) return { ok: false, error: 'NO_CARDS_AVAILABLE' };

    if (this.winnerPlayerId === pid) {
      this.winnerPlayerId = null;
    }

    const drawn = this.bag.shift()!;
    this.racks[pid]!.push(drawn);
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  discardTile(actorPlayerId: string | null, tileId: string): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };

    const rack = this.racks[pid]!;
    const idx = rack.findIndex((t) => t.id === tileId);
    if (idx === -1) return { ok: false, error: 'CARD_NOT_FOUND' };

    const [tile] = rack.splice(idx, 1);
    this.discardPile.push(tile!);
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  drawDiscard(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.discardPile.length === 0) return { ok: false, error: 'NO_CARDS_AVAILABLE' };

    if (this.winnerPlayerId === pid) {
      this.winnerPlayerId = null;
    }

    const top = this.discardPile.pop()!;
    this.racks[pid]!.push(top);
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  playMeld(actorPlayerId: string | null, tileIds: string[]): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (!Array.isArray(tileIds) || tileIds.length === 0) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const rack = this.racks[pid]!;
    const uniqueIds = Array.from(new Set(tileIds));
    const picked: TileItem[] = [];
    for (const id of uniqueIds) {
      const tile = rack.find((t) => t.id === id);
      if (!tile) return { ok: false, error: 'CARD_NOT_FOUND' };
      picked.push(tile);
    }

    this.racks[pid] = rack.filter((t) => !uniqueIds.includes(t.id));
    this.melds.push({
      id: `meld_${this.nextMeldSeq++}`,
      tiles: sortMeldTiles(picked),
    });
    this.pruneAndArchiveMelds();
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  addToMeld(
    actorPlayerId: string | null,
    tileIdOrIds: string | string[],
    meldId: string,
    position: 'start' | 'end' = 'end',
  ): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };

    const rawIds = Array.isArray(tileIdOrIds) ? tileIdOrIds : [tileIdOrIds];
    const uniqueIds = Array.from(new Set(rawIds.filter((id) => Boolean(id))));
    if (uniqueIds.length === 0) return { ok: false, error: 'INVALID_MOVE' };

    const rack = this.racks[pid]!;
    const picked: TileItem[] = [];
    for (const id of uniqueIds) {
      const tile = rack.find((t) => t.id === id);
      if (!tile) return { ok: false, error: 'CARD_NOT_FOUND' };
      picked.push(tile);
    }

    const meld = this.melds.find((m) => m.id === meldId);
    if (!meld) return { ok: false, error: 'INVALID_MOVE' };

    const pickedSet = new Set(uniqueIds);
    this.racks[pid] = rack.filter((t) => !pickedSet.has(t.id));
    if (position === 'start') {
      meld.tiles.unshift(...picked);
    } else {
      meld.tiles.push(...picked);
    }
    this.pruneAndArchiveMelds();
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  moveTileBetweenMelds(
    actorPlayerId: string | null,
    tileId: string,
    fromMeldId: string,
    toMeldId: string,
    position: 'start' | 'end' = 'end',
  ): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };

    const fromMeld = this.melds.find((m) => m.id === fromMeldId);
    const toMeld = this.melds.find((m) => m.id === toMeldId);
    if (!fromMeld || !toMeld) return { ok: false, error: 'INVALID_MOVE' };
    const tileIdx = fromMeld.tiles.findIndex((t) => t.id === tileId);
    if (tileIdx === -1) return { ok: false, error: 'CARD_NOT_FOUND' };

    const [tile] = fromMeld.tiles.splice(tileIdx, 1);
    if (position === 'start') {
      toMeld.tiles.unshift(tile!);
    } else {
      toMeld.tiles.push(tile!);
    }
    this.pruneAndArchiveMelds();
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  returnTileToRack(
    actorPlayerId: string | null,
    tileId: string,
    fromMeldId: string,
  ): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };

    const fromMeld = this.melds.find((m) => m.id === fromMeldId);
    if (!fromMeld) return { ok: false, error: 'INVALID_MOVE' };
    const tileIdx = fromMeld.tiles.findIndex((t) => t.id === tileId);
    if (tileIdx === -1) return { ok: false, error: 'CARD_NOT_FOUND' };

    const [tile] = fromMeld.tiles.splice(tileIdx, 1);
    this.racks[pid]!.push(tile!);
    this.pruneAndArchiveMelds();
    if (this.winnerPlayerId === pid) {
      this.winnerPlayerId = null;
    }
    this.hasActedThisTurn = true;
    return { ok: true };
  }

  sortRack(actorPlayerId: string | null, mode: 'color' | 'number'): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.racks[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    this.sortTileList(this.racks[pid]!, mode);
    return { ok: true };
  }

  undoTurn(_actorPlayerId: string | null): TabletopActionResponse {
    if (!this.turnSnapshot) return { ok: false, error: 'INVALID_MOVE' };

    this.winnerPlayerId = null;
    if (this.turnSnapshot.bag) {
      this.bag = this.turnSnapshot.bag.map((t) => ({ ...t }));
    }
    if (this.turnSnapshot.discardPile) {
      this.discardPile = this.turnSnapshot.discardPile.map((t) => ({ ...t }));
    }
    this.melds = cloneMelds(this.turnSnapshot.melds);
    if (this.turnSnapshot.clearedMelds) {
      this.clearedMelds = cloneMelds(this.turnSnapshot.clearedMelds);
    }
    this.racks = cloneRacks(this.turnSnapshot.racks);
    this.hasActedThisTurn = false;
    return { ok: true };
  }

  endTurn(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid) return { ok: false, error: 'SEAT_REQUIRED' };

    // Check if the acting player emptied their rack -> win banner & scoring!
    if ((this.racks[pid] ?? []).length === 0) {
      if (this.winnerPlayerId !== pid) {
        this.winnerPlayerId = pid;
        let winnerGain = 0;
        for (const otherPid of this.playerOrder) {
          if (otherPid === pid) continue;
          const penalty = (this.racks[otherPid] ?? []).reduce(
            (acc, t) => acc + (t.isJoker ? 30 : t.value),
            0,
          );
          winnerGain += penalty;
          this.scores[otherPid] = (this.scores[otherPid] ?? 0) - penalty;
        }
        this.scores[pid] = (this.scores[pid] ?? 0) + winnerGain;
      }
      return { ok: true };
    }

    this.winnerPlayerId = null;
    this.advanceTurnInternal();
    return { ok: true };
  }

  private advanceTurnInternal(): void {
    this.hasActedThisTurn = false;
    if (this.playerOrder.length === 0) {
      this.turnPlayerId = null;
      this.captureSnapshot();
      return;
    }
    const currIdx = this.turnPlayerId
      ? Math.max(0, this.playerOrder.indexOf(this.turnPlayerId))
      : 0;
    const nextIdx = (currIdx + 1) % this.playerOrder.length;
    this.turnPlayerId = this.playerOrder[nextIdx] ?? null;
    if (nextIdx <= currIdx && this.playerOrder.length > 0) {
      this.roundNumber += 1;
    }
    this.captureSnapshot();
  }

  ensurePlayer(playerId: string): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') {
      const soloRack = this.racks['solo'] ?? [];
      this.playerOrder = [playerId];
      this.racks = { [playerId]: soloRack };
      this.scores = { [playerId]: 0 };
      this.turnPlayerId = playerId;
      this.captureSnapshot();
      return;
    }
    if (!this.playerOrder.includes(playerId)) {
      this.playerOrder.push(playerId);
      const hand = this.bag.splice(0, Math.min(14, this.bag.length));
      this.sortTileList(hand, 'color');
      this.racks[playerId] = hand;
      this.scores[playerId] = 0;
      this.captureSnapshot();
    }
  }

  handlePlayerRemoved(playerId: string): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') return;
    const idx = this.playerOrder.indexOf(playerId);
    if (idx === -1) return;
    const returnedTiles = this.racks[playerId] ?? [];
    this.bag.push(...returnedTiles);
    shuffleInPlace(this.bag);
    delete this.racks[playerId];
    delete this.scores[playerId];
    this.playerOrder.splice(idx, 1);
    if (this.playerOrder.length === 0) {
      this.setup([]);
      return;
    }
    if (this.turnPlayerId === playerId) {
      this.turnPlayerId = this.playerOrder[idx % this.playerOrder.length] ?? null;
      this.hasActedThisTurn = false;
      this.captureSnapshot();
    }
  }

  /**
   * STRICT ZERO-TRUST PROJECTION:
   * `myRack` ONLY includes the requesting `viewerPlayerId`'s private tiles when `role === 'player'`.
   * TV (`role === 'table'`) and spectators always receive `myRack: []`.
   */
  projectForClient(role: DeviceRole, viewerPlayerId?: string): TileRummyState {
    const rackKey =
      role === 'player' && viewerPlayerId && this.racks[viewerPlayerId]
        ? viewerPlayerId
        : null;

    const myRack = rackKey ? (this.racks[rackKey] ?? []).map((t) => ({ ...t })) : [];
    const turnSnapshotTileIds = rackKey
      ? (this.turnSnapshot?.racks[rackKey] ?? []).map((t) => t.id)
      : [];

    const rackCounts: Record<string, number> = {};
    for (const pid of this.playerOrder) {
      rackCounts[pid] = (this.racks[pid] ?? []).length;
    }

    return {
      playerOrder: [...this.playerOrder],
      turnPlayerId: this.turnPlayerId,
      bagCount: this.bag.length,
      discardPile: this.discardPile.map((t) => ({ ...t })),
      melds: this.melds.map(projectMeld),
      clearedMeldsCount: this.clearedMelds.length,
      myRack,
      rackCounts,
      turnSnapshotTileIds,
      canUndoTurn: this.hasActedThisTurn,
      hasActedThisTurn: this.hasActedThisTurn,
      roundNumber: this.roundNumber,
      winnerPlayerId: this.winnerPlayerId,
      scores: { ...this.scores },
    };
  }

  serialize(): PersistedTileRummyState {
    return {
      playerOrder: [...this.playerOrder],
      turnPlayerId: this.turnPlayerId,
      bag: this.bag.map((t) => ({ ...t })),
      discardPile: this.discardPile.map((t) => ({ ...t })),
      melds: cloneMelds(this.melds),
      clearedMelds: cloneMelds(this.clearedMelds),
      racks: cloneRacks(this.racks),
      turnSnapshot: this.turnSnapshot
        ? {
            bag: this.turnSnapshot.bag ? this.turnSnapshot.bag.map((t) => ({ ...t })) : undefined,
            discardPile: this.turnSnapshot.discardPile
              ? this.turnSnapshot.discardPile.map((t) => ({ ...t }))
              : undefined,
            melds: cloneMelds(this.turnSnapshot.melds),
            clearedMelds: this.turnSnapshot.clearedMelds
              ? cloneMelds(this.turnSnapshot.clearedMelds)
              : undefined,
            racks: cloneRacks(this.turnSnapshot.racks),
          }
        : null,
      hasActedThisTurn: this.hasActedThisTurn,
      roundNumber: this.roundNumber,
      winnerPlayerId: this.winnerPlayerId,
      scores: { ...this.scores },
      nextMeldSeq: this.nextMeldSeq,
    };
  }
}
