import {
  SKYJO_DECK_DISTRIBUTION,
  SKYJO_GRID_SIZE,
  SKYJO_TARGET_SCORE,
  type DeviceRole,
  type SkyjoDiscardTop,
  type SkyjoHeldCard,
  type SkyjoPhase,
  type SkyjoRoundSummary,
  type SkyjoSlot,
  type SkyjoState,
  type TabletopActionResponse,
} from '@zark/shared';
import { shuffleInPlace } from './deckBuilder.js';

interface InternalSkyjoCard {
  id: string;
  value: number;
}

interface InternalSkyjoSlot extends InternalSkyjoCard {
  faceUp: boolean;
}

interface InternalSkyjoHeld extends InternalSkyjoCard {
  source: 'draw' | 'discard';
}

export interface PersistedSkyjoState {
  playerOrder: string[];
  phase: SkyjoPhase;
  turnPlayerId: string | null;
  roundNumber: number;
  drawPile: InternalSkyjoCard[];
  discardPile: InternalSkyjoCard[];
  grids: Record<string, Array<InternalSkyjoSlot | null>>;
  clearedColumns: Record<string, number>;
  heldByPlayerId: string | null;
  heldCard: InternalSkyjoHeld | null;
  mustFlipPlayerId: string | null;
  roundEnderPlayerId: string | null;
  finalTurnsRemainingPlayerIds: string[];
  totalScores: Record<string, number>;
  lastRoundSummary: SkyjoRoundSummary | null;
  roundHistory: SkyjoRoundSummary[];
  winnerPlayerIds: string[];
}

export function buildSkyjoDeck(): InternalSkyjoCard[] {
  const deck: InternalSkyjoCard[] = [];
  let seq = 1;
  for (const entry of SKYJO_DECK_DISTRIBUTION) {
    for (let i = 0; i < entry.count; i++) {
      deck.push({ id: `sj_${seq++}`, value: entry.value });
    }
  }
  shuffleInPlace(deck);
  return deck;
}

function cloneGrids(
  grids: Record<string, Array<InternalSkyjoSlot | null>>,
): Record<string, Array<InternalSkyjoSlot | null>> {
  const out: Record<string, Array<InternalSkyjoSlot | null>> = {};
  for (const [pid, slots] of Object.entries(grids)) {
    out[pid] = slots.map((s) => (s ? { ...s } : null));
  }
  return out;
}

function cloneSummary(summary: SkyjoRoundSummary | null): SkyjoRoundSummary | null {
  if (!summary) return null;
  return {
    roundNumber: summary.roundNumber,
    roundScores: { ...summary.roundScores },
    rawRoundScores: { ...summary.rawRoundScores },
    doubledPlayerId: summary.doubledPlayerId,
    enderPlayerId: summary.enderPlayerId,
  };
}

export class SkyjoEngine {
  private playerOrder: string[] = [];
  private phase: SkyjoPhase = 'setup';
  private turnPlayerId: string | null = null;
  private roundNumber = 1;
  private drawPile: InternalSkyjoCard[] = [];
  private discardPile: InternalSkyjoCard[] = [];
  private grids: Record<string, Array<InternalSkyjoSlot | null>> = {};
  private clearedColumns: Record<string, number> = {};
  private heldByPlayerId: string | null = null;
  private heldCard: InternalSkyjoHeld | null = null;
  private mustFlipPlayerId: string | null = null;
  private roundEnderPlayerId: string | null = null;
  private finalTurnsRemainingPlayerIds: string[] = [];
  private totalScores: Record<string, number> = {};
  private lastRoundSummary: SkyjoRoundSummary | null = null;
  private roundHistory: SkyjoRoundSummary[] = [];
  private winnerPlayerIds: string[] = [];

  constructor(persisted?: PersistedSkyjoState) {
    if (persisted) {
      this.playerOrder = [...(persisted.playerOrder ?? [])];
      this.phase = persisted.phase ?? 'setup';
      this.turnPlayerId = persisted.turnPlayerId ?? null;
      this.roundNumber = persisted.roundNumber ?? 1;
      this.drawPile = (persisted.drawPile ?? []).map((c) => ({ ...c }));
      this.discardPile = (persisted.discardPile ?? []).map((c) => ({ ...c }));
      this.grids = cloneGrids(persisted.grids ?? {});
      this.clearedColumns = { ...(persisted.clearedColumns ?? {}) };
      this.heldByPlayerId = persisted.heldByPlayerId ?? null;
      this.heldCard = persisted.heldCard ? { ...persisted.heldCard } : null;
      this.mustFlipPlayerId = persisted.mustFlipPlayerId ?? null;
      this.roundEnderPlayerId = persisted.roundEnderPlayerId ?? null;
      this.finalTurnsRemainingPlayerIds = [...(persisted.finalTurnsRemainingPlayerIds ?? [])];
      this.totalScores = { ...(persisted.totalScores ?? {}) };
      this.lastRoundSummary = cloneSummary(persisted.lastRoundSummary ?? null);
      this.roundHistory = (persisted.roundHistory ?? []).map((s) => cloneSummary(s)!);
      this.winnerPlayerIds = [...(persisted.winnerPlayerIds ?? [])];
    }
  }

  setup(seatedPlayerIds: string[]): void {
    this.playerOrder = seatedPlayerIds.length > 0 ? [...seatedPlayerIds] : ['solo'];
    this.roundNumber = 1;
    this.totalScores = {};
    this.roundHistory = [];
    this.winnerPlayerIds = [];
    for (const pid of this.playerOrder) {
      this.totalScores[pid] = 0;
    }
    this.dealCurrentRound();
  }

  startNextRound(): void {
    if (this.phase === 'match-over') {
      this.roundNumber = 1;
      this.totalScores = {};
      this.roundHistory = [];
      this.winnerPlayerIds = [];
      for (const pid of this.playerOrder) {
        this.totalScores[pid] = 0;
      }
    } else {
      this.roundNumber += 1;
      for (const pid of this.playerOrder) {
        if (this.totalScores[pid] === undefined) {
          this.totalScores[pid] = 0;
        }
      }
    }
    this.dealCurrentRound();
  }

  private dealCurrentRound(): void {
    this.drawPile = buildSkyjoDeck();
    this.discardPile = [];
    this.grids = {};
    this.clearedColumns = {};
    this.heldByPlayerId = null;
    this.heldCard = null;
    this.mustFlipPlayerId = null;
    this.roundEnderPlayerId = null;
    this.finalTurnsRemainingPlayerIds = [];
    this.lastRoundSummary = null;
    this.turnPlayerId = null;
    this.phase = 'setup';

    for (const pid of this.playerOrder) {
      const dealt = this.drawPile.splice(0, SKYJO_GRID_SIZE);
      this.grids[pid] = dealt.map((c) => ({ ...c, faceUp: false }));
      this.clearedColumns[pid] = 0;
    }

    const starter = this.drawPile.shift();
    if (starter) {
      this.discardPile.push(starter);
    }
  }

  getRoundNumber(): number {
    return this.roundNumber;
  }

  getTurnPlayerId(): string | null {
    return this.turnPlayerId;
  }

  getWinnerInfo(): {
    finished: boolean;
    winnerPlayerIds: string[];
    totalScores: Record<string, number>;
  } {
    return {
      finished: this.phase === 'match-over',
      winnerPlayerIds: [...this.winnerPlayerIds],
      totalScores: { ...this.totalScores },
    };
  }

  private resolveActingPlayer(actorPlayerId: string | null): string | null {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') return 'solo';
    if (actorPlayerId && this.grids[actorPlayerId]) return actorPlayerId;
    return this.turnPlayerId;
  }

  private countFaceUp(pid: string): number {
    return (this.grids[pid] ?? []).filter((s) => s !== null && s.faceUp).length;
  }

  private countFaceDown(pid: string): number {
    return (this.grids[pid] ?? []).filter((s) => s !== null && !s.faceUp).length;
  }

  private sumFaceUp(pid: string): number {
    return (this.grids[pid] ?? []).reduce(
      (sum, s) => sum + (s !== null && s.faceUp ? s.value : 0),
      0,
    );
  }

  private maybeFinishSetup(): void {
    if (this.phase !== 'setup' || this.playerOrder.length === 0) return;
    const allReady = this.playerOrder.every((pid) => this.countFaceUp(pid) >= 2);
    if (!allReady) return;

    this.phase = 'playing';
    let bestPid = this.playerOrder[0]!;
    let bestSum = this.sumFaceUp(bestPid);
    for (let i = 1; i < this.playerOrder.length; i++) {
      const pid = this.playerOrder[i]!;
      const sum = this.sumFaceUp(pid);
      if (sum > bestSum) {
        bestSum = sum;
        bestPid = pid;
      }
    }
    this.turnPlayerId = bestPid;
  }

  private ensureDrawPileAvailable(): boolean {
    if (this.drawPile.length > 0) return true;
    if (this.discardPile.length <= 1) return false;
    const top = this.discardPile.pop()!;
    this.drawPile.push(...this.discardPile);
    shuffleInPlace(this.drawPile);
    this.discardPile = [top];
    return this.drawPile.length > 0;
  }

  private clearMatchingColumns(pid: string): void {
    const grid = this.grids[pid];
    if (!grid) return;
    for (let col = 0; col < 4; col++) {
      const i0 = col;
      const i1 = col + 4;
      const i2 = col + 8;
      const s0 = grid[i0];
      const s1 = grid[i1];
      const s2 = grid[i2];
      if (
        s0 &&
        s1 &&
        s2 &&
        s0.faceUp &&
        s1.faceUp &&
        s2.faceUp &&
        s0.value === s1.value &&
        s1.value === s2.value
      ) {
        this.discardPile.push(
          { id: s0.id, value: s0.value },
          { id: s1.id, value: s1.value },
          { id: s2.id, value: s2.value },
        );
        grid[i0] = null;
        grid[i1] = null;
        grid[i2] = null;
        this.clearedColumns[pid] = (this.clearedColumns[pid] ?? 0) + 1;
      }
    }
  }

  private nextPlayerAfter(pid: string, allowed?: Set<string>): string | null {
    if (this.playerOrder.length === 0) return null;
    const startIdx = Math.max(0, this.playerOrder.indexOf(pid));
    for (let step = 1; step <= this.playerOrder.length; step++) {
      const candidate = this.playerOrder[(startIdx + step) % this.playerOrder.length]!;
      if (!allowed || allowed.has(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  private finishPlayerTurn(pid: string): void {
    if (this.phase === 'playing') {
      if (this.countFaceDown(pid) === 0) {
        this.roundEnderPlayerId = pid;
        const remaining = this.playerOrder.filter((p) => p !== pid);
        if (remaining.length === 0) {
          this.finalizeRound();
          return;
        }
        this.phase = 'final-turns';
        this.finalTurnsRemainingPlayerIds = remaining;
        this.turnPlayerId = this.nextPlayerAfter(pid, new Set(remaining));
        return;
      }
      if (pid === this.turnPlayerId) {
        this.turnPlayerId = this.nextPlayerAfter(pid);
      }
      return;
    }

    if (this.phase === 'final-turns') {
      this.finalTurnsRemainingPlayerIds = this.finalTurnsRemainingPlayerIds.filter((p) => p !== pid);
      if (this.finalTurnsRemainingPlayerIds.length === 0) {
        this.finalizeRound();
        return;
      }
      this.turnPlayerId = this.nextPlayerAfter(pid, new Set(this.finalTurnsRemainingPlayerIds));
    }
  }

  private finalizeRound(): void {
    for (const pid of this.playerOrder) {
      const grid = this.grids[pid] ?? [];
      for (const slot of grid) {
        if (slot && !slot.faceUp) {
          slot.faceUp = true;
        }
      }
      this.clearMatchingColumns(pid);
    }

    const rawRoundScores: Record<string, number> = {};
    for (const pid of this.playerOrder) {
      const grid = this.grids[pid] ?? [];
      rawRoundScores[pid] = grid.reduce((sum, slot) => sum + (slot ? slot.value : 0), 0);
    }

    const roundScores: Record<string, number> = { ...rawRoundScores };
    let doubledPlayerId: string | null = null;
    if (
      this.playerOrder.length >= 2 &&
      this.roundEnderPlayerId &&
      rawRoundScores[this.roundEnderPlayerId] !== undefined &&
      rawRoundScores[this.roundEnderPlayerId]! > 0
    ) {
      const enderRaw = rawRoundScores[this.roundEnderPlayerId]!;
      const anyLowerOrEqual = this.playerOrder.some(
        (pid) => pid !== this.roundEnderPlayerId && (rawRoundScores[pid] ?? Infinity) <= enderRaw,
      );
      if (anyLowerOrEqual) {
        roundScores[this.roundEnderPlayerId] = enderRaw * 2;
        doubledPlayerId = this.roundEnderPlayerId;
      }
    }

    for (const pid of this.playerOrder) {
      this.totalScores[pid] = (this.totalScores[pid] ?? 0) + (roundScores[pid] ?? 0);
    }

    const summary: SkyjoRoundSummary = {
      roundNumber: this.roundNumber,
      roundScores,
      rawRoundScores,
      doubledPlayerId,
      enderPlayerId: this.roundEnderPlayerId,
    };
    this.lastRoundSummary = summary;
    this.roundHistory.push(cloneSummary(summary)!);

    this.turnPlayerId = null;
    this.heldCard = null;
    this.heldByPlayerId = null;
    this.mustFlipPlayerId = null;
    this.finalTurnsRemainingPlayerIds = [];

    const reachedTarget = this.playerOrder.some(
      (pid) => (this.totalScores[pid] ?? 0) >= SKYJO_TARGET_SCORE,
    );
    if (reachedTarget) {
      this.phase = 'match-over';
      const minScore = Math.min(...this.playerOrder.map((pid) => this.totalScores[pid] ?? 0));
      this.winnerPlayerIds = this.playerOrder.filter(
        (pid) => (this.totalScores[pid] ?? 0) === minScore,
      );
    } else {
      this.phase = 'round-over';
      this.winnerPlayerIds = [];
    }
  }

  flipCard(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SKYJO_GRID_SIZE) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const slot = this.grids[pid]![slotIndex];
    if (!slot || slot.faceUp) return { ok: false, error: 'INVALID_MOVE' };

    if (this.phase === 'setup') {
      if (this.countFaceUp(pid) >= 2) {
        return { ok: false, error: 'INVALID_MOVE' };
      }
      slot.faceUp = true;
      this.maybeFinishSetup();
      return { ok: true };
    }

    if (this.phase !== 'playing' && this.phase !== 'final-turns') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.heldCard !== null) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.mustFlipPlayerId !== null && this.mustFlipPlayerId !== pid) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.mustFlipPlayerId === pid) {
      this.mustFlipPlayerId = null;
    }

    slot.faceUp = true;
    this.clearMatchingColumns(pid);
    this.finishPlayerTurn(pid);
    return { ok: true };
  }

  drawFromPile(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.phase !== 'playing' && this.phase !== 'final-turns') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.heldCard !== null || this.mustFlipPlayerId !== null) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (!this.ensureDrawPileAvailable()) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    const card = this.drawPile.shift()!;
    this.heldCard = { id: card.id, value: card.value, source: 'draw' };
    this.heldByPlayerId = pid;
    return { ok: true };
  }

  takeFromDiscard(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.phase !== 'playing' && this.phase !== 'final-turns') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.heldCard !== null || this.mustFlipPlayerId !== null) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.discardPile.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    const card = this.discardPile.pop()!;
    this.heldCard = { id: card.id, value: card.value, source: 'discard' };
    this.heldByPlayerId = pid;
    return { ok: true };
  }

  swapWithSlot(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.phase !== 'playing' && this.phase !== 'final-turns') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (this.heldCard === null || this.heldByPlayerId !== pid) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SKYJO_GRID_SIZE) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const grid = this.grids[pid]!;
    const existing = grid[slotIndex];
    if (!existing) return { ok: false, error: 'INVALID_MOVE' };

    const incoming = this.heldCard;
    grid[slotIndex] = { id: incoming.id, value: incoming.value, faceUp: true };
    this.discardPile.push({ id: existing.id, value: existing.value });
    this.heldCard = null;
    this.heldByPlayerId = null;

    this.clearMatchingColumns(pid);
    this.finishPlayerTurn(pid);
    return { ok: true };
  }

  discardHeldCard(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (this.heldCard === null || this.heldCard.source !== 'draw' || this.heldByPlayerId !== pid) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const card = this.heldCard;
    this.discardPile.push({ id: card.id, value: card.value });
    this.heldCard = null;
    this.heldByPlayerId = null;

    if (this.countFaceDown(pid) > 0) {
      this.mustFlipPlayerId = pid;
    } else {
      this.finishPlayerTurn(pid);
    }
    return { ok: true };
  }

  cancelHeldCard(actorPlayerId: string | null): TabletopActionResponse {
    const pid = this.resolveActingPlayer(actorPlayerId);
    if (!pid || !this.grids[pid]) return { ok: false, error: 'SEAT_REQUIRED' };
    if (
      this.heldCard === null ||
      this.heldCard.source !== 'discard' ||
      this.heldByPlayerId !== pid
    ) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const card = this.heldCard;
    this.discardPile.push({ id: card.id, value: card.value });
    this.heldCard = null;
    this.heldByPlayerId = null;
    return { ok: true };
  }

  advanceTurn(): TabletopActionResponse {
    if (this.heldCard) {
      this.discardPile.push({ id: this.heldCard.id, value: this.heldCard.value });
      this.heldCard = null;
      this.heldByPlayerId = null;
    }
    this.mustFlipPlayerId = null;
    if (this.phase === 'playing' && this.turnPlayerId) {
      this.turnPlayerId = this.nextPlayerAfter(this.turnPlayerId);
    } else if (this.phase === 'final-turns' && this.finalTurnsRemainingPlayerIds.length > 0) {
      const allowed = new Set(this.finalTurnsRemainingPlayerIds);
      this.turnPlayerId = this.turnPlayerId
        ? this.nextPlayerAfter(this.turnPlayerId, allowed)
        : (this.finalTurnsRemainingPlayerIds[0] ?? null);
    }
    return { ok: true };
  }

  ensurePlayer(playerId: string): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') {
      const soloGrid = this.grids['solo'];
      const soloCleared = this.clearedColumns['solo'] ?? 0;
      const soloScore = this.totalScores['solo'] ?? 0;
      this.playerOrder = [playerId];
      this.grids = soloGrid ? { [playerId]: soloGrid } : {};
      this.clearedColumns = { [playerId]: soloCleared };
      this.totalScores = { [playerId]: soloScore };
      if (this.turnPlayerId === 'solo') this.turnPlayerId = playerId;
      if (this.heldByPlayerId === 'solo') this.heldByPlayerId = playerId;
      if (this.mustFlipPlayerId === 'solo') this.mustFlipPlayerId = playerId;
      if (this.roundEnderPlayerId === 'solo') this.roundEnderPlayerId = playerId;
      this.finalTurnsRemainingPlayerIds = this.finalTurnsRemainingPlayerIds.map((p) =>
        p === 'solo' ? playerId : p,
      );
      return;
    }

    if (this.playerOrder.includes(playerId)) return;
    if (this.drawPile.length < SKYJO_GRID_SIZE) return;

    this.playerOrder.push(playerId);
    const dealt = this.drawPile.splice(0, SKYJO_GRID_SIZE);
    this.grids[playerId] = dealt.map((c) => ({ ...c, faceUp: false }));
    this.clearedColumns[playerId] = 0;
    this.totalScores[playerId] = 0;
  }

  handlePlayerRemoved(playerId: string): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') return;
    const idx = this.playerOrder.indexOf(playerId);
    if (idx === -1) return;

    const returned = this.grids[playerId] ?? [];
    for (const slot of returned) {
      if (slot) this.drawPile.push({ id: slot.id, value: slot.value });
    }
    if (this.heldByPlayerId === playerId && this.heldCard) {
      this.discardPile.push({ id: this.heldCard.id, value: this.heldCard.value });
      this.heldCard = null;
      this.heldByPlayerId = null;
    }
    if (this.mustFlipPlayerId === playerId) {
      this.mustFlipPlayerId = null;
    }
    if (this.roundEnderPlayerId === playerId) {
      this.roundEnderPlayerId = null;
    }
    shuffleInPlace(this.drawPile);

    delete this.grids[playerId];
    delete this.clearedColumns[playerId];
    delete this.totalScores[playerId];
    this.playerOrder.splice(idx, 1);
    this.finalTurnsRemainingPlayerIds = this.finalTurnsRemainingPlayerIds.filter(
      (p) => p !== playerId,
    );

    if (this.playerOrder.length === 0) {
      this.setup([]);
      return;
    }

    if (this.phase === 'setup') {
      this.maybeFinishSetup();
      return;
    }

    if (this.phase === 'final-turns' && this.finalTurnsRemainingPlayerIds.length === 0) {
      this.finalizeRound();
      return;
    }

    if (this.turnPlayerId === playerId) {
      const allowed =
        this.phase === 'final-turns' ? new Set(this.finalTurnsRemainingPlayerIds) : undefined;
      const pool = allowed
        ? this.playerOrder.filter((p) => allowed.has(p))
        : this.playerOrder;
      this.turnPlayerId = pool[idx % pool.length] ?? pool[0] ?? null;
    }
  }

  /**
   * STRICT ZERO-TRUST PROJECTION:
   * - Every face-down slot on ANY player's grid ALWAYS returns `value: null`.
   * - `heldCard.value` for `source === 'draw'` is ONLY populated for
   *   `role === 'player' && viewerPlayerId === heldByPlayerId`.
   */
  projectForClient(role: DeviceRole, viewerPlayerId?: string): SkyjoState {
    const grids: Record<string, Array<SkyjoSlot | null>> = {};
    for (const [pid, slots] of Object.entries(this.grids)) {
      grids[pid] = slots.map((slot) => {
        if (!slot) return null;
        return {
          id: slot.id,
          faceUp: slot.faceUp,
          value: slot.faceUp ? slot.value : null,
        };
      });
    }

    let projectedHeld: SkyjoHeldCard | null = null;
    if (this.heldCard) {
      const canSeeValue =
        this.heldCard.source === 'discard' ||
        (role === 'player' && Boolean(viewerPlayerId) && viewerPlayerId === this.heldByPlayerId);
      projectedHeld = {
        id: this.heldCard.id,
        source: this.heldCard.source,
        value: canSeeValue ? this.heldCard.value : null,
      };
    }

    const top =
      this.discardPile.length > 0 ? this.discardPile[this.discardPile.length - 1]! : null;
    const discardTop: SkyjoDiscardTop | null = top ? { id: top.id, value: top.value } : null;

    return {
      playerOrder: [...this.playerOrder],
      phase: this.phase,
      turnPlayerId: this.turnPlayerId,
      roundNumber: this.roundNumber,
      drawCount: this.drawPile.length,
      discardTop,
      discardCount: this.discardPile.length,
      grids,
      clearedColumns: { ...this.clearedColumns },
      heldByPlayerId: this.heldByPlayerId,
      heldCard: projectedHeld,
      mustFlipPlayerId: this.mustFlipPlayerId,
      roundEnderPlayerId: this.roundEnderPlayerId,
      finalTurnsRemainingPlayerIds: [...this.finalTurnsRemainingPlayerIds],
      totalScores: { ...this.totalScores },
      lastRoundSummary: cloneSummary(this.lastRoundSummary),
      roundHistory: this.roundHistory.map((s) => cloneSummary(s)!),
      winnerPlayerIds: [...this.winnerPlayerIds],
      targetScore: SKYJO_TARGET_SCORE,
    };
  }

  serialize(): PersistedSkyjoState {
    return {
      playerOrder: [...this.playerOrder],
      phase: this.phase,
      turnPlayerId: this.turnPlayerId,
      roundNumber: this.roundNumber,
      drawPile: this.drawPile.map((c) => ({ ...c })),
      discardPile: this.discardPile.map((c) => ({ ...c })),
      grids: cloneGrids(this.grids),
      clearedColumns: { ...this.clearedColumns },
      heldByPlayerId: this.heldByPlayerId,
      heldCard: this.heldCard ? { ...this.heldCard } : null,
      mustFlipPlayerId: this.mustFlipPlayerId,
      roundEnderPlayerId: this.roundEnderPlayerId,
      finalTurnsRemainingPlayerIds: [...this.finalTurnsRemainingPlayerIds],
      totalScores: { ...this.totalScores },
      lastRoundSummary: cloneSummary(this.lastRoundSummary),
      roundHistory: this.roundHistory.map((s) => cloneSummary(s)!),
      winnerPlayerIds: [...this.winnerPlayerIds],
    };
  }
}
