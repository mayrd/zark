import type { PlayerAvatarId, TableZoneDef } from '@zark/shared';

export const MIN_AIM_X = 0.12;
export const MAX_AIM_X = 0.88;
export const MIN_AIM_Y = 0.14;
export const MAX_AIM_Y = 0.86;

export interface ResolvedAim {
  x: number;
  y: number;
  zone: TableZoneDef | null;
  snapped: boolean;
}

export interface LocalThrowAim {
  playerId: string;
  playerName: string;
  accentId: string;
  avatarId: PlayerAvatarId;
  x: number;
  y: number;
  zoneId: string | null;
  cardCount: number;
  ready: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function getPrimaryDropZone(zones: readonly TableZoneDef[]): TableZoneDef | null {
  return (
    zones.find((z) => z.kind === 'discard') ??
    zones.find((z) => z.kind === 'trick') ??
    zones.find((z) => z.kind === 'melds') ??
    null
  );
}

export function resolveAimPoint(
  rawX: number,
  rawY: number,
  zones: readonly TableZoneDef[],
): ResolvedAim {
  const cx = clamp(rawX, MIN_AIM_X, MAX_AIM_X);
  const cy = clamp(rawY, MIN_AIM_Y, MAX_AIM_Y);

  let matched: TableZoneDef | null = null;
  let bestDist = Infinity;

  for (const zone of zones) {
    if (zone.kind === 'pot') continue;
    const isCompactZone = zone.w <= 0.34;
    const margin = isCompactZone ? 0.03 : 0;
    const halfW = zone.w / 2 + margin;
    const halfH = zone.h / 2 + margin;
    if (Math.abs(cx - zone.x) <= halfW && Math.abs(cy - zone.y) <= halfH) {
      const dist = Math.hypot(cx - zone.x, cy - zone.y);
      if (dist < bestDist) {
        bestDist = dist;
        matched = zone;
      }
    }
  }

  if (!matched) {
    return { x: cx, y: cy, zone: null, snapped: false };
  }

  const isWideZone = matched.kind === 'melds' || matched.kind === 'flop' || matched.w > 0.34;
  if (isWideZone) {
    return { x: cx, y: cy, zone: matched, snapped: false };
  }

  return {
    x: clamp(matched.x + (cx - matched.x) * 0.2, MIN_AIM_X, MAX_AIM_X),
    y: clamp(matched.y + (cy - matched.y) * 0.2, MIN_AIM_Y, MAX_AIM_Y),
    zone: matched,
    snapped: true,
  };
}

export interface ComputeAimParams {
  clientX: number;
  clientY: number;
  dx: number;
  zones: readonly TableZoneDef[];
  surfaceRect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height' | 'bottom'> | null;
}

export function computeAimFromPointer({
  clientX,
  clientY,
  dx,
  zones,
  surfaceRect,
}: ComputeAimParams): ResolvedAim & { directOnSurface: boolean } {
  if (surfaceRect && clientY <= surfaceRect.bottom + 24) {
    const rawX = (clientX - surfaceRect.left) / Math.max(surfaceRect.width, 1);
    const rawY = (clientY - surfaceRect.top) / Math.max(surfaceRect.height, 1);
    return {
      ...resolveAimPoint(rawX, rawY, zones),
      directOnSurface: true,
    };
  }

  const primary = getPrimaryDropZone(zones);
  const baseX = primary ? primary.x : 0.56;
  const baseY = primary ? primary.y : 0.5;
  const rawX = clamp(baseX + dx / 220, MIN_AIM_X, MAX_AIM_X);
  return {
    ...resolveAimPoint(rawX, baseY, zones),
    directOnSurface: false,
  };
}
