import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Coins, Flame, RotateCcw, Send, Undo2 } from 'lucide-react';
import { getSeatAccent, type HoldemStage, type RoomPlayer } from '@zark/shared';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { PokerChipSvg } from './art/PokerChipSvg';

export interface PokerChipTrayProps {
  myChips: number;
  myBet: number;
  pot: number;
  currentPlayerId: string;
  seatedPlayers: readonly RoomPlayer[];
  chipsByPlayer: Record<string, number>;
  betsByPlayer: Record<string, number>;
  roundNumber: number;
  holdemStage?: HoldemStage;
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

const DECOMPOSE_DENOMS = [500, 100, 25, 10] as const;

function decomposeAmountToChips(amount: number): number[] {
  let remaining = Math.max(0, Math.floor(amount));
  const chips: number[] = [];
  for (const denom of DECOMPOSE_DENOMS) {
    while (remaining >= denom) {
      chips.push(denom);
      remaining -= denom;
    }
  }
  if (remaining > 0) {
    chips.push(remaining);
  }
  return chips;
}

export function PokerChipTray({
  myChips,
  myBet,
  pot,
  currentPlayerId,
  seatedPlayers,
  chipsByPlayer,
  betsByPlayer,
  roundNumber,
  holdemStage,
  compact = false,
  disabled = false,
  onBet,
}: PokerChipTrayProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const { play } = useSound();

  const [stagedChips, setStagedChips] = useState<number[]>([]);
  const [allInArmed, setAllInArmed] = useState(false);
  const confirmTimerRef = useRef<number | null>(null);

  const highestBet = useMemo(
    () => Math.max(0, myBet, ...seatedPlayers.map((p) => betsByPlayer[p.id] ?? 0)),
    [betsByPlayer, myBet, seatedPlayers],
  );
  const toCall = Math.max(0, highestBet - myBet);
  const effectiveToCall = Math.min(toCall, myChips);

  const stagedTotal = useMemo(
    () => stagedChips.reduce((sum, val) => sum + val, 0),
    [stagedChips],
  );
  const availableToStage = Math.max(0, myChips - stagedTotal);

  const stagedCountsByDenom = useMemo(() => {
    const counts = new Map<number, number>();
    for (const val of stagedChips) {
      counts.set(val, (counts.get(val) ?? 0) + 1);
    }
    return counts;
  }, [stagedChips]);

  const sortedStagedDenoms = useMemo(
    () => Array.from(stagedCountsByDenom.entries()).sort((a, b) => a[0] - b[0]),
    [stagedCountsByDenom],
  );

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

  // Clear staged bet when disabled, round changes, or street advances
  useEffect(() => {
    setStagedChips([]);
  }, [disabled, roundNumber, holdemStage]);

  // Clear staged bet if player stack drops below staged total
  useEffect(() => {
    if (stagedTotal > myChips) {
      setStagedChips([]);
    }
  }, [myChips, stagedTotal]);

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

  const handleStageDenom = (amount: number) => {
    if (disabled || availableToStage < amount) return;
    clearAllInArm();
    play('tap');
    vibrate(10);
    setStagedChips((prev) => [...prev, amount]);
  };

  const handleRemoveOneDenom = (denom: number) => {
    clearAllInArm();
    play('undo');
    vibrate(10);
    setStagedChips((prev) => {
      const idx = prev.lastIndexOf(denom);
      if (idx === -1) return prev;
      return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  const handleClearStaged = () => {
    clearAllInArm();
    play('undo');
    vibrate(12);
    setStagedChips([]);
  };

  const handleStageCall = () => {
    if (disabled || effectiveToCall <= 0) return;
    clearAllInArm();
    play('tap');
    vibrate(12);
    setStagedChips(decomposeAmountToChips(effectiveToCall));
  };

  const handlePlaceBet = () => {
    if (disabled || stagedTotal <= 0 || stagedTotal > myChips) return;
    clearAllInArm();
    play('chip');
    vibrate(18);
    const commitAmount = stagedTotal;
    setStagedChips([]);
    onBet(commitAmount, commitAmount >= myChips ? true : undefined);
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
    setStagedChips([]);
    play('chip');
    vibrate(24);
    onBet(myChips, true);
  };

  const stageLabel =
    holdemStage === 'flop'
      ? t.assisted.stageFlop
      : holdemStage === 'turn'
        ? t.assisted.stageTurn
        : holdemStage === 'river'
          ? t.assisted.stageRiver
          : holdemStage === 'preflop'
            ? t.assisted.stagePreflop
            : null;

  const projectedBet = myBet + stagedTotal;
  const placeBetLabel =
    toCall > 0 && stagedTotal === effectiveToCall
      ? `${t.assisted.callAction} (${stagedTotal.toLocaleString()})`
      : highestBet > 0 && projectedBet > highestBet
        ? `${t.assisted.raiseAction} (+${stagedTotal.toLocaleString()})`
        : `${t.assisted.placeBet} (${stagedTotal.toLocaleString()})`;
  const shortOfCall = toCall > 0 && stagedTotal < effectiveToCall ? effectiveToCall - stagedTotal : 0;

  // Gentle monotonic itemScale support clamped cleanly for 360px Split Mode
  const chipSvgSize = compact
    ? Math.round(Math.max(44, Math.min(58, 46 + (itemScale - 1) * 12)))
    : Math.round(Math.max(48, Math.min(68, 52 + (itemScale - 1) * 16)));

  return (
    <div
      data-poker-chip-tray="true"
      className={`zark-panel shrink-0 rounded-2xl border-2 sm:rounded-3xl zark-landscape-tight ${
        compact ? 'px-2.5 py-2' : 'p-3 sm:p-3.5'
      }`}
    >
      {/* Row 1: Chips, Current Bet, Call/Match Status & Pot Readout */}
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
          {stagedTotal > 0 && (
            <span className="font-mono text-[11px] font-bold tabular-nums text-[var(--zark-text-muted)]">
              → {(myChips - stagedTotal).toLocaleString()}
            </span>
          )}
          <span className="rounded-full border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums text-[var(--zark-text)]">
            {t.ux.liveBetLabel}: {myBet.toLocaleString()}
          </span>

          <span
            data-poker-call-status="true"
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-extrabold tabular-nums ${
              toCall > 0 && myChips > 0
                ? 'border-amber-400 bg-amber-400/20 text-[var(--zark-text)]'
                : toCall > 0 && myChips === 0
                  ? 'border-rose-400 bg-rose-500/20 text-[var(--zark-text)]'
                  : highestBet > 0
                    ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                    : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
            }`}
          >
            {toCall > 0 && myChips > 0 ? (
              <>
                {t.assisted.toCallShort}: +{effectiveToCall.toLocaleString()}
              </>
            ) : toCall > 0 && myChips === 0 ? (
              <>{t.assisted.allIn}</>
            ) : highestBet > 0 ? (
              <>
                <Check className="h-3 w-3 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
                {t.assisted.betMatched}
              </>
            ) : (
              <>
                {stageLabel ? `${stageLabel} · ` : ''}
                {t.assisted.noBetYet}
              </>
            )}
          </span>
        </div>

        <div className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2.5 py-0.5 font-mono text-xs font-extrabold tabular-nums text-[var(--zark-text)] sm:px-3 sm:py-1 sm:text-sm">
          {t.assisted.pot}: {pot.toLocaleString()}
        </div>
      </div>

      {/* Row 1.5: All Players' Current Street Bets Strip */}
      {seatedPlayers.length > 1 && (
        <div
          data-poker-bets-strip="true"
          className="mt-1.5 flex max-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5"
        >
          {seatedPlayers.map((p) => {
            const pAccent = getSeatAccent(p.accentId);
            const pBet = betsByPlayer[p.id] ?? 0;
            const pChips = chipsByPlayer[p.id] ?? 0;
            const pToCall = Math.max(0, highestBet - pBet);
            const isMe = p.id === currentPlayerId;
            const isAllIn = pChips === 0 && pBet > 0;
            const isMatched = highestBet > 0 && pToCall === 0;
            return (
              <span
                key={p.id}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  isMe
                    ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
                    : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: pAccent.hex }}
                />
                <span className="max-w-[72px] truncate">{isMe ? t.lobby.youBadge : p.name}</span>
                <span className="font-mono font-extrabold">{pBet.toLocaleString()}</span>
                {pToCall > 0 ? (
                  isAllIn ? (
                    <span className="rounded bg-rose-500/25 px-1 font-mono text-[10px] font-black text-[var(--zark-text)]">
                      {t.assisted.allIn}
                    </span>
                  ) : (
                    <span className="rounded bg-amber-400/25 px-1 font-mono text-[10px] font-black text-[var(--zark-text)]">
                      +{pToCall.toLocaleString()}
                    </span>
                  )
                ) : isMatched ? (
                  <Check
                    className="h-3 w-3 shrink-0 text-[var(--zark-secondary)]"
                    aria-hidden="true"
                  />
                ) : null}
              </span>
            );
          })}
        </div>
      )}

      {/* Row 2: Scaled Chip Buttons (Stage Locally) + 2-Tap Guarded All-In CTA */}
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {CHIP_DENOMS.map((chip) => {
            const stagedCount = stagedCountsByDenom.get(chip.value) ?? 0;
            return (
              <button
                key={chip.value}
                type="button"
                disabled={disabled || availableToStage < chip.value}
                onClick={() => handleStageDenom(chip.value)}
                className="btn-tactile relative flex min-h-[48px] min-w-[48px] items-center justify-center rounded-full transition hover:scale-105 disabled:opacity-30"
                aria-label={`${t.ux.liveBetLabel} +${chip.value}`}
              >
                <PokerChipSvg label={`+${chip.value}`} color={chip.color} size={chipSvgSize} />
                {stagedCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full border border-white bg-[var(--zark-accent)] px-1 font-mono text-[10px] font-black leading-none text-[var(--zark-accent-text)] shadow"
                  >
                    ×{stagedCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-all-in-button="true"
          data-all-in-armed={allInArmed ? 'true' : 'false'}
          aria-live="polite"
          disabled={disabled || myChips <= 0}
          onClick={handleAllInTap}
          className={`btn-tactile inline-flex min-h-[50px] min-w-[56px] max-w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-1.5 text-center text-sm font-extrabold leading-tight whitespace-normal disabled:opacity-30 sm:min-h-[54px] sm:px-4 sm:text-base ${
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

      {/* Row 3: Staged Bet Take-Back & Confirm Bar OR Quick-Call Button */}
      {stagedTotal > 0 ? (
        <div
          data-staged-bet-bar="true"
          className="mt-2 flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--zark-accent)]/60 bg-[var(--zark-panel-alt)]/80 p-1.5"
        >
          <div className="flex flex-wrap items-center gap-1">
            {sortedStagedDenoms.map(([denom, count]) => (
              <button
                key={denom}
                type="button"
                data-remove-staged-chip={denom}
                onClick={() => handleRemoveOneDenom(denom)}
                aria-label={`${t.assisted.removeChipAria} ${denom}`}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-0.5 rounded-xl px-2 font-mono text-xs font-extrabold tabular-nums"
              >
                <Undo2 className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span>−{denom}</span>
                {count > 1 && <span className="text-[10px] opacity-75">×{count}</span>}
              </button>
            ))}

            {stagedChips.length > 1 && (
              <button
                type="button"
                data-clear-staged-bet="true"
                onClick={handleClearStaged}
                aria-label={t.assisted.clearStagedBet}
                title={t.assisted.clearStagedBet}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-2"
              >
                <RotateCcw className="h-4 w-4 text-[var(--zark-danger)]" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            data-place-bet-button="true"
            disabled={disabled || stagedTotal > myChips}
            onClick={handlePlaceBet}
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[120px] flex-1 flex-col items-center justify-center rounded-xl px-3 py-1 text-center text-xs font-extrabold leading-tight disabled:opacity-40 sm:text-sm"
          >
            <span className="inline-flex items-center gap-1.5">
              <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{placeBetLabel}</span>
            </span>
            {shortOfCall > 0 && (
              <span className="font-mono text-[10px] font-bold opacity-90">
                (+{shortOfCall.toLocaleString()} {t.assisted.shortOfCallHint})
              </span>
            )}
          </button>
        </div>
      ) : (
        effectiveToCall > 0 &&
        !disabled && (
          <div className="mt-2">
            <button
              type="button"
              data-stage-call-button="true"
              onClick={handleStageCall}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold sm:text-sm"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t.assisted.stageCallAction} (+{effectiveToCall.toLocaleString()})
              </span>
            </button>
          </div>
        )
      )}
    </div>
  );
}
