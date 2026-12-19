import {
  PLAYER_AVATAR_IDS,
  SEAT_ACCENTS,
  createDefaultTvDisplay,
  normalizeLocale,
  type SupportedLocale,
  type TvDisplaySettings,
  type TvOverlayKind,
  type TvThemeId,
} from '@zark/shared';

export const VALID_ACCENT_IDS = new Set(SEAT_ACCENTS.map((a) => a.id));
export const VALID_AVATAR_IDS = new Set<string>(PLAYER_AVATAR_IDS);
export const VALID_TV_THEMES = new Set<TvThemeId>(['walnut', 'sunlit', 'midnight']);
export const VALID_TV_OVERLAYS = new Set<TvOverlayKind>(['none', 'qr', 'scoreboard']);

export function clampScale(value: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

export function sanitizeTvDisplay(
  raw: Partial<TvDisplaySettings> | undefined,
  fallbackLocale: SupportedLocale,
): TvDisplaySettings {
  const base = createDefaultTvDisplay(fallbackLocale, false);
  if (!raw) return base;
  return {
    cleanMode: typeof raw.cleanMode === 'boolean' ? raw.cleanMode : base.cleanMode,
    theme: raw.theme && VALID_TV_THEMES.has(raw.theme) ? raw.theme : base.theme,
    locale: raw.locale ? normalizeLocale(raw.locale) : base.locale,
    itemScale:
      typeof raw.itemScale === 'number' && Number.isFinite(raw.itemScale)
        ? clampScale(raw.itemScale, 0.75, 2.0)
        : base.itemScale,
    textScale:
      typeof raw.textScale === 'number' && Number.isFinite(raw.textScale)
        ? clampScale(raw.textScale, 0.85, 1.6)
        : base.textScale,
    fourColorSuits:
      typeof raw.fourColorSuits === 'boolean' ? raw.fourColorSuits : base.fourColorSuits,
    flatTableRotate:
      typeof raw.flatTableRotate === 'boolean' ? raw.flatTableRotate : base.flatTableRotate,
    muted: typeof raw.muted === 'boolean' ? raw.muted : base.muted,
    activeOverlay:
      raw.activeOverlay && VALID_TV_OVERLAYS.has(raw.activeOverlay)
        ? raw.activeOverlay
        : base.activeOverlay,
    revision:
      typeof raw.revision === 'number' && Number.isInteger(raw.revision) && raw.revision >= 0
        ? raw.revision
        : base.revision,
  };
}

export function sanitizePlayerName(raw?: string): string {
  return (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
}
