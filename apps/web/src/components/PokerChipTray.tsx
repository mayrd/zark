import { Coins, Flame } from 'lucide-react';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { PokerChipSvg } from './art/PokerChipSvg';

interface PokerChipTrayProps {
  myChips: number;
  myBet: number;
  pot: number;
  onBet: (amount: number, allIn?: boolean) => void;
}

const CHIP_DENOMS = [
  { value: 10, color: 'sky' as const },
  { value: 25, color: 'emerald' as const },
  { value: 100, color: 'violet' as const },
  { value: 500, color: 'amber' as const },
] as const;

export function PokerChipTray({ myChips, myBet, pot, onBet }: PokerChipTrayProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const handleChipTap = (amount: number, allIn?: boolean) => {
    play('chip');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(14);
    }
    onBet(amount, allIn);
  };

  return (
    <div className="zark-panel rounded-3xl border-2 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <div className="flex items-center gap-2">
          <Coins className="h-5 w-5 text-[var(--zark-accent)]" />
          <span className="font-bold text-[var(--zark-text-muted)]">{t.assisted.yourChips}:</span>
          <span className="font-display text-xl font-bold tabular-nums text-[var(--zark-accent)]">
            {myChips.toLocaleString()}
          </span>
          {myBet > 0 && (
            <span className="rounded-full border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--zark-text)]">
              +{myBet.toLocaleString()}
            </span>
          )}
        </div>

        <div className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-1.5 font-mono text-sm font-extrabold tabular-nums text-[var(--zark-text)]">
          {t.assisted.pot}: {pot.toLocaleString()}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {CHIP_DENOMS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              disabled={myChips < chip.value}
              onClick={() => handleChipTap(chip.value)}
              className="btn-tactile rounded-full transition hover:scale-105 disabled:opacity-30"
              aria-label={`+${chip.value}`}
            >
              <PokerChipSvg label={`+${chip.value}`} color={chip.color} size={58} />
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={myChips <= 0}
          onClick={() => handleChipTap(myChips, true)}
          className="btn-tactile btn-tactile-rose inline-flex min-h-[54px] items-center gap-2 rounded-2xl px-5 py-2.5 text-base font-extrabold disabled:opacity-30"
        >
          <Flame className="h-5 w-5" />
          {t.assisted.allIn}
        </button>
      </div>
    </div>
  );
}
