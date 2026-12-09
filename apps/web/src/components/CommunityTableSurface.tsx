import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ChevronRight,
  Coins,
  Dices,
  Layers,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  getGamePack,
  getSeatAccent,
  type DeckPreset,
  type PublicCommunityCard,
  type RoomPlayer,
  type TabletopClientState,
} from '@zark/shared';
import { QuickItemScaleButtons, useDisplayScale } from '../hooks/useDisplayScale';
import { useI18n } from '../i18n';
import { DiceTrayWidget } from './DiceTrayWidget';
import { PlayingCard } from './PlayingCard';

interface CommunityTableSurfaceProps {
  tabletop: TabletopClientState | null;
  seatedPlayers: RoomPlayer[];
  compact?: boolean;
  fourColorSuits: boolean;
  currentPlayerId: string | null;
  flatTableRotate: boolean;
  onToggleFlatTableRotate?: () => void;
  onHighlightSeatPlayer: (playerId: string | null) => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onNewRound: () => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onRecallAll: () => void;
  onStartCardDrag: (cardId: string) => Promise<boolean>;
  onMoveCardDrag: (cardId: string, x: number, y: number) => void;
  onEndCardDrag: (cardId: string, x: number, y: number) => void;
  onFlipCard: (cardId: string) => void;
  onPullToHand: (opts: { cardId?: string; targetPlayerId?: string }) => void;
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onDealHoldemStage: () => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
  onClaimTrick: (winnerPlayerId: string) => void;
  onRollDice?: () => void;
  onToggleDieLock?: (dieId: string) => void;
  onSetDiceCount?: (count: number) => void;
}

interface ActivePointerDrag {
  pointerId: number;
  cardId: string;
  startClientX: number;
  startClientY: number;
  startNormX: number;
  startNormY: number;
  currentNormX: number;
  currentNormY: number;
  moved: boolean;
  locked: boolean;
  pullBelowActive: boolean;
  hoveredSeatPlayerId: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function findSeatPlayerAtPoint(clientX: number, clientY: number): string | null {
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const seatEl = el.closest?.('[data-seat-player-id]');
    if (seatEl) {
      const id = seatEl.getAttribute('data-seat-player-id');
      if (id) return id;
    }
  }
  return null;
}

export function CommunityTableSurface({
  tabletop,
  seatedPlayers,
  compact = false,
  fourColorSuits,
  currentPlayerId,
  flatTableRotate,
  onToggleFlatTableRotate,
  onHighlightSeatPlayer,
  onSpawnDeck,
  onNewRound,
  onDealCards,
  onShuffleDeck,
  onRecallAll,
  onStartCardDrag,
  onMoveCardDrag,
  onEndCardDrag,
  onFlipCard,
  onPullToHand,
  onAdvanceTurn,
  onReverseDirection,
  onDealHoldemStage,
  onAwardPot,
  onResetChips,
  onClaimTrick,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
}: CommunityTableSurfaceProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragsRef = useRef<Map<number, ActivePointerDrag>>(new Map());
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);

  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { x: number; y: number; pullBelow: boolean }>
  >({});
  const [pickerMode, setPickerMode] = useState<'none' | 'award_pot' | 'claim_trick'>('none');
  const [diceTrayOpen, setDiceTrayOpen] = useState(false);

  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox');
  const communityCards = tabletop?.communityCards ?? [];
  const drawPileCount = tabletop?.drawPileCount ?? 0;
  const hasSeatedPlayers = seatedPlayers.length > 0;

  const drawZone = activePack.zones.find((z) => z.kind === 'draw');
  const drawX = drawZone?.x ?? 0.24;
  const drawY = drawZone?.y ?? 0.5;

  const topDrawCardId = useMemo(() => {
    if (drawPileCount <= 1) return null;
    for (let i = communityCards.length - 1; i >= 0; i--) {
      const card = communityCards[i]!;
      if (!card.faceUp && Math.hypot(card.x - drawX, card.y - drawY) <= 0.14) {
        return card.id;
      }
    }
    return null;
  }, [communityCards, drawPileCount, drawX, drawY]);

  const visibleCards = useMemo(() => {
    const drawStack: PublicCommunityCard[] = [];
    const others: PublicCommunityCard[] = [];

    for (const card of communityCards) {
      if (
        !card.faceUp &&
        !localOverrides[card.id] &&
        !card.lockedBy &&
        Math.hypot(card.x - drawX, card.y - drawY) <= 0.04
      ) {
        drawStack.push(card);
      } else {
        others.push(card);
      }
    }

    const trimmedStack = drawStack.length > 5 ? drawStack.slice(-5) : drawStack;
    return [...trimmedStack, ...others].sort((a, b) => a.zIndex - b.zIndex);
  }, [communityCards, localOverrides, drawX, drawY]);

  const anyPullBelow = useMemo(
    () => Object.values(localOverrides).some((o) => o.pullBelow),
    [localOverrides],
  );

  const syncLocalOverride = useCallback(
    (cardId: string, data: { x: number; y: number; pullBelow: boolean } | null) => {
      setLocalOverrides((prev) => {
        if (!data) {
          if (!(cardId in prev)) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        }
        return { ...prev, [cardId]: data };
      });
    },
    [],
  );

  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>, card: PublicCommunityCard) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    const surface = surfaceRef.current;
    if (!surface) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const drag: ActivePointerDrag = {
      pointerId: e.pointerId,
      cardId: card.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startNormX: card.x,
      startNormY: card.y,
      currentNormX: card.x,
      currentNormY: card.y,
      moved: false,
      locked: false,
      pullBelowActive: false,
      hoveredSeatPlayerId: null,
    };

    dragsRef.current.set(e.pointerId, drag);

    void onStartCardDrag(card.id).then((ok) => {
      const active = dragsRef.current.get(e.pointerId);
      if (!active) return;
      if (ok) {
        active.locked = true;
      } else {
        dragsRef.current.delete(e.pointerId);
        syncLocalOverride(card.id, null);
      }
    });
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragsRef.current.get(e.pointerId);
    const surface = surfaceRef.current;
    if (!drag || !surface) return;

    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) > 7) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const rect = surface.getBoundingClientRect();
    const normX = clamp(drag.startNormX + dxPx / Math.max(rect.width, 1), 0.06, 0.94);
    const normY = clamp(drag.startNormY + dyPx / Math.max(rect.height, 1), 0.08, 0.92);

    drag.currentNormX = normX;
    drag.currentNormY = normY;

    const seatPlayerId = findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (seatPlayerId !== drag.hoveredSeatPlayerId) {
      drag.hoveredSeatPlayerId = seatPlayerId;
      onHighlightSeatPlayer(seatPlayerId);
    }

    const pullBelow = Boolean(currentPlayerId && !seatPlayerId && e.clientY > rect.bottom + 12);
    drag.pullBelowActive = pullBelow;

    syncLocalOverride(drag.cardId, { x: normX, y: normY, pullBelow });
    onMoveCardDrag(drag.cardId, normX, normY);
  };

  const finishCardPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragsRef.current.get(e.pointerId);
    if (!drag) return;

    dragsRef.current.delete(e.pointerId);
    if (drag.hoveredSeatPlayerId) {
      onHighlightSeatPlayer(null);
    }
    syncLocalOverride(drag.cardId, null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (cancelled) {
      onEndCardDrag(drag.cardId, drag.startNormX, drag.startNormY);
      return;
    }

    if (!drag.moved) {
      onEndCardDrag(drag.cardId, drag.startNormX, drag.startNormY);

      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (prevTap && prevTap.cardId === drag.cardId && now - prevTap.time < 320) {
        lastTapRef.current = null;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(12);
        }
        onFlipCard(drag.cardId);
      } else {
        lastTapRef.current = { cardId: drag.cardId, time: now };
      }
      return;
    }

    const dropSeatPlayerId = drag.hoveredSeatPlayerId ?? findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (dropSeatPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: dropSeatPlayerId });
      return;
    }

    if (drag.pullBelowActive && currentPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: currentPlayerId });
      return;
    }

    onEndCardDrag(drag.cardId, drag.currentNormX, drag.currentNormY);
  };

  const holdemStageLabel =
    tabletop?.holdemStage === 'preflop'
      ? t.assisted.dealFlop
      : tabletop?.holdemStage === 'flop'
        ? t.assisted.dealTurn
        : tabletop?.holdemStage === 'turn'
          ? t.assisted.dealRiver
          : t.assisted.boardComplete;

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Democratic Game-Aware Tabletop Toolbar (works on Center Screen AND Phones per REQ-001) */}
      <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/70 bg-slate-950/75 px-2.5 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {activePack.id === 'sandbox' || activePack.id === 'mau-mau' ? (
            <>
              <button
                type="button"
                onClick={() => onSpawnDeck('standard-52')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  tabletop?.deckPreset === 'standard-52'
                    ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Layers className="h-3 w-3" />
                {t.tabletop.deck52}
              </button>
              <button
                type="button"
                onClick={() => onSpawnDeck('skat-32')}
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                  tabletop?.deckPreset === 'skat-32'
                    ? 'border-violet-400/45 bg-violet-500/15 text-violet-200'
                    : 'border-slate-800 bg-slate-900/90 text-slate-300 hover:border-slate-700'
                }`}
              >
                <Layers className="h-3 w-3" />
                {t.tabletop.deck32}
              </button>
            </>
          ) : null}

          {activePack.id !== 'sandbox' && (
            <button
              type="button"
              onClick={onNewRound}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
            >
              <RefreshCw className="h-3 w-3" />
              {t.assisted.newRound}
            </button>
          )}

          {activePack.modules.holdemBoard && (
            <button
              type="button"
              disabled={tabletop?.holdemStage === 'river'}
              onClick={onDealHoldemStage}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-400/45 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold text-amber-200 transition hover:bg-amber-500/30 disabled:opacity-40"
            >
              <Sparkles className="h-3 w-3" />
              {holdemStageLabel}
            </button>
          )}

          {activePack.modules.chipsPot && (
            <button
              type="button"
              disabled={!hasSeatedPlayers}
              onClick={() => setPickerMode((m) => (m === 'award_pot' ? 'none' : 'award_pot'))}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
                pickerMode === 'award_pot'
                  ? 'border-amber-300 bg-amber-400 text-slate-950'
                  : 'border-amber-400/35 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20'
              }`}
            >
              <Coins className="h-3 w-3" />
              {t.assisted.awardPot}
            </button>
          )}

          {activePack.modules.trickSweeper && (
            <button
              type="button"
              disabled={!hasSeatedPlayers}
              onClick={() => setPickerMode((m) => (m === 'claim_trick' ? 'none' : 'claim_trick'))}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
                pickerMode === 'claim_trick'
                  ? 'border-violet-300 bg-violet-400 text-slate-950'
                  : 'border-violet-400/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
              }`}
            >
              <Trophy className="h-3 w-3" />
              {t.assisted.claimTrick}
            </button>
          )}

          <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-900/90">
            <span className="px-1.5 text-[10px] font-medium text-slate-400">
              {t.tabletop.dealLabel}
            </span>
            {[1, 5].map((count) => (
              <button
                key={count}
                type="button"
                disabled={!hasSeatedPlayers || communityCards.length === 0}
                onClick={() => onDealCards(count)}
                className="border-l border-slate-800 px-1.5 py-1 font-mono text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/15 disabled:opacity-35"
              >
                +{count}
              </button>
            ))}
          </div>
        </div>

        {/* Right Controls: Turn + Reverse + Shuffle + Recall + Item Zoom + Flat Rotate */}
        <div className="flex flex-wrap items-center gap-1.5">
          {activePack.modules.turnTracker && hasSeatedPlayers && (
            <button
              type="button"
              onClick={onAdvanceTurn}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/20"
            >
              <span>{t.assisted.nextTurn}</span>
              <ChevronRight className="h-3 w-3" />
            </button>
          )}

          {activePack.modules.reverseDirection && (
            <button
              type="button"
              onClick={onReverseDirection}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-rose-400/40 hover:text-rose-200"
              title={t.assisted.reverse}
            >
              <ArrowLeftRight className="h-3 w-3 text-rose-400" />
              <span className="font-mono text-[10px]">
                {tabletop?.turnDirection === -1 ? '↺' : '↻'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onShuffleDeck}
            disabled={communityCards.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-35"
          >
            <Shuffle className="h-3 w-3 text-cyan-400" />
            <span className="hidden sm:inline">{t.tabletop.shuffle}</span>
          </button>

          <button
            type="button"
            onClick={onRecallAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
            title={t.tabletop.recallAll}
          >
            <RotateCcw className="h-3 w-3 text-amber-400" />
          </button>

          {activePack.modules.diceTray && onRollDice && (
            <button
              type="button"
              onClick={() => setDiceTrayOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                diceTrayOpen
                  ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                  : 'border-slate-800 bg-slate-900/90 text-slate-200 hover:border-cyan-400/40'
              }`}
            >
              <Dices className="h-3 w-3 text-cyan-400" />
              {t.board.diceTray}
            </button>
          )}

          <QuickItemScaleButtons />

          {onToggleFlatTableRotate && (
            <button
              type="button"
              onClick={onToggleFlatTableRotate}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                flatTableRotate
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                  : 'border-slate-800 bg-slate-900/90 text-slate-400 hover:text-slate-200'
              }`}
              title={t.tabletop.flatTableMode}
            >
              <RotateCw className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Quick Player Picker Bar for Award Pot or Claim Trick */}
      {pickerMode !== 'none' && (
        <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/95 px-3 py-2 text-xs">
          <span className="font-medium text-slate-300">
            {pickerMode === 'award_pot' ? t.assisted.awardPotTo : t.assisted.claimTrickFor}:
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {seatedPlayers.map((p) => {
              const accent = getSeatAccent(p.accentId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (pickerMode === 'award_pot') onAwardPot(p.id);
                    if (pickerMode === 'claim_trick') onClaimTrick(p.id);
                    setPickerMode('none');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-white transition hover:scale-105"
                  style={{ borderColor: accent.hex, boxShadow: `0 0 12px ${accent.glow}` }}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: accent.hex }} />
                  {p.name}
                </button>
              );
            })}
            {pickerMode === 'award_pot' && (
              <button
                type="button"
                onClick={() => {
                  onResetChips();
                  setPickerMode('none');
                }}
                className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-300 hover:text-white"
              >
                {t.assisted.resetChips}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reusable 1-6 Dice Tray Widget (Freeplay Sandbox) */}
      {diceTrayOpen && activePack.modules.diceTray && tabletop && onRollDice && onToggleDieLock && onSetDiceCount && (
        <DiceTrayWidget
          diceState={tabletop.dice}
          onRoll={onRollDice}
          onToggleLock={onToggleDieLock}
          onSetCount={onSetDiceCount}
          onClose={() => setDiceTrayOpen(false)}
        />
      )}

      {/* Interactive Multi-Touch Card Surface */}
      <div
        ref={surfaceRef}
        className={`relative min-h-0 flex-1 touch-none select-none overflow-visible ${
          compact ? 'min-h-[210px]' : ''
        }`}
      >
        {/* Declarative Glowing Table Mat Zones for the active Game Pack */}
        {activePack.zones.map((zone) => {
          const isPot = zone.kind === 'pot';
          return (
            <div
              key={zone.id}
              className={`pointer-events-none absolute flex flex-col items-center justify-center rounded-2xl border border-dashed ${
                isPot
                  ? 'border-amber-400/45 bg-amber-500/8 shadow-[inset_0_0_24px_rgba(251,191,36,0.1)]'
                  : zone.kind === 'trump' || zone.kind === 'blind'
                    ? 'border-violet-400/35 bg-violet-500/5'
                    : 'border-slate-700/70 bg-slate-950/30'
              }`}
              style={{
                left: `${zone.x * 100}%`,
                top: `${zone.y * 100}%`,
                width: `${zone.w * 100}%`,
                height: `${zone.h * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              {isPot ? (
                <div className="flex items-center gap-2 text-amber-300">
                  <Coins className="h-4 w-4" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest">
                    {t.zones.pot}
                  </span>
                  <span className="font-mono text-base font-extrabold text-amber-200">
                    {(tabletop?.pot ?? 0).toLocaleString()}
                  </span>
                </div>
              ) : (
                <span className="text-[9px] font-semibold uppercase tracking-widest text-slate-500/90">
                  {t.zones[zone.kind]}
                </span>
              )}
            </div>
          );
        })}

        {/* Empty table prompt */}
        {communityCards.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <Sparkles className="h-5 w-5 text-cyan-400/60" />
            <p className="mt-2 max-w-xs text-xs text-slate-500">{t.tabletop.emptyTableHint}</p>
          </div>
        )}

        {/* Rendered Community Cards */}
        {visibleCards.map((card) => {
          const override = localOverrides[card.id];
          const x = override ? override.x : card.x;
          const y = override ? override.y : card.y;
          const isLocalDrag = Boolean(override);
          const isRemoteDrag = Boolean(card.lockedBy);

          return (
            <div
              key={card.id}
              onPointerDown={(e) => handleCardPointerDown(e, card)}
              onPointerMove={handleCardPointerMove}
              onPointerUp={(e) => finishCardPointer(e, false)}
              onPointerCancel={(e) => finishCardPointer(e, true)}
              className={`card-enter absolute touch-none ${
                isLocalDrag ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                zIndex: isLocalDrag ? 9999 : card.zIndex,
                transform: `translate(-50%, -50%) rotate(${card.rotation}deg) scale(${
                  (isLocalDrag ? 1.08 : 1) * itemScale
                })`,
                transition: isLocalDrag
                  ? 'none'
                  : 'left 140ms cubic-bezier(0.22, 1, 0.36, 1), top 140ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms ease-out',
              }}
            >
              <PlayingCard
                face={card.face}
                faceUp={card.faceUp}
                backStyle={card.backStyle}
                fourColorSuits={fourColorSuits}
                size={compact ? 'sm' : 'md'}
                dragging={isLocalDrag || isRemoteDrag}
                dragAccentId={card.lockedBy?.accentId ?? (isLocalDrag ? 'cyan' : undefined)}
                stackBadge={card.id === topDrawCardId ? drawPileCount : undefined}
              />
            </div>
          );
        })}

        {/* Split-Mode Pull-Down Target Banner (Phones-Only REQ-001) */}
        {anyPullBelow && (
          <div className="pointer-events-none absolute inset-x-3 bottom-2 z-50 flex items-center justify-center gap-1.5 rounded-xl border border-violet-400/70 bg-violet-500/25 px-3 py-1.5 text-xs font-semibold text-violet-100 shadow-[0_0_24px_rgba(167,139,250,0.45)] backdrop-blur-md">
            <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
            {t.tabletop.dropToPullHand}
          </div>
        )}
      </div>
    </div>
  );
}
