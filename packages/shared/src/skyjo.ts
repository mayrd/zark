export const SKYJO_GRID_SIZE = 12;
export const SKYJO_COLUMNS = 4;
export const SKYJO_ROWS = 3;
export const SKYJO_TARGET_SCORE = 100;

/**
 * Official 150-card Skyjo deck distribution:
 * - 5× (-2)
 * - 10× (-1)
 * - 15× 0
 * - 10× each of 1..12
 */
export const SKYJO_DECK_DISTRIBUTION: ReadonlyArray<{ value: number; count: number }> = [
  { value: -2, count: 5 },
  { value: -1, count: 10 },
  { value: 0, count: 15 },
  { value: 1, count: 10 },
  { value: 2, count: 10 },
  { value: 3, count: 10 },
  { value: 4, count: 10 },
  { value: 5, count: 10 },
  { value: 6, count: 10 },
  { value: 7, count: 10 },
  { value: 8, count: 10 },
  { value: 9, count: 10 },
  { value: 10, count: 10 },
  { value: 11, count: 10 },
  { value: 12, count: 10 },
] as const;

export type SkyjoPhase = 'setup' | 'playing' | 'final-turns' | 'round-over' | 'match-over';

export interface SkyjoSlot {
  id: string;
  faceUp: boolean;
  /**
   * Zero-trust guarantee: `value` is ALWAYS `null` when `faceUp === false`
   * for ALL clients (TV, spectators, AND the grid owner).
   */
  value: number | null;
}

export interface SkyjoHeldCard {
  id: string;
  /**
   * Zero-trust guarantee: when `source === 'draw'`, `value` is ONLY populated
   * for `role === 'player' && viewerPlayerId === heldByPlayerId`.
   * When `source === 'discard'`, `value` is public.
   */
  value: number | null;
  source: 'draw' | 'discard';
}

export interface SkyjoDiscardTop {
  id: string;
  value: number;
}

export interface SkyjoRoundSummary {
  roundNumber: number;
  roundScores: Record<string, number>;
  rawRoundScores: Record<string, number>;
  doubledPlayerId: string | null;
  enderPlayerId: string | null;
}

export interface SkyjoState {
  playerOrder: string[];
  phase: SkyjoPhase;
  turnPlayerId: string | null;
  roundNumber: number;
  drawCount: number;
  discardTop: SkyjoDiscardTop | null;
  discardCount: number;
  grids: Record<string, Array<SkyjoSlot | null>>;
  clearedColumns: Record<string, number>;
  heldByPlayerId: string | null;
  heldCard: SkyjoHeldCard | null;
  mustFlipPlayerId: string | null;
  roundEnderPlayerId: string | null;
  finalTurnsRemainingPlayerIds: string[];
  totalScores: Record<string, number>;
  lastRoundSummary: SkyjoRoundSummary | null;
  roundHistory: SkyjoRoundSummary[];
  winnerPlayerIds: string[];
  targetScore: number;
}

export interface SkyjoSlotPayload {
  slotIndex: number;
}
