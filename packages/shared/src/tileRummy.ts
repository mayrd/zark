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
  discardPile: TileItem[];
  melds: TileMeld[];
  clearedMeldsCount: number;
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
  tileId?: string;
  tileIds?: string[];
  meldId: string;
  position?: 'start' | 'end';
}

export interface TileRummyDiscardTilePayload {
  tileId: string;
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

const MELD_COLOR_ORDER: Readonly<Record<TileColor | 'joker', number>> = {
  red: 0,
  blue: 1,
  amber: 2,
  black: 3,
  joker: 4,
};

/**
 * Returns true iff `tiles` is a complete 4-of-a-kind group containing all four distinct
 * numbered colors (no jokers) of the same value (1..13) and cannot be expanded further.
 */
export function isCompleteFourColorGroup(tiles: readonly TileItem[]): boolean {
  if (tiles.length !== 4) return false;
  const firstVal = tiles[0]!.value;
  if (firstVal < 1 || firstVal > 13) return false;
  const colors = new Set<string>();
  for (const tile of tiles) {
    if (tile.isJoker || tile.color === 'joker') return false;
    if (tile.value !== firstVal) return false;
    colors.add(tile.color);
  }
  return colors.size === 4;
}

/**
 * Returns a new sorted array of tiles for a table meld:
 * - Groups: canonical color order (red, blue, amber, black, joker).
 * - Runs: ascending value (1..13), placing jokers into internal gaps first,
 *   then high end up to 13, then low end down to 1.
 * - Fallback (mixed/custom free-table melds): ascending value, then canonical color, jokers last.
 */
export function sortMeldTiles(tiles: readonly TileItem[]): TileItem[] {
  if (tiles.length <= 1) {
    return tiles.map((t) => ({ ...t }));
  }

  const nonJokers = tiles.filter((t) => !t.isJoker && t.color !== 'joker').map((t) => ({ ...t }));
  const jokers = tiles.filter((t) => t.isJoker || t.color === 'joker').map((t) => ({ ...t }));

  if (nonJokers.length === 0) {
    return jokers;
  }

  // Group check: >= 2 non-jokers, total <= 4, same value 1..13, distinct colors
  if (nonJokers.length >= 2 && tiles.length <= 4) {
    const firstVal = nonJokers[0]!.value;
    const sameVal =
      firstVal >= 1 && firstVal <= 13 && nonJokers.every((t) => t.value === firstVal);
    const colorSet = new Set(nonJokers.map((t) => t.color));
    if (sameVal && colorSet.size === nonJokers.length) {
      nonJokers.sort((a, b) => MELD_COLOR_ORDER[a.color] - MELD_COLOR_ORDER[b.color]);
      return [...nonJokers, ...jokers];
    }
  }

  // Run check: all non-jokers share same color and have distinct values 1..13
  const firstColor = nonJokers[0]!.color;
  const sameColor = nonJokers.every((t) => t.color === firstColor);
  const valueSet = new Set(nonJokers.map((t) => t.value));
  const validValues = nonJokers.every((t) => t.value >= 1 && t.value <= 13);
  if (sameColor && validValues && valueSet.size === nonJokers.length) {
    nonJokers.sort((a, b) => a.value - b.value);
    const remainingJokers = [...jokers];
    const result: TileItem[] = [];

    for (let i = 0; i < nonJokers.length; i++) {
      const current = nonJokers[i]!;
      result.push(current);
      if (i < nonJokers.length - 1) {
        const next = nonJokers[i + 1]!;
        const gap = next.value - current.value - 1;
        for (let g = 0; g < gap && remainingJokers.length > 0; g++) {
          result.push(remainingJokers.shift()!);
        }
      }
    }

    let highEnd = nonJokers[nonJokers.length - 1]!.value;
    while (remainingJokers.length > 0 && highEnd < 13) {
      result.push(remainingJokers.shift()!);
      highEnd += 1;
    }

    let lowEnd = nonJokers[0]!.value;
    while (remainingJokers.length > 0 && lowEnd > 1) {
      result.unshift(remainingJokers.shift()!);
      lowEnd -= 1;
    }

    if (remainingJokers.length > 0) {
      result.push(...remainingJokers);
    }

    return result;
  }

  // Fallback for free-table mixed/custom melds
  nonJokers.sort((a, b) => {
    if (a.value !== b.value) return a.value - b.value;
    return MELD_COLOR_ORDER[a.color] - MELD_COLOR_ORDER[b.color];
  });
  return [...nonJokers, ...jokers];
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
