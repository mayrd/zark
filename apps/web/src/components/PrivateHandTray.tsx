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
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { PlayingCard } from './PlayingCard';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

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
  const { play } = useSound();
  const handCardScale = Math.min(1.5, itemScale);
  const accent = getSeatAccent(currentPlayer?.accentId ?? 'amber');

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
    play('card');
    onSendToCommunity(validSelectedIds, { rotateToSeat });
    setSelectedIds([]);
  };

  const isLaunchingUp = Boolean(activeCardDrag?.readyToSend);

  return (
    <section
      className="zark-panel relative flex min-h-[330px] flex-col justify-between overflow-hidden rounded-3xl border-[3px]"
      style={{
        borderColor: isLaunchingUp
          ? accent.hex
          : currentPlayer?.seat
            ? `${accent.hex}aa`
            : 'var(--zark-border)',
        boxShadow: isLaunchingUp
          ? `0 0 42px ${accent.hex}`
          : currentPlayer?.seat
            ? `0 12px 32px ${accent.glow}`
            : undefined,
      }}
    >
      {/* Top Tactile Community Transfer Edge Bar (Swipe Down or Tap to Draw) */}
      <div
        onPointerDown={handleEdgePointerDown}
        onPointerMove={handleEdgePointerMove}
        onPointerUp={handleEdgePointerUp}
        onPointerCancel={handleEdgePointerUp}
        className="relative flex min-h-[58px] cursor-pointer touch-none select-none items-center justify-between gap-2 border-b-2 border-[var(--zark-border)] px-4 py-3 transition-all"
        style={{
          background: isLaunchingUp
            ? `linear-gradient(180deg, ${accent.glow}, transparent)`
            : `linear-gradient(180deg, ${accent.hex}24, transparent)`,
          paddingTop: `${12 + edgePullDy * 0.25}px`,
        }}
      >
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
          style={{ backgroundColor: accent.hex }}
        />

        {isLaunchingUp ? (
          <div className="font-display flex w-full items-center justify-center gap-2 text-base font-bold text-[var(--zark-text)]">
            <ArrowUp className="h-5 w-5 animate-bounce" style={{ color: accent.hex }} />
            <span>{t.tabletop.releaseToSend}</span>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--zark-text)]">
              <ArrowDown className="h-5 w-5" style={{ color: accent.hex }} />
              <span>{t.tabletop.pullDownToDraw}</span>
            </div>
            <span className="btn-tactile-gold rounded-2xl px-3.5 py-1.5 font-mono text-sm font-extrabold">
              {t.tabletop.drawCard} ({drawPileCount})
            </span>
          </>
        )}
      </div>

      {/* Player Header & Generous Hand Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-3.5">
        <div className="flex items-center gap-3">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-white/80 shadow"
            style={{ backgroundColor: accent.hex }}
          >
            <PlayerAvatarIcon avatarId={currentPlayer?.avatarId} className="h-8 w-8" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--zark-text)]">
                {t.tabletop.secretHandTitle}
              </h2>
              <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-0.5 font-mono text-xs font-extrabold text-[var(--zark-text)]">
                {hand.length} {t.tabletop.cardsCount}
              </span>
            </div>
            <p className="text-sm font-medium text-[var(--zark-text-muted)]">
              {currentPlayer?.seat
                ? `${t.tabletop.seatedAt}: ${t.edges[currentPlayer.seat.edge]}`
                : t.tabletop.spectatorBanner}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wakeLockActive && (
            <span className="hidden items-center gap-1.5 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-400 sm:inline-flex">
              <Sun className="h-4 w-4" />
              {t.tabletop.wakeLockOn}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onSortHand();
            }}
            disabled={hand.length < 2}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold disabled:opacity-35"
          >
            <ArrowUpDown className="h-4 w-4 text-[var(--zark-accent)]" />
            {t.tabletop.sortHand}
          </button>

          <button
            type="button"
            onClick={() => {
              play('tap');
              setPrivacyShield((v) => !v);
            }}
            className={`btn-tactile inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold ${
              privacyShield ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            {privacyShield ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            {privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
          </button>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onToggleSeatPicker();
            }}
            className="btn-tactile btn-tactile-surface min-h-[46px] rounded-2xl px-3.5 py-2 text-sm font-bold"
          >
            {showSeatPicker ? t.tabletop.closeSeatPicker : t.tabletop.changeSeat}
          </button>

          {currentPlayer?.seat && (
            <button
              type="button"
              onClick={onLeaveSeat}
              title={t.lobby.moveToSpectator}
              className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            >
              <Eye className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Multi-Select Action Strip */}
      {validSelectedIds.length > 0 && !privacyShield && (
        <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-2.5 text-sm">
          <span className="font-display text-base font-bold text-[var(--zark-text)]">
            {validSelectedIds.length} {t.tabletop.selectedCount}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-bold"
            >
              <X className="h-4 w-4" />
              {t.tabletop.clearSelection}
            </button>
            <button
              type="button"
              onClick={handleSendSelectedButton}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-1.5 text-sm font-extrabold"
            >
              <Send className="h-4 w-4" />
              {t.tabletop.sendSelected}
            </button>
          </div>
        </div>
      )}

      {/* Fanned Card Hand Area */}
      <div className="relative my-3 flex min-h-[190px] flex-1 items-center justify-center px-3 py-2">
        {hand.length === 0 ? (
          <div className="flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/50 px-5 py-9 text-center">
            <ArrowDown className="h-7 w-7 text-[var(--zark-accent)]" />
            <p className="mt-2 max-w-xs text-base font-semibold text-[var(--zark-text-muted)]">
              {t.tabletop.emptyHandHint}
            </p>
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
                  : (isSelected ? -18 : 0) + fanLiftY;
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
                      dragAccentId={currentPlayer?.accentId ?? 'amber'}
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
            className="absolute inset-2 z-50 flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)]/95 backdrop-blur-md transition hover:brightness-105"
          >
            <EyeOff className="h-9 w-9 text-[var(--zark-accent)]" />
            <span className="font-display text-lg font-bold text-[var(--zark-text)]">
              {t.tabletop.privacyTapToReveal}
            </span>
          </button>
        )}
      </div>

      {/* Readable All-Ages Gesture Legend */}
      <div className="flex flex-wrap items-center justify-center gap-3 border-t-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 px-4 py-2.5 text-sm font-semibold text-[var(--zark-text-muted)]">
        <span className="inline-flex items-center gap-1.5">
          <ArrowUp className="h-4 w-4 text-[var(--zark-accent)]" />
          {t.tabletop.swipeUpHint}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ArrowDown className="h-4 w-4 text-[var(--zark-secondary)]" />
          {t.tabletop.swipeDownHint}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Repeat className="h-4 w-4 text-rose-400" />
          {t.tabletop.doubleTapHint}
        </span>
      </div>
    </section>
  );
}
