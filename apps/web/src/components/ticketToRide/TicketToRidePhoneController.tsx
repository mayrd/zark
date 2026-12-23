import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUpDown,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  RefreshCw,
  Shuffle,
  Sparkles,
  TrainFront,
  Trash2,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import {
  TRAIN_CARD_COLORS,
  TRAIN_PLAYER_COLORS,
  TRAIN_ROUTE_LENGTHS,
  TRAIN_ROUTE_POINTS,
  type RoomPlayer,
  type TicketToRideState,
  type TrainCardColor,
  type TrainPlayerColor,
  type TrainRouteLength,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';
import { TrainCard, TrainCardBack } from './TrainCard';
import { TRAIN_CARD_THEMES, TRAIN_PLAYER_COLOR_THEMES } from './trainColors';

interface TicketToRidePhoneControllerProps {
  ticketToRide: TicketToRideState;
  currentPlayerId: string | null;
  players: RoomPlayer[];
  compact?: boolean;
  wideSplit?: boolean;
  onDrawPile: () => void;
  onTakeMarket: (slotIndex: number) => void;
  onDiscardCards: (cardIds: string[], routeLength?: TrainRouteLength) => void;
  onTakeDiscard: () => void;
  onShuffleDiscard: () => void;
  onRefreshMarket: () => void;
  onSortHand: () => void;
  onSetPlayerColor: (color: TrainPlayerColor, playerId?: string) => void;
  onScoreRoute: (routeLength: TrainRouteLength, playerId?: string) => void;
  onAdjustScore: (delta: number, playerId?: string) => void;
  onUndoScore: (playerId?: string) => void;
  onEndTurn: () => void;
}

const MANUAL_DELTAS = [-10, -5, -1, 1, 5, 10] as const;

export function TicketToRidePhoneController({
  ticketToRide,
  currentPlayerId,
  players,
  compact = false,
  wideSplit = false,
  onDrawPile,
  onTakeMarket,
  onDiscardCards,
  onTakeDiscard,
  onShuffleDiscard,
  onRefreshMarket,
  onSortHand,
  onSetPlayerColor,
  onScoreRoute,
  onAdjustScore,
  onUndoScore,
  onEndTurn,
}: TicketToRidePhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [privacyShield, setPrivacyShield] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const [scorerOpen, setScorerOpen] = useState(false);
  const [scoreTargetPid, setScoreTargetPid] = useState<string | null>(null);
  const prevHandIdsRef = useRef<Set<string> | null>(null);
  const recentTimerRef = useRef<number | null>(null);

  const isSolo =
    ticketToRide.playerOrder.length === 1 && ticketToRide.playerOrder[0] === 'solo';
  const myPid = isSolo
    ? 'solo'
    : currentPlayerId && ticketToRide.playerOrder.includes(currentPlayerId)
      ? currentPlayerId
      : null;

  const myColor: TrainPlayerColor = (myPid && ticketToRide.playerColors[myPid]) || 'blue';
  const myColorTheme = TRAIN_PLAYER_COLOR_THEMES[myColor];
  const myScore = myPid ? (ticketToRide.scores[myPid] ?? 0) : 0;
  const isMyTurn = Boolean(myPid && ticketToRide.turnPlayerId === myPid);
  const turnDone =
    ticketToRide.drawnThisTurn >= 2 || ticketToRide.tookFaceUpJokerThisTurn;

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string | null) => {
    if (!pid) return '';
    return pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);
  };

  const hand = ticketToRide.myHand;
  const handIdSet = useMemo(() => new Set(hand.map((c) => c.id)), [hand]);
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => handIdSet.has(id)),
    [handIdSet, selectedIds],
  );

  // Highlight newly drawn cards briefly (ignore opening deal)
  useEffect(() => {
    const currIds = new Set(hand.map((c) => c.id));
    const prev = prevHandIdsRef.current;
    prevHandIdsRef.current = currIds;
    if (!prev) return;

    const added = hand.filter((c) => !prev.has(c.id)).map((c) => c.id);
    if (added.length === 0 || added.length > 3) return;
    setRecentIds(added);
    if (recentTimerRef.current !== null) {
      window.clearTimeout(recentTimerRef.current);
    }
    recentTimerRef.current = window.setTimeout(() => {
      recentTimerRef.current = null;
      setRecentIds([]);
    }, 2400);
  }, [hand]);

  useEffect(() => {
    return () => {
      if (recentTimerRef.current !== null) {
        window.clearTimeout(recentTimerRef.current);
      }
    };
  }, []);

  const colorCounts = useMemo(() => {
    const counts = new Map<TrainCardColor, string[]>();
    for (const card of hand) {
      const list = counts.get(card.color) ?? [];
      list.push(card.id);
      counts.set(card.color, list);
    }
    return TRAIN_CARD_COLORS.map((color) => ({
      color,
      ids: counts.get(color) ?? [],
    })).filter((g) => g.ids.length > 0);
  }, [hand]);

  const opponents = ticketToRide.playerOrder.filter((pid) => pid !== myPid);
  const openJokerCount = ticketToRide.market.filter((c) => c?.color === 'joker').length;
  const effectiveScoreTarget =
    scoreTargetPid && ticketToRide.playerOrder.includes(scoreTargetPid)
      ? scoreTargetPid
      : (myPid ?? ticketToRide.turnPlayerId ?? ticketToRide.playerOrder[0] ?? null);

  const canClaimRouteLength =
    validSelectedIds.length >= 1 && validSelectedIds.length <= 7
      ? (validSelectedIds.length as TrainRouteLength)
      : null;

  const toggleCard = (cardId: string) => {
    if (privacyShield) return;
    play('tap');
    setSelectedIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
  };

  const toggleColorGroup = (ids: string[]) => {
    if (privacyShield) return;
    play('tap');
    const allSelected = ids.every((id) => validSelectedIds.includes(id));
    if (allSelected) {
      const removeSet = new Set(ids);
      setSelectedIds((prev) => prev.filter((id) => !removeSet.has(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...ids])));
    }
  };

  const handleDiscard = (routeLength?: TrainRouteLength) => {
    if (validSelectedIds.length === 0) return;
    play(routeLength ? 'chip' : 'card');
    onDiscardCards(validSelectedIds, routeLength);
    setSelectedIds([]);
  };

  const statusText = isMyTurn
    ? turnDone
      ? t.ticketToRide.turnDoneHint
      : `${t.ux.yourTurn} · ${t.ticketToRide.drawnProgress} ${ticketToRide.drawnThisTurn}/2`
    : `${t.ux.playerTurn}: ${getPlayerLabel(ticketToRide.turnPlayerId)} (${ticketToRide.drawnThisTurn}/2)`;

  return (
    <div
      data-ttr-phone="true"
      className={`zark-panel flex min-h-0 flex-1 flex-col overflow-y-auto overflow-x-hidden rounded-2xl border-2 backdrop-blur-md sm:rounded-3xl ${
        compact ? 'gap-1.5 p-1.5' : 'gap-2 p-2.5'
      }`}
    >
      {/* Zone 1: Status Strip + Player Color Toggle + Score Pill + End Turn */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <button
            type="button"
            data-ttr-color-picker-toggle="true"
            aria-expanded={colorPickerOpen}
            aria-label={`${t.ticketToRide.playerColorLabel}: ${t.ticketToRide.playerColors[myColor]}`}
            onClick={() => {
              play('tap');
              setColorPickerOpen((v) => !v);
            }}
            className="btn-tactile flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 shadow"
            style={{
              backgroundColor: myColorTheme.hex,
              borderColor: myColorTheme.ring,
              color: myColorTheme.text,
            }}
          >
            <TrainFront className="h-5 w-5" aria-hidden="true" />
          </button>

          <span
            className={`min-w-0 flex-1 truncate rounded-xl px-2.5 py-2 text-xs font-extrabold ${
              isMyTurn
                ? turnDone
                  ? 'bg-emerald-500/20 text-[var(--zark-text)] ring-1 ring-emerald-400'
                  : 'bg-[var(--zark-accent-soft)] text-[var(--zark-text)] ring-1 ring-[var(--zark-accent)]'
                : 'bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
            }`}
          >
            {statusText}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            data-ttr-my-score="true"
            aria-expanded={scorerOpen}
            onClick={() => {
              play('tap');
              setScorerOpen((v) => !v);
            }}
            className="btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl border-2 px-2.5 font-mono text-sm font-black tabular-nums shadow"
            style={{
              backgroundColor: myColorTheme.hex,
              borderColor: myColorTheme.ring,
              color: myColorTheme.text,
            }}
          >
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{myScore}</span>
          </button>

          <button
            type="button"
            data-ttr-phone-end-turn="true"
            onClick={() => {
              play('turn');
              onEndTurn();
            }}
            aria-label={t.ticketToRide.endTurn}
            title={t.ticketToRide.endTurn}
            className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-extrabold ${
              isMyTurn && turnDone ? 'btn-tactile-emerald' : 'btn-tactile-surface'
            }`}
          >
            <span className="hidden min-[420px]:inline">{t.ux.endTurn}</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Expandable 5-Color Zug um Zug Player Color Picker */}
      {colorPickerOpen && (
        <div
          data-ttr-color-picker="true"
          className="flex shrink-0 flex-col gap-1.5 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] p-2.5"
        >
          <span className="text-xs font-extrabold text-[var(--zark-text-muted)]">
            {t.ticketToRide.pickColorHint}
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {TRAIN_PLAYER_COLORS.map((color) => {
              const theme = TRAIN_PLAYER_COLOR_THEMES[color];
              const selected = myColor === color;
              return (
                <button
                  key={color}
                  type="button"
                  data-ttr-pick-color={color}
                  aria-pressed={selected}
                  aria-label={t.ticketToRide.playerColors[color]}
                  onClick={() => {
                    play('tap');
                    onSetPlayerColor(color, myPid ?? undefined);
                    setColorPickerOpen(false);
                  }}
                  className={`btn-tactile flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border-2 px-1 py-1 text-[10px] font-extrabold leading-none ${
                    selected ? 'ring-3 ring-amber-300' : 'opacity-90'
                  }`}
                  style={{
                    backgroundColor: theme.hex,
                    borderColor: theme.ring,
                    color: theme.text,
                  }}
                >
                  <TrainFront className="h-4 w-4" aria-hidden="true" />
                  <span className="max-w-full truncate">{t.ticketToRide.playerColors[color]}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Expandable Route & Manual Point Scorer (1–7 Trains Official Table + ± + Undo) */}
      {scorerOpen && effectiveScoreTarget && (
        <div
          data-ttr-scorer-panel="true"
          className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-alt)] p-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs font-extrabold text-[var(--zark-text)]">
              {t.ticketToRide.scoreRouteTitle}
            </span>
            <button
              type="button"
              onClick={() => {
                play('tap');
                setScorerOpen(false);
              }}
              aria-label={t.assisted.close}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {ticketToRide.playerOrder.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {ticketToRide.playerOrder.map((pid) => {
                const cTheme = TRAIN_PLAYER_COLOR_THEMES[ticketToRide.playerColors[pid] ?? 'blue'];
                const active = effectiveScoreTarget === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => {
                      play('tap');
                      setScoreTargetPid(pid);
                    }}
                    className={`btn-tactile inline-flex min-h-[48px] items-center gap-1 rounded-xl border-2 px-2.5 text-xs font-extrabold ${
                      active ? 'ring-2 ring-amber-300' : 'opacity-75'
                    }`}
                    style={{
                      backgroundColor: active ? cTheme.hex : 'var(--zark-panel-solid)',
                      borderColor: cTheme.hex,
                      color: active ? cTheme.text : 'var(--zark-text)',
                    }}
                  >
                    <span className="max-w-[80px] truncate">{getPlayerLabel(pid)}</span>
                    <span className="font-mono tabular-nums">{ticketToRide.scores[pid] ?? 0}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-7">
            {TRAIN_ROUTE_LENGTHS.map((len) => (
              <button
                key={len}
                type="button"
                data-ttr-score-route={len}
                onClick={() => {
                  play('chip');
                  onScoreRoute(len, effectiveScoreTarget);
                }}
                className="btn-tactile btn-tactile-emerald flex min-h-[50px] flex-col items-center justify-center rounded-xl px-1 py-1 leading-tight"
              >
                <span className="text-[10px] font-extrabold">
                  {len} {len === 1 ? t.ticketToRide.trainsSingular : t.ticketToRide.trainsPlural}
                </span>
                <span className="font-mono text-sm font-black">+{TRAIN_ROUTE_POINTS[len]}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-[var(--zark-border)] pt-2">
            <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto">
              {MANUAL_DELTAS.map((delta) => (
                <button
                  key={delta}
                  type="button"
                  data-ttr-adjust-score={delta}
                  onClick={() => {
                    play('chip');
                    onAdjustScore(delta, effectiveScoreTarget);
                  }}
                  className={`btn-tactile min-h-[48px] rounded-xl px-1.5 font-mono text-xs font-black ${
                    delta > 0 ? 'btn-tactile-gold' : 'btn-tactile-rose'
                  }`}
                >
                  {delta > 0 ? `+${delta}` : delta}
                </button>
              ))}
            </div>

            <button
              type="button"
              data-ttr-undo-score="true"
              disabled={ticketToRide.scoreLog.length === 0}
              onClick={() => {
                play('undo');
                onUndoScore(effectiveScoreTarget);
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold disabled:opacity-40 sm:w-auto"
            >
              <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.ticketToRide.undoScore}</span>
            </button>
          </div>
        </div>
      )}

      {/* Zone 2: Opponents Summary Strip (Hand-only mode) */}
      {!compact && opponents.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {opponents.map((pid) => {
            const player = playerMap.get(pid);
            const pColor = ticketToRide.playerColors[pid] ?? 'blue';
            const cTheme = TRAIN_PLAYER_COLOR_THEMES[pColor];
            const isOpTurn = ticketToRide.turnPlayerId === pid;
            return (
              <div
                key={pid}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-xl border-2 bg-[var(--zark-panel-alt)] px-2 py-1 text-[11px] font-extrabold ${
                  isOpTurn ? 'ring-1 ring-amber-400' : ''
                }`}
                style={{ borderColor: cTheme.hex }}
              >
                {player && <PlayerAvatarIcon avatarId={player.avatarId} className="h-4 w-4 shrink-0" />}
                <span className="max-w-[72px] truncate text-[var(--zark-text)]">
                  {getPlayerLabel(pid)}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded bg-black/15 px-1 font-mono tabular-nums text-[var(--zark-text)]">
                  <Layers className="h-3 w-3 text-[var(--zark-accent)]" aria-hidden="true" />
                  {ticketToRide.handCounts[pid] ?? 0}
                </span>
                <span
                  className="rounded px-1 font-mono tabular-nums"
                  style={{ backgroundColor: cTheme.hex, color: cTheme.text }}
                >
                  {ticketToRide.scores[pid] ?? 0}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Zone 3: Quick Draw, 5-Card Market, Discard & Reshuffle Controls (Hand-only mode) */}
      {!compact && (
        <div className="flex shrink-0 flex-col gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/80 p-2">
          {openJokerCount >= 3 && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border border-amber-400/70 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-extrabold text-[var(--zark-text)]">
              <span className="inline-flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                <span>{t.ticketToRide.threeJokersHint}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  play('shuffle');
                  onRefreshMarket();
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1 rounded-xl px-2.5 text-[11px] font-extrabold"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.ticketToRide.refreshMarket}</span>
              </button>
            </div>
          )}

          {/* Top Row: Draw Pile + Discard Pile + Anytime Reshuffle */}
          <div className="flex flex-wrap items-stretch gap-1.5">
            <button
              type="button"
              data-ttr-phone-draw="true"
              disabled={ticketToRide.drawCount === 0}
              onClick={() => {
                play('card');
                onDrawPile();
              }}
              className="btn-tactile btn-tactile-gold flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold disabled:opacity-40"
            >
              <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t.ticketToRide.drawPile} ({ticketToRide.drawCount})
              </span>
            </button>

            <button
              type="button"
              data-ttr-phone-shuffle-discard="true"
              disabled={ticketToRide.discardCount === 0}
              onClick={() => {
                play('shuffle');
                onShuffleDiscard();
              }}
              className="btn-tactile btn-tactile-surface flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-extrabold disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span className="truncate">
                {t.ticketToRide.shuffleDiscardShort} ({ticketToRide.discardCount})
              </span>
            </button>

            {ticketToRide.discardTop && (
              <button
                type="button"
                data-ttr-phone-take-discard="true"
                onClick={() => {
                  play('card');
                  onTakeDiscard();
                }}
                aria-label={`${t.ticketToRide.takeTopDiscard}: ${t.ticketToRide.cardColors[ticketToRide.discardTop.color]}`}
                title={t.ticketToRide.takeTopDiscard}
                className="btn-tactile btn-tactile-surface flex min-h-[52px] shrink-0 items-center gap-1.5 rounded-xl px-2 py-1 text-[10px] font-extrabold"
              >
                <span
                  className="h-5 w-4 rounded border"
                  style={{
                    background: TRAIN_CARD_THEMES[ticketToRide.discardTop.color].bg,
                    borderColor: TRAIN_CARD_THEMES[ticketToRide.discardTop.color].border,
                  }}
                />
                <span className="hidden min-[400px]:inline">{t.ticketToRide.discardPile}</span>
              </button>
            )}
          </div>

          {/* 5-Card Open Market Grid (fits 360px with zero overflow!) */}
          <div className="grid grid-cols-5 gap-1">
            {ticketToRide.market.map((card, slotIdx) =>
              card ? (
                <button
                  key={card.id}
                  type="button"
                  data-ttr-phone-market-slot={slotIdx}
                  onClick={() => {
                    play('card');
                    onTakeMarket(slotIdx);
                  }}
                  aria-label={`${t.ticketToRide.takeCard}: ${t.ticketToRide.cardColors[card.color]}`}
                  className="btn-tactile flex min-h-[72px] min-w-0 items-center justify-center overflow-hidden rounded-xl p-0.5"
                >
                  <TrainCard color={card.color} size="xs" />
                </button>
              ) : (
                <div
                  key={`m_empty_${slotIdx}`}
                  className="flex min-h-[72px] items-center justify-center rounded-xl border-2 border-dashed border-[var(--zark-border)] font-mono text-xs font-bold text-[var(--zark-text-muted)]"
                >
                  —
                </div>
              ),
            )}
          </div>
        </div>
      )}

      {/* Zone 4: Grouped Color Count Pills (1-tap select/deselect all of a color) */}
      {!privacyShield && colorCounts.length > 0 && (
        <div
          aria-label={t.ticketToRide.handColorsSummary}
          className="flex shrink-0 flex-wrap items-center gap-1.5"
        >
          {colorCounts.map(({ color, ids }) => {
            const theme = TRAIN_CARD_THEMES[color];
            const allSel = ids.every((id) => validSelectedIds.includes(id));
            return (
              <button
                key={color}
                type="button"
                data-ttr-color-group={color}
                aria-pressed={allSel}
                onClick={() => toggleColorGroup(ids)}
                className={`btn-tactile inline-flex min-h-[48px] items-center gap-1 rounded-xl border-2 px-2.5 text-xs font-extrabold ${
                  allSel ? 'ring-2 ring-amber-400' : ''
                }`}
                style={{
                  background: theme.bg,
                  borderColor: theme.border,
                  color: theme.ink,
                }}
              >
                <span aria-hidden="true">{theme.symbol}</span>
                <span className="font-mono font-black">{ids.length}×</span>
                <span className="hidden min-[400px]:inline">{t.ticketToRide.cardColors[color]}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Zone 5: Private Hand Train Cards */}
      <div
        data-ttr-my-hand="true"
        className="flex min-h-[104px] flex-1 flex-wrap content-start items-start gap-1.5 overflow-y-auto overflow-x-hidden rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/55 p-2"
      >
        {hand.length === 0 ? (
          <p className="m-auto max-w-xs text-center text-xs font-bold text-[var(--zark-text-muted)]">
            {t.ticketToRide.emptyHand}
          </p>
        ) : (
          hand.map((card) => {
            const isSelected = validSelectedIds.includes(card.id);
            const isNew = recentIds.includes(card.id);
            return (
              <button
                key={card.id}
                type="button"
                data-ttr-hand-card={card.id}
                aria-pressed={isSelected}
                aria-label={t.ticketToRide.cardColors[card.color]}
                onClick={() => toggleCard(card.id)}
                className="rounded-2xl pt-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                {privacyShield ? (
                  <TrainCardBack size={compact && !wideSplit ? 'xs' : 'sm'} />
                ) : (
                  <TrainCard
                    color={card.color}
                    size={compact && !wideSplit ? 'xs' : 'sm'}
                    selected={isSelected}
                    newlyDrawn={isNew}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Zone 6: Sticky Bottom Thumb Action Bar */}
      <div className="flex shrink-0 flex-nowrap items-stretch gap-1.5 border-t border-[var(--zark-border)] pt-1.5">
        {validSelectedIds.length > 0 && !privacyShield ? (
          <>
            <button
              type="button"
              data-ttr-discard-selected="true"
              onClick={() => handleDiscard()}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold"
            >
              <Trash2 className="h-4 w-4 shrink-0 text-[var(--zark-danger)]" aria-hidden="true" />
              <span className="truncate">
                {t.ticketToRide.discardSelected} ({validSelectedIds.length})
              </span>
            </button>

            {canClaimRouteLength && (
              <button
                type="button"
                data-ttr-claim-discard="true"
                onClick={() => handleDiscard(canClaimRouteLength)}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t.ticketToRide.claimAndDiscard} +{TRAIN_ROUTE_POINTS[canClaimRouteLength]}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                play('tap');
                setSelectedIds([]);
              }}
              aria-label={t.tabletop.clearSelection}
              className="btn-tactile btn-tactile-surface flex min-h-[52px] min-w-[48px] shrink-0 items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              data-ttr-thumb-draw="true"
              disabled={ticketToRide.drawCount === 0}
              onClick={() => {
                play('card');
                onDrawPile();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-0 flex-1 items-center justify-center gap-1 rounded-xl px-2 text-xs font-extrabold disabled:opacity-40"
            >
              <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t.ticketToRide.drawCard} ({ticketToRide.drawCount})
              </span>
            </button>

            <button
              type="button"
              data-ttr-toggle-scorer="true"
              aria-expanded={scorerOpen}
              onClick={() => {
                play('tap');
                setScorerOpen((v) => !v);
              }}
              className={`btn-tactile inline-flex min-h-[52px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-extrabold leading-none ${
                scorerOpen ? 'btn-tactile-emerald' : 'btn-tactile-surface'
              }`}
            >
              <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t.ticketToRide.scoreButton}</span>
            </button>

            <button
              type="button"
              data-ttr-sort-hand="true"
              disabled={hand.length < 2 || privacyShield}
              onClick={() => {
                play('shuffle');
                onSortHand();
              }}
              aria-label={t.tabletop.sortHand}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-extrabold leading-none disabled:opacity-40"
            >
              <ArrowUpDown className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span className="whitespace-nowrap">{t.tabletop.sortHand}</span>
            </button>

            <button
              type="button"
              data-ttr-privacy-shield="true"
              aria-pressed={privacyShield}
              aria-label={privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
              onClick={() => {
                play('tap');
                setPrivacyShield((v) => !v);
              }}
              className={`btn-tactile inline-flex min-h-[52px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-extrabold leading-none ${
                privacyShield ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              {privacyShield ? (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="whitespace-nowrap">
                {privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
