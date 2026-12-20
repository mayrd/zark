import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Dices, Lock, Sparkles, Trophy } from 'lucide-react';
import {
  YAHTZEE_LOWER_CATEGORIES,
  YAHTZEE_UPPER_CATEGORIES,
  YAHTZEE_UPPER_BONUS_THRESHOLD,
  calculateYahtzeeScore,
  type DiceState,
  type RoomPlayer,
  type YahtzeeCategory,
  type YahtzeeState,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { YahtzeeDieFace } from './YahtzeeBoardSurface';

interface YahtzeePhoneControllerProps {
  yahtzee: YahtzeeState;
  dice: DiceState;
  currentPlayer: RoomPlayer | null;
  players: RoomPlayer[];
  onRollDice: () => void;
  onToggleDieLock: (dieId: string) => void;
  onScoreCategory: (category: YahtzeeCategory, targetPlayerId?: string) => void;
  onNewRound: () => void;
}

export function YahtzeePhoneController({
  yahtzee,
  dice,
  currentPlayer,
  players,
  onRollDice,
  onToggleDieLock,
  onScoreCategory,
  onNewRound,
}: YahtzeePhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [armedScratchCat, setArmedScratchCat] = useState<YahtzeeCategory | null>(null);
  const scratchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scratchTimerRef.current !== null) {
        window.clearTimeout(scratchTimerRef.current);
      }
    };
  }, []);

  const isSolo = yahtzee.playerOrder.length === 1 && yahtzee.playerOrder[0] === 'solo';
  const myPid = isSolo ? 'solo' : (currentPlayer?.id ?? yahtzee.currentPlayerId ?? 'solo');
  const [selectedPid, setSelectedPid] = useState<string>(myPid);
  const targetPid = isSolo
    ? 'solo'
    : yahtzee.playerOrder.includes(selectedPid)
      ? selectedPid
      : yahtzee.playerOrder.includes(myPid)
        ? myPid
        : (yahtzee.currentPlayerId ?? myPid);

  const isMyTurn =
    !yahtzee.finished && (isSolo || yahtzee.currentPlayerId === myPid || !currentPlayer?.seat);
  const mySheet = yahtzee.sheets[targetPid] ?? {};
  const myTotals = yahtzee.totals[targetPid];
  const rollsLeft = Math.max(0, yahtzee.maxRolls - yahtzee.rollsUsed);
  const isExtraRoll = yahtzee.rollsUsed >= yahtzee.maxRolls;
  const diceValues = dice.dice.map((d) => d.value);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.yahtzee.soloSheet : (playerMap.get(pid)?.name ?? pid);
  const activeName =
    yahtzee.currentPlayerId ? getPlayerLabel(yahtzee.currentPlayerId) : '';
  const winnerLabels = yahtzee.winnerPlayerIds.map(getPlayerLabel).join(' & ');

  const handleCategoryTap = (cat: YahtzeeCategory, preview: number, filled: boolean) => {
    // 2-tap safety confirm before scratching a box for 0 points OR overwriting a filled box
    if ((preview === 0 || filled) && armedScratchCat !== cat) {
      play('tap');
      setArmedScratchCat(cat);
      if (scratchTimerRef.current !== null) {
        window.clearTimeout(scratchTimerRef.current);
      }
      scratchTimerRef.current = window.setTimeout(() => {
        scratchTimerRef.current = null;
        setArmedScratchCat(null);
      }, 4000);
      return;
    }

    if (scratchTimerRef.current !== null) {
      window.clearTimeout(scratchTimerRef.current);
      scratchTimerRef.current = null;
    }
    setArmedScratchCat(null);
    play(preview > 0 ? 'win' : 'tap');
    onScoreCategory(cat, targetPid);
  };

  const renderGroup = (heading: string, cats: readonly YahtzeeCategory[]) => (
    <div className="space-y-1.5">
      <h3 className="px-1 font-display text-xs font-bold uppercase tracking-wider text-[var(--zark-text-muted)]">
        {heading}
      </h3>
      <div className="grid grid-cols-1 gap-1.5">
        {cats.map((cat) => {
          const filled = typeof mySheet[cat] === 'number';
          const preview = calculateYahtzeeScore(cat, diceValues);
          const isArmed = armedScratchCat === cat;
          const confirmPrefix = filled ? t.yahtzee.overwriteConfirm : t.yahtzee.scratchConfirm;
          return (
            <button
              key={cat}
              type="button"
              data-yahtzee-cat={cat}
              onClick={() => handleCategoryTap(cat, preview, filled)}
              className={`btn-tactile flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2 text-left text-sm font-extrabold transition ${
                isArmed
                  ? 'btn-tactile-rose'
                  : filled
                    ? 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/75 text-[var(--zark-text)]'
                    : preview > 0
                      ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                      : 'border-[var(--zark-border)] bg-[var(--zark-panel-solid)] text-[var(--zark-text)]'
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                {isArmed && <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />}
                <span className="truncate">
                  {isArmed
                    ? `${confirmPrefix} · ${t.yahtzee.categories[cat]}`
                    : t.yahtzee.categories[cat]}
                </span>
              </span>
              <span className="shrink-0 rounded-xl bg-black/15 px-2.5 py-0.5 font-mono text-sm font-black tabular-nums">
                {filled ? `${mySheet[cat]} → ${preview}` : `+${preview}`}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      data-yahtzee-phone="true"
      className="zark-panel flex min-h-0 flex-1 flex-col gap-3 rounded-3xl border-2 p-3 backdrop-blur-md"
    >
      {/* Winner Banner */}
      {yahtzee.finished && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-6 w-6 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[var(--zark-text)]">
                {t.yahtzee.gameFinished}
              </p>
              <p className="truncate text-xs font-extrabold text-[var(--zark-text)]">
                {t.yahtzee.winnerLabel}: {winnerLabels}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              play('dice');
              onNewRound();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 text-sm font-extrabold"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{t.assisted.newRound}</span>
          </button>
        </div>
      )}

      {/* Turn Status & Jumbo Roll Button (never locked) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
            {isMyTurn ? t.ux.yourTurn : `${t.ux.playerTurn}: ${activeName}`}
          </p>
          <p
            className={`font-mono text-sm font-extrabold ${
              isExtraRoll ? 'text-amber-500' : 'text-[var(--zark-accent)]'
            }`}
          >
            {isExtraRoll
              ? `${yahtzee.rollsUsed}/${yahtzee.maxRolls} · ${t.yahtzee.extraRollHint}`
              : `${t.yahtzee.rollsLeft}: ${rollsLeft}/${yahtzee.maxRolls}`}{' '}
            · {t.yahtzee.grandTotal}: {myTotals?.grandTotal ?? 0}
          </p>
        </div>

        <button
          type="button"
          data-yahtzee-roll="true"
          onClick={() => {
            play('dice');
            setArmedScratchCat(null);
            onRollDice();
          }}
          className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[136px] items-center justify-center gap-2 rounded-2xl px-5 py-2 text-base font-extrabold"
        >
          <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t.yahtzee.rollDice}</span>
        </button>
      </div>

      {/* Free-Table Sheet Switcher (view or edit any player's sheet anytime) */}
      {yahtzee.playerOrder.length > 1 && (
        <div className="flex w-full justify-start gap-1.5 overflow-x-auto pb-0.5">
          {yahtzee.playerOrder.map((pid) => {
            const active = pid === yahtzee.currentPlayerId;
            const selected = pid === targetPid;
            return (
              <button
                key={pid}
                type="button"
                data-yahtzee-sheet-tab={pid}
                aria-pressed={selected}
                onClick={() => {
                  play('tap');
                  setSelectedPid(pid);
                  setArmedScratchCat(null);
                }}
                className={`btn-tactile inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold ${
                  selected
                    ? 'btn-tactile-gold'
                    : active
                      ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                      : 'btn-tactile-surface'
                }`}
              >
                <span className="max-w-[110px] truncate">{getPlayerLabel(pid)}</span>
                <span className="font-mono opacity-80">
                  {yahtzee.totals[pid]?.grandTotal ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* 5 Jumbo Tap-to-Hold Dice (always interactive) */}
      <div className="space-y-1">
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5">
          {dice.dice.map((die) => {
            const locked = die.locked;
            return (
              <button
                key={die.id}
                type="button"
                data-yahtzee-die={die.id}
                aria-pressed={locked}
                aria-label={`${t.ux.dieAriaLabel} ${die.value}${locked ? ` (${t.board.locked})` : ''}`}
                onClick={() => {
                  play('tap');
                  onToggleDieLock(die.id);
                }}
                className={`btn-tactile relative flex aspect-square min-h-[56px] w-full items-center justify-center rounded-2xl border-[3px] bg-[#fffdf7] p-1 shadow-md ${
                  locked
                    ? 'border-[var(--zark-accent)] ring-2 ring-[var(--zark-accent)]/60'
                    : 'border-[#c7b69d]'
                }`}
              >
                <YahtzeeDieFace value={die.value} className="h-full w-full max-h-12 max-w-12" />
                {locked && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--zark-accent)] text-[#1f1408] shadow">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="text-center text-xs font-bold text-[var(--zark-text-muted)]">
          {yahtzee.rollsUsed === 0 ? t.yahtzee.rollFirstHint : t.yahtzee.holdHint}
        </p>
      </div>

      {/* Scrollable 13-Category Sheet */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-0.5">
        {renderGroup(t.yahtzee.upperSection, YAHTZEE_UPPER_CATEGORIES)}

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-3.5 py-2 text-xs font-extrabold text-[var(--zark-text)]">
          <span>
            {t.yahtzee.upperSubtotal}: {myTotals?.upperSubtotal ?? 0}/{YAHTZEE_UPPER_BONUS_THRESHOLD}
          </span>
          <span>
            {t.yahtzee.upperBonus}: +{myTotals?.upperBonus ?? 0}
          </span>
        </div>

        {renderGroup(t.yahtzee.lowerSection, YAHTZEE_LOWER_CATEGORIES)}
      </div>
    </div>
  );
}
