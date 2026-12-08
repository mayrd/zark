import type { ReactNode } from 'react';
import { Coins, Eye, Layers, Plus, Sparkles, Trophy, UserX } from 'lucide-react';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  getSeatAccent,
  type RoomPlayer,
  type RoomState,
  type TableEdge,
} from '@zark/shared';
import { useI18n } from '../i18n';

interface AdaptiveTableCanvasProps {
  room: RoomState;
  currentPlayerId: string | null;
  canSelfSeat: boolean;
  compact?: boolean;
  /** Stretch the tabletop grid to fill 100% of available parent height */
  fullHeight?: boolean;
  handCounts?: Record<string, number>;
  /** Active turn spotlight playerId (pulses seat dock with bright neon halo) */
  turnPlayerId?: string | null;
  /** Optional chip balances shown on seat docks (Texas Hold'em) */
  chipsByPlayer?: Record<string, number>;
  /** Optional trick counts shown on seat docks (Skat / Doppelkopf / Wizard) */
  tricksByPlayer?: Record<string, number>;
  /** Highlight a player's seat dock as an active drag-and-drop card target */
  highlightedPlayerId?: string | null;
  onClaimSeat: (edge: TableEdge) => void;
  onRemovePlayer: (playerId: string) => void;
  children?: ReactNode;
}

export function AdaptiveTableCanvas({
  room,
  currentPlayerId,
  canSelfSeat,
  compact = false,
  fullHeight = false,
  handCounts,
  turnPlayerId = null,
  chipsByPlayer,
  tricksByPlayer,
  highlightedPlayerId = null,
  onClaimSeat,
  onRemovePlayer,
  children,
}: AdaptiveTableCanvasProps) {
  const { t } = useI18n();

  const seatedPlayers = room.players.filter((p) => p.seat !== null);
  const spectators = room.players.filter((p) => p.seat === null);
  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;

  const getEdgePlayers = (edge: TableEdge): RoomPlayer[] =>
    seatedPlayers
      .filter((p) => p.seat?.edge === edge)
      .sort((a, b) => a.seat!.slot - b.seat!.slot);

  const canClaimEdge = (edge: TableEdge): boolean => {
    if (!canSelfSeat || !currentPlayer) return false;
    if (currentPlayer.seat?.edge === edge) return false;
    if (currentPlayer.seat === null && seatedPlayers.length >= MAX_SEATED_PLAYERS) return false;
    return getEdgePlayers(edge).length < EDGE_CAPACITY[edge];
  };

  const renderPlayerPill = (player: RoomPlayer, orientation: 'horizontal' | 'vertical') => {
    const accent = getSeatAccent(player.accentId);
    const isMe = player.id === currentPlayerId;
    const isAway = player.presence === 'away';
    const isDropTarget = highlightedPlayerId === player.id;
    const isTurn = turnPlayerId === player.id;
    const cardCount = handCounts?.[player.id] ?? 0;
    const playerChips = chipsByPlayer?.[player.id];
    const playerTricks = tricksByPlayer?.[player.id];

    return (
      <div
        key={player.id}
        data-seat-player-id={player.id}
        className={`group relative flex items-center gap-2 rounded-xl border px-2.5 py-1.5 transition-all ${
          isDropTarget
            ? 'scale-105 bg-slate-900 ring-2'
            : isAway
              ? 'border-slate-700/80 bg-slate-900/50 opacity-65'
              : 'border-slate-700/90 bg-slate-900/95'
        } ${orientation === 'vertical' ? 'w-full justify-between' : ''}`}
        style={{
          borderColor:
            isDropTarget || isTurn ? accent.hex : isAway ? undefined : `${accent.hex}66`,
          boxShadow: isDropTarget
            ? `0 0 28px ${accent.hex}, inset 0 0 16px ${accent.glow}`
            : isTurn
              ? `0 0 24px ${accent.hex}, inset 0 0 12px ${accent.glow}`
              : isAway
                ? undefined
                : `0 0 14px ${accent.glow}`,
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold text-slate-950"
            style={{ backgroundColor: accent.hex }}
          >
            {player.initials}
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-slate-950 ${
                isAway ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'
              }`}
            />
          </div>
          <div className="min-w-0 text-left">
            <div className="flex items-center gap-1">
              <span className="max-w-[78px] truncate text-xs font-semibold text-white">
                {player.name}
              </span>
              {isTurn && (
                <Sparkles
                  className="h-3 w-3 shrink-0 animate-pulse"
                  style={{ color: accent.hex }}
                />
              )}
              {isMe && (
                <span className="rounded bg-white/10 px-1 py-0.5 text-[9px] font-medium uppercase tracking-wide text-cyan-200">
                  {t.lobby.youBadge}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {isAway && <span className="text-[10px] text-amber-300">{t.lobby.awayBadge}</span>}
              {handCounts !== undefined && (
                <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400">
                  <Layers className="h-2.5 w-2.5" style={{ color: accent.hex }} />
                  {cardCount}
                </span>
              )}
              {playerChips !== undefined && (
                <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-300">
                  <Coins className="h-2.5 w-2.5" />
                  {playerChips}
                </span>
              )}
              {playerTricks !== undefined && (
                <span className="inline-flex items-center gap-0.5 font-mono text-[10px] text-violet-300">
                  <Trophy className="h-2.5 w-2.5" />
                  {playerTricks}
                </span>
              )}
            </div>
          </div>
        </div>

        {isAway && (
          <button
            type="button"
            onClick={() => onRemovePlayer(player.id)}
            title={t.lobby.removeAwayPlayer}
            className="ml-1 rounded-lg border border-rose-500/30 bg-rose-500/10 p-1 text-rose-300 transition hover:bg-rose-500/25"
          >
            <UserX className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  const renderEdgeDock = (edge: TableEdge, orientation: 'horizontal' | 'vertical') => {
    const playersOnEdge = getEdgePlayers(edge);
    const claimable = canClaimEdge(edge);
    const capacity = EDGE_CAPACITY[edge];

    return (
      <div
        className={`flex items-center justify-center gap-2 ${
          orientation === 'vertical' ? 'flex-col py-2' : 'flex-wrap px-2'
        }`}
      >
        {playersOnEdge.map((p) => renderPlayerPill(p, orientation))}

        {claimable && (
          <button
            type="button"
            onClick={() => onClaimSeat(edge)}
            className={`inline-flex items-center justify-center gap-1 rounded-xl border border-dashed border-cyan-400/40 bg-cyan-500/5 px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 transition hover:border-cyan-300 hover:bg-cyan-500/15 hover:shadow-[0_0_16px_rgba(34,211,238,0.22)] ${
              orientation === 'vertical' ? 'w-full' : ''
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.lobby.sitHere}</span>
          </button>
        )}

        {playersOnEdge.length === 0 && !claimable && (
          <span className="text-[10px] uppercase tracking-widest text-slate-600">
            {t.edges[edge]} (0/{capacity})
          </span>
        )}
      </div>
    );
  };

  return (
    <div className={fullHeight ? 'flex min-h-0 flex-1 flex-col gap-2' : 'flex flex-col gap-3'}>
      <div
        className={`relative grid grid-cols-[minmax(84px,132px)_1fr_minmax(84px,132px)] grid-rows-[auto_1fr_auto] gap-2 rounded-3xl border border-slate-800/90 bg-[#0b0f19] p-2.5 shadow-[inset_0_0_60px_rgba(0,0,0,0.65)] sm:p-3 ${
          fullHeight
            ? 'min-h-0 flex-1'
            : compact
              ? 'min-h-[310px]'
              : 'min-h-[460px] sm:min-h-[560px]'
        }`}
      >
        {/* North Edge */}
        <div className="col-span-3 flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-800/60 bg-slate-950/60 px-2 py-1.5">
          {renderEdgeDock('north', 'horizontal')}
        </div>

        {/* West Edge */}
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border border-slate-800/60 bg-slate-950/60 px-1.5 ${
            fullHeight ? 'min-h-0' : 'min-h-[160px]'
          }`}
        >
          {renderEdgeDock('west', 'vertical')}
        </div>

        {/* Center Community Mat */}
        <div className="relative flex min-h-0 flex-col overflow-visible rounded-2xl border border-slate-800/90 bg-gradient-to-b from-slate-900/75 to-slate-950/90 shadow-[inset_0_0_40px_rgba(34,211,238,0.05)]">
          <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-dashed border-slate-800/70" />
          <div className="relative z-10 flex h-full min-h-0 w-full flex-1 flex-col">{children}</div>
        </div>

        {/* East Edge */}
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border border-slate-800/60 bg-slate-950/60 px-1.5 ${
            fullHeight ? 'min-h-0' : 'min-h-[160px]'
          }`}
        >
          {renderEdgeDock('east', 'vertical')}
        </div>

        {/* South Edge */}
        <div className="col-span-3 flex min-h-[44px] items-center justify-center rounded-2xl border border-slate-800/60 bg-slate-950/60 px-2 py-1.5">
          {renderEdgeDock('south', 'horizontal')}
        </div>
      </div>

      {/* Spectators Strip */}
      {spectators.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/70 px-3.5 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-400">
            <Eye className="h-3.5 w-3.5 text-violet-400" />
            {t.lobby.spectatorsCount} ({spectators.length}):
          </span>
          {spectators.map((spec) => {
            const accent = getSeatAccent(spec.accentId);
            const isAway = spec.presence === 'away';
            return (
              <span
                key={spec.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
              >
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent.hex }} />
                {spec.name}
                {spec.id === currentPlayerId && (
                  <span className="text-[10px] text-cyan-300">({t.lobby.youBadge})</span>
                )}
                {isAway && (
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(spec.id)}
                    title={t.lobby.removeAwayPlayer}
                    className="ml-0.5 text-rose-400 hover:text-rose-300"
                  >
                    <UserX className="h-3 w-3" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
