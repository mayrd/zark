export const YAHTZEE_UPPER_CATEGORIES = [
  'ones',
  'twos',
  'threes',
  'fours',
  'fives',
  'sixes',
] as const;

export const YAHTZEE_LOWER_CATEGORIES = [
  'threeOfAKind',
  'fourOfAKind',
  'fullHouse',
  'smallStraight',
  'largeStraight',
  'yahtzee',
  'chance',
] as const;

export const YAHTZEE_CATEGORIES = [
  ...YAHTZEE_UPPER_CATEGORIES,
  ...YAHTZEE_LOWER_CATEGORIES,
] as const;

export type YahtzeeCategory = (typeof YAHTZEE_CATEGORIES)[number];

export type YahtzeeScoreSheet = Partial<Record<YahtzeeCategory, number>>;

export interface YahtzeeTotals {
  upperSubtotal: number;
  upperBonus: number;
  lowerTotal: number;
  grandTotal: number;
  filledCount: number;
  isComplete: boolean;
}

export interface YahtzeeState {
  playerOrder: string[];
  currentPlayerId: string | null;
  rollsUsed: number;
  maxRolls: number;
  sheets: Record<string, YahtzeeScoreSheet>;
  totals: Record<string, YahtzeeTotals>;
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

export interface ScoreYahtzeePayload {
  category: YahtzeeCategory;
  playerId?: string;
}

export const YAHTZEE_UPPER_BONUS_THRESHOLD = 63;
export const YAHTZEE_UPPER_BONUS_POINTS = 35;

export function isYahtzeeCategory(value: string): value is YahtzeeCategory {
  return (YAHTZEE_CATEGORIES as readonly string[]).includes(value);
}

/**
 * Pure Yahtzee / Kniffel category scoring rule calculator for 5 dice.
 */
export function calculateYahtzeeScore(category: YahtzeeCategory, diceValues: readonly number[]): number {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  let sum = 0;
  for (const raw of diceValues) {
    const v = Math.floor(raw);
    if (v >= 1 && v <= 6) {
      counts[v] = (counts[v] ?? 0) + 1;
      sum += v;
    }
  }

  const maxOfAKind = Math.max(...counts.slice(1));
  const distinctCounts = counts.slice(1).filter((c) => c > 0);
  const hasUniqueRun = (needed: number): boolean => {
    let run = 0;
    for (let face = 1; face <= 6; face++) {
      if ((counts[face] ?? 0) > 0) {
        run += 1;
        if (run >= needed) return true;
      } else {
        run = 0;
      }
    }
    return false;
  };

  switch (category) {
    case 'ones':
      return (counts[1] ?? 0) * 1;
    case 'twos':
      return (counts[2] ?? 0) * 2;
    case 'threes':
      return (counts[3] ?? 0) * 3;
    case 'fours':
      return (counts[4] ?? 0) * 4;
    case 'fives':
      return (counts[5] ?? 0) * 5;
    case 'sixes':
      return (counts[6] ?? 0) * 6;
    case 'threeOfAKind':
      return maxOfAKind >= 3 ? sum : 0;
    case 'fourOfAKind':
      return maxOfAKind >= 4 ? sum : 0;
    case 'fullHouse': {
      const has3 = distinctCounts.includes(3);
      const has2 = distinctCounts.includes(2);
      return has3 && has2 ? 25 : 0;
    }
    case 'smallStraight':
      return hasUniqueRun(4) ? 30 : 0;
    case 'largeStraight':
      return hasUniqueRun(5) ? 40 : 0;
    case 'yahtzee':
      return maxOfAKind >= 5 && diceValues.length >= 5 ? 50 : 0;
    case 'chance':
      return sum;
  }
}

export function calculateYahtzeeTotals(sheet: YahtzeeScoreSheet): YahtzeeTotals {
  let upperSubtotal = 0;
  let lowerTotal = 0;
  let filledCount = 0;

  for (const cat of YAHTZEE_UPPER_CATEGORIES) {
    const val = sheet[cat];
    if (typeof val === 'number' && Number.isFinite(val)) {
      upperSubtotal += val;
      filledCount += 1;
    }
  }
  for (const cat of YAHTZEE_LOWER_CATEGORIES) {
    const val = sheet[cat];
    if (typeof val === 'number' && Number.isFinite(val)) {
      lowerTotal += val;
      filledCount += 1;
    }
  }

  const upperBonus =
    upperSubtotal >= YAHTZEE_UPPER_BONUS_THRESHOLD ? YAHTZEE_UPPER_BONUS_POINTS : 0;
  const grandTotal = upperSubtotal + upperBonus + lowerTotal;
  return {
    upperSubtotal,
    upperBonus,
    lowerTotal,
    grandTotal,
    filledCount,
    isComplete: filledCount >= YAHTZEE_CATEGORIES.length,
  };
}
