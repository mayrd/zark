import { useEffect, useRef, useState } from 'react';
import { Dices, Lock, Sparkles, Trophy } from 'lucide-react';
import {
  YAHTZEE_LOWER_CATEGORIES,
  YAHTZEE_UPPER_CATEGORIES,
  YAHTZEE_UPPER_BONUS_THRESHOLD,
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
  hideControls?: boolean;
  splitMode?: boolean;
  wideSplit?: boolean;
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
  hideControls = false,
  splitMode = false,
  wideSplit = false,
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

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.yahtzee.soloSheet : (playerMap.get(pid)?.name ?? pid);
  const activePlayerLabel = yahtzee.currentPlayerId ? getPlayerLabel(yahtzee.currentPlayerId) : '';
  const winnerLabels = yahtzee.winnerPlayerIds.map(getPlayerLabel).join(' & ');
  const totalCategories = YAHTZEE_UPPER_CATEGORIES.length + YAHTZEE_LOWER_CATEGORIES.length;
  const showCompactStandings = splitMode && !wideSplit;
  const splitTvColumns = !compact && yahtzee.playerOrder.length <= 4;

  const handleBoardCellClick = (cat: YahtzeeCategory, pid: string, filled: boolean) => {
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
    play('tap');
    onScoreCategory(cat, pid);
  };

  const renderCategoryRows = (categories: readonly YahtzeeCategory[]) =>
    categories.map((cat) => (
      <tr key={cat} className="border-b border-[var(--zark-border)]/60">
        <th
          scope="row"
          className={`sticky left-0 z-10 whitespace-nowrap bg-[var(--zark-panel-solid)] pr-2.5 text-left text-xs font-bold text-[var(--zark-text)] sm:text-sm ${
            splitTvColumns ? 'py-0.5' : 'py-1.5'
          }`}
        >
          {t.yahtzee.categories[cat]}
        </th>
        {yahtzee.playerOrder.map((pid) => {
          const sheet = yahtzee.sheets[pid] ?? {};
          const filled = typeof sheet[cat] === 'number';
          const isArmed = armedCell === `${pid}:${cat}`;

          return (
            <td
              key={pid}
              className={`px-1 text-center font-mono text-xs sm:text-sm ${
                splitTvColumns ? 'py-0.5' : 'py-1'
              }`}
            >
              {passiveTv ? (
                filled ? (
                  <span className="inline-flex min-w-[44px] justify-center rounded-lg bg-[var(--zark-panel-alt)] px-2 py-0.5 font-extrabold text-[var(--zark-text)]">
                    {sheet[cat]}
                  </span>
                ) : (
                  <span className="text-[var(--zark-text-muted)]/50">—</span>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => handleBoardCellClick(cat, pid, filled)}
                  title={filled ? t.yahtzee.overwriteConfirm : t.yahtzee.scoreAction}
                  className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-2 font-extrabold ${
                    isArmed
                      ? 'btn-tactile-rose'
                      : filled
                        ? 'border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
                        : 'border border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/60 text-[var(--zark-text-muted)]'
                  }`}
                >
                  {isArmed ? '?' : filled ? sheet[cat] : '—'}
                </button>
              )}
            </td>
          );
        })}
      </tr>
    ));

  const renderPlayerHeadCells = (heading: string) => (
    <tr className="border-b-2 border-[var(--zark-border-strong)]">
      <th className="sticky left-0 z-10 bg-[var(--zark-panel-solid)] pb-1.5 pr-2.5 text-left font-display text-xs font-bold uppercase tracking-wider text-[var(--zark-text-muted)] sm:text-sm">
        {heading}
      </th>
      {yahtzee.playerOrder.map((pid) => {
        const player = playerMap.get(pid);
        const accent = getSeatAccent(player?.accentId ?? 'amber');
        const active = !yahtzee.finished && yahtzee.currentPlayerId === pid;
        return (
          <th
            key={pid}
            className={`min-w-[76px] px-1 pb-1.5 text-center font-display text-xs font-bold sm:text-sm ${
              active ? 'text-[var(--zark-accent)]' : 'text-[var(--zark-text)]'
            }`}
          >
            <div className="inline-flex flex-col items-center gap-0.5">
              {player && (
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-white/70 shadow sm:h-7 sm:w-7 sm:rounded-xl"
                  style={{ backgroundColor: accent.hex }}
                >
                  <PlayerAvatarIcon avatarId={player.avatarId} className="h-4 w-4 sm:h-5 sm:w-5" />
                </span>
              )}
              <span className="max-w-[92px] truncate">{getPlayerLabel(pid)}</span>
            </div>
          </th>
        );
      })}
    </tr>
  );

  return (
    <div
      data-yahtzee-board="true"
      className={`flex h-full min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 shadow-xl sm:rounded-3xl ${
        compact ? 'gap-1.5 p-1.5 text-sm' : 'gap-2.5 p-2.5 sm:p-3.5'
      }`}
    >
      {/* Winner Banner */}
      {!hideControls && yahtzee.finished && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-2.5 shadow-lg">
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
      {!hideControls && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2 sm:px-4 sm:py-2.5">
          <div className="min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
              {t.assisted.turn}
            </p>
            <p className="font-display truncate text-lg font-bold text-[var(--zark-text)] sm:text-xl">
              {activePlayerLabel}
            </p>
            <p className="font-mono text-xs font-extrabold text-[var(--zark-accent)] sm:text-sm">
              {yahtzee.rollsUsed}/{yahtzee.maxRolls}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
            {dice.dice.map((die) => {
              const locked = die.locked;
              const dieClass = `relative flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] bg-[#fffdf7] shadow-lg transition sm:h-14 sm:w-14 ${
                locked
                  ? 'border-[var(--zark-accent)] ring-4 ring-[var(--zark-accent)]/40'
                  : 'border-[#c7b69d]'
              }`;
              const dieContent = (
                <>
                  <YahtzeeDieFace value={die.value} className="h-9 w-9 sm:h-10 sm:w-10" />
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
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[128px] items-center justify-center gap-2 rounded-2xl px-5 py-2 text-base font-extrabold"
            >
              <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.yahtzee.rollDice}</span>
            </button>
          )}
        </div>
      )}

      {/* Portrait Split: Compact Live Standings Overview Cards */}
      {showCompactStandings ? (
        <div
          data-yahtzee-standings="true"
          className="grid min-h-0 flex-1 grid-cols-2 content-start gap-1.5 overflow-y-auto sm:grid-cols-3"
        >
          {yahtzee.playerOrder.map((pid) => {
            const player = playerMap.get(pid);
            const accent = getSeatAccent(player?.accentId ?? 'amber');
            const active = !yahtzee.finished && yahtzee.currentPlayerId === pid;
            const totals = yahtzee.totals[pid];
            const sheet = yahtzee.sheets[pid] ?? {};
            const filledCount = [...YAHTZEE_UPPER_CATEGORIES, ...YAHTZEE_LOWER_CATEGORIES].filter(
              (cat) => typeof sheet[cat] === 'number',
            ).length;

            return (
              <div
                key={pid}
                className={`flex min-w-0 flex-col gap-1 rounded-2xl border-2 px-2.5 py-2 shadow-sm ${
                  active
                    ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] ring-1 ring-[var(--zark-accent)]/40'
                    : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/80'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {player && (
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/70"
                        style={{ backgroundColor: accent.hex }}
                      >
                        <PlayerAvatarIcon avatarId={player.avatarId} className="h-4 w-4" />
                      </span>
                    )}
                    <span className="truncate font-display text-xs font-bold text-[var(--zark-text)] sm:text-sm">
                      {getPlayerLabel(pid)}
                    </span>
                  </div>
                  <span className="shrink-0 rounded-lg bg-[var(--zark-panel-solid)] px-2 py-0.5 font-mono text-sm font-black tabular-nums text-[var(--zark-accent)]">
                    {totals?.grandTotal ?? 0}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1 font-mono text-[10px] font-bold text-[var(--zark-text-muted)] tabular-nums sm:text-[11px]">
                  <span>
                    {totals?.upperSubtotal ?? 0}/{YAHTZEE_UPPER_BONUS_THRESHOLD} (+
                    {totals?.upperBonus ?? 0})
                  </span>
                  <span>
                    {filledCount}/{totalCategories}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : splitTvColumns ? (
        /* TV / Desktop <= 4 Players: Upper & Lower Side-by-Side (fits 1080p with zero scroll!) */
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 overflow-y-auto xl:grid-cols-2">
          <div className="min-w-0 overflow-x-auto rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] p-2">
            <table className="w-full border-collapse">
              <thead>{renderPlayerHeadCells(t.yahtzee.upperSection)}</thead>
              <tbody>
                {renderCategoryRows(YAHTZEE_UPPER_CATEGORIES)}
                <tr className="border-b border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 font-extrabold">
                  <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1 pr-2.5 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                    {t.yahtzee.upperSubtotal}
                  </th>
                  {yahtzee.playerOrder.map((pid) => (
                    <td key={pid} className="px-1 py-1 text-center font-mono text-xs tabular-nums sm:text-sm">
                      {yahtzee.totals[pid]?.upperSubtotal ?? 0}/{YAHTZEE_UPPER_BONUS_THRESHOLD}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[var(--zark-accent-soft)]/50 font-extrabold">
                  <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1 pr-2.5 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                    {t.yahtzee.upperBonus}
                  </th>
                  {yahtzee.playerOrder.map((pid) => (
                    <td key={pid} className="px-1 py-1 text-center font-mono text-xs tabular-nums text-[var(--zark-accent)] sm:text-sm">
                      +{yahtzee.totals[pid]?.upperBonus ?? 0}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          <div className="min-w-0 overflow-x-auto rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] p-2">
            <table className="w-full border-collapse">
              <thead>{renderPlayerHeadCells(t.yahtzee.lowerSection)}</thead>
              <tbody>
                {renderCategoryRows(YAHTZEE_LOWER_CATEGORIES)}
                <tr className="border-t-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/70 font-extrabold">
                  <th className="sticky left-0 z-10 bg-[var(--zark-panel-alt)] py-1 pr-2.5 text-left text-xs text-[var(--zark-text)] sm:text-sm">
                    {t.yahtzee.lowerTotal}
                  </th>
                  {yahtzee.playerOrder.map((pid) => (
                    <td key={pid} className="px-1 py-1 text-center font-mono text-xs tabular-nums sm:text-sm">
                      {yahtzee.totals[pid]?.lowerTotal ?? 0}
                    </td>
                  ))}
                </tr>
                <tr className="bg-[var(--zark-secondary-soft)]/80 font-extrabold">
                  <th className="sticky left-0 z-10 bg-[var(--zark-secondary-soft)] py-1.5 pr-2.5 text-left font-display text-sm text-[var(--zark-text)] sm:text-base">
                    {t.yahtzee.grandTotal}
                  </th>
                  {yahtzee.playerOrder.map((pid) => (
                    <td
                      key={pid}
                      className="px-1 py-1.5 text-center font-mono text-base font-black tabular-nums text-[var(--zark-text)] sm:text-lg"
                    >
                      {yahtzee.totals[pid]?.grandTotal ?? 0}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Multi-Player Scorecard Table (Wide Split or 5+ players) */
        <div className="min-w-0 flex-1 overflow-x-auto rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] p-2 sm:p-2.5">
          <table className="w-full border-collapse">
            <thead>{renderPlayerHeadCells(t.yahtzee.upperSection)}</thead>
            <tbody>
              {renderCategoryRows(YAHTZEE_UPPER_CATEGORIES)}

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
      )}
    </div>
  );
}
