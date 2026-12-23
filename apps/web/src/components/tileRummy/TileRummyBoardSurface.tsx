import { CheckCircle2, Layers, Sparkles, Trophy, Undo2 } from 'lucide-react';
import {
  getSeatAccent,
  type RoomPlayer,
  type TileRummyState,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';
import { TileChip } from './TileChip';

interface TileRummyBoardSurfaceProps {
  tileRummy: TileRummyState;
  players: RoomPlayer[];
  passiveTv?: boolean;
  compact?: boolean;
  hideControls?: boolean;
  splitMode?: boolean;
  selectedTileIds?: string[];
  onAddSelectedToMeld?: (meldId: string) => void;
  onReturnTile?: (tileId: string, fromMeldId: string) => void;
  onDrawDiscard?: () => void;
  onNewRound?: () => void;
}

export function TileRummyBoardSurface({
  tileRummy,
  players,
  passiveTv = false,
  compact = false,
  hideControls = false,
  splitMode = false,
  selectedTileIds = [],
  onAddSelectedToMeld,
  onReturnTile,
  onDrawDiscard,
  onNewRound,
}: TileRummyBoardSurfaceProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string) =>
    pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);
  const winnerLabel = tileRummy.winnerPlayerId
    ? getPlayerLabel(tileRummy.winnerPlayerId)
    : '';
  const returnableIds = new Set(tileRummy.turnSnapshotTileIds);
  const discardPile = tileRummy.discardPile ?? [];
  const topDiscard = discardPile.length > 0 ? discardPile[discardPile.length - 1] : null;
  const clearedMeldsCount = tileRummy.clearedMeldsCount ?? 0;
  const canAddSelected =
    splitMode && !passiveTv && selectedTileIds.length > 0 && Boolean(onAddSelectedToMeld);
  const chipSize = compact ? 'sm' : tileRummy.melds.length <= 6 ? 'lg' : 'md';

  return (
    <div
      data-tile-rummy-board="true"
      className={`flex h-full min-h-0 w-full flex-col overflow-y-auto overflow-x-hidden rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 shadow-xl sm:rounded-3xl ${
        compact ? 'gap-1.5 p-1.5 text-sm' : 'gap-2.5 p-2.5 sm:p-3.5'
      }`}
    >
      {/* Winner Banner */}
      {!hideControls && tileRummy.winnerPlayerId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-3 shadow-lg">
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div>
              <p className="font-display text-xl font-bold text-[var(--zark-text)]">
                {t.tileRummy.winnerBanner}
              </p>
              <p className="text-sm font-extrabold text-[var(--zark-text)]">{winnerLabel}</p>
            </div>
          </div>
          {!passiveTv && onNewRound && (
            <button
              type="button"
              onClick={() => {
                play('shuffle');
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

      {/* Top Status Strip: Bag Count + Discard Pile + Cleared 4-Sets + Player Rack Counts */}
      <div
        className={`flex flex-wrap items-center justify-between rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] ${
          compact ? 'gap-1.5 px-2 py-1' : 'gap-2.5 px-3 py-2'
        }`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3 py-1 font-mono text-sm font-black text-[var(--zark-text)]">
            <Layers className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{t.tileRummy.bagLabel}:</span>
            <span data-tile-bag-count="true" className="text-[var(--zark-accent)] tabular-nums">
              {tileRummy.bagCount}
            </span>
          </div>

          <div
            data-tile-board-discard="true"
            className="inline-flex items-center gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-2.5 py-1 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm"
          >
            <span className="text-[var(--zark-text-muted)]">{t.tileRummy.discardPile}:</span>
            {topDiscard ? (
              <div className="inline-flex items-center gap-1.5">
                <TileChip
                  tile={topDiscard}
                  size="sm"
                  onClick={
                    !passiveTv && onDrawDiscard
                      ? () => {
                          play('card');
                          onDrawDiscard();
                        }
                      : undefined
                  }
                />
                {discardPile.length > 1 && (
                  <span className="rounded-lg bg-black/15 px-1.5 py-0.5 font-mono text-xs font-black tabular-nums text-[var(--zark-text)]">
                    {discardPile.length}
                  </span>
                )}
              </div>
            ) : (
              <span className="font-mono text-[var(--zark-text-muted)]">—</span>
            )}
          </div>

          {clearedMeldsCount > 0 && (
            <div
              data-tile-cleared-count="true"
              className="inline-flex items-center gap-1.5 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-1 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
              <span>{t.tileRummy.clearedSetsLabel}:</span>
              <span className="font-mono font-black tabular-nums">{clearedMeldsCount}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          {tileRummy.playerOrder.map((pid) => {
            const player = playerMap.get(pid);
            const accent = getSeatAccent(player?.accentId ?? 'amber');
            const isActive = !tileRummy.winnerPlayerId && tileRummy.turnPlayerId === pid;
            const count = tileRummy.rackCounts[pid] ?? 0;
            return (
              <div
                key={pid}
                className={`inline-flex items-center gap-1.5 rounded-2xl border-2 px-2.5 py-1 text-xs font-extrabold sm:text-sm ${
                  isActive
                    ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)] ring-2 ring-[var(--zark-accent)]/40'
                    : 'border-[var(--zark-border)] bg-[var(--zark-panel-solid)] text-[var(--zark-text-muted)]'
                }`}
              >
                {player && (
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-lg border border-white/70 sm:h-6 sm:w-6"
                    style={{ backgroundColor: accent.hex }}
                  >
                    <PlayerAvatarIcon avatarId={player.avatarId} className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </span>
                )}
                <span className="max-w-[100px] truncate">{getPlayerLabel(pid)}</span>
                <span className="rounded-md bg-black/15 px-1.5 py-0.5 font-mono tabular-nums text-[var(--zark-text)]">
                  {count}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Table Melds Area (Single authoritative interactive carousel in Split mode) */}
      <div
        data-tile-melds-carousel={splitMode ? 'true' : undefined}
        className={`flex min-h-0 flex-1 flex-col gap-1.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/50 ${
          compact ? 'p-1.5' : 'p-2.5'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[var(--zark-text-muted)]">
            {t.tileRummy.tableMelds} ({tileRummy.melds.length})
          </h3>
          {canAddSelected ? (
            <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[var(--zark-accent)]">
              <span>{t.tileRummy.tapMeldToAdd}</span>
            </span>
          ) : (
            !passiveTv &&
            onReturnTile &&
            tileRummy.melds.length > 0 && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-500">
                <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.tileRummy.returnTile}</span>
              </span>
            )
          )}
        </div>

        {tileRummy.melds.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] p-4 text-center text-sm font-bold text-[var(--zark-text-muted)]">
            {t.tileRummy.noMeldsYet}
          </div>
        ) : (
          <div className="flex flex-wrap content-start gap-2 overflow-y-auto pb-1">
            {tileRummy.melds.map((meld, idx) =>
              canAddSelected ? (
                <button
                  key={meld.id}
                  type="button"
                  data-tile-meld={meld.id}
                  data-tile-add-to-meld={meld.id}
                  aria-label={`${t.tileRummy.meldPrefix} #${idx + 1}: ${t.tileRummy.addHereBadge}`}
                  onClick={() => {
                    play('card');
                    onAddSelectedToMeld?.(meld.id);
                  }}
                  className="btn-tactile flex max-w-full flex-col gap-1 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] p-1.5 text-left shadow-md ring-2 ring-[var(--zark-accent)]/35 hover:bg-[var(--zark-accent-soft)]"
                >
                  <div className="flex w-full items-center justify-between gap-2 px-1">
                    <span className="font-mono text-[11px] font-bold text-[var(--zark-text-muted)]">
                      {t.tileRummy.meldPrefix} #{idx + 1}
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--zark-accent)] px-1.5 py-0.5 text-[10px] font-black text-[#1f1305]">
                      <span>+ {t.tileRummy.addHereBadge}</span>
                    </span>
                  </div>
                  <div className="pointer-events-none flex flex-wrap items-center gap-1">
                    {meld.tiles.map((tile) => (
                      <TileChip
                        key={tile.id}
                        tile={tile}
                        size={chipSize}
                        returnable={returnableIds.has(tile.id)}
                      />
                    ))}
                  </div>
                </button>
              ) : (
                <div
                  key={meld.id}
                  data-tile-meld={meld.id}
                  className="flex max-w-full flex-col gap-1 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] p-1.5 shadow-md sm:p-2"
                >
                  <div className="flex items-center justify-between gap-2 px-1">
                    <span className="font-mono text-[11px] font-bold text-[var(--zark-text-muted)]">
                      {t.tileRummy.meldPrefix} #{idx + 1}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {meld.tiles.map((tile) => {
                      const canReturn = !passiveTv && Boolean(onReturnTile);
                      return (
                        <TileChip
                          key={tile.id}
                          tile={tile}
                          size={chipSize}
                          returnable={canReturn && returnableIds.has(tile.id)}
                          onClick={
                            canReturn
                              ? () => {
                                  play('tap');
                                  onReturnTile?.(tile.id, meld.id);
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                </div>
              ),
            )}
          </div>
        )}
      </div>
    </div>
  );
}
