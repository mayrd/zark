import { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, Monitor, Smartphone, Tv, X } from 'lucide-react';
import {
  GAME_PACKS,
  getGamePack,
  type BuiltInGamePackId,
  type CustomGamePackDef,
  type GamePackId,
} from '@zark/shared';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { getGameMeta } from '../i18n/gameMeta';
import { GameCoverArt } from './art/GameCoverArt';

interface HowToPlayModalProps {
  open: boolean;
  gameId: GamePackId;
  customPacks: readonly CustomGamePackDef[];
  onClose: () => void;
}

export function HowToPlayModal({
  open,
  gameId,
  customPacks,
  onClose,
}: HowToPlayModalProps) {
  const { t, locale } = useI18n();
  const { play } = useSound();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  if (!open || typeof document === 'undefined') return null;

  const pack = getGamePack(gameId, customPacks);
  const meta = getGameMeta(t, locale, pack.id, customPacks);
  const isBuiltIn = GAME_PACKS.some((p) => p.id === pack.id);
  const builtInRules = isBuiltIn ? t.rules[pack.id as BuiltInGamePackId] : null;

  const summary = meta.rulesSummary ?? builtInRules?.summary ?? t.rulesUi.customFallback;
  const steps = meta.rulesSteps?.length ? meta.rulesSteps : (builtInRules?.steps ?? []);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-how-to-play-modal="true"
        data-how-to-play-game={pack.id}
        className="zark-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 shadow-2xl outline-none sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--zark-border)] pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                {t.rulesUi.howToPlay}
              </p>
              <h2
                id={titleId}
                className="font-display min-w-0 break-words text-xl font-bold leading-tight text-[var(--zark-text)]"
              >
                {meta.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onClose();
            }}
            aria-label={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Cover Art */}
        <div className="mt-4 overflow-hidden rounded-2xl border-2 border-[var(--zark-border)]">
          <GameCoverArt gameId={pack.id} className="h-28 w-full sm:h-32" />
        </div>

        {/* Summary */}
        <p className="mt-4 rounded-2xl border-2 border-[var(--zark-accent)]/40 bg-[var(--zark-accent-soft)] px-4 py-3 text-base font-bold leading-snug text-[var(--zark-text)]">
          {summary}
        </p>

        {/* Quick Rules Steps */}
        {steps.length > 0 && (
          <section className="mt-4 space-y-2.5">
            <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
              {t.rulesUi.stepsHeading}
            </h3>
            <ol className="space-y-2">
              {steps.map((step, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-3 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-2.5 text-sm font-semibold leading-relaxed text-[var(--zark-text)]"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[var(--zark-accent)] font-mono text-xs font-black text-[var(--zark-accent-text)]">
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Per-Device Controls Guide */}
        {builtInRules && (
          <section className="mt-5 space-y-2.5 border-t border-[var(--zark-border)] pt-4">
            <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
              {t.rulesUi.controlsHeading}
            </h3>
            <div className="grid gap-2">
              <div className="flex items-start gap-3 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3.5 py-2.5">
                <Smartphone
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--zark-secondary)]"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-sm">
                  <span className="font-extrabold text-[var(--zark-text)]">
                    {t.rulesUi.devicePhone}:{' '}
                  </span>
                  <span className="font-medium text-[var(--zark-text-muted)]">
                    {builtInRules.controlsPhone}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3.5 py-2.5">
                <Monitor
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-sm">
                  <span className="font-extrabold text-[var(--zark-text)]">
                    {t.rulesUi.deviceTable}:{' '}
                  </span>
                  <span className="font-medium text-[var(--zark-text-muted)]">
                    {builtInRules.controlsTable}
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3.5 py-2.5">
                <Tv
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
                <div className="min-w-0 text-sm">
                  <span className="font-extrabold text-[var(--zark-text)]">
                    {t.rulesUi.deviceTv}:{' '}
                  </span>
                  <span className="font-medium text-[var(--zark-text-muted)]">
                    {builtInRules.controlsTv}
                  </span>
                </div>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>,
    document.body,
  );
}
