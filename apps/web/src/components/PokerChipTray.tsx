import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Coins, Flame } from 'lucide-react';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { PokerChipSvg } from './art/PokerChipSvg';

export interface PokerChipTrayProps {
  myChips: number;
  myBet: number;
  pot: number;
  compact?: boolean;
  disabled?: boolean;
  onBet: (amount: number, allIn?: boolean) => void;
}

const ALL_IN_CONFIRM_MS = 4000;

const CHIP_DENOMS = [
  { value: 10, color: 'sky' as const },
  { value: 25, color: 'emerald' as const },
  { value: 100, color: 'violet' as const },
  { value: 500, color: 'amber' as const },
] as const;

export function PokerChipTray({
  myChips,
  myBet,
  pot,
  compact = false,
  disabled = false,
  onBet,
}: PokerChipTrayProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const { play } = useSound();

  const [allInArmed, setAllInArmed] = useState(false);
  const confirmTimerRef = useRef<number | null>(null);

  const clearAllInArm = useCallback(() => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    setAllInArmed(false);
  }, []);

  // Auto-disarm whenever chip stack changes or tray becomes disabled
  useEffect(() => {
    clearAllInArm();
  }, [myChips, disabled, clearAllInArm]);

  // Clean up timer on unmount
  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
    };
  }, []);

  // Allow Escape to disarm All-In confirmation cleanly
  useEffect(() => {
    if (!allInArmed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearAllInArm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allInArmed, clearAllInArm]);

  const vibrate = (ms: number) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(ms);
    }
  };

  const handleDenomTap = (amount: number) => {
    if (disabled || myChips < amount) return;
    clearAllInArm();
    play('chip');
    vibrate(14);
    onBet(amount);
  };

  const handleAllInTap = () => {
    if (disabled || myChips <= 0) return;

    if (!allInArmed) {
      play('tap');
      vibrate(10);
      setAllInArmed(true);
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
      confirmTimerRef.current = window.setTimeout(clearAllInArm, ALL_IN_CONFIRM_MS);
      return;
    }

    clearAllInArm();
    play('chip');
    vibrate(24);
    onBet(myChips, true);
  };

  // Gentle monotonic itemScale support clamped cleanly for 360px Split Mode
  const chipSvgSize = compact
    ? Math.round(Math.max(44, Math.min(60, 48 + (itemScale - 1) * 12)))
    : Math.round(Math.max(48, Math.min(72, 54 + (itemScale - 1) * 18)));

  return (
    <div
      data-poker-chip-tray="true"
      className={`zark-panel shrink-0 rounded-2xl border-2 sm:rounded-3xl zark-landscape-tight ${
        compact ? 'px-2.5 py-2' : 'p-3.5 sm:p-4'
      }`}
    >
      {/* Row 1: Compact Chips & Pot Readout */}
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs sm:text-sm">
        <div className="flex min-w-0 flex-wrap items-center gap-1.5">
          <Coins
            className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
            aria-hidden="true"
          />
          <span className="font-bold text-[var(--zark-text-muted)]">
            {t.assisted.yourChips}:
          </span>
          <span className="font-display text-base font-bold tabular-nums text-[var(--zark-accent)] sm:text-lg">
            {myChips.toLocaleString()}
          </span>
          {myBet > 0 && (
            <span className="rounded-full border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--zark-text)]">
              +{myBet.toLocaleString()}
            </span>
          )}
        </div>

        <div className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3 py-1 font-mono text-xs font-extrabold tabular-nums text-[var(--zark-text)] sm:text-sm">
          {t.assisted.pot}: {pot.toLocaleString()}
        </div>
      </div>

      {/* Row 2: Scaled Chip Buttons + 2-Tap Guarded All-In CTA */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
          {CHIP_DENOMS.map((chip) => (
            <button
              key={chip.value}
              type="button"
              disabled={disabled || myChips < chip.value}
              onClick={() => handleDenomTap(chip.value)}
              className="btn-tactile flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full transition hover:scale-105 disabled:opacity-30"
              aria-label={`${t.ux.liveBetLabel} +${chip.value}`}
            >
              <PokerChipSvg label={`+${chip.value}`} color={chip.color} size={chipSvgSize} />
            </button>
          ))}
        </div>

        <button
          type="button"
          data-all-in-button="true"
          data-all-in-armed={allInArmed ? 'true' : 'false'}
          aria-live="polite"
          disabled={disabled || myChips <= 0}
          onClick={handleAllInTap}
          className={`btn-tactile inline-flex min-h-[56px] min-w-[56px] max-w-full items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal disabled:opacity-30 sm:px-5 sm:text-base ${
            allInArmed
              ? 'btn-tactile-gold ring-2 ring-rose-500 ring-offset-2 ring-offset-[var(--zark-panel-solid)]'
              : 'border-2 border-b-4 border-[#881337] bg-[#be123c] text-white shadow-[0_6px_18px_rgba(159,18,57,0.34)] hover:brightness-105'
          }`}
          style={
            allInArmed
              ? undefined
              : { background: 'linear-gradient(180deg, #be123c 0%, #9f1239 100%)' }
          }
        >
          {allInArmed ? (
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <Flame className="h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <span className={allInArmed ? '' : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'}>
            {allInArmed ? t.ux.allInConfirm : t.assisted.allIn}
          </span>
        </button>
      </div>
    </div>
  );
}
