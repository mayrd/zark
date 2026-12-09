import { Dices, Minus, Plus, X } from 'lucide-react';
import type { DiceState } from '@zark/shared';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';

interface DiceTrayWidgetProps {
  diceState: DiceState;
  onRoll: () => void;
  onToggleLock: (dieId: string) => void;
  onSetCount: (count: number) => void;
  onClose: () => void;
}

export function DiceTrayWidget({
  diceState,
  onRoll,
  onToggleLock,
  onSetCount,
  onClose,
}: DiceTrayWidgetProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const total = diceState.dice.reduce((sum, d) => sum + d.value, 0);

  const handleRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(16);
    }
    onRoll();
  };

  return (
    <div className="zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 px-4 py-3 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <Dices className="h-5 w-5 text-[var(--zark-accent)]" />
          <span className="font-display text-base font-bold text-[var(--zark-text)]">
            {t.board.diceTray}
          </span>
        </div>

        {/* Big Elder-Friendly Count Stepper 1..6 */}
        <div className="inline-flex min-h-[48px] items-center overflow-hidden rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]">
          <button
            type="button"
            disabled={diceState.dice.length <= 1}
            onClick={() => onSetCount(diceState.dice.length - 1)}
            className="flex h-11 w-11 items-center justify-center text-[var(--zark-text)] hover:bg-black/15 disabled:opacity-30"
          >
            <Minus className="h-5 w-5" />
          </button>
          <span className="border-x border-[var(--zark-border)] px-3 font-mono text-base font-extrabold tabular-nums text-[var(--zark-accent)]">
            {diceState.dice.length}
          </span>
          <button
            type="button"
            disabled={diceState.dice.length >= 6}
            onClick={() => onSetCount(diceState.dice.length + 1)}
            className="flex h-11 w-11 items-center justify-center text-[var(--zark-text)] hover:bg-black/15 disabled:opacity-30"
          >
            <Plus className="h-5 w-5" />
          </button>
        </div>

        {/* Rendered Chunky Ivory Dice (tap to hold/lock) */}
        <div className="flex flex-wrap items-center gap-2.5">
          {diceState.dice.map((die) => (
            <DieFace
              key={die.id}
              value={die.value}
              locked={die.locked}
              size="sm"
              rollKey={diceState.rollNonce}
              lockedLabel={t.board.locked}
              onClick={() => {
                play('tap');
                onToggleLock(die.id);
              }}
            />
          ))}
        </div>

        <span className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-2 font-mono text-sm font-bold text-[var(--zark-text)]">
          {t.board.total}:{' '}
          <strong className="text-base text-[var(--zark-accent)]">{total}</strong>
        </span>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="hidden text-sm font-medium text-[var(--zark-text-muted)] md:inline">
          {t.board.tapToHold}
        </span>
        <button
          type="button"
          onClick={handleRoll}
          className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-5 py-2.5 text-base font-extrabold"
        >
          <Dices className="h-5 w-5" />
          {t.board.rollAll}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
        >
          <X className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
