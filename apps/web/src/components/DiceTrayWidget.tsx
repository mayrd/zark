import { Dices, Minus, Plus, X } from 'lucide-react';
import type { DiceState } from '@zark/shared';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useShortViewport } from '../hooks/useShortViewport';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';

export interface DiceTrayWidgetProps {
  diceState: DiceState;
  compact?: boolean;
  onRoll: () => void;
  onToggleLock: (dieId: string) => void;
  onSetCount: (count: number) => void;
  onClose: () => void;
}

export function DiceTrayWidget({
  diceState,
  compact = false,
  onRoll,
  onToggleLock,
  onSetCount,
  onClose,
}: DiceTrayWidgetProps) {
  const { t } = useI18n();
  const { textScale, itemScale } = useDisplayScale();
  const { play } = useSound();
  const isShortViewport = useShortViewport();
  const total = diceState.dice.reduce((sum, d) => sum + d.value, 0);
  const compactHighScale = !compact && (isShortViewport || textScale > 1.0 || itemScale > 1.15);
  const manyDiceDesktop = !compact && diceState.dice.length >= 5;

  const maxCompactDesktopDiePx = manyDiceDesktop && isShortViewport ? 48 : 56;
  const targetDiePx = Math.round(48 * (compactHighScale ? Math.min(itemScale, 1.25) : itemScale));
  const dieSizeCss = compact
    ? `clamp(48px, ${targetDiePx}px, min(68px, 16vw, 14dvh))`
    : compactHighScale
      ? `clamp(48px, ${targetDiePx}px, min(${maxCompactDesktopDiePx}px, 12vw, 8.5dvh))`
      : `clamp(48px, ${targetDiePx}px, min(88px, 16vw, 15dvh))`;

  const handleRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(16);
    }
    onRoll();
  };

  const decLabel = `${t.board.diceTray}: ${t.displayScale.smaller}`;
  const incLabel = `${t.board.diceTray}: ${t.displayScale.bigger}`;

  return (
    <div
      role="region"
      aria-label={t.board.diceTray}
      className={`zark-panel zark-landscape-tight relative z-30 flex shrink-0 border-b-2 backdrop-blur-md ${
        compactHighScale || manyDiceDesktop
          ? 'flex-row flex-wrap items-center justify-between gap-[6px] px-[10px] py-[4px]'
          : 'flex-col gap-2 px-3 py-2.5 sm:px-4 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between lg:gap-3'
      }`}
    >
      <div
        className={`flex min-w-0 flex-wrap items-center ${
          compactHighScale || manyDiceDesktop ? 'gap-[6px]' : 'gap-2 sm:gap-3'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <Dices
            className={`${compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} shrink-0 text-[var(--zark-accent)]`}
            aria-hidden="true"
          />
          <span
            className={`font-display font-bold text-[var(--zark-text)] ${
              manyDiceDesktop ? 'hidden 2xl:inline ' : ''
            }${compactHighScale ? 'text-[17px] leading-tight' : 'text-base'}`}
          >
            {t.board.diceTray}
          </span>
        </div>

        {/* Big Elder-Friendly Count Stepper 1..6 */}
        <div
          className={`inline-flex min-h-[48px] items-center overflow-hidden border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] ${
            compactHighScale ? 'rounded-[14px]' : 'rounded-2xl'
          }`}
        >
          <button
            type="button"
            disabled={diceState.dice.length <= 1}
            onClick={() => onSetCount(diceState.dice.length - 1)}
            aria-label={decLabel}
            title={decLabel}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center text-[var(--zark-text)] transition hover:bg-[var(--zark-accent-soft)] disabled:opacity-30"
          >
            <Minus className={compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} aria-hidden="true" />
          </button>
          <span
            aria-live="polite"
            className={`border-x border-[var(--zark-border)] font-mono font-extrabold tabular-nums text-[var(--zark-text)] ${
              compactHighScale ? 'px-[8px] text-[16px] leading-none' : 'px-2.5 text-base'
            }`}
          >
            {diceState.dice.length}
          </span>
          <button
            type="button"
            disabled={diceState.dice.length >= 6}
            onClick={() => onSetCount(diceState.dice.length + 1)}
            aria-label={incLabel}
            title={incLabel}
            className="flex min-h-[48px] min-w-[48px] items-center justify-center text-[var(--zark-text)] transition hover:bg-[var(--zark-accent-soft)] disabled:opacity-30"
          >
            <Plus className={compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} aria-hidden="true" />
          </button>
        </div>

        {/* Rendered Chunky Ivory Dice (tap to hold/lock) */}
        <div className={`flex flex-wrap items-center ${manyDiceDesktop ? 'gap-[5px]' : compactHighScale ? 'gap-[8px]' : 'gap-2 sm:gap-2.5'}`}>
          {diceState.dice.map((die) => (
            <DieFace
              key={die.id}
              value={die.value}
              locked={die.locked}
              size="sm"
              customSize={dieSizeCss}
              rollKey={diceState.rollNonce}
              lockedLabel={t.board.locked}
              onClick={() => {
                play('tap');
                onToggleLock(die.id);
              }}
            />
          ))}
        </div>

        <span
          className={`border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] font-mono font-bold text-[var(--zark-text)] ${
            compactHighScale
              ? 'rounded-[12px] px-[8px] py-[4px] text-[15px] leading-tight'
              : 'rounded-2xl px-3 py-1.5 text-sm'
          }`}
        >
          {t.board.total}:{' '}
          <strong className={compactHighScale ? 'text-[17px] font-black text-[var(--zark-text)]' : 'text-base font-black text-[var(--zark-text)]'}>
            {total}
          </strong>
        </span>
      </div>

      <div
        className={`flex min-w-0 flex-wrap items-center justify-between lg:justify-end ${
          compactHighScale ? 'gap-[8px]' : 'gap-2 sm:gap-2.5'
        }`}
      >
        <span
          className={`min-w-0 font-semibold leading-snug text-[var(--zark-text-muted)] ${
            compact
              ? 'text-xs sm:text-sm'
              : compactHighScale
                ? 'hidden 2xl:inline text-[14px]'
                : 'hidden 2xl:inline text-xs sm:text-sm'
          }`}
        >
          {t.board.tapToHold}
        </span>
        <div className={`flex shrink-0 items-center ${compactHighScale || manyDiceDesktop ? 'gap-[6px]' : 'gap-2'}`}>
          <button
            type="button"
            onClick={handleRoll}
            className={`btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[48px] items-center whitespace-nowrap font-extrabold ${
              compactHighScale || manyDiceDesktop
                ? 'gap-[6px] rounded-[14px] px-[12px] py-[6px] text-[17px] leading-tight'
                : 'gap-2 rounded-2xl px-5 py-2.5 text-base'
            }`}
          >
            <Dices className={compactHighScale ? 'h-[20px] w-[20px] shrink-0' : 'h-5 w-5 shrink-0'} aria-hidden="true" />
            <span>{t.board.rollAll}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.assisted.close}
            title={t.assisted.close}
            className={`btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center ${
              compactHighScale ? 'rounded-[14px]' : 'rounded-2xl'
            }`}
          >
            <X className={compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
