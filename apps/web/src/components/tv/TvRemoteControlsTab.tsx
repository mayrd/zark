import type { FormEvent } from 'react';
import {
  Eye,
  EyeOff,
  Globe,
  Loader2,
  Minus,
  MoonStar,
  Palette,
  Plus,
  QrCode,
  RotateCw,
  Sun,
  Trees,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  SUPPORTED_LOCALE_CODES,
  type GamePackDef,
  type RoomState,
  type SupportedLocale,
  type TvDisplaySettings,
  type TvDisplayUpdatePayload,
  type TvThemeId,
} from '@zark/shared';
import {
  ITEM_SCALE_STEP,
  MAX_ITEM_SCALE,
  MAX_TEXT_SCALE,
  MIN_ITEM_SCALE,
  MIN_TEXT_SCALE,
  TEXT_SCALE_STEP,
} from '../../hooks/useDisplayScale';
import type { SoundEffectName } from '../../hooks/useSound';
import { ZARK_THEMES } from '../../hooks/useTheme';
import { useI18n } from '../../i18n';

function clampRound(value: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

function renderThemeIcon(themeId: TvThemeId) {
  switch (themeId) {
    case 'sunlit':
      return <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'midnight':
      return <MoonStar className="h-4 w-4 shrink-0" aria-hidden="true" />;
    case 'walnut':
    default:
      return <Trees className="h-4 w-4 shrink-0" aria-hidden="true" />;
  }
}

export interface TvRemoteControlsTabProps {
  context: 'lobby' | 'tabletop';
  hasTv: boolean;
  room: RoomState;
  activePack: GamePackDef;
  isLudoMode: boolean;
  tvDisplay: TvDisplaySettings;
  tvCodeInputId: string;
  pairCodeInput: string;
  linkingTv: boolean;
  linkError: string | null;
  onPairCodeChange: (value: string) => void;
  onLinkTvSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  onApplyTvPatch: (patch: TvDisplayUpdatePayload) => void;
  onOpenPhoneQr?: () => void;
  onCloseSheet: () => void;
  play: (effect: SoundEffectName) => void;
}

export function TvRemoteControlsTab({
  context,
  hasTv,
  room,
  activePack,
  isLudoMode,
  tvDisplay,
  tvCodeInputId,
  pairCodeInput,
  linkingTv,
  linkError,
  onPairCodeChange,
  onLinkTvSubmit,
  onApplyTvPatch,
  onOpenPhoneQr,
  onCloseSheet,
  play,
}: TvRemoteControlsTabProps) {
  const { t } = useI18n();
  const isCardMode = !isLudoMode && (!activePack.modules.mode || activePack.modules.mode === 'cards');

  return (
    <div className="mt-4 flex flex-col gap-4">
      {hasTv ? (
        <>
          {/* 1. Remote 10-Foot TV Overlays (QR & Scoreboard) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-tv-remote-qr="true"
              aria-pressed={tvDisplay.activeOverlay === 'qr'}
              onClick={() =>
                onApplyTvPatch({
                  activeOverlay: tvDisplay.activeOverlay === 'qr' ? 'none' : 'qr',
                })
              }
              className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                tvDisplay.activeOverlay === 'qr' ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>
                {tvDisplay.activeOverlay === 'qr' ? t.ux.hideQrOnTv : t.ux.showQrOnTv}
              </span>
            </button>

            {context === 'tabletop' && activePack.modules.scoreSheet && (
              <button
                type="button"
                data-tv-remote-scoreboard="true"
                aria-pressed={tvDisplay.activeOverlay === 'scoreboard'}
                onClick={() =>
                  onApplyTvPatch({
                    activeOverlay:
                      tvDisplay.activeOverlay === 'scoreboard' ? 'none' : 'scoreboard',
                  })
                }
                className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                  tvDisplay.activeOverlay === 'scoreboard'
                    ? 'btn-tactile-gold'
                    : 'btn-tactile-surface'
                }`}
              >
                <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>
                  {tvDisplay.activeOverlay === 'scoreboard'
                    ? t.ux.hideScoreboardOnTv
                    : t.ux.showScoreboardOnTv}
                </span>
              </button>
            )}
          </div>

          {/* 2. TV Display Toggles (Clean Mode, Sound, 4-Color, Orientation) */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              data-tv-remote-clean-mode="true"
              aria-pressed={tvDisplay.cleanMode}
              onClick={() => onApplyTvPatch({ cleanMode: !tvDisplay.cleanMode })}
              className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                tvDisplay.cleanMode ? 'btn-tactile-emerald' : 'btn-tactile-surface'
              }`}
            >
              {tvDisplay.cleanMode ? (
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t.ux.cleanTvMode}</span>
            </button>

            <button
              type="button"
              data-tv-remote-mute="true"
              aria-pressed={!tvDisplay.muted}
              onClick={() => onApplyTvPatch({ muted: !tvDisplay.muted })}
              className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                !tvDisplay.muted ? 'btn-tactile-emerald' : 'btn-tactile-surface'
              }`}
            >
              {!tvDisplay.muted ? (
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {t.ux.tvSound} · {!tvDisplay.muted ? t.options.soundOn : t.options.soundOff}
              </span>
            </button>

            {isCardMode && (
              <button
                type="button"
                data-tv-remote-four-color="true"
                aria-pressed={tvDisplay.fourColorSuits}
                onClick={() => onApplyTvPatch({ fourColorSuits: !tvDisplay.fourColorSuits })}
                className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                  tvDisplay.fourColorSuits ? 'btn-tactile-sky' : 'btn-tactile-surface'
                }`}
              >
                <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.assisted.fourColorSuits}</span>
              </button>
            )}

            {isCardMode && context === 'tabletop' && (
              <button
                type="button"
                data-tv-remote-rotate="true"
                aria-pressed={tvDisplay.flatTableRotate}
                onClick={() => onApplyTvPatch({ flatTableRotate: !tvDisplay.flatTableRotate })}
                className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                  tvDisplay.flatTableRotate ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                }`}
              >
                <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {tvDisplay.flatTableRotate
                    ? t.ux.tvCardRotationSeats
                    : t.ux.tvCardRotationUpright}
                </span>
              </button>
            )}
          </div>

          {/* 3. TV Card/Board Zoom & Text Size */}
          <div className="space-y-2.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold text-[var(--zark-text)]">
                {t.ux.tvZoom}
              </span>
              <div className="inline-flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-tv-remote-zoom-out="true"
                  disabled={tvDisplay.itemScale <= MIN_ITEM_SCALE}
                  onClick={() =>
                    onApplyTvPatch({
                      itemScale: clampRound(
                        tvDisplay.itemScale - ITEM_SCALE_STEP,
                        MIN_ITEM_SCALE,
                        MAX_ITEM_SCALE,
                      ),
                    })
                  }
                  aria-label={`${t.ux.tvZoom}: ${t.displayScale.smaller}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" aria-hidden="true" />
                </button>
                <span
                  data-tv-remote-item-scale="true"
                  className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-secondary)]"
                >
                  {Math.round(tvDisplay.itemScale * 100)}%
                </span>
                <button
                  type="button"
                  data-tv-remote-zoom-in="true"
                  disabled={tvDisplay.itemScale >= MAX_ITEM_SCALE}
                  onClick={() =>
                    onApplyTvPatch({
                      itemScale: clampRound(
                        tvDisplay.itemScale + ITEM_SCALE_STEP,
                        MIN_ITEM_SCALE,
                        MAX_ITEM_SCALE,
                      ),
                    })
                  }
                  aria-label={`${t.ux.tvZoom}: ${t.displayScale.bigger}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold text-[var(--zark-text)]">
                {t.ux.tvTextSize}
              </span>
              <div className="inline-flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={tvDisplay.textScale <= MIN_TEXT_SCALE}
                  onClick={() =>
                    onApplyTvPatch({
                      textScale: clampRound(
                        tvDisplay.textScale - TEXT_SCALE_STEP,
                        MIN_TEXT_SCALE,
                        MAX_TEXT_SCALE,
                      ),
                    })
                  }
                  aria-label={`${t.ux.tvTextSize}: ${t.displayScale.smaller}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" aria-hidden="true" />
                </button>
                <span className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-accent)]">
                  {Math.round(tvDisplay.textScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={tvDisplay.textScale >= MAX_TEXT_SCALE}
                  onClick={() =>
                    onApplyTvPatch({
                      textScale: clampRound(
                        tvDisplay.textScale + TEXT_SCALE_STEP,
                        MIN_TEXT_SCALE,
                        MAX_TEXT_SCALE,
                      ),
                    })
                  }
                  aria-label={`${t.ux.tvTextSize}: ${t.displayScale.bigger}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
              {[
                { label: t.displayScale.presetDefault, text: 1, item: 1 },
                { label: t.displayScale.presetLarge, text: 1.15, item: 1.3 },
                { label: t.displayScale.presetTv, text: 1.3, item: 1.65 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    onApplyTvPatch({ textScale: preset.text, itemScale: preset.item })
                  }
                  className="btn-tactile btn-tactile-surface min-h-[48px] rounded-xl px-2 py-1.5 text-xs font-extrabold"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 4. TV Theme Picker */}
          <div>
            <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
              {t.ux.tvTheme}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {ZARK_THEMES.map((themeId) => {
                const active = tvDisplay.theme === themeId;
                return (
                  <button
                    key={themeId}
                    type="button"
                    data-tv-remote-theme={themeId}
                    aria-pressed={active}
                    onClick={() => onApplyTvPatch({ theme: themeId })}
                    className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 py-2 text-sm font-extrabold ${
                      active ? 'btn-tactile-gold' : 'btn-tactile-surface'
                    }`}
                  >
                    {renderThemeIcon(themeId)}
                    <span className="min-w-0 break-words">{t.themes[themeId]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 5. TV Language Picker */}
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
              <Globe className="h-3.5 w-3.5 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{t.ux.tvLanguage}</span>
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {SUPPORTED_LOCALE_CODES.map((code: SupportedLocale) => {
                const active = tvDisplay.locale === code;
                return (
                  <button
                    key={code}
                    type="button"
                    data-tv-remote-locale={code}
                    aria-pressed={active}
                    onClick={() => onApplyTvPatch({ locale: code })}
                    className={`btn-tactile min-h-[48px] rounded-xl px-2 py-2 font-mono text-sm font-extrabold uppercase ${
                      active ? 'btn-tactile-gold' : 'btn-tactile-surface'
                    }`}
                  >
                    {code}
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-xs font-medium text-[var(--zark-text-muted)]">
            {t.ux.tvAudioAutoplayNote}
          </p>
        </>
      ) : (
        /* Connect a Standby TV via 4-Digit Code */
        <form
          data-connect-tv-form="true"
          onSubmit={(e) => void onLinkTvSubmit(e)}
          className="space-y-3 rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-[var(--zark-secondary-soft)] p-4"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-panel-solid)] text-[var(--zark-secondary)] shadow">
              <Tv className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                {t.ux.connectTv}
              </h3>
              <p className="mt-0.5 text-sm font-medium text-[var(--zark-text-muted)]">
                {t.ux.connectTvHint}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={tvCodeInputId} className="sr-only">
              {t.ux.tvCodePlaceholder}
            </label>
            <input
              id={tvCodeInputId}
              data-connect-tv-input="true"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              value={pairCodeInput}
              onChange={(e) => onPairCodeChange(e.target.value)}
              placeholder="1234"
              className="min-h-[52px] min-w-[120px] flex-1 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-4 py-2 text-center font-mono text-2xl font-black tracking-[0.28em] text-[var(--zark-text)] focus:border-[var(--zark-accent)]"
            />
            <button
              type="submit"
              data-connect-tv-submit="true"
              disabled={pairCodeInput.replace(/\D/g, '').length < 4 || linkingTv}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[110px] items-center justify-center gap-2 rounded-2xl px-5 py-2 text-sm font-extrabold disabled:opacity-45"
            >
              {linkingTv ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>{t.ux.linkTvAction}</span>
            </button>
          </div>

          {linkError && (
            <p
              role="alert"
              className="rounded-xl border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--zark-text)]"
            >
              {linkError}
            </p>
          )}
        </form>
      )}

      {/* Local Phone QR Invite Shortcut */}
      {onOpenPhoneQr && (
        <button
          type="button"
          onClick={() => {
            play('tap');
            onCloseSheet();
            onOpenPhoneQr();
          }}
          className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
        >
          <QrCode className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
          <span>
            {t.tabletop.showQr} ({room.code})
          </span>
        </button>
      )}
    </div>
  );
}
