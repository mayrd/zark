export interface DieItem {
  id: string;
  value: number;
  locked: boolean;
}

export interface DiceState {
  dice: DieItem[];
  /** Increments on every roll so UIs can trigger tumbling animations */
  rollNonce: number;
  lastRolledByPlayerId: string | null;
  /** Value of the active single-die roll in board games like Ludo */
  activeRollValue: number | null;
  /** True once a pawn has moved using the current Ludo roll */
  rollUsed: boolean;
}

export type LudoCorner = 0 | 1 | 2 | 3;

export interface LudoCornerMeta {
  corner: LudoCorner;
  accentId: string;
  startTrackIndex: number;
}

export const LUDO_CORNER_META: readonly LudoCornerMeta[] = [
  { corner: 0, accentId: 'rose', startTrackIndex: 0 },
  { corner: 1, accentId: 'cyan', startTrackIndex: 10 },
  { corner: 2, accentId: 'emerald', startTrackIndex: 20 },
  { corner: 3, accentId: 'amber', startTrackIndex: 30 },
] as const;

export interface GridCoord {
  col: number;
  row: number;
}

/**
 * Exact 11x11 symmetrical Mensch ärgere dich nicht / Ludo 40-step clockwise outer track.
 * Corner 0 starts at index 0 (0,4), Corner 1 at 10 (6,0), Corner 2 at 20 (10,6), Corner 3 at 30 (4,10).
 */
export const LUDO_TRACK_COORDS: readonly GridCoord[] = [
  // Corner 0 -> Top (0..9)
  { col: 0, row: 4 },
  { col: 1, row: 4 },
  { col: 2, row: 4 },
  { col: 3, row: 4 },
  { col: 4, row: 4 },
  { col: 4, row: 3 },
  { col: 4, row: 2 },
  { col: 4, row: 1 },
  { col: 4, row: 0 },
  { col: 5, row: 0 },
  // Corner 1 -> Right (10..19)
  { col: 6, row: 0 },
  { col: 6, row: 1 },
  { col: 6, row: 2 },
  { col: 6, row: 3 },
  { col: 6, row: 4 },
  { col: 7, row: 4 },
  { col: 8, row: 4 },
  { col: 9, row: 4 },
  { col: 10, row: 4 },
  { col: 10, row: 5 },
  // Corner 2 -> Bottom (20..29)
  { col: 10, row: 6 },
  { col: 9, row: 6 },
  { col: 8, row: 6 },
  { col: 7, row: 6 },
  { col: 6, row: 6 },
  { col: 6, row: 7 },
  { col: 6, row: 8 },
  { col: 6, row: 9 },
  { col: 6, row: 10 },
  { col: 5, row: 10 },
  // Corner 3 -> Left (30..39)
  { col: 4, row: 10 },
  { col: 4, row: 9 },
  { col: 4, row: 8 },
  { col: 4, row: 7 },
  { col: 4, row: 6 },
  { col: 3, row: 6 },
  { col: 2, row: 6 },
  { col: 1, row: 6 },
  { col: 0, row: 6 },
  { col: 0, row: 5 },
] as const;

export const LUDO_HOME_COORDS: Readonly<Record<LudoCorner, readonly GridCoord[]>> = {
  0: [
    { col: 0, row: 0 },
    { col: 1, row: 0 },
    { col: 0, row: 1 },
    { col: 1, row: 1 },
  ],
  1: [
    { col: 9, row: 0 },
    { col: 10, row: 0 },
    { col: 9, row: 1 },
    { col: 10, row: 1 },
  ],
  2: [
    { col: 9, row: 9 },
    { col: 10, row: 9 },
    { col: 9, row: 10 },
    { col: 10, row: 10 },
  ],
  3: [
    { col: 0, row: 9 },
    { col: 1, row: 9 },
    { col: 0, row: 10 },
    { col: 1, row: 10 },
  ],
};

export const LUDO_FINISH_COORDS: Readonly<Record<LudoCorner, readonly GridCoord[]>> = {
  0: [
    { col: 1, row: 5 },
    { col: 2, row: 5 },
    { col: 3, row: 5 },
    { col: 4, row: 5 },
  ],
  1: [
    { col: 5, row: 1 },
    { col: 5, row: 2 },
    { col: 5, row: 3 },
    { col: 5, row: 4 },
  ],
  2: [
    { col: 9, row: 5 },
    { col: 8, row: 5 },
    { col: 7, row: 5 },
    { col: 6, row: 5 },
  ],
  3: [
    { col: 5, row: 9 },
    { col: 5, row: 8 },
    { col: 5, row: 7 },
    { col: 5, row: 6 },
  ],
};

export type LudoPosition =
  | { kind: 'home'; slot: number }
  | { kind: 'track'; index: number }
  | { kind: 'finish'; slot: number };

export interface LudoPawn {
  id: string;
  corner: LudoCorner;
  pawnIndex: number;
  playerId: string | null;
  pos: LudoPosition;
}

export interface LudoValidMove {
  pawnId: string;
  target: LudoPosition;
  willCapture: boolean;
  isExitHome: boolean;
  isEnterFinish: boolean;
}

export interface LudoBoardState {
  corners: Record<LudoCorner, string | null>;
  pawns: LudoPawn[];
  validMoves: LudoValidMove[];
  activeCorner: LudoCorner | null;
  winnerCorner: LudoCorner | null;
  winnerPlayerId: string | null;
  lastCapture?: {
    capturedPawnId: string;
    byPlayerId: string | null;
    at: number;
  };
}

export function getLudoCoord(corner: LudoCorner, pos: LudoPosition): GridCoord {
  if (pos.kind === 'home') {
    return LUDO_HOME_COORDS[corner][pos.slot] ?? LUDO_HOME_COORDS[corner][0]!;
  }
  if (pos.kind === 'finish') {
    return LUDO_FINISH_COORDS[corner][pos.slot] ?? LUDO_FINISH_COORDS[corner][0]!;
  }
  return LUDO_TRACK_COORDS[pos.index] ?? LUDO_TRACK_COORDS[0]!;
}

export function ludoPositionsEqual(a: LudoPosition, b: LudoPosition): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'track' && b.kind === 'track') return a.index === b.index;
  if (a.kind === 'home' && b.kind === 'home') return a.slot === b.slot;
  if (a.kind === 'finish' && b.kind === 'finish') return a.slot === b.slot;
  return false;
}

// --- Socket.IO Payloads ---

export interface ToggleDieLockPayload {
  dieId: string;
}

export interface SetDiceCountPayload {
  count: number;
}

export interface MoveLudoPawnPayload {
  pawnId: string;
}

export interface DragLudoPawnPayload {
  pawnId: string;
  target: LudoPosition;
}
