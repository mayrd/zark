export type TileColor = 'red' | 'blue' | 'amber' | 'black';

export const TILE_COLORS: readonly TileColor[] = ['red', 'blue', 'amber', 'black'] as const;

export interface TileItem {
  id: string;
  color: TileColor | 'joker';
  /** 1..13 for numbered tiles, 0 for joker */
  value: number;
  isJoker: boolean;
}

export interface TileMeld {
  id: string;
  tiles: TileItem[];
  valid: boolean;
  kind: 'run' | 'group' | 'invalid';
}

export interface TileRummyState {
  playerOrder: string[];
  turnPlayerId: string | null;
  bagCount: number;
  melds: TileMeld[];
  /**
   * Zero-trust guarantee: `myRack` ONLY contains tiles belonging to the requesting player socket.
   * For `role === 'table'` (TV) or unseated spectators, `myRack` is always `[]`.
   */
  myRack: TileItem[];
  rackCounts: Record<string, number>;
  turnSnapshotTileIds: string[];
  canUndoTurn: boolean;
  hasActedThisTurn: boolean;
  roundNumber: number;
  winnerPlayerId: string | null;
  scores: Record<string, number>;
}

export interface TileRummyPlayMeldPayload {
  tileIds: string[];
}

export interface TileRummyAddToMeldPayload {
  tileId: string;
  meldId: string;
  position?: 'start' | 'end';
}

export interface TileRummyMoveTilePayload {
  tileId: string;
  fromMeldId: string;
  toMeldId: string;
  position?: 'start' | 'end';
}

export interface TileRummyReturnTilePayload {
  tileId: string;
  fromMeldId: string;
}

export interface TileRummySortRackPayload {
  mode: 'color' | 'number';
}

/**
 * Pure assisted validator for Tile Rummy (Rummikub-style) melds.
 * - Group: 3 or 4 tiles, same number (1..13), distinct non-joker colors.
 * - Run: 3 to 13 tiles, same non-joker color, consecutive numbers (jokers fill gaps or ends).
 */
export function validateTileMeld(tiles: readonly TileItem[]): {
  valid: boolean;
  kind: 'run' | 'group' | 'invalid';
} {
  if (tiles.length < 3) {
    return { valid: false, kind: 'invalid' };
  }

  const nonJokers = tiles.filter((t) => !t.isJoker);
  const jokerCount = tiles.length - nonJokers.length;

  // All jokers with length >= 3 can act as a valid group up to 4
  if (nonJokers.length === 0) {
    return tiles.length <= 4
      ? { valid: true, kind: 'group' }
      : { valid: tiles.length <= 13, kind: tiles.length <= 13 ? 'run' : 'invalid' };
  }

  // Check Group (same number, distinct colors, total <= 4)
  if (tiles.length <= 4) {
    const firstVal = nonJokers[0]!.value;
    const sameVal = nonJokers.every((t) => t.value === firstVal && t.value >= 1 && t.value <= 13);
    const colorSet = new Set(nonJokers.map((t) => t.color));
    if (sameVal && colorSet.size === nonJokers.length) {
      return { valid: true, kind: 'group' };
    }
  }

  // Check Run (same color, consecutive ascending numbers 1..13, total <= 13)
  if (tiles.length <= 13) {
    const firstColor = nonJokers[0]!.color;
    const sameColor = nonJokers.every((t) => t.color === firstColor && t.color !== 'joker');
    if (sameColor) {
      const values = nonJokers.map((t) => t.value).sort((a, b) => a - b);
      const uniqueValues = new Set(values);
      if (uniqueValues.size === values.length && values[0]! >= 1 && values[values.length - 1]! <= 13) {
        let gapsNeeded = 0;
        for (let i = 1; i < values.length; i++) {
          gapsNeeded += values[i]! - values[i - 1]! - 1;
        }
        if (gapsNeeded <= jokerCount) {
          return { valid: true, kind: 'run' };
        }
      }
    }
  }

  return { valid: false, kind: 'invalid' };
}
