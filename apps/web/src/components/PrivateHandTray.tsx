import { useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  EyeOff,
  Repeat,
  Send,
  Sun,
  X,
} from 'lucide-react';
import { getSeatAccent, type PrivateHandCard, type RoomPlayer } from '@zark/shared';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useI18n } from '../i18n';
import { PlayingCard } from './PlayingCard';

interface PrivateHandTrayProps {
  currentPlayer: RoomPlayer | null;
  hand: PrivateHandCard[];
  drawPileCount: number;
  fourColorSuits: boolean;
  wakeLockActive: boolean;
  showSeatPicker: boolean;
  rotateToSeat: boolean;
  onToggleSeatPicker: () => void;
  onLeaveSeat: () => void;
  onSendToCommunity: (
    cardIds: string[],
    opts?: { xHint?: number; yHint?: number; rotateToSeat?: boolean },
  ) => void;
  onPullFromDrawPile: () => void;
  onFlipCard: (cardId: string) => void;
  onReorderHand: (orderedCardIds: string[]) => void;
  onSortHand: () => void;
}

interface HandCardGesture {
  pointerId: number;
  cardId: string;
  startX: number;
  startY: number;
  startTime: number;
  dx: number;
  dy: number;
  moved: boolean;
  readyToSend: boolean;
}

interface EdgePullGesture {
  pointerId: number;
  startY: number;
  dy: number;
  triggered: boolean;
}

export function PrivateHandTray({
  currentPlayer,
  hand,
  drawPileCount,
  fourColorSuits,
  wakeLockActive,
  showSeatPicker,
  rotateToSeat,
  onToggleSeatPicker,
  onLeaveSeat,
  onSendToCommunity,
  onPullFromDrawPile,
  onFlipCard,
  onReorderHand,
  onSortHand,
}: PrivateHandTrayProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const handCardScale = Math.min(1.5, itemScale);
  const accent = getSeatAccent(currentPlayer?.accentId ?? 'cyan');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [privacyShield, setPrivacyShield] = useState(false);
  const [activeCardDrag, setActiveCardDrag] = useState<HandCardGesture | null>(null);
  const [edgePullDy, setEdgePullDy] = useState(0);

  const cardGestureRef = useRef<HandCardGesture | null>(null);
  const edgePullRef = useRef<EdgePullGesture | null>(null);
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);

  // Clean out stale selection IDs if cards left the hand
  const handIdSet = new Set(hand.map((c) => c.id));
  const validSelectedIds = selectedIds.filter((id) => handIdSet.has(id));

  const vibrate = (ms: number) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(ms);
    }
  };

  // --- Top Community Edge Bar: Swipe Down OR Tap to Draw ---
  const handleEdgePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    edgePullRef.current = { pointerId: e.pointerId, startY: e.clientY, dy: 0, triggered: false };
  };

  const handleEdgePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pull = edgePullRef.current;
    if (!pull || pull.pointerId !== e.pointerId) return;
    const dy = Math.max(0, Math.min(80, e.clientY - pull.startY));
    pull.dy = dy;
    setEdgePullDy(dy);
    if (dy >= 42 && !pull.triggered) {
      pull.triggered = true;
      vibrate(16);
      onPullFromDrawPile();
    }
  };

  const handleEdgePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const pull = edgePullRef.current;
    if (!pull || pull.pointerId !== e.pointerId) return;
    const wasTap = pull.dy < 10 && !pull.triggered;
    edgePullRef.current = null;
    setEdgePullDy(0);
    if (wasTap) {
      vibrate(10);
      onPullFromDrawPile();
    }
  };

  // --- Hand Card Gestures: Swipe Up, Double-Tap Flip, Tap Multi-Select, Horizontal Reorder ---
  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>, cardId: string) => {
    if (privacyShield) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const gesture: HandCardGesture = {
      pointerId: e.pointerId,
      cardId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      dx: 0,
      dy: 0,
      moved: false,
      readyToSend: false,
    };
    cardGestureRef.current = gesture;
    setActiveCardDrag(gesture);
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const gesture = cardGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    const moved = gesture.moved || Math.hypot(dx, dy) > 8;
    const elapsed = Math.max(16, performance.now() - gesture.startTime);
    const vy = dy / elapsed; // negative when swiping upward
    const readyToSend = dy < -62 || (dy < -28 && vy < -0.55);

    const updated: HandCardGesture = {
      ...gesture,
      dx,
      dy,
      moved,
      readyToSend,
    };
    cardGestureRef.current = updated;
    setActiveCardDrag(updated);
  };

  const handleCardPointerEnd = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const gesture = cardGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    cardGestureRef.current = null;
    setActiveCardDrag(null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (cancelled) return;

    // 1. SWIPE UP -> Send card (or multi-selected bundle!) to Community Table
    if (gesture.readyToSend) {
      const idsToSend = validSelectedIds.includes(gesture.cardId)
        ? validSelectedIds
        : [gesture.cardId];
      const xHint = Math.max(-1, Math.min(1, gesture.dx / 140));
      const yHint = Math.max(-1, Math.min(1, -gesture.dy / 160));
      vibrate(18);
      onSendToCommunity(idsToSend, { xHint, yHint, rotateToSeat });
      setSelectedIds((prev) => prev.filter((id) => !idsToSend.includes(id)));
      return;
    }

    // 2. HORIZONTAL DRAG -> Reorder card left/right in hand
    if (gesture.moved && Math.abs(gesture.dx) > 48 && Math.abs(gesture.dy) < 55) {
      const idx = hand.findIndex((c) => c.id === gesture.cardId);
      if (idx !== -1) {
        const direction = gesture.dx > 0 ? 1 : -1;
        const targetIdx = Math.max(0, Math.min(hand.length - 1, idx + direction));
        if (targetIdx !== idx) {
          const ordered = hand.map((c) => c.id);
          const [movedId] = ordered.splice(idx, 1);
          ordered.splice(targetIdx, 0, movedId!);
          vibrate(8);
          onReorderHand(ordered);
        }
      }
      return;
    }

    // 3. TAP vs DOUBLE-TAP
    if (!gesture.moved) {
      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (prevTap && prevTap.cardId === gesture.cardId && now - prevTap.time < 300) {
        // Double tap -> Flip card face-up / face-down play state!
        lastTapRef.current = null;
        vibrate(14);
        onFlipCard(gesture.cardId);
        // Undo the single-tap selection toggle from the first tap
        setSelectedIds((prev) => prev.filter((id) => id !== gesture.cardId));
      } else {
        lastTapRef.current = { cardId: gesture.cardId, time: now };
        // Single tap -> toggle multi-select lift
        setSelectedIds((prev) =>
          prev.includes(gesture.cardId)
            ? prev.filter((id) => id !== gesture.cardId)
            : [...prev, gesture.cardId],
        );
      }
    }
  };

  const handleSendSelectedButton = () => {
    if (validSelectedIds.length === 0) return;
    vibrate(18);
    onSendToCommunity(validSelectedIds, { rotateToSeat });
    setSelectedIds([]);
  };

  const isLaunchingUp = Boolean(activeCardDrag?.readyToSend);

  return (
    <section
      className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-3xl border bg-slate-950/95 shadow-2xl"
      style={{
        borderColor: isLaunchingUp
          ? accent.hex
          : currentPlayer?.seat
            ? `${accent.hex}66`
            : 'rgba(148,163,184,0.25)',
        boxShadow: isLaunchingUp
          ? `0 0 48px ${accent.hex}`
          : currentPlayer?.seat
            ? `0 0 36px ${accent.glow}`
            : undefined,
      }}
    >
      {/* Top Glowing Community Transfer Edge Bar (Swipe Down to Draw / Release Zone for Swipe Up) */}
      <div
        onPointerDown={handleEdgePointerDown}
        onPointerMove={handleEdgePointerMove}
        onPointerUp={handleEdgePointerUp}
        onPointerCancel={handleEdgePointerUp}
        className="relative flex cursor-pointer touch-none select-none items-center justify-between gap-2 border-b border-slate-800/80 px-4 py-2.5 transition-all"
        style={{
          background: isLaunchingUp
            ? `linear-gradient(180deg, ${accent.glow}, rgba(8,11,18,0.85))`
            : `linear-gradient(180deg, ${accent.hex}22, rgba(8,11,18,0.65))`,
          paddingTop: `${10 + edgePullDy * 0.25}px`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1"
          style={{
            background: `linear-gradient(90deg, transparent, ${accent.hex}, transparent)`,
          }}
        />

        {isLaunchingUp ? (
          <div className="flex w-full items-center justify-center gap-2 text-xs font-bold text-white">
            <ArrowUp className="h-4 w-4 animate-bounce" style={{ color: accent.hex }} />
            <span>{t.tabletop.releaseToSend}</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
              <ArrowDown className="h-3.5 w-3.5" style={{ color: accent.hex }} />
              <span>{t.tabletop.pullDownToDraw}</span>
            </div>
            <span className="rounded-full border border-slate-700 bg-slate-900/90 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-cyan-200">
              {t.tabletop.drawCard} ({drawPileCount})
            </span>
          </>
        )}
      </div>

      {/* Player Header & Hand Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-slate-950"
            style={{ backgroundColor: accent.hex }}
          >
            {currentPlayer?.initials ?? '??'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">{t.tabletop.secretHandTitle}</h2>
              <span className="rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                {hand.length} {t.tabletop.cardsCount}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {currentPlayer?.seat
                ? `${t.tabletop.seatedAt}: ${t.edges[currentPlayer.seat.edge]}`
                : t.tabletop.spectatorBanner}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {wakeLockActive && (
            <span className="hidden items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300 sm:inline-flex">
              <Sun className="h-3 w-3" />
              {t.tabletop.wakeLockOn}
            </span>
          )}

          <button
            type="button"
            onClick={onSortHand}
            disabled={hand.length < 2}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition hover:border-cyan-400/40 hover:text-white disabled:opacity-35"
          >
            <ArrowUpDown className="h-3 w-3 text-cyan-400" />
            {t.tabletop.sortHand}
          </button>

          <button
            type="button"
            onClick={() => setPrivacyShield((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              privacyShield
                ? 'border-violet-400/50 bg-violet-500/20 text-violet-200'
                : 'border-slate-800 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            {privacyShield ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            {privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
          </button>

          <button
            type="button"
            onClick={onToggleSeatPicker}
            className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-400/50 hover:text-white"
          >
            {showSeatPicker ? t.tabletop.closeSeatPicker : t.tabletop.changeSeat}
          </button>

          {currentPlayer?.seat && (
            <button
              type="button"
              onClick={onLeaveSeat}
              title={t.lobby.moveToSpectator}
              className="rounded-lg border border-slate-800 bg-slate-900 p-1 text-slate-400 hover:text-violet-300"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Action Strip */}
      {validSelectedIds.length > 0 && !privacyShield && (
        <div className="mx-4 mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-xs">
          <span className="font-medium text-cyan-200">
            {validSelectedIds.length} {t.tabletop.selectedCount}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:text-white"
            >
              <X className="h-3 w-3" />
              {t.tabletop.clearSelection}
            </button>
            <button
              type="button"
              onClick={handleSendSelectedButton}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition hover:brightness-110"
            >
              <Send className="h-3 w-3" />
              {t.tabletop.sendSelected}
            </button>
          </div>
        </div>
      )}

      {/* Fanned Card Hand Area */}
      <div className="relative my-3 flex min-h-[168px] flex-1 items-center justify-center px-3 py-2">
        {hand.length === 0 ? (
          <div className="flex w-full flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-8 text-center">
            <ArrowDown className="h-6 w-6 text-slate-500" />
            <p className="mt-2 max-w-xs text-xs text-slate-400">{t.tabletop.emptyHandHint}</p>
          </div>
        ) : (
          <div className="flex max-w-full items-end justify-center overflow-x-auto px-6 pb-3 pt-8">
            <div className="flex items-end">
              {hand.map((card, index) => {
                const isDraggingThis = activeCardDrag?.cardId === card.id;
                const isSelected = validSelectedIds.includes(card.id);
                const centerIndex = (hand.length - 1) / 2;
                const fanAngle = Math.max(-18, Math.min(18, (index - centerIndex) * 3.5));
                const fanLiftY = Math.abs(index - centerIndex) * 2.5;

                const tx = isDraggingThis ? activeCardDrag.dx : 0;
                const ty = isDraggingThis
                  ? activeCardDrag.dy - 14
                  : (isSelected ? -16 : 0) + fanLiftY;
                const rot = isDraggingThis ? activeCardDrag.dx * 0.08 : fanAngle;

                return (
                  <div
                    key={card.id}
                    onPointerDown={(e) => handleCardPointerDown(e, card.id)}
                    onPointerMove={handleCardPointerMove}
                    onPointerUp={(e) => handleCardPointerEnd(e, false)}
                    onPointerCancel={(e) => handleCardPointerEnd(e, true)}
                    className={`relative touch-none select-none ${
                      index > 0 ? (hand.length > 7 ? '-ml-9 sm:-ml-7' : '-ml-5 sm:-ml-4') : ''
                    } ${isDraggingThis ? 'z-50 cursor-grabbing' : 'cursor-grab hover:z-40'}`}
                    style={{
                      transform: `translate3d(${tx}px, ${ty}px, 0) rotate(${rot}deg) scale(${
                        (isDraggingThis ? 1.1 : 1) * handCardScale
                      })`,
                      transformOrigin: 'bottom center',
                      transition: isDraggingThis
                        ? 'none'
                        : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <PlayingCard
                      face={card.face}
                      faceUp={card.faceUp}
                      backStyle={card.backStyle}
                      fourColorSuits={fourColorSuits}
                      ownerPeek={true}
                      hiddenPlayLabel={t.tabletop.hiddenPlayBadge}
                      size="md"
                      selected={isSelected}
                      dragging={isDraggingThis}
                      dragAccentId={currentPlayer?.accentId ?? 'cyan'}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Privacy Shield Overlay */}
        {privacyShield && hand.length > 0 && (
          <button
            type="button"
            onClick={() => setPrivacyShield(false)}
            className="absolute inset-2 z-50 flex flex-col items-center justify-center gap-2 rounded-2xl border border-violet-400/40 bg-slate-950/90 backdrop-blur-md transition hover:bg-slate-950/80"
          >
            <EyeOff className="h-6 w-6 text-violet-300" />
            <span className="text-xs font-medium text-violet-200">
              {t.tabletop.privacyTapToReveal}
            </span>
          </button>
        )}
      </div>

      {/* Compact Gesture Legend */}
      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-slate-800/70 bg-slate-950/70 px-3 py-2 text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <ArrowUp className="h-3 w-3 text-cyan-400" />
          {t.tabletop.swipeUpHint}
        </span>
        <span className="inline-flex items-center gap-1">
          <ArrowDown className="h-3 w-3 text-violet-400" />
          {t.tabletop.swipeDownHint}
        </span>
        <span className="inline-flex items-center gap-1">
          <Repeat className="h-3 w-3 text-emerald-400" />
          {t.tabletop.doubleTapHint}
        </span>
      </div>
    </section>
  );
}
