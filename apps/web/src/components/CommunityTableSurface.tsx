import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  Layers,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { DeckPreset, PublicCommunityCard, TabletopClientState } from '@zark/shared';
import { useI18n } from '../i18n';
import { PlayingCard } from './PlayingCard';

interface CommunityTableSurfaceProps {
  tabletop: TabletopClientState | null;
  compact?: boolean;
  /** Non-null when rendered on a Player's phone (enables drag-below-edge to pull into own hand) */
  currentPlayerId: string | null;
  hasSeatedPlayers: boolean;
  flatTableRotate: boolean;
  onToggleFlatTableRotate?: () => void;
  onHighlightSeatPlayer: (playerId: string | null) => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onRecallAll: () => void;
  onStartCardDrag: (cardId: string) => Promise<boolean>;
  onMoveCardDrag: (cardId: string, x: number, y: number) => void;
  onEndCardDrag: (cardId: string, x: number, y: number) => void;
  onFlipCard: (cardId: string) => void;
  onPullToHand: (opts: { cardId?: string; targetPlayerId?: string }) => void;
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
  compact = false,
  currentPlayerId,
  hasSeatedPlayers,
  flatTableRotate,
  onToggleFlatTableRotate,
  onHighlightSeatPlayer,
  onSpawnDeck,
  onDealCards,
  onShuffleDeck,
  onRecallAll,
  onStartCardDrag,
  onMoveCardDrag,
  onEndCardDrag,
  onFlipCard,
  onPullToHand,
}: CommunityTableSurfaceProps) {
  const { t } = useI18n();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragsRef = useRef<Map<number, ActivePointerDrag>>(new Map());
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);

  // Optimistic local coordinates for cards actively dragged by pointers on this screen
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { x: number; y: number; pullBelow: boolean }>
  >({});

  const communityCards = tabletop?.communityCards ?? [];
  const drawPileCount = tabletop?.drawPileCount ?? 0;

  // Find the topmost face-down card near the draw pile so we show the stack count badge on it
  const topDrawCardId = useMemo(() => {
    if (drawPileCount <= 1) return null;
    for (let i = communityCards.length - 1; i >= 0; i--) {
      const card = communityCards[i]!;
      if (!card.faceUp && Math.hypot(card.x - 0.24, card.y - 0.5) <= 0.14) {
        return card.id;
      }
    }
    return null;
  }, [communityCards, drawPileCount]);

  // Render optimization: when a face-down draw pile has 52 stacked cards, show the bottom anchor
  // plus the top 4 cards of the stack (and all cards outside the stack) to keep DOM ultra-snappy!
  const visibleCards = useMemo(() => {
    const drawStack: PublicCommunityCard[] = [];
    const others: PublicCommunityCard[] = [];

    for (const card of communityCards) {
      if (
        !card.faceUp &&
        !localOverrides[card.id] &&
        !card.lockedBy &&
        Math.hypot(card.x - 0.24, card.y - 0.5) <= 0.04
      ) {
        drawStack.push(card);
      } else {
        others.push(card);
      }
    }

    const trimmedStack = drawStack.length > 5 ? drawStack.slice(-5) : drawStack;
    return [...trimmedStack, ...others].sort((a, b) => a.zIndex - b.zIndex);
  }, [communityCards, localOverrides]);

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
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    const surface = surfaceRef.current;
    if (!surface) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors on synthetic events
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
        // Card was locked by another player; cancel local drag cleanly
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

    // Check if dragged onto a seated player's edge dock (Swipe Down to Secret!)
    const seatPlayerId = findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (seatPlayerId !== drag.hoveredSeatPlayerId) {
      drag.hoveredSeatPlayerId = seatPlayerId;
      onHighlightSeatPlayer(seatPlayerId);
    }

    // Check if dragged below the bottom edge on a Player's phone Split View (REQ-001)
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

    // Tap / Double-Tap Detection (no drag movement)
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

    // Dropped onto a Player's glowing Seat Dock -> Pull to that player's secret hand!
    const dropSeatPlayerId = drag.hoveredSeatPlayerId ?? findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (dropSeatPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: dropSeatPlayerId });
      return;
    }

    // Dropped below the Split Community surface on a Phone -> Pull into own secret hand!
    if (drag.pullBelowActive && currentPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: currentPlayerId });
      return;
    }

    // Normal drop on the community table
    onEndCardDrag(drag.cardId, drag.currentNormX, drag.currentNormY);
  };

  return (
    <div className="flex h-full w-full flex-1 flex-col">
      {/* Democratic Floating Tabletop Toolbar (works on Center Screen AND Phones per REQ-001) */}
      <div className="relative z-30 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-800/70 bg-slate-950/70 px-2.5 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Deck Presets */}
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

          {/* Deal quick buttons */}
          <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-900/90">
            <span className="px-2 text-[10px] font-medium text-slate-400">
              {t.tabletop.dealLabel}
            </span>
            {[1, 5, 7].map((count) => (
              <button
                key={count}
                type="button"
                disabled={!hasSeatedPlayers || communityCards.length === 0}
                onClick={() => onDealCards(count)}
                className="border-l border-slate-800 px-2 py-1 font-mono text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/15 disabled:opacity-35"
              >
                +{count}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onShuffleDeck}
            disabled={communityCards.length === 0}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/40 hover:text-cyan-200 disabled:opacity-35"
          >
            <Shuffle className="h-3 w-3 text-cyan-400" />
            {t.tabletop.shuffle}
          </button>

          <button
            type="button"
            onClick={onRecallAll}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2 py-1 text-[11px] font-medium text-slate-200 transition hover:border-amber-400/40 hover:text-amber-200"
          >
            <RotateCcw className="h-3 w-3 text-amber-400" />
            {t.tabletop.recallAll}
          </button>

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
              <span className="hidden md:inline">{t.tabletop.flatTableMode}</span>
            </button>
          )}
        </div>
      </div>

      {/* Interactive Multi-Touch Card Surface */}
      <div
        ref={surfaceRef}
        className={`relative flex-1 touch-none select-none overflow-visible ${
          compact ? 'min-h-[210px]' : 'min-h-[300px] sm:min-h-[380px]'
        }`}
      >
        {/* Draw Pile Slot Guide on Left */}
        <div
          className="pointer-events-none absolute flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-700/70 bg-slate-950/35"
          style={{
            left: '24%',
            top: '50%',
            width: compact ? 62 : 82,
            height: compact ? 86 : 112,
            transform: 'translate(-50%, -50%)',
          }}
        >
          <span className="text-[9px] font-semibold uppercase tracking-widest text-slate-500">
            {t.tabletop.drawPile}
          </span>
        </div>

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
                  isLocalDrag ? 1.08 : 1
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
