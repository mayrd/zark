import crypto from 'node:crypto';
import {
  CARD_SUITS,
  DOPPELKOPF_RANKS,
  SKAT_32_RANKS,
  STANDARD_52_RANKS,
  type CardFace,
  type ColorCardColor,
  type ColorCardValue,
  type DeckPreset,
  type TableEdge,
} from '@zark/shared';

const COLOR_SUITS: readonly Exclude<ColorCardColor, 'wild'>[] = ['red', 'blue', 'green', 'yellow'];
const COLOR_DUPLICATED_VALUES: readonly Exclude<ColorCardValue, '0' | 'wild' | '+4'>[] = [
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'skip',
  'reverse',
  '+2',
];

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function organicJitter(maxAbsDeg: number = 4): number {
  return (crypto.randomInt(maxAbsDeg * 20 + 1) - maxAbsDeg * 10) / 10;
}

export function edgeBaseRotation(edge: TableEdge | null | undefined, rotateToSeat: boolean): number {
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

export function buildFacesForPreset(preset: DeckPreset): CardFace[] {
  const faces: CardFace[] = [];

  switch (preset) {
    case 'standard-52': {
      for (const suit of CARD_SUITS) {
        for (const rank of STANDARD_52_RANKS) {
          faces.push({ kind: 'standard', suit, rank });
        }
      }
      break;
    }
    case 'skat-32': {
      for (const suit of CARD_SUITS) {
        for (const rank of SKAT_32_RANKS) {
          faces.push({ kind: 'standard', suit, rank });
        }
      }
      break;
    }
    case 'doppelkopf-40': {
      for (let copy = 0; copy < 2; copy++) {
        for (const suit of CARD_SUITS) {
          for (const rank of DOPPELKOPF_RANKS) {
            faces.push({ kind: 'standard', suit, rank });
          }
        }
      }
      break;
    }
    case 'rummy-110': {
      for (let copy = 0; copy < 2; copy++) {
        for (const suit of CARD_SUITS) {
          for (const rank of STANDARD_52_RANKS) {
            faces.push({ kind: 'standard', suit, rank });
          }
        }
      }
      for (let j = 1; j <= 6; j++) {
        faces.push({ kind: 'joker', variant: j });
      }
      break;
    }
    case 'canasta-108': {
      for (let copy = 0; copy < 2; copy++) {
        for (const suit of CARD_SUITS) {
          for (const rank of STANDARD_52_RANKS) {
            faces.push({ kind: 'standard', suit, rank });
          }
        }
      }
      for (let j = 1; j <= 4; j++) {
        faces.push({ kind: 'joker', variant: j });
      }
      break;
    }
    case 'color-match-108': {
      for (const color of COLOR_SUITS) {
        faces.push({ kind: 'color', color, value: '0' });
        for (const value of COLOR_DUPLICATED_VALUES) {
          faces.push({ kind: 'color', color, value });
          faces.push({ kind: 'color', color, value });
        }
      }
      for (let i = 0; i < 4; i++) {
        faces.push({ kind: 'color', color: 'wild', value: 'wild' });
        faces.push({ kind: 'color', color: 'wild', value: '+4' });
      }
      break;
    }
    case 'wizard-60': {
      for (const suit of CARD_SUITS) {
        for (const rank of STANDARD_52_RANKS) {
          faces.push({ kind: 'standard', suit, rank });
        }
      }
      for (let i = 1; i <= 4; i++) {
        faces.push({ kind: 'wizard', variant: i });
        faces.push({ kind: 'jester', variant: i });
      }
      break;
    }
  }

  return faces;
}

export function shuffleInPlace<T>(items: T[]): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = items[i]!;
    items[i] = items[j]!;
    items[j] = tmp;
  }
}
