import { useId, useRef } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Eye,
  History,
  MapPin,
  Minus,
  Palette,
  Plus,
  QrCode,
  Repeat,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { TableEdge } from '@zark/shared';
import {
  MAX_ITEM_SCALE,
  MAX_TEXT_SCALE,
  MIN_ITEM_SCALE,
  MIN_TEXT_SCALE,
  useDisplayScale,
} from '../hooks/useDisplayScale';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { ThemePickerGrid } from '../hooks/useTheme';
import type { ConnectionState } from '../hooks/useZarkRoom';
import { LanguageSwitcher, useI18n } from '../i18n';

interface TableOptionsDrawerProps {
  open: boolean;
  onClose: () => void;
  connState: ConnectionState;
  onOpenDiagnostics: () => void;
  showFourColorToggle?: boolean;
  fourColorSuits?: boolean;
  onToggleFourColor?: () => void;
  roomCode?: string | null;
  onOpenQr?: () => void;
  onOpenHistory?: () => void;
  onOpenRules?: () => void;
  showPlayerSeatTools?: boolean;
  currentSeatEdge?: TableEdge | null;
  onOpenSeatPicker?: () => void;
  onLeaveSeat?: () => void;
}

/**
 * Uncluttered, elder- and kid-friendly comfort settings sheet grouping Theme,
 * Text & Card Scaling (REQ-003), Language, Table Sounds, 4-Color Deck, Seat/Hints, QR, and Diagnostics.
 */
export function TableOptionsDrawer({
  open,
  onClose,
  connState,
  onOpenDiagnostics,
  showFourColorToggle = false,
  fourColorSuits = false,
  onToggleFourColor,
  roomCode = null,
  onOpenQr,
  onOpenHistory,
  onOpenRules,
  showPlayerSeatTools = false,
  currentSeatEdge = null,
  onOpenSeatPicker,
  onLeaveSeat,
}: TableOptionsDrawerProps) {
  const { t } = useI18n();
  const { enabled: soundEnabled, toggleSound, play } = useSound();
  const {
    textScale,
    itemScale,
    stepTextScale,
    stepItemScale,
    applyPreset,
    resetScale,
  } = useDisplayScale();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="zark-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 outline-none sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[var(--zark-border)] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <h2
              id={titleId}
              className="font-display min-w-0 text-xl font-bold leading-snug text-[var(--zark-text)]"
            >
              {t.options.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* 1. Tabletop Theme Picker */}
          <section className="space-y-2.5">
            <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
              {t.themes.title}
            </h3>
            <ThemePickerGrid />
          </section>

          {/* 2. Text & Card Size (REQ-003) */}
          <section className="space-y-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display min-w-0 flex-1 text-base font-bold leading-snug text-[var(--zark-text)]">
                {t.options.displaySection}
              </h3>
              <button
                type="button"
                onClick={resetScale}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-bold"
              >
                <RotateCcw className="h-4 w-4" />
                {t.displayScale.reset}
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-[var(--zark-text)]">
                {t.displayScale.textSize}
              </span>
              <div className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={textScale <= MIN_TEXT_SCALE}
                  onClick={() => stepTextScale(-1)}
                  aria-label={`${t.displayScale.textSize}: ${t.displayScale.smaller}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="min-w-[56px] text-center font-mono text-base font-extrabold tabular-nums text-[var(--zark-accent)]">
                  {Math.round(textScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={textScale >= MAX_TEXT_SCALE}
                  onClick={() => stepTextScale(1)}
                  aria-label={`${t.displayScale.textSize}: ${t.displayScale.bigger}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-[var(--zark-text)]">
                {t.displayScale.itemSize}
              </span>
              <div className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  disabled={itemScale <= MIN_ITEM_SCALE}
                  onClick={() => stepItemScale(-1)}
                  aria-label={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="min-w-[56px] text-center font-mono text-base font-extrabold tabular-nums text-[var(--zark-secondary)]">
                  {Math.round(itemScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={itemScale >= MAX_ITEM_SCALE}
                  onClick={() => stepItemScale(1)}
                  aria-label={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
              {[
                { label: t.displayScale.presetCompact, text: 0.95, item: 0.9 },
                { label: t.displayScale.presetDefault, text: 1, item: 1 },
                { label: t.displayScale.presetLarge, text: 1.15, item: 1.3 },
                { label: t.displayScale.presetTv, text: 1.3, item: 1.65 },
              ].map((preset) => {
                const isActive =
                  Math.abs(textScale - preset.text) < 0.01 &&
                  Math.abs(itemScale - preset.item) < 0.01;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => applyPreset(preset.text, preset.item)}
                    className={`btn-tactile min-h-[48px] rounded-xl px-3 py-2 text-sm font-extrabold leading-tight ${
                      isActive ? 'btn-tactile-gold' : 'btn-tactile-surface'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 3. Language & Sound & 4-Color Suits */}
          <section className="space-y-3">
            <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
              {t.options.tableSection}
            </h3>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <LanguageSwitcher variant="compact" />

              <button
                type="button"
                aria-pressed={soundEnabled}
                onClick={() => {
                  toggleSound();
                  if (!soundEnabled) play('tap');
                }}
                className={`btn-tactile inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-4 py-2 text-sm font-bold ${
                  soundEnabled
                    ? 'btn-tactile-emerald'
                    : 'btn-tactile-surface text-[var(--zark-text-muted)]'
                }`}
              >
                {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
                {soundEnabled ? t.options.soundOn : t.options.soundOff}
              </button>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {showFourColorToggle && onToggleFourColor && (
                <button
                  type="button"
                  aria-pressed={fourColorSuits}
                  onClick={onToggleFourColor}
                  className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-sm font-bold ${
                    fourColorSuits ? 'btn-tactile-sky' : 'btn-tactile-surface'
                  }`}
                >
                  <Palette className="h-5 w-5" />
                  {t.assisted.fourColorSuits}
                </button>
              )}

              {roomCode && onOpenQr && (
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    onClose();
                    onOpenQr();
                  }}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
                >
                  <QrCode className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                  <span>
                    {t.tabletop.showQr} ({roomCode})
                  </span>
                </button>
              )}

              {roomCode && onOpenHistory && (
                <button
                  type="button"
                  data-open-history-btn="options"
                  onClick={() => {
                    play('tap');
                    onClose();
                    onOpenHistory();
                  }}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
                >
                  <History className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                  <span>{t.ux.historyButton}</span>
                </button>
              )}

              {onOpenRules && (
                <button
                  type="button"
                  data-open-rules-btn="options"
                  onClick={() => {
                    play('tap');
                    onClose();
                    onOpenRules();
                  }}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
                >
                  <BookOpen className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                  <span>{t.rulesUi.howToPlay}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDiagnostics();
                }}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold"
              >
                {connState === 'connected' ? (
                  <Wifi className="h-5 w-5 text-[var(--zark-secondary)]" />
                ) : (
                  <WifiOff className="h-5 w-5 text-[var(--zark-accent)]" />
                )}
                <span>{t.options.diagnosticsLink}</span>
                <Activity className="h-4 w-4 opacity-70" />
              </button>
            </div>
          </section>

          {/* 4. Player Seat Controls & Card Gestures Reference (reclaimed from mobile card chrome) */}
          {showPlayerSeatTools && (
            <section className="space-y-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                  {t.ux.yourSeatSection}
                </h3>
                <span className="text-xs font-bold text-[var(--zark-text-muted)]">
                  {currentSeatEdge
                    ? `${t.tabletop.seatedAt}: ${t.edges[currentSeatEdge]}`
                    : t.tabletop.spectatorBanner}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenSeatPicker && (
                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      onClose();
                      onOpenSeatPicker();
                    }}
                    className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                  >
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {currentSeatEdge ? t.tabletop.changeSeat : t.lobby.takeSeat}
                    </span>
                  </button>
                )}

                {currentSeatEdge && onLeaveSeat && (
                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      onClose();
                      onLeaveSeat();
                    }}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                  >
                    <Eye className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                    <span>{t.ux.spectateLabel}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-2 text-xs font-semibold text-[var(--zark-text-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <ArrowUp className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                  <span>{t.tabletop.swipeUpHint}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ArrowDown
                    className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]"
                    aria-hidden="true"
                  />
                  <span>{t.tabletop.swipeDownHint}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Repeat className="h-4 w-4 shrink-0 text-[var(--zark-danger)]" aria-hidden="true" />
                  <span>{t.tabletop.doubleTapHint}</span>
                </span>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
