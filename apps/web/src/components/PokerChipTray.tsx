import { Coins, Flame } from 'lucide-react';
import { useI18n } from '../i18n';

interface PokerChipTrayProps {
  myChips: number;
  myBet: number;
  pot: number;
  onBet: (amount: number, allIn?: boolean) => void;
}

const CHIP_DENOMS = [
  { value: 10, ring: 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200' },
  { value: 25, ring: 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200' },
  { value: 100, ring: 'border-violet-400/70 bg-violet-500/15 text-violet-200' },
  { value: 500, ring: 'border-amber-400/70 bg-amber-500/15 text-amber-200' },
] as const;

export function PokerChipTray({ myChips, myBet, pot, onBet }: PokerChipTrayProps) {
  const { t } = useI18n();

  const handleChipTap = (amount: number, allIn?: boolean) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(14);
    }
    onBet(amount, allIn);
  };

  return (
    <div className="rounded-2xl border border-amber-400/30 bg-slate-950/90 p-3.5 shadow-[0_0_24px_rgba(251,191,36,0.1)]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Coins className="h-4 w-4 text-amber-400" />
          <span className="text-slate-400">{t.assisted.yourChips}:</span>
          <span className="font-mono text-base font-bold text-amber-300">
            {myChips.toLocaleString()}
          </span>
          {myBet > 0 && (
            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300">
              +{myBet.toLocaleString()}
            </span>
          )}
        </div>

        <div className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-xs font-semibold text-amber-200">
          {t.assisted.pot}: {pot.toLocaleString()}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {CHIP_DENOMS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              disabled={myChips < chip.value}
              onClick={() => handleChipTap(chip.value)}
              className={`flex h-11 w-11 items-center justify-center rounded-full border-2 border-dashed font-mono text-xs font-extrabold transition active:scale-95 disabled:opacity-30 ${chip.ring}`}
            >
              +{chip.value}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={myChips <= 0}
          onClick={() => handleChipTap(myChips, true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/50 bg-rose-500/20 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:bg-rose-500/30 active:scale-95 disabled:opacity-30"
        >
          <Flame className="h-3.5 w-3.5" />
          {t.assisted.allIn}
        </button>
      </div>
    </div>
  );
}
