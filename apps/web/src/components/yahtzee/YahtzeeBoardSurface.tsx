import { useEffect, useRef, useState } from 'react';
import { Dices, Lock, Sparkles, Trophy } from 'lucide-react';
import {
  YAHTZEE_LOWER_CATEGORIES,
  YAHTZEE_UPPER_CATEGORIES,
  YAHTZEE_UPPER_BONUS_THRESHOLD,
  calculateYahtzeeScore,
  getSeatAccent,
  type DiceState,
  type RoomPlayer,
  type YahtzeeCategory,
  type YahtzeeState,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';

const PIP_COORDS: Readonly<Record<number, Array<[number, number]>>> = {
  1: [[50, 50]],
  2: [
    [26, 26],
    [74, 74],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [26, 26],
    [74, 26],
    [26, 74],
    [74, 74],
  ],
  5: [
    [26, 26],
    [74, 26],
    [50, 50],
    [26, 74],
    [74, 74],
  ],
  6: [
    [26, 22],
    [74, 22],
    [26, 50],
    [74, 50],
    [26, 78],
    [74, 78],
  ],
};

export function YahtzeeDieFace({ value, className = 'h-12 w-12' }: { value: number; className?: string }) {
  const pips = PIP_COORDS[value] ?? PIP_COORDS[1]!;
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {pips.map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="10.5" fill={value === 1 || value === 6 ? '#be123c' : '#1c140f'} />
      ))}
    </svg>
  );
}

interface YahtzeeBoardSurfaceProps {
  yahtzee: YahtzeeState;
  dice: DiceState;
  players: RoomPlayer[];
  passiveTv?: boolean;
  compact?: boolean;
  onRollDice: () => void;
  onToggleDieLock: (dieId: string) => void;
  onScoreCategory: (category: YahtzeeCategory, targetPlayerId?: string) => void;
  onNewRound: () => void;
}

export function YahtzeeBoardSurface({
  yahtzee,
  dice,
  players,
  passiveTv = false,
  compact = false,
  onRollDice,
  onToggleDieLock,
  onScoreCategory,
  onNewRound,
}: YahtzeeBoardSurfaceProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [armedCell, setArmedCell] = useState<string | null>(null);
  const armTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
    };
  }, []);

  const rollsLeft = Math.max(0, yahtzee.maxRolls - yahtzee.rollsUsed);
  const isExtraRoll = yahtzee.rollsUsed >= yahtzee.maxRolls;
  const diceValues = dice.dice.map((d) => d.value);
  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.yahtzee.soloSheet : (playerMap.get(pid)?.name ?? pid);
  const activePlayerLabel = yahtzee.currentPlayerId ? getPlayerLabel(yahtzee.currentPlayerId) : '';
  const winnerLabels = yahtzee.winnerPlayerIds.map(getPlayerLabel).join(' & ');

  const handleBoardCellClick = (cat: YahtzeeCategory, pid: string, filled: boolean, preview: number) => {
    const cellKey = `${pid}:${cat}`;
    if (filled && armedCell !== cellKey) {
      play('tap');
      setArmedCell(cellKey);
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
      armTimerRef.current = window.setTimeout(() => {
        armTimerRef.current = null;
        setArmedCell(null);
      }, 4000);
      return;
    }
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    setArmedCell(null);
    play(preview > 0 ? 'win' : 'tap');
    onScoreCategory(cat, pid);
  };

  const renderCategoryRows = (categories: readonly YahtzeeCategory[]) =>
    categories.map((cat) => (
      <tr key={cat} className="border-b border-[var(--zark-border)]/60">
        <th
          scope="row"
          className="sticky left-0 z-10 whitespace-nowrap bg-[var(--zark-panel-solid)] py-1.5 pr-3 text-left text-xs font-bold text-[var(--zark-text)] sm:text-sm"
        >
          {t.yahtzee.categories[cat]}
        </th>
        {yahtzee.playerOrder.map((pid) => {
          const sheet = yahtzee.sheets[pid] ?? {};
          const filled = typeof sheet[cat] === 'number';
          const isCurrent = !yahtzee.finished && yahtzee.currentPlayerId === pid;
          const preview = calculateYahtzeeScore(cat, diceValues);
          const isArmed = armedCell === `${pid}:${cat}`;

          return (
            <td key={pid} className="px-1.5 py-1 text-center font-mono text-xs sm:text-sm">
              {passiveTv ? (
                filled ? (
                  <span className="inline-flex min-w-[44px] justify-center rounded-lg bg-[var(--zark-panel-alt)] px-2 py-1 font-extrabold text-[var(--zark-text)]">
                    {sheet[cat]}
                  </span>
                ) : isCurrent && yahtzee.rollsUsed > 0 ? (
                  <span className="font-bold text-[var(--zark-secondary)]/85">{preview}</span>
                ) : (
                  <span className="text-[var(--zark-text-muted)]/50">—</span>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleBoardCellClick(cat, pid, filled, preview)}
                  title={filled ? t.yahtzee.overwriteConfirm : t.yahtzee.scoreAction}
                  className={`btn-tactile inline-flex min-h-[48px] min-w-[52px] items-center justify-center rounded-xl px-2 font-extrabold ${
                    isArmed
                      ? 'btn-tactile-rose'
                      : filled
                        ? 'border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
                        : isCurrent && preview > 0
                          ? 'btn-tactile-emerald'
                          : 'border border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/60 text-[var(--zark-text-muted)]'
                  }`}
                >
                  {isArmed ? `${preview}?` : filled ? sheet[cat] : preview}
                </button>
              )}
            </td>
          );
        })}
      </tr>
    ));

  return (
    <div
      data-yahtzee-board="true"
      className={`flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-3xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 p-3 shadow-xl sm:p-5 ${
        compact ? 'text-sm' : ''
      }`}
    >
      {/* Winner Banner */}
      {yahtzee.finished && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-3 shadow-lg">
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div>
              <p className="font-display text-xl font-bold text-[var(--zark-text)]">
                {t.yahtzee.gameFinished}
              </p>
              <p className="text-sm font-extrabold text-[var(--zark-text)]">
                {t.yahtzee.winnerLabel}: {winnerLabels}
              </p>
            </div>
          </div>
          {!passiveTv && (
            <button
              type="button"
              onClick={() => {
                play('dice');
                onNewRound();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-5 py-2 text-sm font-extrabold"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{t.assisted.newRound}</span>
            </button>
          )}
        </div>
      )}

      {/* Top Dice Tray Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3 sm:p-4">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
            {t.assisted.turn}
          </p>
          <p className="font-display truncate text-lg font-bold text-[var(--zark-text)] sm:text-xl">
            {activePlayerLabel}
          </p>
          <p
            className={`text-xs font-extrabold sm:text-sm ${
              isExtraRoll ? 'text-amber-500' : 'text-[var(--zark-accent)]'
            }`}
          >
            {isExtraRoll ? (
              <span className="font-mono">
                {yahtzee.rollsUsed}/{yahtzee.maxRolls} · {t.yahtzee.extraRollHint}
              </span>
            ) : (
              <>
                {t.yahtzee.rollsLeft}: <span className="font-mono">{rollsLeft}/{yahtzee.maxRolls}</span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          {dice.dice.map((die) => {
            const locked = die.locked;
            const dieClass = `relative flex h-14 w-14 items-center justify-center rounded-2xl border-[3px] bg-[#fffdf7] shadow-lg transition sm:h-16 sm:w-16 ${
              locked
                ? 'border-[var(--zark-accent)] ring-4 ring-[var(--zark-accent)]/40'
                : 'border-[#c7b69d]'
            }`;
            const dieContent = (
              <>
                <YahtzeeDieFace value={die.value} className="h-10 w-10 sm:h-12 sm:w-12" />
                {locked && (
                  <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[var(--zark-accent)] text-[#1f1408] shadow">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}
              </>
            );
            if (passiveTv) {
              return (
                <div
                  key={die.id}
                  aria-label={`${t.ux.dieAriaLabel} ${die.value}${locked ? ` (${t.board.locked})` : ''}`}
                  className={dieClass}
                >
                  {dieContent}
                </div>
              );
            }
            return (
              <button
                key={die.id}
                type="button"
                aria-pressed={locked}
                aria-label={`${t.ux.dieAriaLabel} ${die.value}${locked ? ` (${t.board.locked})` : ''}`}
                onClick={() => {
                  play('tap');
                  onToggleDieLock(die.id);
                }}
                className={`btn-tactile ${dieClass}`}
              >
                {dieContent}
              </button>
            );
          })}
        </div>

        {!passiveTv && (
          <button
            type="button"
            onClick={() => {
              play('dice');
              setArmedCell(null);
              onRollDice();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[128px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-base font-extrabold"
          >
            <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.yahtzee.rollDice}</span>
          </button>
        )}
      </div>

      {/* Multi-Player Scorecard Table */}
      <div className="min-w-0 flex-1 overflow-x-auto rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] p-2 sm:p-3">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-[var(--zark-border-strong)]">
              <th className="sticky left-0 z-10 bg-[var(--zark-panel-solid)] pb-2 pr-3 text-left font-display text-xs font-bold uppercase tracking-wider text-[var(--zark-text-muted)] sm:text-sm">
                {t.yahtzee.upperSection}
              </th>
              {yahtzee.playerOrder.map((pid) => {
                const player = playerMap.get(pid);
                const accent = getSeatAccent(player?.accentId ?? 'amber');
                const active = !yahtzee.finished && yahtzee.currentPlayerId === pid;
                return (
                  <th
                    key={pid}
                    className={`min-w-[84px] px-1.5 pb-2 text-center font-display text-xs font-bold sm:text-sm ${
                      active ? 'text-[var(--zark-accent)]' : 'text-[var(--zark-text)]'
                    }`}
                  >
                    <div className="inline-flex flex-col items-center gap-1">
                      {player && (
                        <span
                          className="flex h-7 w-7 items-center justify-center rounded-xl border border-white/70 shadow"
                          style={{ backgroundColor: accent.hex }}
                        >
                          <PlayerAvatarIcon avatarId={player.avatarId} className="h-5 w-5" />
                        </span>
                      )}
                      <span className="max-w-[96px] truncate">{getPlayerLabel(pid)}</span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {renderCategoryRows(YAHTZEE_UPPER_CATEGORIES)}

            {/* Upper Subtotal & Bonus */}
            <tr className="border-b border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 font-extrabold">
              <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1.5 pr-3 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                {t.yahtzee.upperSubtotal}
              </th>
              {yahtzee.playerOrder.map((pid) => (
                <td key={pid} className="px-1.5 py-1.5 text-center font-mono text-xs tabular-nums sm:text-sm">
                  {yahtzee.totals[pid]?.upperSubtotal ?? 0}/{YAHTZEE_UPPER_BONUS_THRESHOLD}
                </td>
              ))}
            </tr>
            <tr className="border-b-2 border-[var(--zark-border-strong)] bg-[var(--zark-accent-soft)]/50 font-extrabold">
              <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1.5 pr-3 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                {t.yahtzee.upperBonus}
              </th>
              {yahtzee.playerOrder.map((pid) => (
                <td key={pid} className="px-1.5 py-1.5 text-center font-mono text-xs tabular-nums text-[var(--zark-accent)] sm:text-sm">
                  +{yahtzee.totals[pid]?.upperBonus ?? 0}
                </td>
              ))}
            </tr>

            {renderCategoryRows(YAHTZEE_LOWER_CATEGORIES)}

            {/* Lower Total & Grand Total */}
            <tr className="border-t-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/70 font-extrabold">
              <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1.5 pr-3 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                {t.yahtzee.lowerTotal}
              </th>
              {yahtzee.playerOrder.map((pid) => (
                <td key={pid} className="px-1.5 py-1.5 text-center font-mono text-xs tabular-nums sm:text-sm">
                  {yahtzee.totals[pid]?.lowerTotal ?? 0}
                </td>
              ))}
            </tr>
            <tr className="bg-[var(--zark-secondary-soft)]/80 font-extrabold">
              <th className="sticky left-0 z-10 bg-[var(--zark-secondary-soft)] py-2 pr-3 text-left font-display text-sm text-[var(--zark-text)] sm:text-base">
                {t.yahtzee.grandTotal}
              </th>
              {yahtzee.playerOrder.map((pid) => (
                <td
                  key={pid}
                  className="px-1.5 py-2 text-center font-mono text-base font-black tabular-nums text-[var(--zark-text)] sm:text-lg"
                >
                  {yahtzee.totals[pid]?.grandTotal ?? 0}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
