import type { PublicCommunityCard, TableEdge } from '@zark/shared';

export const FLAT_TABLE_ROTATE_KEY = 'zark.pref.flatTableRotate';
export const FLIP_TIP_DISMISSED_KEY = 'zark.pref.doubleTapFlipTipDismissed';
export const DOUBLE_TAP_WINDOW_MS = 450;
export const CONFIRM_TIMEOUT_MS = 4000;
export const RESET_CHIPS_SUPPRESS_TTL_MS = 5000;

export type DestructiveActionId =
  | 'new_round'
  | 'recall_all'
  | 'deck_52'
  | 'deck_32'
  | 'reset_chips';

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function readStoredBoolPref(key: string): boolean | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'true' || raw === '1') return true;
    if (raw === 'false' || raw === '0') return false;
    return null;
  } catch {
    return null;
  }
}

export function saveBoolPref(key: string, value: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, value ? 'true' : 'false');
  } catch {
    // Ignore storage errors (private mode / quota)
  }
}

export function getEdgeRotationDeg(edge?: TableEdge): number {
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

export function getCardDisplayRotation(
  card: PublicCommunityCard,
  flatTableRotate: boolean,
): number {
  if (!flatTableRotate) return card.rotation;
  const edgeDeg = getEdgeRotationDeg(card.lastOriginEdge);
  if (edgeDeg === 0) return card.rotation;
  // Avoid double-rotating if server already baked 90°/180° orientation via rotateToSeat
  if (Math.abs(card.rotation) > 25) {
    const residualJitter = (((card.rotation % 90) + 135) % 90) - 45;
    return edgeDeg + residualJitter;
  }
  return card.rotation + edgeDeg;
}

export function findSeatPlayerAtPoint(clientX: number, clientY: number): string | null {
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const seatEl = el.closest?.('[data-seat-player-id]');
    if (seatEl) {
      const id = seatEl.getAttribute('data-seat-player-id');
      if (id) return id;
    }
  }
  return null;
}
