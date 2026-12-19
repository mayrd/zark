import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  Download,
  Layers,
  LayoutGrid,
  Plus,
  Rows3,
  Send,
  Sparkles,
  Trophy,
  Undo2,
} from 'lucide-react';
import {
  validateTileMeld,
  type RoomPlayer,
  type TileRummyState,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { TileChip } from './TileChip';

interface TileRummyPhoneControllerProps {
  tileRummy: TileRummyState;
  currentPlayerId: string | null;
  players: RoomPlayer[];
  onDrawTile: () => void;
  onPlayMeld: (tileIds: string[]) => void;
  onAddToMeld: (tileId: string, meldId: string, position?: 'start' | 'end') => void;
  onReturnTile: (tileId: string, fromMeldId: string) => void;
  onSortRack: (mode: 'color' | 'number') => void;
  onUndoTurn: () => void;
  onEndTurn: () => void;
  onNewRound: () => void;
}

export function TileRummyPhoneController({
  tileRummy,
  currentPlayerId,
  players,
  onDrawTile,
  onPlayMeld,
  onAddToMeld,
  onReturnTile,
  onSortRack,
  onUndoTurn,
  onEndTurn,
  onNewRound,
}: TileRummyPhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const [rackLayout, setRackLayout] = useState<'rows' | 'strip'>('rows');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const isSolo = tileRummy.playerOrder.length === 1 && tileRummy.playerOrder[0] === 'solo';
  const isMyTurn =
    !tileRummy.winnerPlayerId &&
    (isSolo || (Boolean(currentPlayerId) && tileRummy.turnPlayerId === currentPlayerId));

  const rackById = useMemo(
    () => new Map(tileRummy.myRack.map((tile) => [tile.id, tile])),
    [tileRummy.myRack],
  );

  // Drop stale selections whenever the rack changes (draw/undo/meld)
  useEffect(() => {
    setSelectedIds((prev) => {
      const next = prev.filter((id) => rackById.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [rackById]);

  const activeSelectedIds = selectedIds.filter((id) => rackById.has(id));
  const selectedTiles = activeSelectedIds.map((id) => rackById.get(id)!);
  const meldPreview = useMemo(
    () => (selectedTiles.length > 0 ? validateTileMeld(selectedTiles) : null),
    [selectedTiles],
  );

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string | null) => {
    if (!pid) return '';
    return pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);
  };

  const returnableIds = useMemo(
    () => new Set(tileRummy.turnSnapshotTileIds),
    [tileRummy.turnSnapshotTileIds],
  );

  const toggleSelect = (tileId: string) => {
    play('tap');
    setSelectedIds((prev) =>
      prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId],
    );
  };

  const handlePlayMeld = () => {
    if (!isMyTurn || activeSelectedIds.length === 0) return;
    play('card');
    onPlayMeld(activeSelectedIds);
    setSelectedIds([]);
  };

  const handleAddToMeld = (meldId: string) => {
    if (!isMyTurn || activeSelectedIds.length !== 1) return;
    play('card');
    onAddToMeld(activeSelectedIds[0]!, meldId, 'end');
    setSelectedIds([]);
  };

  const canFinish = isMyTurn && tileRummy.myRack.length === 0;
  const previewLabel = meldPreview
    ? meldPreview.valid
      ? meldPreview.kind === 'run'
        ? t.tileRummy.validRun
        : t.tileRummy.validGroup
      : t.tileRummy.customMeld
    : '';

  return (
    <div
      data-tile-rummy-phone="true"
      className="zark-panel flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto rounded-3xl border-2 p-3 backdrop-blur-md"
    >
      {/* Winner Banner */}
      {tileRummy.winnerPlayerId && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[var(--zark-text)]">
                {t.tileRummy.winnerBanner}
              </p>
              <p className="truncate text-xs font-extrabold text-[var(--zark-text)]">
                {getPlayerLabel(tileRummy.winnerPlayerId)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onNewRound();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{t.assisted.newRound}</span>
          </button>
        </div>
      )}

      {/* Turn / Bag Header + Sort & Layout Controls */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`rounded-xl px-2.5 py-1 text-xs font-extrabold ${
              isMyTurn
                ? 'bg-[var(--zark-secondary-soft)] text-[var(--zark-text)] ring-1 ring-[var(--zark-secondary)]'
                : 'bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
            }`}
          >
            {isMyTurn
              ? t.ux.yourTurn
              : `${t.ux.playerTurn}: ${getPlayerLabel(tileRummy.turnPlayerId)}`}
          </span>
          <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-1 font-mono text-xs font-black text-[var(--zark-text)]">
            <Layers className="h-3.5 w-3.5 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{tileRummy.bagCount}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-tile-sort="color"
            onClick={() => {
              play('tap');
              onSortRack('color');
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{t.tileRummy.sortColor}</span>
          </button>
          <button
            type="button"
            data-tile-sort="number"
            onClick={() => {
              play('tap');
              onSortRack('number');
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold"
          >
            <ArrowDownUp className="h-3.5 w-3.5 text-[var(--zark-secondary)]" aria-hidden="true" />
            <span>{t.tileRummy.sortNumber}</span>
          </button>
          <button
            type="button"
            data-tile-layout-toggle="true"
            aria-label={rackLayout === 'rows' ? t.tileRummy.rackStrip : t.tileRummy.rackRows}
            onClick={() => {
              play('tap');
              setRackLayout((prev) => (prev === 'rows' ? 'strip' : 'rows'));
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-2 text-xs font-extrabold"
          >
            {rackLayout === 'rows' ? (
              <Rows3 className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
            ) : (
              <LayoutGrid className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Private Rack (overflow-x-auto + justify-start + inner w-max mx-auto prevents clipping at 360px!) */}
      <div className="space-y-1">
        <div className="flex items-center justify-between px-1 text-xs font-extrabold text-[var(--zark-text-muted)]">
          <span>
            {t.tileRummy.yourRack} ({tileRummy.myRack.length})
          </span>
          {activeSelectedIds.length === 0 && (
            <span className="truncate pl-2 font-semibold">{t.tileRummy.selectTilesHint}</span>
          )}
        </div>

        <div
          data-tile-rack-scroll="true"
          className="w-full overflow-x-auto overflow-y-hidden rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/90 px-2.5 py-3 flex justify-start"
        >
          <div
            className={
              rackLayout === 'rows'
                ? 'mx-auto grid w-max grid-flow-col grid-rows-2 gap-1.5'
                : 'mx-auto flex w-max flex-nowrap gap-1.5'
            }
          >
            {tileRummy.myRack.map((tile) => (
              <TileChip
                key={tile.id}
                tile={tile}
                size="md"
                selected={activeSelectedIds.includes(tile.id)}
                disabled={Boolean(tileRummy.winnerPlayerId)}
                onClick={() => toggleSelect(tile.id)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Live Meld Preview & Play/Add Actions */}
      {activeSelectedIds.length > 0 && (
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-extrabold ${
                meldPreview?.valid
                  ? 'bg-[var(--zark-secondary-soft)] text-[var(--zark-text)]'
                  : 'bg-amber-500/20 text-amber-500'
              }`}
            >
              {meldPreview?.valid && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>
                {activeSelectedIds.length} · {previewLabel}
              </span>
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="btn-tactile btn-tactile-surface min-h-[48px] rounded-xl px-3 text-xs font-extrabold"
              >
                {t.tabletop.clearSelection}
              </button>
              <button
                type="button"
                data-tile-play-meld="true"
                disabled={!isMyTurn}
                onClick={handlePlayMeld}
                className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold disabled:opacity-45 ${
                  meldPreview?.valid ? 'btn-tactile-emerald' : 'btn-tactile-gold'
                }`}
              >
                <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.tileRummy.playMeld}</span>
              </button>
            </div>
          </div>

          {isMyTurn && activeSelectedIds.length === 1 && tileRummy.melds.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--zark-border)] pt-2">
              <span className="text-xs font-bold text-[var(--zark-text-muted)]">
                {t.tileRummy.addToMeld}:
              </span>
              {tileRummy.melds.map((meld, idx) => (
                <button
                  key={meld.id}
                  type="button"
                  data-tile-add-to-meld={meld.id}
                  onClick={() => handleAddToMeld(meld.id)}
                  className="btn-tactile btn-tactile-sky inline-flex min-h-[48px] items-center gap-1 rounded-xl px-3 text-xs font-extrabold"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {t.tileRummy.meldPrefix} #{idx + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Compact Table Melds Return Strip when in hand-only mode & melds exist */}
      {tileRummy.melds.length > 0 && (
        <div className="flex w-full justify-start overflow-x-auto overflow-y-hidden rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-2">
          <div className="flex w-max flex-nowrap gap-2">
            {tileRummy.melds.map((meld, idx) => (
              <div
                key={meld.id}
                className={`flex shrink-0 flex-col gap-1 rounded-xl border p-1.5 ${
                  meld.valid
                    ? 'border-[var(--zark-secondary)] bg-[var(--zark-panel-solid)]'
                    : 'border-amber-500/80 bg-[var(--zark-panel-solid)]'
                }`}
              >
                <span className="px-1 font-mono text-[10px] font-bold text-[var(--zark-text-muted)]">
                  #{idx + 1} ·{' '}
                  {meld.valid
                    ? meld.kind === 'run'
                      ? t.tileRummy.validRun
                      : t.tileRummy.validGroup
                    : t.tileRummy.customMeld}
                </span>
                <div className="flex flex-nowrap gap-1">
                  {meld.tiles.map((tile) => {
                    const canReturn = isMyTurn && returnableIds.has(tile.id);
                    return (
                      <TileChip
                        key={tile.id}
                        tile={tile}
                        size="sm"
                        returnable={canReturn}
                        onClick={
                          canReturn
                            ? () => {
                                play('tap');
                                onReturnTile(tile.id, meld.id);
                              }
                            : undefined
                        }
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Primary Turn Action Row */}
      <div className="mt-auto grid grid-cols-3 gap-1.5 pt-1">
        <button
          type="button"
          data-tile-draw="true"
          disabled={!isMyTurn || tileRummy.bagCount === 0}
          onClick={() => {
            play('card');
            setSelectedIds([]);
            onDrawTile();
          }}
          className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center justify-center gap-1 rounded-2xl px-2 text-xs font-extrabold disabled:opacity-40"
        >
          <Download className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
          <span className="truncate">{t.tileRummy.drawTile}</span>
        </button>

        <button
          type="button"
          data-tile-undo="true"
          disabled={!isMyTurn || !tileRummy.canUndoTurn}
          onClick={() => {
            play('undo');
            setSelectedIds([]);
            onUndoTurn();
          }}
          className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center justify-center gap-1 rounded-2xl px-2 text-xs font-extrabold disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
          <span className="truncate">{t.tileRummy.undoTurn}</span>
        </button>

        <button
          type="button"
          data-tile-end-turn="true"
          disabled={!isMyTurn}
          onClick={() => {
            play(canFinish ? 'win' : 'turn');
            setSelectedIds([]);
            onEndTurn();
          }}
          className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-1 rounded-2xl px-2 text-xs font-extrabold disabled:opacity-40 ${
            canFinish ? 'btn-tactile-gold' : 'btn-tactile-emerald'
          }`}
        >
          {canFinish && <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span className="truncate">
            {canFinish ? t.tileRummy.finishWin : t.tileRummy.endTurn}
          </span>
        </button>
      </div>
    </div>
  );
}
