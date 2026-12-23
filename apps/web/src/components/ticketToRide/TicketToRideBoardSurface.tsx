import { useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Layers,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  TrainFront,
  Trophy,
  Undo2,
} from 'lucide-react';
import {
  TRAIN_PLAYER_COLORS,
  TRAIN_ROUTE_LENGTHS,
  TRAIN_ROUTE_POINTS,
  type RoomPlayer,
  type TicketToRideState,
  type TrainPlayerColor,
  type TrainRouteLength,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';
import { PerimeterScoreTrack } from './PerimeterScoreTrack';
import { TrainCard, TrainCardBack } from './TrainCard';
import { TRAIN_PLAYER_COLOR_THEMES } from './trainColors';

interface TicketToRideBoardSurfaceProps {
  ticketToRide: TicketToRideState;
  players: RoomPlayer[];
  passiveTv?: boolean;
  compact?: boolean;
  onDrawPile?: () => void;
  onTakeMarket?: (slotIndex: number) => void;
  onTakeDiscard?: () => void;
  onShuffleDiscard?: () => void;
  onRefreshMarket?: () => void;
  onSetPlayerColor?: (color: TrainPlayerColor, playerId?: string) => void;
  onScoreRoute?: (routeLength: TrainRouteLength, playerId?: string) => void;
  onAdjustScore?: (delta: number, playerId?: string) => void;
  onUndoScore?: (playerId?: string) => void;
  onEndTurn?: () => void;
}

const MANUAL_DELTAS = [-10, -5, -1, 1, 5, 10] as const;

export function TicketToRideBoardSurface({
  ticketToRide,
  players,
  passiveTv = false,
  compact = false,
  onDrawPile,
  onTakeMarket,
  onTakeDiscard,
  onShuffleDiscard,
  onRefreshMarket,
  onSetPlayerColor,
  onScoreRoute,
  onAdjustScore,
  onUndoScore,
  onEndTurn,
}: TicketToRideBoardSurfaceProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [scorerOpen, setScorerOpen] = useState(false);
  const [scoreTargetPid, setScoreTargetPid] = useState<string | null>(null);

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);

  const effectiveTargetPid =
    scoreTargetPid && ticketToRide.playerOrder.includes(scoreTargetPid)
      ? scoreTargetPid
      : (ticketToRide.turnPlayerId ?? ticketToRide.playerOrder[0] ?? null);

  const openJokerCount = ticketToRide.market.filter((c) => c?.color === 'joker').length;
  const turnDone =
    ticketToRide.drawnThisTurn >= 2 || ticketToRide.tookFaceUpJokerThisTurn;
  const cardSize: 'xs' | 'sm' | 'md' | 'lg' = compact ? 'xs' : 'md';
  const drawEmptyWithDiscard =
    ticketToRide.drawCount === 0 && ticketToRide.discardCount > 0;

  const cycleColor = (pid: string) => {
    if (!onSetPlayerColor) return;
    const current = ticketToRide.playerColors[pid] ?? 'blue';
    const idx = TRAIN_PLAYER_COLORS.indexOf(current);
    const next = TRAIN_PLAYER_COLORS[(idx + 1) % TRAIN_PLAYER_COLORS.length]!;
    play('tap');
    onSetPlayerColor(next, pid);
  };

  return (
    <div
      data-ttr-board="true"
      className="flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden"
    >
      <PerimeterScoreTrack
        playerOrder={ticketToRide.playerOrder}
        players={players}
        playerColors={ticketToRide.playerColors}
        scores={ticketToRide.scores}
        compact={compact}
      >
        <div
          className={`flex h-full min-h-0 flex-1 flex-col justify-between overflow-y-auto overflow-x-hidden ${
            compact ? 'gap-1.5 text-xs' : 'gap-2.5 sm:gap-3'
          }`}
        >
          {/* 1. Around-the-Table Player Status Badges (color, hand count, score, turn draw counter) */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {ticketToRide.playerOrder.map((pid) => {
              const player = playerMap.get(pid);
              const pColor = ticketToRide.playerColors[pid] ?? 'blue';
              const cTheme = TRAIN_PLAYER_COLOR_THEMES[pColor];
              const isTurn = ticketToRide.turnPlayerId === pid;
              const handCount = ticketToRide.handCounts[pid] ?? 0;
              const score = ticketToRide.scores[pid] ?? 0;
              const laps = Math.floor(Math.max(0, score) / 100);

              return (
                <div
                  key={pid}
                  data-ttr-player-badge={pid}
                  className={`flex items-center gap-2 rounded-2xl border-2 px-2.5 py-1.5 shadow-md transition-all ${
                    isTurn
                      ? 'bg-[var(--zark-panel-solid)] ring-2 ring-amber-300'
                      : 'bg-[var(--zark-panel-solid)]/88'
                  }`}
                  style={{
                    borderColor: cTheme.hex,
                    boxShadow: isTurn ? `0 0 18px ${cTheme.glow}` : undefined,
                  }}
                >
                  {passiveTv || !onSetPlayerColor ? (
                    <span
                      aria-label={t.ticketToRide.playerColors[pColor]}
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border-2 shadow-sm"
                      style={{
                        backgroundColor: cTheme.hex,
                        borderColor: cTheme.ring,
                        color: cTheme.text,
                      }}
                    >
                      <TrainFront className="h-4 w-4" aria-hidden="true" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cycleColor(pid)}
                      title={`${getPlayerLabel(pid)} — ${t.ticketToRide.playerColors[pColor]}`}
                      aria-label={`${getPlayerLabel(pid)}: ${t.ticketToRide.playerColors[pColor]}`}
                      className="btn-tactile flex h-12 w-12 min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border-2 shadow-sm"
                      style={{
                        backgroundColor: cTheme.hex,
                        borderColor: cTheme.ring,
                        color: cTheme.text,
                      }}
                    >
                      <TrainFront className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}

                  <div className="flex min-w-0 flex-col leading-tight">
                    <div className="flex items-center gap-1">
                      {player && (
                        <PlayerAvatarIcon
                          avatarId={player.avatarId}
                          className="h-4 w-4 shrink-0"
                        />
                      )}
                      <span className="max-w-[110px] truncate font-display text-sm font-bold text-[var(--zark-text)]">
                        {getPlayerLabel(pid)}
                      </span>
                      {isTurn && (
                        <Sparkles
                          className="h-3.5 w-3.5 shrink-0 text-amber-400"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-black tabular-nums">
                      <span
                        data-ttr-hand-count={pid}
                        className="inline-flex items-center gap-0.5 rounded-md border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 text-[var(--zark-text)]"
                        title={t.ux.handCardsAria}
                      >
                        <Layers className="h-3 w-3 text-[var(--zark-accent)]" aria-hidden="true" />
                        {handCount}
                      </span>
                      <span
                        data-ttr-score={pid}
                        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5"
                        style={{
                          backgroundColor: cTheme.hex,
                          color: cTheme.text,
                        }}
                      >
                        <Trophy className="h-3 w-3" aria-hidden="true" />
                        {score}
                        {laps > 0 && (
                          <span className="ml-0.5 rounded bg-amber-300 px-1 text-[9px] text-[#1f1408]">
                            {t.ticketToRide.lapBadge}
                          </span>
                        )}
                      </span>
                      {isTurn && (
                        <span
                          data-ttr-drawn-progress="true"
                          className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                            turnDone
                              ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-400'
                              : 'bg-amber-400/20 text-amber-100'
                          }`}
                        >
                          {ticketToRide.drawnThisTurn}/2
                          {ticketToRide.tookFaceUpJokerThisTurn ? ' ★' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2. Non-blocking Hint Banners (3+ Jokers / Empty Draw Pile) */}
          {(openJokerCount >= 3 || drawEmptyWithDiscard) && (
            <div className="flex flex-wrap items-center justify-center gap-2">
              {openJokerCount >= 3 && (
                <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-amber-300/80 bg-amber-500/20 px-3 py-1.5 text-xs font-extrabold text-amber-100 shadow">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                  <span>{t.ticketToRide.threeJokersHint}</span>
                </div>
              )}
              {drawEmptyWithDiscard && (
                <div className="inline-flex items-center gap-2 rounded-2xl border-2 border-emerald-300/80 bg-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-emerald-100 shadow">
                  <Shuffle className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
                  <span>{t.ticketToRide.drawEmptyHint}</span>
                </div>
              )}
            </div>
          )}

          {/* 3. Main Center Table Surface: Draw Pile | 5-Card Market | Discard Pile */}
          <div className={`flex flex-1 flex-wrap items-center justify-center ${compact ? 'gap-2' : 'gap-3 sm:gap-4'}`}>
            {/* A. Draw Pile ("Stapel") */}
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-200/90">
                {t.ticketToRide.drawPile}
              </span>
              {passiveTv || !onDrawPile ? (
                <div data-ttr-board-draw="true" className="relative p-1">
                  {ticketToRide.drawCount > 0 ? (
                    <TrainCardBack size={cardSize} stackBadge={ticketToRide.drawCount} />
                  ) : (
                    <div className="flex h-[106px] w-[76px] items-center justify-center rounded-2xl border-2 border-dashed border-amber-200/40 bg-black/20 font-mono text-sm font-black text-amber-200/70">
                      0
                    </div>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  data-ttr-board-draw="true"
                  disabled={ticketToRide.drawCount === 0}
                  onClick={() => {
                    play('card');
                    onDrawPile();
                  }}
                  aria-label={`${t.ticketToRide.drawCard} (${ticketToRide.drawCount})`}
                  className="btn-tactile rounded-2xl p-1 transition hover:scale-105 disabled:opacity-45"
                >
                  {ticketToRide.drawCount > 0 ? (
                    <TrainCardBack size={cardSize} stackBadge={ticketToRide.drawCount} />
                  ) : (
                    <div className="flex h-[86px] w-[62px] items-center justify-center rounded-2xl border-2 border-dashed border-amber-200/40 bg-black/20 font-mono text-sm font-black text-amber-200/70 sm:h-[106px] sm:w-[76px]">
                      0
                    </div>
                  )}
                </button>
              )}
            </div>

            {/* B. 5-Card Open Market ("5er-Auslage") */}
            <div className="flex flex-col items-center gap-1">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-200/90">
                {t.ticketToRide.market}
              </span>
              <div
                data-ttr-board-market="true"
                className={`flex flex-wrap items-center justify-center rounded-2xl border-2 border-dashed border-amber-200/35 bg-black/20 sm:rounded-3xl ${
                  compact ? 'gap-1 p-1.5' : 'gap-2 p-2 sm:p-2.5'
                }`}
              >
                {ticketToRide.market.map((card, slotIdx) => {
                  if (!card) {
                    return (
                      <div
                        key={`empty_${slotIdx}`}
                        data-ttr-market-slot={slotIdx}
                        className={`flex items-center justify-center rounded-2xl border-2 border-dashed border-white/25 bg-black/20 font-mono text-xs font-bold text-white/40 ${
                          compact ? 'h-[72px] w-[52px]' : 'h-[106px] w-[76px]'
                        }`}
                      >
                        —
                      </div>
                    );
                  }

                  if (passiveTv || !onTakeMarket) {
                    return (
                      <div key={card.id} data-ttr-market-slot={slotIdx}>
                        <TrainCard color={card.color} size={cardSize} />
                      </div>
                    );
                  }

                  return (
                    <button
                      key={card.id}
                      type="button"
                      data-ttr-market-slot={slotIdx}
                      onClick={() => {
                        play('card');
                        onTakeMarket(slotIdx);
                      }}
                      aria-label={`${t.ticketToRide.takeCard}: ${t.ticketToRide.cardColors[card.color]}`}
                      className="btn-tactile rounded-2xl transition hover:-translate-y-1 hover:scale-105"
                    >
                      <TrainCard color={card.color} size={cardSize} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* C. Open Discard Pile ("Ablage") */}
            <div className="flex flex-col items-center gap-1.5">
              <span className="font-display text-xs font-extrabold uppercase tracking-wider text-amber-200/90">
                {t.ticketToRide.discardPile}
              </span>
              <div
                data-ttr-board-discard="true"
                className="relative flex min-h-[78px] min-w-[66px] items-center justify-center rounded-2xl border-2 border-dashed border-white/30 bg-black/20 p-1.5 sm:min-h-[114px] sm:min-w-[88px]"
              >
                {ticketToRide.discardTop ? (
                  passiveTv || !onTakeDiscard ? (
                    <div className="relative">
                      {ticketToRide.recentDiscards.slice(0, -1).map((c, idx) => (
                        <div
                          key={c.id}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-70"
                          style={{
                            transform: `rotate(${(idx - 1) * 7}deg) translate(${(idx - 1) * 4}px, 2px)`,
                          }}
                        >
                          <TrainCard color={c.color} size={cardSize} />
                        </div>
                      ))}
                      <div className="relative z-10">
                        <TrainCard color={ticketToRide.discardTop.color} size={cardSize} />
                      </div>
                      <span
                        data-ttr-discard-count="true"
                        className="font-display absolute -right-2 -top-2 z-20 flex min-h-[24px] min-w-[24px] items-center justify-center rounded-full border-2 border-white bg-slate-900 px-1.5 font-mono text-xs font-black text-white shadow tabular-nums"
                      >
                        {ticketToRide.discardCount}
                      </span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        play('card');
                        onTakeDiscard();
                      }}
                      aria-label={`${t.ticketToRide.takeTopDiscard}: ${t.ticketToRide.cardColors[ticketToRide.discardTop.color]}`}
                      className="btn-tactile relative rounded-2xl transition hover:scale-105"
                    >
                      {ticketToRide.recentDiscards.slice(0, -1).map((c, idx) => (
                        <div
                          key={c.id}
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 opacity-70"
                          style={{
                            transform: `rotate(${(idx - 1) * 7}deg) translate(${(idx - 1) * 4}px, 2px)`,
                          }}
                        >
                          <TrainCard color={c.color} size={cardSize} />
                        </div>
                      ))}
                      <div className="relative z-10">
                        <TrainCard color={ticketToRide.discardTop.color} size={cardSize} />
                      </div>
                      <span
                        data-ttr-discard-count="true"
                        className="font-display absolute -right-2 -top-2 z-20 flex min-h-[24px] min-w-[24px] items-center justify-center rounded-full border-2 border-white bg-slate-900 px-1.5 font-mono text-xs font-black text-white shadow tabular-nums"
                      >
                        {ticketToRide.discardCount}
                      </span>
                    </button>
                  )
                ) : (
                  <div className="flex flex-col items-center gap-1 px-2 text-center text-[10px] font-bold text-white/55">
                    <span data-ttr-discard-count="true" className="font-mono text-base font-black">
                      0
                    </span>
                    <span>{t.ticketToRide.emptyDiscard}</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 4. Interactive Table Options & Route Scorer Bar (STRICTLY hidden on Passive TV!) */}
          {!passiveTv && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-center gap-2">
                {onShuffleDiscard && (
                  <button
                    type="button"
                    data-ttr-shuffle-discard="true"
                    disabled={ticketToRide.discardCount === 0}
                    onClick={() => {
                      play('shuffle');
                      onShuffleDiscard();
                    }}
                    className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-xs font-extrabold disabled:opacity-40 sm:text-sm"
                  >
                    <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {compact ? t.ticketToRide.shuffleDiscardShort : t.ticketToRide.shuffleDiscard} (
                      {ticketToRide.discardCount})
                    </span>
                  </button>
                )}

                {onRefreshMarket && (
                  <button
                    type="button"
                    data-ttr-refresh-market="true"
                    onClick={() => {
                      play('shuffle');
                      onRefreshMarket();
                    }}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-extrabold sm:text-sm"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                    <span>{t.ticketToRide.refreshMarket}</span>
                  </button>
                )}

                {!compact && onScoreRoute && (
                  <button
                    type="button"
                    data-ttr-board-scorer-toggle="true"
                    aria-expanded={scorerOpen}
                    onClick={() => {
                      play('tap');
                      setScorerOpen((v) => !v);
                    }}
                    className={`btn-tactile inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-extrabold sm:text-sm ${
                      scorerOpen ? 'btn-tactile-sky' : 'btn-tactile-surface'
                    }`}
                  >
                    <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.ticketToRide.scoreButton}</span>
                  </button>
                )}

                {onEndTurn && (
                  <button
                    type="button"
                    data-ttr-end-turn="true"
                    onClick={() => {
                      play('turn');
                      onEndTurn();
                    }}
                    className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold sm:text-sm ${
                      turnDone ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                    }`}
                  >
                    <span>{t.ticketToRide.endTurn}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                )}
              </div>

              {!compact && scorerOpen && onScoreRoute && effectiveTargetPid && (
                <div className="zark-panel flex flex-col gap-2.5 rounded-2xl border-2 border-[var(--zark-border-strong)] p-3 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                      {t.ticketToRide.scoreRouteTitle} · {t.ticketToRide.scoreForPlayer}:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ticketToRide.playerOrder.map((pid) => {
                        const cTheme = TRAIN_PLAYER_COLOR_THEMES[ticketToRide.playerColors[pid] ?? 'blue'];
                        const active = effectiveTargetPid === pid;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => {
                              play('tap');
                              setScoreTargetPid(pid);
                            }}
                            className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-extrabold ${
                              active ? 'ring-2 ring-amber-300' : 'opacity-75'
                            }`}
                            style={{
                              backgroundColor: active ? cTheme.hex : 'var(--zark-panel-solid)',
                              borderColor: cTheme.hex,
                              color: active ? cTheme.text : 'var(--zark-text)',
                            }}
                          >
                            <span>{getPlayerLabel(pid)}</span>
                            <span className="font-mono tabular-nums">{ticketToRide.scores[pid] ?? 0}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
                    {TRAIN_ROUTE_LENGTHS.map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => {
                          play('chip');
                          onScoreRoute(len, effectiveTargetPid);
                        }}
                        className="btn-tactile btn-tactile-emerald flex min-h-[52px] flex-col items-center justify-center rounded-xl px-2 py-1 leading-tight"
                      >
                        <span className="text-xs font-extrabold">
                          {len} {len === 1 ? t.ticketToRide.trainsSingular : t.ticketToRide.trainsPlural}
                        </span>
                        <span className="font-mono text-sm font-black">
                          +{TRAIN_ROUTE_POINTS[len]}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zark-border)] pt-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {onAdjustScore &&
                        MANUAL_DELTAS.map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() => {
                              play('chip');
                              onAdjustScore(delta, effectiveTargetPid);
                            }}
                            className={`btn-tactile min-h-[48px] min-w-[48px] rounded-xl px-2.5 font-mono text-xs font-black ${
                              delta > 0 ? 'btn-tactile-gold' : 'btn-tactile-rose'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                    </div>

                    {onUndoScore && (
                      <button
                        type="button"
                        disabled={ticketToRide.scoreLog.length === 0}
                        onClick={() => {
                          play('undo');
                          onUndoScore(effectiveTargetPid);
                        }}
                        className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:opacity-40"
                      >
                        {ticketToRide.scoreLog.length > 0 ? (
                          <Undo2 className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <RotateCcw className="h-4 w-4 opacity-60" aria-hidden="true" />
                        )}
                        <span>{t.ticketToRide.undoScore}</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </PerimeterScoreTrack>
    </div>
  );
}
