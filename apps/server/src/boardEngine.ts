import crypto from 'node:crypto';
import {
  LUDO_CORNER_META,
  ludoPositionsEqual,
  type DiceState,
  type DieItem,
  type LudoBoardState,
  type LudoCorner,
  type LudoPawn,
  type LudoPosition,
  type LudoValidMove,
} from '@zark/shared';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function isLudoCorner(value: unknown): value is LudoCorner {
  return value === 0 || value === 1 || value === 2 || value === 3;
}

export class DiceEngine {
  private dice: DieItem[] = [{ id: 'die_1', value: 1, locked: false }];
  private rollNonce = 0;
  private lastRolledByPlayerId: string | null = null;
  private activeRollValue: number | null = null;
  private rollUsed = true;

  constructor(persisted?: DiceState) {
    if (persisted && persisted.dice.length > 0) {
      this.dice = persisted.dice.map((d) => ({ ...d }));
      this.rollNonce = persisted.rollNonce;
      this.lastRolledByPlayerId = persisted.lastRolledByPlayerId;
      this.activeRollValue = persisted.activeRollValue;
      this.rollUsed = persisted.rollUsed;
    }
  }

  setCount(count: number): void {
    const safe = clamp(Math.floor(count), 1, 6);
    const next: DieItem[] = [];
    for (let i = 0; i < safe; i++) {
      const existing = this.dice[i];
      next.push(
        existing ? { ...existing } : { id: `die_${i + 1}`, value: 1, locked: false },
      );
    }
    this.dice = next;
  }

  resetSingleDie(): void {
    this.dice = [{ id: 'die_1', value: 1, locked: false }];
    this.activeRollValue = null;
    this.rollUsed = true;
    this.lastRolledByPlayerId = null;
  }

  roll(rolledByPlayerId: string | null, forcedValues?: number[]): number {
    this.dice.forEach((die, idx) => {
      if (die.locked) return;
      const forced = forcedValues?.[idx];
      die.value =
        typeof forced === 'number' && forced >= 1 && forced <= 6
          ? Math.floor(forced)
          : crypto.randomInt(1, 7);
    });
    this.rollNonce += 1;
    this.lastRolledByPlayerId = rolledByPlayerId;
    this.activeRollValue = this.dice[0]?.value ?? 1;
    this.rollUsed = false;
    return this.activeRollValue;
  }

  toggleLock(dieId: string): boolean {
    const die = this.dice.find((d) => d.id === dieId);
    if (!die) return false;
    die.locked = !die.locked;
    return true;
  }

  getActiveRollValue(): number | null {
    return this.rollUsed ? null : this.activeRollValue;
  }

  markRollUsed(): void {
    this.rollUsed = true;
  }

  clearActiveRoll(): void {
    this.activeRollValue = null;
    this.rollUsed = true;
  }

  serialize(): DiceState {
    return {
      dice: this.dice.map((d) => ({ ...d })),
      rollNonce: this.rollNonce,
      lastRolledByPlayerId: this.lastRolledByPlayerId,
      activeRollValue: this.activeRollValue,
      rollUsed: this.rollUsed,
    };
  }
}

export class LudoEngine {
  private corners: Record<LudoCorner, string | null> = { 0: null, 1: null, 2: null, 3: null };
  private pawns: LudoPawn[] = [];
  private activeCorner: LudoCorner | null = null;
  private winnerCorner: LudoCorner | null = null;
  private winnerPlayerId: string | null = null;
  private lastCapture?: { capturedPawnId: string; byPlayerId: string | null; at: number };

  constructor(persisted?: LudoBoardState | null) {
    if (persisted) {
      this.corners = { ...persisted.corners };
      this.pawns = persisted.pawns.map((p) => ({ ...p, pos: { ...p.pos } }));
      this.winnerPlayerId = persisted.winnerPlayerId;
      this.lastCapture = persisted.lastCapture ? { ...persisted.lastCapture } : undefined;

      const populated = this.getPopulatedCorners();
      if (isLudoCorner(persisted.activeCorner) && populated.includes(persisted.activeCorner)) {
        this.activeCorner = persisted.activeCorner;
      } else {
        this.activeCorner = populated[0] ?? null;
      }

      if (isLudoCorner(persisted.winnerCorner)) {
        this.winnerCorner = persisted.winnerCorner;
      } else if (this.winnerPlayerId) {
        const ownedCorner = this.getCornerForPlayer(this.winnerPlayerId);
        if (ownedCorner !== null) {
          this.winnerCorner = ownedCorner;
        } else {
          const match = /^corner-([0-3])$/.exec(this.winnerPlayerId);
          if (match) {
            this.winnerCorner = Number(match[1]) as LudoCorner;
          } else {
            const finishedCorner = ([0, 1, 2, 3] as const).find((c) => {
              const cornerPawns = this.pawns.filter((p) => p.corner === c);
              return cornerPawns.length === 4 && cornerPawns.every((p) => p.pos.kind === 'finish');
            });
            this.winnerCorner = finishedCorner ?? null;
          }
        }
      } else {
        this.winnerCorner = null;
      }
    }
  }

  /**
   * Initializes a classic 4-corner Ludo / Mensch ärgere dich nicht board.
   * - 2 players are placed diagonally opposite (Corner 0 & Corner 2).
   * - 3 players take Corners 0, 1, 2.
   * - 4 players take Corners 0, 1, 2, 3.
   * - 0 players (solo Center Table preview) activates all 4 corners as open demo corners.
   */
  setup(seatedPlayerIds: string[]): void {
    this.corners = { 0: null, 1: null, 2: null, 3: null };
    this.pawns = [];
    this.activeCorner = 0;
    this.winnerCorner = null;
    this.winnerPlayerId = null;
    this.lastCapture = undefined;

    let activeCorners: LudoCorner[];
    if (seatedPlayerIds.length === 0) {
      activeCorners = [0, 1, 2, 3];
    } else if (seatedPlayerIds.length === 1) {
      this.corners[0] = seatedPlayerIds[0]!;
      activeCorners = [0];
    } else if (seatedPlayerIds.length === 2) {
      this.corners[0] = seatedPlayerIds[0]!;
      this.corners[2] = seatedPlayerIds[1]!;
      activeCorners = [0, 2];
    } else if (seatedPlayerIds.length === 3) {
      this.corners[0] = seatedPlayerIds[0]!;
      this.corners[1] = seatedPlayerIds[1]!;
      this.corners[2] = seatedPlayerIds[2]!;
      activeCorners = [0, 1, 2];
    } else {
      this.corners[0] = seatedPlayerIds[0]!;
      this.corners[1] = seatedPlayerIds[1]!;
      this.corners[2] = seatedPlayerIds[2]!;
      this.corners[3] = seatedPlayerIds[3]!;
      activeCorners = [0, 1, 2, 3];
    }

    for (const corner of activeCorners) {
      const playerId = this.corners[corner];
      for (let slot = 0; slot < 4; slot++) {
        this.pawns.push({
          id: `ludo_c${corner}_p${slot}`,
          corner,
          pawnIndex: slot,
          playerId,
          pos: { kind: 'home', slot },
        });
      }
    }
  }

  getActivePlayerIds(): string[] {
    const ids: string[] = [];
    for (const corner of [0, 1, 2, 3] as const) {
      const pid = this.corners[corner];
      if (pid) ids.push(pid);
    }
    return ids;
  }

  getCornerForPlayer(playerId: string | null): LudoCorner | null {
    if (!playerId) return null;
    for (const corner of [0, 1, 2, 3] as const) {
      if (this.corners[corner] === playerId) return corner;
    }
    return null;
  }

  getWinnerPlayerId(): string | null {
    return this.winnerPlayerId;
  }

  getPopulatedCorners(): LudoCorner[] {
    return ([0, 1, 2, 3] as const).filter((c) => this.pawns.some((p) => p.corner === c));
  }

  resolveActiveCorner(activePlayerId: string | null): LudoCorner | null {
    if (this.getActivePlayerIds().length === 0) {
      const populated = this.getPopulatedCorners();
      if (populated.length === 0) return null;
      if (this.activeCorner !== null && populated.includes(this.activeCorner)) {
        return this.activeCorner;
      }
      return populated[0] ?? null;
    }
    return this.getCornerForPlayer(activePlayerId);
  }

  advanceActiveCorner(direction: 1 | -1 = 1): LudoCorner | null {
    const populated = this.getPopulatedCorners();
    if (populated.length === 0) {
      this.activeCorner = null;
      return null;
    }
    const current =
      this.activeCorner !== null && populated.includes(this.activeCorner)
        ? this.activeCorner
        : populated[0]!;
    const currentIdx = populated.indexOf(current);
    const len = populated.length;
    const nextIdx = (currentIdx + direction + len) % len;
    this.activeCorner = populated[nextIdx]!;
    return this.activeCorner;
  }

  releasePlayerCorner(playerId: string, direction: 1 | -1 = 1): LudoCorner | null {
    const corner = this.getCornerForPlayer(playerId);
    if (corner === null) return null;

    this.corners[corner] = null;
    for (const pawn of this.pawns) {
      if (pawn.corner === corner) {
        pawn.playerId = null;
      }
    }

    if (this.getActivePlayerIds().length === 0) {
      const populated = this.getPopulatedCorners();
      if (populated.length === 0) {
        this.activeCorner = null;
      } else {
        const idx = populated.indexOf(corner);
        if (idx === -1) {
          this.activeCorner = populated[0]!;
        } else {
          const len = populated.length;
          this.activeCorner = populated[(idx + direction + len) % len]!;
        }
      }
    }

    return corner;
  }

  computeValidMoves(activePlayerId: string | null, dieValue: number | null): LudoValidMove[] {
    if (this.winnerPlayerId || dieValue === null || dieValue < 1 || dieValue > 6) {
      return [];
    }

    const activeCorner = this.resolveActiveCorner(activePlayerId);
    if (activeCorner === null) {
      return [];
    }

    const candidatePawns = this.pawns.filter((p) => p.corner === activeCorner);

    const moves: LudoValidMove[] = [];
    for (const pawn of candidatePawns) {
      const target = this.calculateTarget(pawn, dieValue);
      if (!target) continue;

      // Cannot land on own pawn
      const blockedByOwn = this.pawns.some(
        (other) =>
          other.id !== pawn.id &&
          other.corner === pawn.corner &&
          ludoPositionsEqual(other.pos, target),
      );
      if (blockedByOwn) continue;

      const willCapture =
        target.kind === 'track' &&
        this.pawns.some(
          (other) => other.corner !== pawn.corner && ludoPositionsEqual(other.pos, target),
        );

      moves.push({
        pawnId: pawn.id,
        target,
        willCapture,
        isExitHome: pawn.pos.kind === 'home' && target.kind === 'track',
        isEnterFinish: pawn.pos.kind !== 'finish' && target.kind === 'finish',
      });
    }

    return moves;
  }

  movePawnAssisted(
    pawnId: string,
    activePlayerId: string | null,
    dieValue: number | null,
  ): { ok: true; assisted: boolean; bonusRoll: boolean; won: boolean } | { ok: false } {
    const validMoves = this.computeValidMoves(activePlayerId, dieValue);
    const chosen = validMoves.find((m) => m.pawnId === pawnId);
    const pawn = this.pawns.find((p) => p.id === pawnId);
    if (!pawn) return { ok: false };

    if (chosen) {
      this.applyPawnPlacement(pawn, chosen.target, pawn.playerId ?? activePlayerId);
      const won = this.checkCornerVictory(pawn.corner);
      return { ok: true, assisted: true, bonusRoll: dieValue === 6 && !won, won };
    }

    // Free-table house-rule tap: move any pawn cleanly without blocking
    const steps = dieValue !== null && dieValue >= 1 && dieValue <= 6 ? dieValue : 1;
    const startIdx = LUDO_CORNER_META[pawn.corner]!.startTrackIndex;
    let freeTarget: LudoPosition;

    if (pawn.pos.kind === 'home') {
      freeTarget = { kind: 'track', index: startIdx };
    } else if (pawn.pos.kind === 'track') {
      const stepsFromStart = (pawn.pos.index - startIdx + 40) % 40;
      const nextSteps = stepsFromStart + steps;
      if (nextSteps < 40) {
        freeTarget = { kind: 'track', index: (startIdx + nextSteps) % 40 };
      } else {
        const occupied = new Set(
          this.pawns
            .filter((p) => p.id !== pawn.id && p.corner === pawn.corner && p.pos.kind === 'finish')
            .map((p) => (p.pos as { kind: 'finish'; slot: number }).slot),
        );
        const preferred = clamp(nextSteps - 40, 0, 3);
        let freeSlot = !occupied.has(preferred) ? preferred : -1;
        if (freeSlot === -1) {
          for (let s = 0; s < 4; s++) {
            if (!occupied.has(s)) {
              freeSlot = s;
              break;
            }
          }
        }
        freeTarget =
          freeSlot !== -1
            ? { kind: 'finish', slot: freeSlot }
            : { kind: 'track', index: (startIdx + nextSteps) % 40 };
      }
    } else {
      const occupied = new Set(
        this.pawns
          .filter((p) => p.id !== pawn.id && p.corner === pawn.corner && p.pos.kind === 'finish')
          .map((p) => (p.pos as { kind: 'finish'; slot: number }).slot),
      );
      let nextSlot = -1;
      for (let s = pawn.pos.slot + 1; s < 4; s++) {
        if (!occupied.has(s)) {
          nextSlot = s;
          break;
        }
      }
      freeTarget =
        nextSlot !== -1
          ? { kind: 'finish', slot: nextSlot }
          : { kind: 'home', slot: this.findFreeHomeSlot(pawn.corner) };
    }

    this.applyPawnPlacement(pawn, freeTarget, pawn.playerId ?? activePlayerId);
    const won = this.checkCornerVictory(pawn.corner);
    if (!won && this.winnerCorner === pawn.corner) {
      this.winnerCorner = null;
      this.winnerPlayerId = null;
    }
    return { ok: true, assisted: false, bonusRoll: false, won };
  }

  /**
   * Freeform house-rules drag override: snaps any pawn cleanly to any board slot
   * (`home`, `track`, or `finish`) and bumps any opponent on a shared track square.
   */
  dragPawnToSlot(
    pawnId: string,
    target: LudoPosition,
    actorPlayerId: string | null,
  ): boolean {
    const pawn = this.pawns.find((p) => p.id === pawnId);
    if (!pawn) return false;

    const sanitized = this.sanitizePosition(target);
    this.applyPawnPlacement(pawn, sanitized, actorPlayerId ?? pawn.playerId);
    const won = this.checkCornerVictory(pawn.corner);
    if (!won && this.winnerCorner === pawn.corner) {
      this.winnerCorner = null;
      this.winnerPlayerId = null;
    }
    return true;
  }

  project(activePlayerId: string | null, activeRollValue: number | null): LudoBoardState {
    return {
      corners: { ...this.corners },
      pawns: this.pawns.map((p) => ({ ...p, pos: { ...p.pos } })),
      validMoves: this.computeValidMoves(activePlayerId, activeRollValue),
      activeCorner: this.resolveActiveCorner(activePlayerId),
      winnerCorner: this.winnerCorner,
      winnerPlayerId: this.winnerPlayerId,
      lastCapture: this.lastCapture ? { ...this.lastCapture } : undefined,
    };
  }

  private calculateTarget(pawn: LudoPawn, dieValue: number): LudoPosition | null {
    const meta = LUDO_CORNER_META[pawn.corner]!;
    const startIdx = meta.startTrackIndex;

    if (pawn.pos.kind === 'home') {
      if (dieValue !== 6) return null;
      return { kind: 'track', index: startIdx };
    }

    if (pawn.pos.kind === 'track') {
      const stepsFromStart = (pawn.pos.index - startIdx + 40) % 40;
      const nextSteps = stepsFromStart + dieValue;
      if (nextSteps < 40) {
        return { kind: 'track', index: (startIdx + nextSteps) % 40 };
      }
      if (nextSteps <= 43) {
        return { kind: 'finish', slot: nextSteps - 40 };
      }
      return null; // Overshoots finish lane
    }

    // Inside finish lane (0..3)
    const nextSlot = pawn.pos.slot + dieValue;
    if (nextSlot <= 3) {
      return { kind: 'finish', slot: nextSlot };
    }
    return null;
  }

  private applyPawnPlacement(
    pawn: LudoPawn,
    target: LudoPosition,
    actorPlayerId: string | null,
  ): void {
    // Bump opponent pawn on shared outer track back to their first open home slot
    if (target.kind === 'track') {
      const opponents = this.pawns.filter(
        (other) => other.corner !== pawn.corner && ludoPositionsEqual(other.pos, target),
      );
      for (const opp of opponents) {
        const freeSlot = this.findFreeHomeSlot(opp.corner);
        opp.pos = { kind: 'home', slot: freeSlot };
        this.lastCapture = {
          capturedPawnId: opp.id,
          byPlayerId: actorPlayerId,
          at: Date.now(),
        };
      }
    }

    pawn.pos = { ...target };
  }

  private findFreeHomeSlot(corner: LudoCorner): number {
    const used = new Set(
      this.pawns
        .filter((p) => p.corner === corner && p.pos.kind === 'home')
        .map((p) => (p.pos as { kind: 'home'; slot: number }).slot),
    );
    for (let s = 0; s < 4; s++) {
      if (!used.has(s)) return s;
    }
    return 0;
  }

  private checkCornerVictory(corner: LudoCorner): boolean {
    const cornerPawns = this.pawns.filter((p) => p.corner === corner);
    if (cornerPawns.length === 4 && cornerPawns.every((p) => p.pos.kind === 'finish')) {
      this.winnerCorner = corner;
      this.winnerPlayerId = this.corners[corner] ?? `corner-${corner}`;
      return true;
    }
    return false;
  }

  private sanitizePosition(pos: LudoPosition): LudoPosition {
    if (pos.kind === 'track') {
      return { kind: 'track', index: ((Math.floor(pos.index) % 40) + 40) % 40 };
    }
    if (pos.kind === 'finish') {
      return { kind: 'finish', slot: clamp(Math.floor(pos.slot), 0, 3) };
    }
    return { kind: 'home', slot: clamp(Math.floor(pos.slot), 0, 3) };
  }
}
