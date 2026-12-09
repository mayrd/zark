import {
  Activity,
  Minus,
  Palette,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MAX_ITEM_SCALE,
  MAX_TEXT_SCALE,
  MIN_ITEM_SCALE,
  MIN_TEXT_SCALE,
  useDisplayScale,
} from '../hooks/useDisplayScale';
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
}

/**
 * Uncluttered, elder- and kid-friendly comfort settings sheet grouping Theme,
 * Text & Card Scaling (REQ-003), Language, Table Sounds, 4-Color Deck, and Diagnostics.
 */
export function TableOptionsDrawer({
  open,
  onClose,
  connState,
  onOpenDiagnostics,
  showFourColorToggle = false,
  fourColorSuits = false,
  onToggleFourColor,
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

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="zark-panel max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border-2 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--zark-border)] pb-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <h2 className="font-display text-xl font-bold text-[var(--zark-text)]">
              {t.options.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.assisted.close}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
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
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                {t.options.displaySection}
              </h3>
              <button
                type="button"
                onClick={resetScale}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold"
              >
                <RotateCcw className="h-4 w-4" />
                {t.displayScale.reset}
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--zark-text)]">
                {t.displayScale.textSize}
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={textScale <= MIN_TEXT_SCALE}
                  onClick={() => stepTextScale(-1)}
                  className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-16 text-center font-mono text-base font-extrabold tabular-nums text-[var(--zark-accent)]">
                  {Math.round(textScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={textScale >= MAX_TEXT_SCALE}
                  onClick={() => stepTextScale(1)}
                  className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--zark-text)]">
                {t.displayScale.itemSize}
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={itemScale <= MIN_ITEM_SCALE}
                  onClick={() => stepItemScale(-1)}
                  className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-16 text-center font-mono text-base font-extrabold tabular-nums text-[var(--zark-secondary)]">
                  {Math.round(itemScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={itemScale >= MAX_ITEM_SCALE}
                  onClick={() => stepItemScale(1)}
                  className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-xl disabled:opacity-35"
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
                    onClick={() => applyPreset(preset.text, preset.item)}
                    className={`btn-tactile min-h-[48px] rounded-xl px-3 py-2 text-sm font-extrabold ${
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
              <LanguageSwitcher />

              <button
                type="button"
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
                  onClick={onToggleFourColor}
                  className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-sm font-bold ${
                    fourColorSuits ? 'btn-tactile-sky' : 'btn-tactile-surface'
                  }`}
                >
                  <Palette className="h-5 w-5" />
                  {t.assisted.fourColorSuits}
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
                  <Wifi className="h-5 w-5 text-emerald-400" />
                ) : (
                  <WifiOff className="h-5 w-5 text-amber-400" />
                )}
                <span>{t.options.diagnosticsLink}</span>
                <Activity className="h-4 w-4 opacity-70" />
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
