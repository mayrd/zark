import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowUpToLine,
  CheckCircle2,
  Download,
  LayoutGrid,
  Plus,
  Rows3,
  Send,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import type { RoomPlayer, TileRummyState } from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { TILE_INK, TILE_SYMBOL, TileChip } from './TileChip';

interface TileRummyPhoneControllerProps {
  tileRummy: TileRummyState;
  currentPlayerId: string | null;
  players: RoomPlayer[];
  compact?: boolean;
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  hideMeldsCarousel?: boolean;
  onDrawTile: () => void;
  onDiscardTile: (tileId: string) => void;
  onDrawDiscard: () => void;
  onPlayMeld: (tileIds: string[]) => void;
  onAddToMeld: (tileIds: string[], meldId: string) => void;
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
  compact = false,
  selectedIds: controlledSelectedIds,
  onSelectedIdsChange,
  hideMeldsCarousel = false,
  onDrawTile,
  onDiscardTile,
  onDrawDiscard,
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
  const [internalSelectedIds, setInternalSelectedIds] = useState<string[]>([]);
  const isControlledSelection =
    controlledSelectedIds !== undefined && onSelectedIdsChange !== undefined;
  const selectedIds = isControlledSelection ? controlledSelectedIds : internalSelectedIds;
  const setSelectedIds = (updater: string[] | ((prev: string[]) => string[])) => {
    const next = typeof updater === 'function' ? updater(selectedIds) : updater;
    if (isControlledSelection) {
      onSelectedIdsChange(next);
    } else {
      setInternalSelectedIds(next);
    }
  };

  const isSolo = tileRummy.playerOrder.length === 1 && tileRummy.playerOrder[0] === 'solo';
  const isMyTurn =
    !tileRummy.winnerPlayerId &&
    (isSolo || (Boolean(currentPlayerId) && tileRummy.turnPlayerId === currentPlayerId));

  const rackById = useMemo(
    () => new Map(tileRummy.myRack.map((tile) => [tile.id, tile])),
    [tileRummy.myRack],
  );

  // Drop stale selections whenever the rack changes (uncontrolled fallback)
  useEffect(() => {
    if (isControlledSelection) return;
    setInternalSelectedIds((prev) => {
      const next = prev.filter((id) => rackById.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [isControlledSelection, rackById]);

  const activeSelectedIds = selectedIds.filter((id) => rackById.has(id));
  const hasSelection = activeSelectedIds.length > 0;
  const canDiscardSelected = activeSelectedIds.length === 1;

  const discardPile = tileRummy.discardPile ?? [];
  const topDiscard = discardPile.length > 0 ? discardPile[discardPile.length - 1] : null;
  const clearedMeldsCount = tileRummy.clearedMeldsCount ?? 0;
  const canDrawFromBag = tileRummy.bagCount > 0 || discardPile.length > 1;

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
    if (activeSelectedIds.length === 0) return;
    play('card');
    onPlayMeld(activeSelectedIds);
    setSelectedIds([]);
  };

  const handleAddToMeld = (meldId: string) => {
    if (activeSelectedIds.length === 0) return;
    play('card');
    onAddToMeld(activeSelectedIds, meldId);
    setSelectedIds([]);
  };

  const handleDiscardSelected = () => {
    if (activeSelectedIds.length !== 1) return;
    play('card');
    onDiscardTile(activeSelectedIds[0]!);
    setSelectedIds([]);
  };

  const handleDiscardChipClick = () => {
    if (canDiscardSelected) {
      handleDiscardSelected();
      return;
    }
    if (topDiscard) {
      play('card');
      setSelectedIds([]);
      onDrawDiscard();
    }
  };

  const canFinish = tileRummy.myRack.length === 0;
  const showMeldsCarousel = !hideMeldsCarousel && !(compact && tileRummy.melds.length === 0);

  return (
    <div
      data-tile-rummy-phone="true"
      className={`zark-panel flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border-2 backdrop-blur-md sm:rounded-3xl ${
        compact ? 'gap-1.5 p-1.5' : 'gap-2 p-2.5'
      }`}
    >
      {/* Winner Banner */}
      {tileRummy.winnerPlayerId && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <Trophy className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[var(--zark-text)]">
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

      {/* Zone 1: Slim Top Status & Discard Pile Bar */}
      <div className="flex shrink-0 flex-nowrap items-center justify-between gap-1.5">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <span
            className={`truncate rounded-xl px-2.5 py-1.5 text-xs font-extrabold ${
              isMyTurn
                ? 'bg-[var(--zark-secondary-soft)] text-[var(--zark-text)] ring-1 ring-[var(--zark-secondary)]'
                : 'bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
            }`}
          >
            {isMyTurn
              ? t.ux.yourTurn
              : `${t.ux.playerTurn}: ${getPlayerLabel(tileRummy.turnPlayerId)}`}
          </span>

          {clearedMeldsCount > 0 && (
            <span
              data-tile-cleared-count="true"
              aria-label={`${t.tileRummy.clearedSetsLabel}: ${clearedMeldsCount}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-1 font-mono text-xs font-black text-[var(--zark-text)] tabular-nums"
            >
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 text-[var(--zark-secondary)]"
                aria-hidden="true"
              />
              <span>{clearedMeldsCount}</span>
            </span>
          )}
        </div>

        <button
          type="button"
          data-tile-discard-pile="true"
          disabled={!canDiscardSelected && !topDiscard}
          onClick={handleDiscardChipClick}
          aria-label={
            canDiscardSelected
              ? t.tileRummy.discardTile
              : topDiscard
                ? `${t.tileRummy.takeDiscard} (${topDiscard.isJoker ? '★' : topDiscard.value})`
                : t.tileRummy.emptyDiscard
          }
          className={`btn-tactile inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-extrabold disabled:opacity-55 ${
            canDiscardSelected ? 'btn-tactile-sky' : 'btn-tactile-surface'
          }`}
        >
          {canDiscardSelected ? (
            <>
              <ArrowUpToLine className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">+ {t.tileRummy.discardPile}</span>
            </>
          ) : topDiscard ? (
            <>
              <span className="whitespace-nowrap text-[var(--zark-text-muted)]">
                {t.tileRummy.discardPile}
              </span>
              <span
                className="inline-flex min-w-[30px] items-center justify-center gap-0.5 rounded-lg border border-[#c7b69d] bg-[#fffaf0] px-1.5 py-0.5 font-mono text-sm font-black leading-none shadow-sm"
                style={{ color: TILE_INK[topDiscard.color] ?? TILE_INK.black }}
              >
                <span className="tabular-nums">
                  {topDiscard.isJoker ? '★' : topDiscard.value}
                </span>
                {!topDiscard.isJoker && (
                  <span aria-hidden="true" className="text-[9px]">
                    {TILE_SYMBOL[topDiscard.color] ?? TILE_SYMBOL.black}
                  </span>
                )}
              </span>
              {discardPile.length > 1 && (
                <span className="rounded-md bg-black/15 px-1 py-0.5 font-mono text-[10px] font-black tabular-nums">
                  {discardPile.length}
                </span>
              )}
            </>
          ) : (
            <span className="whitespace-nowrap text-[var(--zark-text-muted)]">
              {t.tileRummy.emptyDiscard}
            </span>
          )}
        </button>
      </div>

      {/* Zone 2: Visual Table Melds Carousel (Direct Tap-to-Add when tiles are selected!) */}
      {showMeldsCarousel && (
        <div
          data-tile-melds-carousel="true"
          className="flex min-h-0 flex-1 flex-col gap-1.5 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/65 p-2"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-1 px-0.5">
            <span className="text-xs font-extrabold text-[var(--zark-text-muted)]">
              {t.tileRummy.tableMelds} ({tileRummy.melds.length})
            </span>
            {tileRummy.melds.length > 0 && (
              <span
                className={`truncate text-[11px] font-bold ${
                  hasSelection ? 'text-[var(--zark-accent)]' : 'text-[var(--zark-text-muted)]'
                }`}
              >
                {hasSelection ? t.tileRummy.tapMeldToAdd : t.tileRummy.tapTileToReturn}
              </span>
            )}
          </div>

          {tileRummy.melds.length === 0 ? (
            <div className="flex min-h-[58px] flex-1 items-center justify-center rounded-xl border-2 border-dashed border-[var(--zark-border-strong)] px-3 py-2 text-center text-xs font-bold text-[var(--zark-text-muted)]">
              {t.tileRummy.noMeldsYet}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 w-full items-center justify-start overflow-x-auto overflow-y-hidden pb-1">
              <div className="flex w-max flex-nowrap items-stretch gap-2">
                {tileRummy.melds.map((meld, idx) =>
                  hasSelection ? (
                    <button
                      key={meld.id}
                      type="button"
                      data-tile-add-to-meld={meld.id}
                      aria-label={`${t.tileRummy.meldPrefix} #${idx + 1}: ${t.tileRummy.addHereBadge}`}
                      onClick={() => handleAddToMeld(meld.id)}
                      className="btn-tactile flex shrink-0 flex-col gap-1.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] p-2 text-left shadow-md ring-2 ring-[var(--zark-accent)]/35 hover:bg-[var(--zark-accent-soft)]"
                    >
                      <div className="flex w-full items-center justify-between gap-2 px-0.5">
                        <span className="font-mono text-[11px] font-bold text-[var(--zark-text-muted)]">
                          #{idx + 1}
                        </span>
                        <span className="inline-flex items-center gap-0.5 rounded-lg bg-[var(--zark-accent)] px-1.5 py-0.5 text-[10px] font-black text-[#1f1305]">
                          <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{t.tileRummy.addHereBadge}</span>
                        </span>
                      </div>
                      <div className="pointer-events-none flex flex-nowrap gap-1">
                        {meld.tiles.map((tile) => (
                          <TileChip key={tile.id} tile={tile} size="sm" />
                        ))}
                      </div>
                    </button>
                  ) : (
                    <div
                      key={meld.id}
                      data-tile-carousel-meld={meld.id}
                      className="flex shrink-0 flex-col gap-1.5 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] p-2 shadow-sm"
                    >
                      <span className="px-0.5 font-mono text-[11px] font-bold text-[var(--zark-text-muted)]">
                        #{idx + 1}
                      </span>
                      <div className="flex flex-nowrap gap-1">
                        {meld.tiles.map((tile) => (
                          <TileChip
                            key={tile.id}
                            tile={tile}
                            size="sm"
                            returnable={returnableIds.has(tile.id)}
                            onClick={() => {
                              play('tap');
                              onReturnTile(tile.id, meld.id);
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ),
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Zone 3: Private Tile Rack (lower thumb zone) */}
      <div
        className={`flex min-h-0 flex-col gap-1.5 ${
          showMeldsCarousel ? 'mt-auto shrink-0' : 'flex-1'
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1">
          <div className="min-w-0 px-0.5">
            {hasSelection ? (
              <span className="inline-flex items-center rounded-xl border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2.5 py-1 text-xs font-extrabold text-[var(--zark-text)]">
                {activeSelectedIds.length} {t.tabletop.selectedCount}
              </span>
            ) : (
              <span className="text-xs font-extrabold text-[var(--zark-text-muted)]">
                {t.tileRummy.yourRack} ({tileRummy.myRack.length})
              </span>
            )}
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
              <ArrowDownUp
                className="h-3.5 w-3.5 text-[var(--zark-secondary)]"
                aria-hidden="true"
              />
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

        <div
          data-tile-rack-scroll="true"
          className={`flex w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/90 px-2 py-2 ${
            showMeldsCarousel ? '' : 'min-h-0 flex-1'
          } ${
            rackLayout === 'rows'
              ? 'items-start justify-center overflow-y-auto overflow-x-hidden'
              : 'items-center justify-start overflow-x-auto overflow-y-hidden'
          }`}
        >
          {tileRummy.myRack.length === 0 ? (
            <div className="mx-auto flex min-h-[54px] items-center justify-center gap-2 px-4 text-sm font-extrabold text-[var(--zark-accent)]">
              <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.tileRummy.finishWin}</span>
            </div>
          ) : (
            <div
              className={
                rackLayout === 'rows'
                  ? 'flex w-full flex-wrap content-start justify-center gap-1.5'
                  : 'mx-auto flex w-max flex-nowrap gap-1.5'
              }
            >
              {tileRummy.myRack.map((tile) => (
                <TileChip
                  key={tile.id}
                  tile={tile}
                  size="md"
                  selected={activeSelectedIds.includes(tile.id)}
                  onClick={() => toggleSelect(tile.id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Zone 4: Fixed-Height Bottom Sticky Thumb Action Bar */}
      <div
        data-tile-thumb-bar="true"
        className="flex shrink-0 flex-nowrap items-stretch gap-1.5 border-t border-[var(--zark-border)] pt-2"
      >
        {hasSelection ? (
          <>
            <button
              type="button"
              data-tile-play-meld="true"
              onClick={handlePlayMeld}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-1.5 rounded-2xl px-2.5 text-xs font-extrabold leading-tight sm:text-sm"
            >
              <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t.tileRummy.playMeld} ({activeSelectedIds.length})
              </span>
            </button>

            <button
              type="button"
              data-tile-discard="true"
              disabled={!canDiscardSelected}
              onClick={handleDiscardSelected}
              className="btn-tactile btn-tactile-sky inline-flex min-h-[56px] min-w-[84px] shrink-0 items-center justify-center gap-1 rounded-2xl px-2.5 text-xs font-extrabold leading-tight disabled:opacity-40"
            >
              <ArrowUpToLine className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="whitespace-nowrap">{t.tileRummy.discardTile}</span>
            </button>

            <button
              type="button"
              aria-label={t.tabletop.clearSelection}
              title={t.tabletop.clearSelection}
              onClick={() => {
                play('tap');
                setSelectedIds([]);
              }}
              className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl px-2"
            >
              <X className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              data-tile-draw="true"
              disabled={!canDrawFromBag}
              onClick={() => {
                play('card');
                setSelectedIds([]);
                onDrawTile();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-1 rounded-2xl px-2 text-xs font-extrabold leading-tight disabled:opacity-40 sm:text-sm"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {t.tileRummy.drawShort} ({tileRummy.bagCount})
              </span>
            </button>

            <button
              type="button"
              data-tile-undo="true"
              disabled={!tileRummy.canUndoTurn}
              aria-label={t.tileRummy.undoTurn}
              title={t.tileRummy.undoTurn}
              onClick={() => {
                play('undo');
                setSelectedIds([]);
                onUndoTurn();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[56px] min-w-[56px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 text-[10px] font-extrabold leading-none disabled:opacity-40"
            >
              <Undo2 className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span className="whitespace-nowrap">{t.tileRummy.undoShort}</span>
            </button>

            <button
              type="button"
              data-tile-end-turn="true"
              onClick={() => {
                play(canFinish ? 'win' : 'turn');
                setSelectedIds([]);
                onEndTurn();
              }}
              className={`btn-tactile inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-1 rounded-2xl px-2 text-xs font-extrabold leading-tight sm:text-sm ${
                canFinish ? 'btn-tactile-gold' : 'btn-tactile-emerald'
              }`}
            >
              {canFinish && <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />}
              <span className="truncate">
                {canFinish ? t.tileRummy.finishWin : t.tileRummy.endTurnShort}
              </span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
