import { Flag, Layers, Sparkles, Trophy } from 'lucide-react';
import {
  getSeatAccent,
  type RoomPlayer,
  type SkyjoState,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';
import { SkyjoCard } from './SkyjoCard';

interface SkyjoBoardSurfaceProps {
  skyjo: SkyjoState;
  players: RoomPlayer[];
  passiveTv?: boolean;
  compact?: boolean;
  splitMode?: boolean;
  wideSplit?: boolean;
  viewerPlayerId?: string | null;
  onNextRound?: () => void;
}

export function SkyjoBoardSurface({
  skyjo,
  players,
  passiveTv = false,
  compact = false,
  splitMode = false,
  wideSplit = false,
  viewerPlayerId = null,
  onNextRound,
}: SkyjoBoardSurfaceProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);

  const isRoundOver = skyjo.phase === 'round-over' || skyjo.phase === 'match-over';
  const sortedStandings = [...skyjo.playerOrder].sort(
    (a, b) => (skyjo.totalScores[a] ?? 0) - (skyjo.totalScores[b] ?? 0),
  );

  const viewerInGame = Boolean(viewerPlayerId && skyjo.playerOrder.includes(viewerPlayerId));
  const opponentsOnly = Boolean(splitMode && viewerInGame && skyjo.playerOrder.length > 1);
  const soloInSplit = Boolean(splitMode && viewerInGame && skyjo.playerOrder.length === 1);
  const displayedPlayerIds = opponentsOnly
    ? skyjo.playerOrder.filter((pid) => pid !== viewerPlayerId)
    : soloInSplit
      ? []
      : skyjo.playerOrder;
  const showCenterStage = !opponentsOnly;
  const showRoundOverBanner = !splitMode || !viewerInGame;

  const gridColsClass = wideSplit
    ? displayedPlayerIds.length <= 2
      ? 'grid-cols-1'
      : 'grid-cols-2'
    : splitMode
      ? displayedPlayerIds.length === 1
        ? 'grid-cols-1'
        : displayedPlayerIds.length === 2
          ? 'grid-cols-2'
          : 'grid-cols-2 sm:grid-cols-3'
      : compact
        ? displayedPlayerIds.length >= 5
          ? 'grid-cols-2 min-[560px]:grid-cols-3'
          : 'grid-cols-1 min-[440px]:grid-cols-2'
        : skyjo.playerOrder.length >= 7
          ? 'grid-cols-2 lg:grid-cols-4'
          : skyjo.playerOrder.length >= 5
            ? 'grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2';
  const cardSize: 'xxs' | 'xs' | 'sm' | 'md' | 'lg' = wideSplit
    ? displayedPlayerIds.length <= 2
      ? 'sm'
      : 'xs'
    : splitMode
      ? 'xxs'
      : compact
        ? 'xs'
        : skyjo.playerOrder.length <= 2
          ? 'lg'
          : skyjo.playerOrder.length <= 4
            ? 'md'
            : 'sm';
  const gridWrapperClass = wideSplit
    ? displayedPlayerIds.length <= 2
      ? 'mx-auto grid w-full max-w-[260px] grid-cols-4 gap-1.5'
      : 'mx-auto grid w-full max-w-[176px] grid-cols-4 justify-items-center gap-1'
    : splitMode
      ? 'mx-auto grid w-full max-w-[128px] sm:max-w-[176px] grid-cols-4 justify-items-center gap-1'
      : compact
        ? 'mx-auto grid w-full max-w-[184px] grid-cols-4 justify-items-center gap-1'
        : skyjo.playerOrder.length <= 2
          ? 'mx-auto grid w-full max-w-[390px] grid-cols-4 gap-2.5'
          : skyjo.playerOrder.length <= 4
            ? 'mx-auto grid w-full max-w-[290px] grid-cols-4 gap-2'
            : 'mx-auto grid w-full max-w-[240px] grid-cols-4 gap-1.5';

  const statusText = (() => {
    if (skyjo.phase === 'setup') return t.skyjo.phaseSetup;
    if (skyjo.phase === 'final-turns') return t.skyjo.phaseFinalTurns;
    if (skyjo.phase === 'round-over') return t.skyjo.phaseRoundOver;
    if (skyjo.phase === 'match-over') return t.skyjo.phaseMatchOver;
    if (skyjo.turnPlayerId) return `${t.ux.playerTurn}: ${getPlayerLabel(skyjo.turnPlayerId)}`;
    return '';
  })();

  return (
    <div
      data-skyjo-board="true"
      data-skyjo-split-opponents={opponentsOnly ? 'true' : 'false'}
      className={`flex h-full min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden rounded-3xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 shadow-xl ${
        splitMode && !wideSplit
          ? 'gap-1.5 p-1.5 text-sm'
          : compact
            ? 'gap-2 p-2 text-sm'
            : 'gap-3 p-3 sm:p-4'
      }`}
    >
      {/* Top Center Stage: Draw Pile, Discard Pile, Live Held Card & Phase Pill */}
      {showCenterStage && (
      <div
        className={`flex flex-wrap items-center justify-between rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] ${
          compact ? 'gap-2 px-2.5 py-1.5' : 'gap-3 px-3.5 py-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center gap-3">
          {/* Draw Pile */}
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3 py-1.5">
            <SkyjoCard value={null} faceUp={false} size="xs" />
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--zark-text-muted)]">
                {t.skyjo.drawPile}
              </span>
              <span
                data-skyjo-draw-count="true"
                className="inline-flex items-center gap-1 font-mono text-base font-black text-[var(--zark-accent)] tabular-nums"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                {skyjo.drawCount}
              </span>
            </div>
          </div>

          {/* Discard Pile */}
          <div
            data-skyjo-discard-top="true"
            className="flex items-center gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3 py-1.5"
          >
            {skyjo.discardTop ? (
              <SkyjoCard value={skyjo.discardTop.value} faceUp={true} size="xs" />
            ) : (
              <SkyjoCard value={null} faceUp={false} cleared={true} size="xs" />
            )}
            <div className="flex flex-col leading-tight">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--zark-text-muted)]">
                {t.skyjo.discardPile}
              </span>
              <span className="font-mono text-sm font-black text-[var(--zark-text)] tabular-nums">
                {skyjo.discardTop ? skyjo.discardTop.value : '—'}
              </span>
            </div>
          </div>

          {/* Live Held Card (Zero-Trust: face-down back when source==='draw') */}
          {skyjo.heldCard && skyjo.heldByPlayerId && (
            <div className="flex items-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3 py-1.5">
              <SkyjoCard
                value={skyjo.heldCard.value}
                faceUp={skyjo.heldCard.value !== null}
                size="xs"
              />
              <span className="text-xs font-extrabold text-[var(--zark-text)]">
                {getPlayerLabel(skyjo.heldByPlayerId)} · {t.skyjo.holdingBadge}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3 py-1.5 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm">
            {statusText}
          </span>
          <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2.5 py-1.5 font-mono text-xs font-black text-[var(--zark-text-muted)] tabular-nums">
            #{skyjo.roundNumber} · &lt;{skyjo.targetScore}
          </span>
        </div>
      </div>
      )}

      {/* Round-Over / Match-Over Summary Banner */}
      {showRoundOverBanner && isRoundOver && (
        <div className="flex flex-col gap-2.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] p-3.5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-6 w-6 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <div>
                <p className="font-display text-lg font-bold text-[var(--zark-text)]">
                  {skyjo.phase === 'match-over' ? t.skyjo.matchWinnerBanner : t.skyjo.phaseRoundOver}
                </p>
                {skyjo.phase === 'match-over' && skyjo.winnerPlayerIds.length > 0 && (
                  <p className="text-sm font-extrabold text-[var(--zark-text)]">
                    {skyjo.winnerPlayerIds.map(getPlayerLabel).join(' & ')}
                  </p>
                )}
              </div>
            </div>

            {!passiveTv && onNextRound ? (
              <button
                type="button"
                data-skyjo-board-next-round="true"
                onClick={() => {
                  play('shuffle');
                  onNextRound();
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 text-sm font-extrabold"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  {skyjo.phase === 'match-over' ? t.skyjo.newMatch : t.skyjo.nextRound}
                </span>
              </button>
            ) : (
              <span className="text-xs font-extrabold text-[var(--zark-text-muted)]">
                {t.ux.tvNewRoundFromPhoneHint}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {sortedStandings.map((pid) => {
              const roundDelta = skyjo.lastRoundSummary?.roundScores[pid];
              const isDoubled = skyjo.lastRoundSummary?.doubledPlayerId === pid;
              const total = skyjo.totalScores[pid] ?? 0;
              return (
                <div
                  key={pid}
                  className="inline-flex items-center gap-2 rounded-xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3 py-1.5 text-xs font-extrabold text-[var(--zark-text)]"
                >
                  <span>{getPlayerLabel(pid)}</span>
                  {roundDelta !== undefined && (
                    <span className="font-mono text-[var(--zark-text-muted)] tabular-nums">
                      ({roundDelta >= 0 ? `+${roundDelta}` : roundDelta}
                      {isDoubled ? ` ${t.skyjo.doubledBadge}` : ''})
                    </span>
                  )}
                  <span className="font-mono text-sm font-black text-[var(--zark-accent)] tabular-nums">
                    {total} {t.ux.scoreShortLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Players' 4×3 Skyjo Grids (Read-Only on Center/TV; Opponents-only in Split) */}
      {displayedPlayerIds.length > 0 && (
        <div
          className={`grid min-h-0 flex-1 content-start ${
            splitMode && !wideSplit ? 'gap-1.5' : 'gap-3'
          } ${gridColsClass}`}
        >
          {displayedPlayerIds.map((pid) => {
            const player = playerMap.get(pid);
            const accent = getSeatAccent(player?.accentId ?? 'sky');
            const isActive =
              (skyjo.phase === 'playing' || skyjo.phase === 'final-turns') &&
              skyjo.turnPlayerId === pid;
            const isEnder = skyjo.roundEnderPlayerId === pid;
            const total = skyjo.totalScores[pid] ?? 0;
            const clearedCols = skyjo.clearedColumns[pid] ?? 0;
            const grid = skyjo.grids[pid] ?? [];
            const faceUpCount = grid.filter((s) => s !== null && s.faceUp).length;
            const isHolding = Boolean(
              opponentsOnly && skyjo.heldCard && skyjo.heldByPlayerId === pid,
            );

            return (
              <div
                key={pid}
                data-skyjo-player-panel={pid}
                className={`flex flex-col rounded-2xl border-2 bg-[var(--zark-panel-alt)]/70 shadow-md ${
                  splitMode && !wideSplit && displayedPlayerIds.length === 1
                    ? 'mx-auto w-full max-w-[216px] sm:max-w-[260px]'
                    : ''
                } ${compact ? 'gap-1 p-1.5' : 'gap-2 p-2.5'} ${
                  isActive
                    ? 'border-[var(--zark-accent)] ring-2 ring-[var(--zark-accent)]/40'
                    : 'border-[var(--zark-border)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1 px-0.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    {player && (
                      <span
                        className={`flex shrink-0 items-center justify-center rounded-lg border border-white/70 ${
                          compact ? 'h-5 w-5' : 'h-7 w-7'
                        }`}
                        style={{ backgroundColor: accent.hex }}
                      >
                        <PlayerAvatarIcon
                          avatarId={player.avatarId}
                          className={compact ? 'h-3 w-3' : 'h-4 w-4'}
                        />
                      </span>
                    )}
                    <span className="truncate font-display text-xs font-bold text-[var(--zark-text)] sm:text-sm">
                      {getPlayerLabel(pid)}
                    </span>
                    {skyjo.phase === 'setup' && (
                      <span className="rounded-lg bg-black/15 px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--zark-text)] tabular-nums">
                        {faceUpCount}/2
                      </span>
                    )}
                    {isHolding && skyjo.heldCard && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--zark-text)]">
                        {skyjo.heldCard.value !== null ? skyjo.heldCard.value : '?'} ·{' '}
                        {t.skyjo.holdingBadge}
                      </span>
                    )}
                    {isEnder && (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--zark-accent-soft)] px-1.5 py-0.5 text-[10px] font-extrabold text-[var(--zark-text)]">
                        <Flag className="h-3 w-3 text-[var(--zark-accent)]" aria-hidden="true" />
                        {t.skyjo.roundEnderBadge}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {clearedCols > 0 && (
                      <span className="rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-1.5 py-0.5 font-mono text-[10px] font-black text-[var(--zark-secondary)] tabular-nums">
                        ×{clearedCols}
                      </span>
                    )}
                    <span className="rounded-lg bg-black/20 px-1.5 py-0.5 font-mono text-xs font-black text-[var(--zark-text)] tabular-nums sm:text-sm">
                      {total} {t.ux.scoreShortLabel}
                    </span>
                  </div>
                </div>

                <div className={gridWrapperClass}>
                  {grid.map((slot, idx) => (
                    <SkyjoCard
                      key={slot ? slot.id : `empty_${pid}_${idx}`}
                      value={slot ? slot.value : null}
                      faceUp={Boolean(slot?.faceUp)}
                      cleared={slot === null}
                      size={cardSize}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
