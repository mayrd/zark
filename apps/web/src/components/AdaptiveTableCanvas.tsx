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
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface AdaptiveTableCanvasProps {
  room: RoomState;
  currentPlayerId: string | null;
  canSelfSeat: boolean;
  compact?: boolean;
  fullHeight?: boolean;
  handCounts?: Record<string, number>;
  turnPlayerId?: string | null;
  chipsByPlayer?: Record<string, number>;
  tricksByPlayer?: Record<string, number>;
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
        className={`group relative flex min-h-[52px] items-center gap-2.5 rounded-2xl border-2 px-3 py-2 transition-all ${
          isDropTarget
            ? 'scale-105 bg-[var(--zark-panel-solid)] ring-2'
            : isAway
              ? 'bg-[var(--zark-panel-solid)]/65 opacity-70'
              : 'bg-[var(--zark-panel-solid)]/95'
        } ${orientation === 'vertical' ? 'w-full justify-between' : ''}`}
        style={{
          borderColor:
            isDropTarget || isTurn ? accent.hex : isAway ? 'var(--zark-border)' : `${accent.hex}aa`,
          boxShadow: isDropTarget
            ? `0 0 28px ${accent.hex}, inset 0 0 14px ${accent.glow}`
            : isTurn
              ? `0 0 26px ${accent.hex}, inset 0 0 10px ${accent.glow}`
              : '0 4px 12px rgba(0,0,0,0.28)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-white/80 shadow"
            style={{ backgroundColor: accent.hex }}
          >
            <PlayerAvatarIcon avatarId={player.avatarId} className="h-7 w-7" />
            <span
              className={`absolute -bottom-1 -right-1 h-3 w-3 rounded-full border-2 border-[var(--zark-panel-solid)] ${
                isAway ? 'animate-pulse bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          </div>
          <div className="min-w-0 text-left">
            <div className="flex items-center gap-1.5">
              <span className="max-w-[92px] truncate text-sm font-extrabold text-[var(--zark-text)]">
                {player.name}
              </span>
              {isTurn && (
                <Sparkles
                  className="h-4 w-4 shrink-0 animate-pulse"
                  style={{ color: accent.hex }}
                />
              )}
              {isMe && (
                <span className="rounded-md bg-[var(--zark-accent)] px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-[var(--zark-accent-text)]">
                  {t.lobby.youBadge}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isAway && (
                <span className="text-xs font-bold text-amber-400">{t.lobby.awayBadge}</span>
              )}
              {handCounts !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[var(--zark-text-muted)]">
                  <Layers className="h-3.5 w-3.5" style={{ color: accent.hex }} />
                  {cardCount}
                </span>
              )}
              {playerChips !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[var(--zark-accent)]">
                  <Coins className="h-3.5 w-3.5" />
                  {playerChips}
                </span>
              )}
              {playerTricks !== undefined && (
                <span className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[var(--zark-secondary)]">
                  <Trophy className="h-3.5 w-3.5" />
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
            className="ml-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-400/50 bg-rose-500/20 text-rose-300 transition hover:bg-rose-500/35"
          >
            <UserX className="h-4 w-4" />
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
            className={`btn-tactile btn-tactile-gold inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
              orientation === 'vertical' ? 'w-full' : ''
            }`}
          >
            <Plus className="h-4 w-4" />
            <span>{t.lobby.sitHere}</span>
          </button>
        )}

        {playersOnEdge.length === 0 && !claimable && (
          <span className="text-xs font-bold uppercase tracking-widest text-white/45">
            {t.edges[edge]} (0/{capacity})
          </span>
        )}
      </div>
    );
  };

  return (
    <div className={fullHeight ? 'flex min-h-0 flex-1 flex-col gap-2' : 'flex flex-col gap-3'}>
      {/* Carved Wooden Tabletop Frame */}
      <div
        className={`zark-wood-frame relative grid grid-cols-[minmax(96px,156px)_1fr_minmax(96px,156px)] grid-rows-[auto_1fr_auto] gap-2.5 rounded-[2rem] border-[3px] p-3 sm:p-3.5 ${
          fullHeight
            ? 'min-h-0 flex-1'
            : compact
              ? 'min-h-[340px]'
              : 'min-h-[480px] sm:min-h-[580px]'
        }`}
      >
        {/* North Rail */}
        <div className="col-span-3 flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-2 py-1.5">
          {renderEdgeDock('north', 'horizontal')}
        </div>

        {/* West Rail */}
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-2 ${
            fullHeight ? 'min-h-0' : 'min-h-[170px]'
          }`}
        >
          {renderEdgeDock('west', 'vertical')}
        </div>

        {/* Center Classic Woven Baize Felt Mat */}
        <div className="zark-felt-mat relative flex min-h-0 flex-col overflow-visible rounded-3xl border-2 border-[var(--zark-felt-ring)]">
          <div className="pointer-events-none absolute inset-3 rounded-2xl border-2 border-dashed border-[var(--zark-felt-ring)]" />
          <div className="relative z-10 flex h-full min-h-0 w-full flex-1 flex-col">{children}</div>
        </div>

        {/* East Rail */}
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-2 ${
            fullHeight ? 'min-h-0' : 'min-h-[170px]'
          }`}
        >
          {renderEdgeDock('east', 'vertical')}
        </div>

        {/* South Rail */}
        <div className="col-span-3 flex min-h-[54px] items-center justify-center rounded-2xl border border-white/10 bg-black/20 px-2 py-1.5">
          {renderEdgeDock('south', 'horizontal')}
        </div>
      </div>

      {/* Spectators Strip */}
      {spectators.length > 0 && (
        <div className="zark-panel flex shrink-0 flex-wrap items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-sm">
          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--zark-text-muted)]">
            <Eye className="h-4 w-4 text-[var(--zark-accent)]" />
            {t.lobby.spectatorsCount} ({spectators.length}):
          </span>
          {spectators.map((spec) => {
            const accent = getSeatAccent(spec.accentId);
            const isAway = spec.presence === 'away';
            return (
              <span
                key={spec.id}
                className="inline-flex items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-alt)] px-3 py-1 text-sm font-bold text-[var(--zark-text)]"
                style={{ borderColor: accent.hex }}
              >
                <PlayerAvatarIcon avatarId={spec.avatarId} className="h-5 w-5" />
                {spec.name}
                {spec.id === currentPlayerId && (
                  <span className="text-xs font-extrabold text-[var(--zark-accent)]">
                    ({t.lobby.youBadge})
                  </span>
                )}
                {isAway && (
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(spec.id)}
                    title={t.lobby.removeAwayPlayer}
                    className="ml-0.5 text-rose-400 hover:text-rose-300"
                  >
                    <UserX className="h-4 w-4" />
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
