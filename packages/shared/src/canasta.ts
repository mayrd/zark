import type { CardFace } from './tabletop.js';

export interface CanastaSelectionSummary {
  count: number;
  totalPoints: number;
  /** Points counting only meldable cards (excluding Red 3 bonus cards) */
  meldPoints: number;
  wildCount: number;
  redThreeCount: number;
  naturalCount: number;
  isCanastaCandidate: boolean;
  isPureCanasta: boolean;
}

/**
 * Standard Canasta point value for a single card face.
 * Purely informational helper — never blocks plays at the free table.
 */
export function getCanastaCardPoints(face: CardFace): number {
  if (face.kind === 'joker') return 50;
  if (face.kind !== 'standard') return 0;

  switch (face.rank) {
    case '2':
    case 'A':
      return 20;
    case '3':
      return face.suit === 'hearts' || face.suit === 'diamonds' ? 100 : 5;
    case '8':
    case '9':
    case '10':
    case 'J':
    case 'Q':
    case 'K':
      return 10;
    case '4':
    case '5':
    case '6':
    case '7':
      return 5;
  }
}

export function summarizeCanastaSelection(faces: readonly CardFace[]): CanastaSelectionSummary {
  let totalPoints = 0;
  let meldPoints = 0;
  let wildCount = 0;
  let redThreeCount = 0;
  let naturalCount = 0;

  for (const face of faces) {
    const pts = getCanastaCardPoints(face);
    totalPoints += pts;

    if (face.kind === 'joker') {
      wildCount += 1;
      meldPoints += pts;
    } else if (face.kind === 'standard') {
      if (face.rank === '2') {
        wildCount += 1;
        meldPoints += pts;
      } else if (face.rank === '3' && (face.suit === 'hearts' || face.suit === 'diamonds')) {
        redThreeCount += 1;
      } else {
        naturalCount += 1;
        meldPoints += pts;
      }
    }
  }

  const count = faces.length;
  const isCanastaCandidate = count >= 7 && redThreeCount === 0;
  const isPureCanasta = isCanastaCandidate && wildCount === 0;

  return {
    count,
    totalPoints,
    meldPoints,
    wildCount,
    redThreeCount,
    naturalCount,
    isCanastaCandidate,
    isPureCanasta,
  };
}
