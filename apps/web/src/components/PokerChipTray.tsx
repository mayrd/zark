import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Coins,
  Flag,
  Flame,
  Hand,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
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
  turnPlayerId?: string | null;
  seatedPlayers: readonly RoomPlayer[];
  chipsByPlayer: Record<string, number>;
  betsByPlayer: Record<string, number>;
  foldedPlayerIds?: readonly string[];
  checkedPlayerIds?: readonly string[];
  potAwardedWinnerId?: string | null;
  roundNumber: number;
  holdemStage?: HoldemStage;
  compact?: boolean;
  disabled?: boolean;
  onBet: (amount: number, allIn?: boolean) => void;
  onFold?: () => void;
  onCheck?: () => void;
  onDealHoldemStage?: () => void;
  onAwardPot?: (winnerPlayerId: string) => void;
  onNewRound?: () => void;
  onResetChips?: () => void;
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
  currentPlayerId,
  turnPlayerId = null,
  seatedPlayers,
  chipsByPlayer,
  betsByPlayer,
  foldedPlayerIds = [],
  checkedPlayerIds = [],
  potAwardedWinnerId = null,
  roundNumber,
  holdemStage,
  compact = false,
  disabled = false,
  onBet,
  onFold,
  onCheck,
  onDealHoldemStage,
  onAwardPot,
  onNewRound,
  onResetChips,
}: PokerChipTrayProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const { play } = useSound();

  const [stagedChips, setStagedChips] = useState<number[]>([]);
  const [allInArmed, setAllInArmed] = useState(false);
  const [awardPickerOpen, setAwardPickerOpen] = useState(false);
  const confirmTimerRef = useRef<number | null>(null);

  const isFolded = foldedPlayerIds.includes(currentPlayerId);
  const activeNonFoldedPlayers = useMemo(
    () => seatedPlayers.filter((p) => !foldedPlayerIds.includes(p.id)),
    [foldedPlayerIds, seatedPlayers],
  );
  const highestBet = useMemo(
    () =>
      Math.max(
        0,
        isFolded ? 0 : myBet,
        ...activeNonFoldedPlayers.map((p) => betsByPlayer[p.id] ?? 0),
      ),
    [activeNonFoldedPlayers, betsByPlayer, isFolded, myBet],
  );
  const toCall = isFolded ? 0 : Math.max(0, highestBet - myBet);
  const effectiveToCall = Math.min(toCall, myChips);
  const isMyTurn = Boolean(
    turnPlayerId === currentPlayerId && !isFolded && !potAwardedWinnerId,
  );
  const turnPlayer = turnPlayerId
    ? (seatedPlayers.find((p) => p.id === turnPlayerId) ?? null)
    : null;
  const potWinnerPlayer = potAwardedWinnerId
    ? (seatedPlayers.find((p) => p.id === potAwardedWinnerId) ?? null)
    : null;
  const anyPlayerBroke = seatedPlayers.some((p) => (chipsByPlayer[p.id] ?? 0) <= 0);

  const bettingRoundSettled = Boolean(
    !potAwardedWinnerId &&
      activeNonFoldedPlayers.length >= 2 &&
      activeNonFoldedPlayers.every(
        (p) =>
          (chipsByPlayer[p.id] ?? 0) === 0 ||
          ((betsByPlayer[p.id] ?? 0) >= highestBet && checkedPlayerIds.includes(p.id)),
      ),
  );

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

  // Auto-disarm whenever chip stack changes, folded, round ends, or tray becomes disabled
  useEffect(() => {
    clearAllInArm();
  }, [myChips, disabled, isFolded, potAwardedWinnerId, clearAllInArm]);

  // Clear staged bet & picker when disabled, folded, round changes, or street advances
  useEffect(() => {
    setStagedChips([]);
    setAwardPickerOpen(false);
  }, [disabled, isFolded, potAwardedWinnerId, roundNumber, holdemStage]);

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
    if (disabled || isFolded || potAwardedWinnerId || availableToStage < amount) return;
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

  const handleDirectCall = () => {
    if (disabled || isFolded || potAwardedWinnerId || effectiveToCall <= 0) return;
    clearAllInArm();
    setStagedChips([]);
    play('chip');
    vibrate(18);
    onBet(effectiveToCall, effectiveToCall >= myChips ? true : undefined);
  };

  const handleCheck = () => {
    if (disabled || isFolded || potAwardedWinnerId || effectiveToCall > 0 || !onCheck) return;
    clearAllInArm();
    setStagedChips([]);
    play('tap');
    vibrate(12);
    onCheck();
  };

  const handleFold = () => {
    if (disabled || isFolded || potAwardedWinnerId || !onFold) return;
    clearAllInArm();
    setStagedChips([]);
    play('card');
    vibrate(16);
    onFold();
  };

  const handlePlaceBet = () => {
    if (disabled || isFolded || potAwardedWinnerId || stagedTotal <= 0 || stagedTotal > myChips) {
      return;
    }
    clearAllInArm();
    play('chip');
    vibrate(18);
    const commitAmount = stagedTotal;
    setStagedChips([]);
    onBet(commitAmount, commitAmount >= myChips ? true : undefined);
  };

  const handleAllInTap = () => {
    if (disabled || isFolded || potAwardedWinnerId || myChips <= 0) return;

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

  const nextStreetLabel =
    holdemStage === 'preflop'
      ? t.assisted.dealFlop
      : holdemStage === 'flop'
        ? t.assisted.dealTurn
        : holdemStage === 'turn'
          ? t.assisted.dealRiver
          : null;

  const projectedBet = myBet + stagedTotal;
  const placeBetLabel =
    toCall > 0 && stagedTotal === effectiveToCall
      ? `${t.assisted.callAction} (${stagedTotal.toLocaleString()})`
      : highestBet > 0 && projectedBet > highestBet
        ? `${t.assisted.raiseAction} (+${stagedTotal.toLocaleString()})`
        : `${t.assisted.putInPotAction} (+${stagedTotal.toLocaleString()})`;
  const shortOfCall = toCall > 0 && stagedTotal < effectiveToCall ? effectiveToCall - stagedTotal : 0;

  // Gentle monotonic itemScale support clamped cleanly for 360px Split Mode
  const chipSvgSize = compact
    ? Math.round(Math.max(40, Math.min(48, 40 + (itemScale - 1) * 8)))
    : Math.round(Math.max(46, Math.min(62, 48 + (itemScale - 1) * 14)));

  const showPrimaryActions = !potAwardedWinnerId && !isFolded && !disabled;
  const showNextStreet =
    bettingRoundSettled && Boolean(nextStreetLabel) && Boolean(onDealHoldemStage);
  const showAwardPot =
    !potAwardedWinnerId &&
    pot > 0 &&
    Boolean(onAwardPot) &&
    (holdemStage === 'river' || bettingRoundSettled);
  const showAwardPicker = showAwardPot && (holdemStage === 'river' || awardPickerOpen);

  return (
    <div
      data-poker-chip-tray="true"
      className={`zark-panel shrink-0 overflow-hidden rounded-2xl border-2 sm:rounded-3xl zark-landscape-tight ${
        compact ? 'px-2 py-1.5' : 'p-3 sm:p-3.5'
      }`}
    >
      {/* A. Hand Finished / Winner Banner OR B. Active Turn & To-Call Banner */}
      {potAwardedWinnerId ? (
        <div
          data-poker-winner-banner="true"
          className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2.5 py-2"
        >
          <div className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-[var(--zark-text)]">
            <Trophy
              className="h-5 w-5 shrink-0 text-[var(--zark-accent)]"
              aria-hidden="true"
            />
            <span className="min-w-0 truncate">
              {potWinnerPlayer ? `${potWinnerPlayer.name} ` : ''}
              {t.assisted.winsRound}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {anyPlayerBroke && onResetChips && (
              <button
                type="button"
                onClick={() => {
                  play('chip');
                  onResetChips();
                }}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-extrabold"
              >
                <Coins className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span>{t.assisted.resetChips}</span>
              </button>
            )}
            {onNewRound && (
              <button
                type="button"
                data-holdem-new-round="true"
                onClick={() => {
                  play('card');
                  onNewRound();
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:text-sm"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.assisted.newRound}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          data-poker-turn-banner="true"
          aria-live="polite"
          className={`mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-xl border px-2 py-1 text-xs font-extrabold ${
            isFolded
              ? 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/75 text-[var(--zark-text-muted)]'
              : isMyTurn
                ? 'border-amber-400 bg-amber-400/20 text-[var(--zark-text)]'
                : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/80 text-[var(--zark-text)]'
          }`}
        >
          {isFolded ? (
            <span className="flex min-w-0 items-center gap-1.5">
              <Flag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 leading-tight">{t.assisted.foldedHandHint}</span>
            </span>
          ) : isMyTurn ? (
            <>
              <span className="flex min-w-0 items-center gap-1">
                <Sparkles
                  className="h-3.5 w-3.5 shrink-0 animate-pulse text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
                {effectiveToCall > 0 ? (
                  <span className="min-w-0 leading-tight">
                    {t.assisted.yourTurnToCall}{' '}
                    <span
                      data-poker-to-call-amount={effectiveToCall}
                      className="font-mono font-black tabular-nums text-[var(--zark-accent)]"
                    >
                      +{effectiveToCall.toLocaleString()}
                    </span>
                  </span>
                ) : (
                  <span className="min-w-0 leading-tight">{t.assisted.yourTurnCheckOrBet}</span>
                )}
              </span>
            </>
          ) : (
            <>
              <span className="min-w-0 truncate">
                {turnPlayer ? `${turnPlayer.name} · ` : ''}
                {t.ux.playerTurn}
              </span>
              {effectiveToCall > 0 && (
                <span
                  data-poker-to-call-amount={effectiveToCall}
                  className="shrink-0 rounded-full border border-amber-400 bg-amber-400/25 px-1.5 py-0.5 font-mono text-[11px] font-black tabular-nums text-[var(--zark-text)]"
                >
                  {t.assisted.toCallShort} +{effectiveToCall.toLocaleString()}
                </span>
              )}
            </>
          )}
        </div>
      )}

      {/* C. Compact Header Row: Chips, Current Bet, Call Status & Pot */}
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
              isFolded
                ? 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
                : toCall > 0 && myChips > 0
                  ? 'border-amber-400 bg-amber-400/20 text-[var(--zark-text)]'
                  : toCall > 0 && myChips === 0
                    ? 'border-rose-400 bg-rose-500/20 text-[var(--zark-text)]'
                    : highestBet > 0
                      ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                      : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
            }`}
          >
            {isFolded ? (
              <>{t.assisted.foldedBadge}</>
            ) : toCall > 0 && myChips > 0 ? (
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

      {/* D. 1-Tap Primary Action Row: Fold | Check / Call | 2-Tap All-In */}
      {showPrimaryActions && (
        <div
          data-poker-actions-row="true"
          className="mt-1.5 grid grid-cols-3 gap-1.5"
        >
          <button
            type="button"
            data-poker-fold-button="true"
            disabled={!onFold}
            onClick={handleFold}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border-rose-400/70 px-1.5 py-1 text-center text-[11px] font-extrabold leading-tight text-rose-500 disabled:opacity-35 sm:text-sm"
          >
            <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.assisted.foldAction}</span>
          </button>

          {effectiveToCall > 0 ? (
            <button
              type="button"
              data-poker-call-button="true"
              onClick={handleDirectCall}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[11px] font-extrabold leading-tight sm:text-sm"
            >
              <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t.assisted.callAction} (+{effectiveToCall.toLocaleString()})
              </span>
            </button>
          ) : (
            <button
              type="button"
              data-poker-check-button="true"
              disabled={!onCheck}
              onClick={handleCheck}
              className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[11px] font-extrabold leading-tight disabled:opacity-35 sm:text-sm"
            >
              <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.assisted.checkAction}</span>
            </button>
          )}

          <button
            type="button"
            data-all-in-button="true"
            data-all-in-armed={allInArmed ? 'true' : 'false'}
            aria-live="polite"
            disabled={myChips <= 0}
            onClick={handleAllInTap}
            className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-center text-[11px] font-extrabold leading-tight disabled:opacity-30 sm:text-sm ${
              allInArmed
                ? 'btn-tactile-gold ring-2 ring-rose-500 ring-offset-1 ring-offset-[var(--zark-panel-solid)]'
                : 'border-2 border-b-4 border-[#881337] bg-[#be123c] text-white shadow-[0_6px_18px_rgba(159,18,57,0.34)] hover:brightness-105'
            }`}
            style={
              allInArmed
                ? undefined
                : { background: 'linear-gradient(180deg, #be123c 0%, #9f1239 100%)' }
            }
          >
            {allInArmed ? (
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Flame className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className={`truncate ${allInArmed ? '' : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'}`}>
              {allInArmed ? t.ux.allInConfirm : t.assisted.allIn}
            </span>
          </button>
        </div>
      )}

      {/* E. Chip Selector Row (Stage Custom Bet / Raise) */}
      {!potAwardedWinnerId && !isFolded && (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5">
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
          {stagedTotal === 0 && (
            <span className="hidden text-[11px] font-semibold text-[var(--zark-text-muted)] min-[460px]:inline">
              {t.assisted.tapChipsToRaiseHint}
            </span>
          )}
        </div>
      )}

      {/* Staged Bet Take-Back & Prominent Commit Bar */}
      {stagedTotal > 0 && !potAwardedWinnerId && !isFolded && (
        <div
          data-staged-bet-bar="true"
          className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-alt)]/90 p-1.5"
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
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[120px] flex-1 flex-col items-center justify-center rounded-xl px-3 py-1 text-center text-xs font-extrabold leading-tight ring-2 ring-emerald-400/70 disabled:opacity-40 sm:text-sm"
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
      )}

      {/* F. Quick Street Advance & Inline Showdown Award Pot */}
      {(showNextStreet || showAwardPot) && (
        <div className="mt-1.5 flex flex-col gap-1.5 rounded-xl border border-[var(--zark-secondary)]/60 bg-[var(--zark-secondary-soft)]/50 p-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {showNextStreet && nextStreetLabel && onDealHoldemStage && (
              <button
                type="button"
                data-poker-next-street="true"
                onClick={() => {
                  play('card');
                  onDealHoldemStage();
                }}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[120px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold sm:text-sm"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {nextStreetLabel} · {t.assisted.potReadyNextStreet}
                </span>
              </button>
            )}

            {showAwardPot && (
              <button
                type="button"
                data-poker-award-pot="true"
                onClick={() => {
                  play('tap');
                  setAwardPickerOpen((open) => !open);
                }}
                className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold sm:text-sm ${
                  showAwardPicker ? 'btn-tactile-gold' : 'btn-tactile-surface'
                } ${!showNextStreet ? 'flex-1' : ''}`}
              >
                <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.assisted.awardPot}</span>
              </button>
            )}
          </div>

          {showAwardPicker && onAwardPot && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-[var(--zark-text-muted)]">
                {t.assisted.selectPotWinner}:
              </span>
              {activeNonFoldedPlayers.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-poker-award-winner={p.id}
                  onClick={() => {
                    play('chip');
                    setAwardPickerOpen(false);
                    onAwardPot(p.id);
                  }}
                  className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-3 text-xs font-extrabold"
                >
                  <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* G. All Players' Current Street Bets & Status Strip */}
      {seatedPlayers.length > 1 && (
        <div
          data-poker-bets-strip="true"
          className="mt-1.5 flex max-w-full items-center gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5"
        >
          {seatedPlayers.map((p) => {
            const pAccent = getSeatAccent(p.accentId);
            const pBet = betsByPlayer[p.id] ?? 0;
            const pChips = chipsByPlayer[p.id] ?? 0;
            const pFolded = foldedPlayerIds.includes(p.id);
            const pChecked = !pFolded && checkedPlayerIds.includes(p.id);
            const pToCall = pFolded ? 0 : Math.max(0, highestBet - pBet);
            const isMe = p.id === currentPlayerId;
            const isTurn = !potAwardedWinnerId && !pFolded && turnPlayerId === p.id;
            const isAllIn = !pFolded && pChips === 0 && pBet > 0;
            const isMatched = !pFolded && highestBet > 0 && pToCall === 0;
            return (
              <span
                key={p.id}
                className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  pFolded
                    ? 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/50 text-[var(--zark-text-muted)] line-through opacity-70'
                    : isTurn
                      ? 'border-amber-400 bg-amber-400/20 text-[var(--zark-text)]'
                      : isMe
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
                {pFolded ? (
                  <span className="text-[10px] font-extrabold no-underline">
                    {t.assisted.foldedBadge}
                  </span>
                ) : (
                  <>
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
                    ) : isMatched || pChecked ? (
                      <Check
                        className="h-3 w-3 shrink-0 text-[var(--zark-secondary)]"
                        aria-hidden="true"
                      />
                    ) : null}
                  </>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
