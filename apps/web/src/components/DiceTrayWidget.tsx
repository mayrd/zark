import { Dices, Minus, Plus, X } from 'lucide-react';
import type { DiceState } from '@zark/shared';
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
  const total = diceState.dice.reduce((sum, d) => sum + d.value, 0);

  const handleRoll = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(16);
    }
    onRoll();
  };

  return (
    <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-cyan-400/25 bg-slate-900/95 px-3 py-2.5 backdrop-blur-md">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <Dices className="h-4 w-4 text-cyan-400" />
          <span className="text-xs font-semibold text-white">{t.board.diceTray}</span>
        </div>

        {/* Count stepper 1..6 */}
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
          <button
            type="button"
            disabled={diceState.dice.length <= 1}
            onClick={() => onSetCount(diceState.dice.length - 1)}
            className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="border-x border-slate-800 px-2 font-mono text-xs font-semibold text-cyan-200">
            {diceState.dice.length}
          </span>
          <button
            type="button"
            disabled={diceState.dice.length >= 6}
            onClick={() => onSetCount(diceState.dice.length + 1)}
            className="px-1.5 py-1 text-slate-300 hover:bg-slate-800 disabled:opacity-30"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>

        {/* Rendered Dice (tap to hold/lock) */}
        <div className="flex flex-wrap items-center gap-2">
          {diceState.dice.map((die) => (
            <DieFace
              key={die.id}
              value={die.value}
              locked={die.locked}
              size="sm"
              rollKey={diceState.rollNonce}
              lockedLabel={t.board.locked}
              onClick={() => onToggleLock(die.id)}
            />
          ))}
        </div>

        <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-200">
          {t.board.total}: <strong className="text-cyan-300">{total}</strong>
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className="hidden text-[10px] text-slate-400 md:inline">{t.board.tapToHold}</span>
        <button
          type="button"
          onClick={handleRoll}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.28)] transition hover:brightness-110 active:scale-95"
        >
          <Dices className="h-3.5 w-3.5" />
          {t.board.rollAll}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-800 bg-slate-950 p-1 text-slate-400 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
