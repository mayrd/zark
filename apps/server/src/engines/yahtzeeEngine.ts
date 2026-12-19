import {
  calculateYahtzeeScore,
  calculateYahtzeeTotals,
  isYahtzeeCategory,
  type TabletopActionResponse,
  type YahtzeeCategory,
  type YahtzeeScoreSheet,
  type YahtzeeState,
  type YahtzeeTotals,
} from '@zark/shared';

export interface PersistedYahtzeeState {
  playerOrder: string[];
  currentPlayerId: string | null;
  rollsUsed: number;
  maxRolls: number;
  sheets: Record<string, YahtzeeScoreSheet>;
  roundNumber: number;
  finished: boolean;
  winnerPlayerIds: string[];
  lastScored?: {
    playerId: string;
    category: YahtzeeCategory;
    points: number;
    at: number;
  } | null;
}

const MAX_ROLLS_PER_TURN = 3;

export class YahtzeeEngine {
  private playerOrder: string[] = [];
  private currentPlayerId: string | null = null;
  private rollsUsed = 0;
  private readonly maxRolls = MAX_ROLLS_PER_TURN;
  private sheets: Record<string, YahtzeeScoreSheet> = {};
  private roundNumber = 1;
  private finished = false;
  private winnerPlayerIds: string[] = [];
  private lastScored: PersistedYahtzeeState['lastScored'] = null;

  constructor(persisted?: PersistedYahtzeeState) {
    if (persisted) {
      this.playerOrder = [...persisted.playerOrder];
      this.currentPlayerId = persisted.currentPlayerId;
      this.rollsUsed = persisted.rollsUsed;
      this.sheets = {};
      for (const [pid, sheet] of Object.entries(persisted.sheets ?? {})) {
        this.sheets[pid] = { ...sheet };
      }
      this.roundNumber = persisted.roundNumber ?? 1;
      this.finished = Boolean(persisted.finished);
      this.winnerPlayerIds = [...(persisted.winnerPlayerIds ?? [])];
      this.lastScored = persisted.lastScored ? { ...persisted.lastScored } : null;
    }
  }

  setup(seatedPlayerIds: string[]): void {
    this.playerOrder = seatedPlayerIds.length > 0 ? [...seatedPlayerIds] : ['solo'];
    this.currentPlayerId = this.playerOrder[0] ?? 'solo';
    this.rollsUsed = 0;
    this.sheets = {};
    for (const pid of this.playerOrder) {
      this.sheets[pid] = {};
    }
    this.roundNumber = 1;
    this.finished = false;
    this.winnerPlayerIds = [];
    this.lastScored = null;
  }

  canRoll(): boolean {
    return !this.finished && this.rollsUsed < this.maxRolls;
  }

  canLockDie(): boolean {
    return !this.finished && this.rollsUsed > 0;
  }

  recordRoll(): void {
    if (!this.finished && this.rollsUsed < this.maxRolls) {
      this.rollsUsed += 1;
    }
  }

  getRollsUsed(): number {
    return this.rollsUsed;
  }

  getCurrentPlayerId(): string | null {
    return this.currentPlayerId;
  }

  getWinnerInfo(): { finished: boolean; winnerPlayerIds: string[]; totals: Record<string, YahtzeeTotals> } {
    return {
      finished: this.finished,
      winnerPlayerIds: [...this.winnerPlayerIds],
      totals: this.computeAllTotals(),
    };
  }

  scoreCategory(
    category: YahtzeeCategory,
    diceValues: readonly number[],
    actorPlayerId: string | null,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (this.finished) return { ok: false, error: 'INVALID_MOVE' };
    if (!isYahtzeeCategory(category)) return { ok: false, error: 'INVALID_MOVE' };
    if (this.rollsUsed <= 0) return { ok: false, error: 'INVALID_MOVE' };

    const isSoloSheet = this.playerOrder.length === 1 && this.playerOrder[0] === 'solo';
    const effectiveTarget = isSoloSheet
      ? 'solo'
      : targetPlayerId ?? this.currentPlayerId ?? actorPlayerId;
    if (!effectiveTarget || !this.sheets[effectiveTarget]) {
      return { ok: false, error: 'PLAYER_NOT_FOUND' };
    }

    // Enforce active player turn when multiple seated players are playing and an actor is specified
    if (!isSoloSheet && actorPlayerId && this.currentPlayerId && actorPlayerId !== this.currentPlayerId) {
      if (effectiveTarget !== this.currentPlayerId) {
        return { ok: false, error: 'INVALID_MOVE' };
      }
    }

    const sheet = this.sheets[effectiveTarget]!;
    if (typeof sheet[category] === 'number') {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    const points = calculateYahtzeeScore(category, diceValues);
    sheet[category] = points;
    this.lastScored = {
      playerId: effectiveTarget,
      category,
      points,
      at: Date.now(),
    };

    // Reset rolls for next turn and advance player
    this.rollsUsed = 0;

    const totals = this.computeAllTotals();
    const allComplete = this.playerOrder.every((pid) => totals[pid]?.isComplete);
    if (allComplete) {
      this.finished = true;
      let best = -Infinity;
      for (const pid of this.playerOrder) {
        const gt = totals[pid]?.grandTotal ?? 0;
        if (gt > best) best = gt;
      }
      this.winnerPlayerIds = this.playerOrder.filter(
        (pid) => (totals[pid]?.grandTotal ?? 0) === best,
      );
      return { ok: true };
    }

    // Advance to next player whose sheet isn't complete yet
    const currIdx = Math.max(0, this.playerOrder.indexOf(effectiveTarget));
    for (let step = 1; step <= this.playerOrder.length; step++) {
      const nextIdx = (currIdx + step) % this.playerOrder.length;
      const nextPid = this.playerOrder[nextIdx]!;
      if (!totals[nextPid]?.isComplete) {
        this.currentPlayerId = nextPid;
        if (nextIdx <= currIdx) {
          this.roundNumber += 1;
        }
        break;
      }
    }

    return { ok: true };
  }

  advanceTurn(): void {
    if (this.finished || this.playerOrder.length === 0) return;
    const totals = this.computeAllTotals();
    const currIdx = this.currentPlayerId ? Math.max(0, this.playerOrder.indexOf(this.currentPlayerId)) : 0;
    for (let step = 1; step <= this.playerOrder.length; step++) {
      const nextIdx = (currIdx + step) % this.playerOrder.length;
      const nextPid = this.playerOrder[nextIdx]!;
      if (!totals[nextPid]?.isComplete) {
        this.currentPlayerId = nextPid;
        this.rollsUsed = 0;
        break;
      }
    }
  }

  private computeAllTotals(): Record<string, YahtzeeTotals> {
    const out: Record<string, YahtzeeTotals> = {};
    for (const pid of this.playerOrder) {
      out[pid] = calculateYahtzeeTotals(this.sheets[pid] ?? {});
    }
    return out;
  }

  handlePlayerRemoved(playerId: string, seatedAfter: string[]): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') return;
    const idx = this.playerOrder.indexOf(playerId);
    if (idx === -1) return;
    this.playerOrder.splice(idx, 1);
    delete this.sheets[playerId];
    if (this.playerOrder.length === 0) {
      this.setup(seatedAfter);
      return;
    }
    if (this.currentPlayerId === playerId) {
      this.currentPlayerId = this.playerOrder[idx % this.playerOrder.length] ?? null;
      this.rollsUsed = 0;
    }
  }

  ensurePlayer(playerId: string): void {
    if (this.playerOrder.length === 1 && this.playerOrder[0] === 'solo') {
      // Promote solo sheet cleanly if first player sits down before finishing
      const soloSheet = this.sheets['solo'] ?? {};
      this.playerOrder = [playerId];
      this.sheets = { [playerId]: { ...soloSheet } };
      this.currentPlayerId = playerId;
      return;
    }
    if (!this.playerOrder.includes(playerId)) {
      this.playerOrder.push(playerId);
      this.sheets[playerId] = {};
    }
  }

  project(): YahtzeeState {
    const sheetsCopy: Record<string, YahtzeeScoreSheet> = {};
    for (const [pid, s] of Object.entries(this.sheets)) {
      sheetsCopy[pid] = { ...s };
    }
    return {
      playerOrder: [...this.playerOrder],
      currentPlayerId: this.currentPlayerId,
      rollsUsed: this.rollsUsed,
      maxRolls: this.maxRolls,
      sheets: sheetsCopy,
      totals: this.computeAllTotals(),
      roundNumber: this.roundNumber,
      finished: this.finished,
      winnerPlayerIds: [...this.winnerPlayerIds],
      lastScored: this.lastScored ? { ...this.lastScored } : null,
    };
  }

  serialize(): PersistedYahtzeeState {
    const sheetsCopy: Record<string, YahtzeeScoreSheet> = {};
    for (const [pid, s] of Object.entries(this.sheets)) {
      sheetsCopy[pid] = { ...s };
    }
    return {
      playerOrder: [...this.playerOrder],
      currentPlayerId: this.currentPlayerId,
      rollsUsed: this.rollsUsed,
      maxRolls: this.maxRolls,
      sheets: sheetsCopy,
      roundNumber: this.roundNumber,
      finished: this.finished,
      winnerPlayerIds: [...this.winnerPlayerIds],
      lastScored: this.lastScored ? { ...this.lastScored } : null,
    };
  }
}
