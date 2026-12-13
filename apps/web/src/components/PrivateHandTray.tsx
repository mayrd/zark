import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GalleryHorizontalEnd,
  LayoutGrid,
  MapPin,
  Minus,
  Plus,
  Send,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import {
  getSeatAccent,
  type CardFace,
  type GamePackId,
  type PrivateHandCard,
  type RoomPlayer,
} from '@zark/shared';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import type { TranslationDict } from '../i18n/types';
import { PlayingCard } from './PlayingCard';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

export interface PrivateHandTrayProps {
  currentPlayer: RoomPlayer | null;
  hand: PrivateHandCard[];
  drawPileCount: number;
  fourColorSuits: boolean;
  wakeLockActive?: boolean;
  showSeatPicker: boolean;
  rotateToSeat: boolean;
  /** True when rendered in Split Mode or compact landscape alongside CommunityTableSurface */
  compact?: boolean;
  activeGameId?: GamePackId;
  /** Live turn state for the always-visible Turn pill & Hand-mode turn runway controls */
  turnPlayer?: RoomPlayer | null;
  turnDirection?: 1 | -1;
  roundNumber?: number;
  canAdvanceTurn?: boolean;
  canReverseDirection?: boolean;
  onAdvanceTurn?: () => void;
  onReverseDirection?: () => void;
  canUndoLastSend?: boolean;
  undoCount?: number;
  onUndoLastSend?: () => void;
  turnPulseActive?: boolean;
  /** Wizard bid quick-display & quick-set controls */
  isWizardMode?: boolean;
  myBid?: number | null;
  myTricks?: number;
  onSetMyBid?: (bid: number | null) => void;
  onOpenScoreboard?: () => void;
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

type CardGesturePhase = 'pending' | 'vertical-throw' | 'mouse-scroll';
type HandLayoutMode = 'strip' | 'rows';

interface HandCardGesture {
  pointerId: number;
  pointerType: string;
  cardId: string;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  startTime: number;
  dx: number;
  dy: number;
  phase: CardGesturePhase;
  readyToSend: boolean;
  scrollStartLeft: number;
}

interface EdgePullGesture {
  pointerId: number;
  startY: number;
  dy: number;
  triggered: boolean;
}

interface ScrollMetrics {
  scrollLeft: number;
  maxScroll: number;
  clientWidth: number;
  scrollWidth: number;
}

const HAND_LAYOUT_STORAGE_KEY = 'zark.pref.handLayout';

const SUIT_GLYPH = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
} as const;

function loadHandLayoutPref(): HandLayoutMode {
  if (typeof window === 'undefined') return 'strip';
  try {
    return window.localStorage.getItem(HAND_LAYOUT_STORAGE_KEY) === 'rows' ? 'rows' : 'strip';
  } catch {
    return 'strip';
  }
}

function getCardAriaLabel(card: PrivateHandCard, t: TranslationDict): string {
  const face: CardFace = card.face;
  let faceLabel: string;
  switch (face.kind) {
    case 'standard':
      faceLabel = `${face.rank}${SUIT_GLYPH[face.suit]}`;
      break;
    case 'wizard':
      faceLabel = t.ux.wizardCard;
      break;
    case 'jester':
      faceLabel = t.ux.jesterCard;
      break;
    case 'joker':
      faceLabel = t.ux.jokerCard;
      break;
    case 'color': {
      const colorMap = {
        red: t.ux.cornerRed,
        blue: t.ux.cornerBlue,
        green: t.ux.cornerGreen,
        yellow: t.ux.cornerYellow,
        wild: '★',
      } as const;
      faceLabel = `${colorMap[face.color]} ${face.value}`;
      break;
    }
  }
  return card.faceUp ? faceLabel : `${faceLabel} (${t.tabletop.hiddenPlayBadge})`;
}

function useIsCompactLandscapeHeight(): boolean {
  const [compactLandscape, setCompactLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(max-height: 460px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(max-height: 460px)');
    const onChange = (event: MediaQueryListEvent) => setCompactLandscape(event.matches);
    setCompactLandscape(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return compactLandscape;
}

export function PrivateHandTray({
  currentPlayer,
  hand,
  drawPileCount,
  fourColorSuits,
  showSeatPicker,
  rotateToSeat,
  compact = false,
  activeGameId,
  turnPlayer = null,
  turnDirection = 1,
  roundNumber = 1,
  canAdvanceTurn = false,
  canReverseDirection = false,
  onAdvanceTurn,
  onReverseDirection,
  canUndoLastSend = false,
  undoCount = 0,
  onUndoLastSend,
  turnPulseActive = false,
  isWizardMode = false,
  myBid = null,
  myTricks = 0,
  onSetMyBid,
  onOpenScoreboard,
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
  const isCompactLandscape = useIsCompactLandscapeHeight();
  const accent = getSeatAccent(currentPlayer?.accentId ?? 'amber');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [recentCardIds, setRecentCardIds] = useState<string[]>([]);
  const [privacyShield, setPrivacyShield] = useState(false);
  const [bidEditorOpen, setBidEditorOpen] = useState(false);
  const [layoutMode, setLayoutMode] = useState<HandLayoutMode>(() => loadHandLayoutPref());
  const [activeCardDrag, setActiveCardDrag] = useState<HandCardGesture | null>(null);
  const [edgePullDy, setEdgePullDy] = useState(0);
  const [cardAreaWidth, setCardAreaWidth] = useState(340);
  const [scrollMetrics, setScrollMetrics] = useState<ScrollMetrics>({
    scrollLeft: 0,
    maxScroll: 0,
    clientWidth: 0,
    scrollWidth: 0,
  });

  const cardAreaRef = useRef<HTMLDivElement | null>(null);
  const handScrollRef = useRef<HTMLDivElement | null>(null);
  const scrubberTrackRef = useRef<HTMLDivElement | null>(null);
  const cardGestureRef = useRef<HandCardGesture | null>(null);
  const edgePullRef = useRef<EdgePullGesture | null>(null);
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);
  const scrubberDragPointerRef = useRef<number | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const autoScrollRaf1Ref = useRef<number | null>(null);
  const autoScrollRaf2Ref = useRef<number | null>(null);
  const prevHandMetaRef = useRef<{ key: string; ids: Set<string> } | null>(null);
  const recentTimerRef = useRef<number | null>(null);

  // Close bid editor if leaving Wizard mode or unseating
  useEffect(() => {
    if (!isWizardMode || !currentPlayer?.seat) {
      setBidEditorOpen(false);
    }
  }, [isWizardMode, currentPlayer?.seat]);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) {
        window.cancelAnimationFrame(scrollRafRef.current);
      }
      if (autoScrollRaf1Ref.current !== null) {
        window.cancelAnimationFrame(autoScrollRaf1Ref.current);
      }
      if (autoScrollRaf2Ref.current !== null) {
        window.cancelAnimationFrame(autoScrollRaf2Ref.current);
      }
      if (recentTimerRef.current !== null) {
        window.clearTimeout(recentTimerRef.current);
      }
    };
  }, []);

  // Clean out stale selection IDs if cards left the hand
  const handIdSet = new Set(hand.map((c) => c.id));
  const validSelectedIds = selectedIds.filter((id) => handIdSet.has(id));
  const singleSelectedId = validSelectedIds.length === 1 ? validSelectedIds[0] : null;
  const singleSelectedIndex = singleSelectedId
    ? hand.findIndex((c) => c.id === singleSelectedId)
    : -1;

  // Layout mode: optional 2-row overview when holding >= 7 cards
  const effectiveLayout: HandLayoutMode = hand.length >= 7 ? layoutMode : 'strip';

  // Hero Card Sizing & Zero-Clip Geometry Math (monotonic across itemScale 0.75..2.0)
  const isTightHeight = Boolean(compact || isCompactLandscape);
  const isFullHandPortrait = !compact && !isCompactLandscape;
  const cardSize: 'sm' | 'md' | 'lg' = isCompactLandscape
    ? 'sm'
    : effectiveLayout === 'rows'
      ? compact
        ? 'sm'
        : 'lg'
      : compact
        ? 'md'
        : 'lg';

  const baseCardW = cardSize === 'sm' ? 66 : cardSize === 'md' ? 86 : 104;
  const baseCardH = cardSize === 'sm' ? 92 : cardSize === 'md' ? 120 : 144;

  const handCardScale = isCompactLandscape
    ? itemScale <= 1
      ? Math.max(0.75, itemScale)
      : Math.min(1.3, 1 + (itemScale - 1) * 0.3)
    : compact
      ? itemScale <= 1
        ? Math.max(0.75, itemScale)
        : Math.min(1.26, 1 + (itemScale - 1) * 0.26)
      : effectiveLayout === 'rows'
        ? itemScale <= 1
          ? Math.max(0.8, itemScale * 1.05)
          : Math.min(1.35, 1.05 + (itemScale - 1) * 0.3)
        : itemScale <= 1
          ? Math.max(1.05, itemScale * 1.42)
          : Math.min(2.0, 1.42 + (itemScale - 1) * 0.58);

  const scaledW = baseCardW * handCardScale;
  const scaledH = baseCardH * handCardScale;
  const selectedLiftPx = effectiveLayout === 'rows' ? (isTightHeight ? 10 : 12) : isTightHeight ? 14 : 20;

  // Flatten card fan cleanly when holding > 6 cards (or 2 rows) so rank+suit indices align cleanly while browsing
  const useGentleFan = effectiveLayout === 'strip' && hand.length <= 6;
  const maxFanAngleDeg = useGentleFan ? 9 : 0;
  const maxFanRad = (maxFanAngleDeg * Math.PI) / 180;
  const fanStepDeg = useGentleFan ? 2.8 : 0;
  const maxFanDrop = useGentleFan ? Math.min(7, ((hand.length - 1) / 2) * 1.2) : 0;

  // Exact corner excursion for a scaledW x scaledH box rotated ±maxFanRad around bottom-center
  const rotExtraTop = Math.max(
    0,
    (scaledW / 2) * Math.sin(maxFanRad) - scaledH * (1 - Math.cos(maxFanRad)),
  );
  const rotExtraBottom = (scaledW / 2) * Math.sin(maxFanRad);
  const rotExtraX = Math.max(0, scaledH * Math.sin(maxFanRad));

  const scrollerPaddingTop = Math.ceil(selectedLiftPx + rotExtraTop + (compact ? 6 : 10));
  const scrollerPaddingBottom = Math.ceil(maxFanDrop + rotExtraBottom + (compact ? 4 : 8));
  const scrollerPaddingX = Math.ceil(rotExtraX + 14);
  const requiredCardAreaMinHeight =
    hand.length > 0 && effectiveLayout === 'strip'
      ? Math.ceil(scaledH + scrollerPaddingTop + scrollerPaddingBottom + 2)
      : 0;

  // Smart overlap preserving generous exposed horizontal tap strip on every card
  const minExposedStrip = isFullHandPortrait
    ? Math.round(54 * Math.max(0.85, Math.min(1.25, handCardScale / 1.42)))
    : Math.round((isCompactLandscape ? 42 : 46) * Math.max(0.85, Math.min(1.35, handCardScale)));
  const desiredOverlap =
    hand.length <= 5
      ? Math.round(scaledW * 0.12)
      : hand.length <= 8
        ? Math.round(scaledW * 0.36)
        : Math.round(scaledW * (isFullHandPortrait ? 0.56 : 0.54));
  const maxOverlap = Math.max(0, Math.round(scaledW - Math.min(scaledW, minExposedStrip)));
  const overlapPx = Math.min(desiredOverlap, maxOverlap);

  const syncScrollMetrics = useCallback(() => {
    const el = handScrollRef.current;
    if (!el) {
      setScrollMetrics((prev) =>
        prev.maxScroll === 0 && prev.scrollLeft === 0
          ? prev
          : { scrollLeft: 0, maxScroll: 0, clientWidth: 0, scrollWidth: 0 },
      );
      return;
    }
    const maxScroll = Math.max(0, Math.round(el.scrollWidth - el.clientWidth));
    const scrollLeft = Math.max(0, Math.min(maxScroll, Math.round(el.scrollLeft)));
    const clientWidth = Math.round(el.clientWidth);
    const scrollWidth = Math.round(el.scrollWidth);
    setScrollMetrics((prev) => {
      if (
        prev.scrollLeft === scrollLeft &&
        prev.maxScroll === maxScroll &&
        prev.clientWidth === clientWidth &&
        prev.scrollWidth === scrollWidth
      ) {
        return prev;
      }
      return { scrollLeft, maxScroll, clientWidth, scrollWidth };
    });
  }, []);

  // Measure card area width for crisp 2-row overlap & scrubber tracking
  useEffect(() => {
    const areaEl = cardAreaRef.current;
    if (!areaEl) return;

    const updateSizes = () => {
      const w = Math.round(areaEl.clientWidth);
      if (w > 0) setCardAreaWidth(w);
      syncScrollMetrics();
    };
    updateSizes();

    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateSizes);
      ro.observe(areaEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateSizes);
    return () => window.removeEventListener('resize', updateSizes);
  }, [syncScrollMetrics]);

  // Keep scroll metrics synced immediately when hand count / layout / card scale changes
  useLayoutEffect(() => {
    syncScrollMetrics();
  }, [hand.length, effectiveLayout, scaledW, overlapPx, syncScrollMetrics]);

  // Translate vertical mouse-wheel / trackpad scroll into horizontal scrolling over strip hands
  useEffect(() => {
    const scroller = handScrollRef.current;
    if (!scroller || effectiveLayout !== 'strip' || hand.length === 0) return;

    const onWheel = (e: WheelEvent) => {
      if (scroller.scrollWidth <= scroller.clientWidth + 2) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.deltaY !== 0) {
        const prev = scroller.scrollLeft;
        const max = scroller.scrollWidth - scroller.clientWidth;
        const next = Math.max(0, Math.min(max, prev + e.deltaY));
        if (next !== prev) {
          e.preventDefault();
          scroller.scrollLeft = next;
          syncScrollMetrics();
        }
      }
    };

    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [effectiveLayout, hand.length, syncScrollMetrics]);

  // Clear newly-drawn highlight badge on cards once selected or removed
  useEffect(() => {
    if (recentCardIds.length === 0) return;
    const validRecent = recentCardIds.filter(
      (id) => hand.some((c) => c.id === id) && !selectedIds.includes(id),
    );
    if (validRecent.length !== recentCardIds.length) {
      setRecentCardIds(validRecent);
    }
  }, [hand, recentCardIds, selectedIds]);

  // Highlight & smoothly auto-scroll newly drawn / recalled cards into view (ignoring opening deals)
  useEffect(() => {
    const handKey = `${activeGameId ?? 'game'}:${roundNumber}`;
    const currIds = new Set(hand.map((c) => c.id));
    const prev = prevHandMetaRef.current;
    prevHandMetaRef.current = { key: handKey, ids: currIds };

    if (!prev || prev.key !== handKey) {
      setRecentCardIds([]);
      return;
    }

    const added = hand.filter((c) => !prev.ids.has(c.id)).map((c) => c.id);
    if (added.length === 0 || added.length > 3) {
      return;
    }

    setRecentCardIds(added);
    if (recentTimerRef.current !== null) {
      window.clearTimeout(recentTimerRef.current);
    }
    recentTimerRef.current = window.setTimeout(() => {
      recentTimerRef.current = null;
      setRecentCardIds([]);
    }, 2600);

    const targetCardId = added[added.length - 1]!;
    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const scrollBehavior: ScrollBehavior = reducedMotion ? 'auto' : 'smooth';

    if (autoScrollRaf1Ref.current !== null) {
      window.cancelAnimationFrame(autoScrollRaf1Ref.current);
      autoScrollRaf1Ref.current = null;
    }
    if (autoScrollRaf2Ref.current !== null) {
      window.cancelAnimationFrame(autoScrollRaf2Ref.current);
      autoScrollRaf2Ref.current = null;
    }

    autoScrollRaf1Ref.current = window.requestAnimationFrame(() => {
      autoScrollRaf1Ref.current = null;
      autoScrollRaf2Ref.current = window.requestAnimationFrame(() => {
        autoScrollRaf2Ref.current = null;
        if (effectiveLayout === 'strip' && handScrollRef.current) {
          const scroller = handScrollRef.current;
          const cardEl = scroller.querySelector<HTMLElement>(
            `[data-hand-card-id="${targetCardId}"]`,
          );
          const isTailCard = hand[hand.length - 1]?.id === targetCardId;
          if (isTailCard) {
            const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
            if (maxScroll > 0) {
              scroller.scrollTo({ left: maxScroll, behavior: scrollBehavior });
            }
          } else if (cardEl) {
            cardEl.scrollIntoView({ behavior: scrollBehavior, inline: 'end', block: 'nearest' });
          }
          syncScrollMetrics();
        } else if (effectiveLayout === 'rows' && cardAreaRef.current) {
          const cardEl = cardAreaRef.current.querySelector<HTMLElement>(
            `[data-hand-card-id="${targetCardId}"]`,
          );
          cardEl?.scrollIntoView({ behavior: scrollBehavior, inline: 'end', block: 'nearest' });
        }
      });
    });
  }, [activeGameId, effectiveLayout, hand, roundNumber, syncScrollMetrics]);

  const vibrate = (ms: number) => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(ms);
    }
  };

  const togglePrivacyShield = () => {
    play('tap');
    setPrivacyShield((prev) => {
      const next = !prev;
      if (next) {
        cardGestureRef.current = null;
        setActiveCardDrag(null);
      }
      return next;
    });
  };

  const toggleHandLayout = () => {
    play('tap');
    setLayoutMode((prev) => {
      const next: HandLayoutMode = prev === 'strip' ? 'rows' : 'strip';
      try {
        window.localStorage.setItem(HAND_LAYOUT_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Optional downward swipe-to-draw on top status hairline
  const handleHeaderPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!currentPlayer?.seat || drawPileCount <= 0) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, input, [role="button"]')) return;

    edgePullRef.current = { pointerId: e.pointerId, startY: e.clientY, dy: 0, triggered: false };
  };

  const handleHeaderPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const pull = edgePullRef.current;
    if (!pull || pull.pointerId !== e.pointerId) return;
    const dy = Math.max(0, Math.min(72, e.clientY - pull.startY));
    pull.dy = dy;
    setEdgePullDy(dy);
    if (dy >= 42 && !pull.triggered) {
      pull.triggered = true;
      play('card');
      vibrate(16);
      onPullFromDrawPile();
    }
  };

  const handleHeaderPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const pull = edgePullRef.current;
    if (!pull || pull.pointerId !== e.pointerId) return;
    edgePullRef.current = null;
    setEdgePullDy(0);
  };

  const handleScrollerScroll = () => {
    const scroller = handScrollRef.current;
    const gesture = cardGestureRef.current;
    if (
      scroller &&
      gesture &&
      gesture.phase === 'pending' &&
      Math.abs(scroller.scrollLeft - gesture.scrollStartLeft) > 2
    ) {
      cardGestureRef.current = null;
    }

    if (scrollRafRef.current === null) {
      scrollRafRef.current = window.requestAnimationFrame(() => {
        scrollRafRef.current = null;
        syncScrollMetrics();
      });
    }
  };

  // Interactive drag scrubber mapping 1:1 to scrollLeft across entire hand
  const applyScrubberClientX = (clientX: number) => {
    const track = scrubberTrackRef.current;
    const scroller = handScrollRef.current;
    if (!track || !scroller) return;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return;
    const maxScroll = Math.max(0, scroller.scrollWidth - scroller.clientWidth);
    if (maxScroll <= 0) return;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    scroller.scrollLeft = ratio * maxScroll;
    syncScrollMetrics();
  };

  const handleScrubberPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    scrubberDragPointerRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    applyScrubberClientX(e.clientX);
  };

  const handleScrubberPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubberDragPointerRef.current !== e.pointerId) return;
    applyScrubberClientX(e.clientX);
  };

  const handleScrubberPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    if (scrubberDragPointerRef.current !== e.pointerId) return;
    scrubberDragPointerRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  // Scroll-first card gestures: native touch-pan-x horizontal scrolling, steep upward throw via drag ghost, tap select, double-tap flip
  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>, cardId: string) => {
    if (privacyShield) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    const gesture: HandCardGesture = {
      pointerId: e.pointerId,
      pointerType: e.pointerType,
      cardId,
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
      startTime: performance.now(),
      dx: 0,
      dy: 0,
      phase: 'pending',
      readyToSend: false,
      scrollStartLeft: handScrollRef.current?.scrollLeft ?? 0,
    };
    cardGestureRef.current = gesture;
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const gesture = cardGestureRef.current;
    if (!gesture || gesture.pointerId !== e.pointerId) return;

    // Immediately yield if browser already started scrolling horizontally
    if (
      gesture.phase === 'pending' &&
      handScrollRef.current &&
      Math.abs(handScrollRef.current.scrollLeft - gesture.scrollStartLeft) > 2
    ) {
      cardGestureRef.current = null;
      return;
    }

    const dx = e.clientX - gesture.startX;
    const dy = e.clientY - gesture.startY;
    gesture.dx = dx;
    gesture.dy = dy;
    gesture.currentX = e.clientX;
    gesture.currentY = e.clientY;

    if (gesture.phase === 'pending') {
      if (Math.hypot(dx, dy) < 10) return;

      // Deliberate steep upward vertical throw -> fly card out of scrollport (never hijacks diagonal horizontal swipes!)
      if (dy < -28 && Math.abs(dy) > Math.abs(dx) * 1.85) {
        gesture.phase = 'vertical-throw';
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore
        }
        const elapsed = Math.max(16, performance.now() - gesture.startTime);
        const vy = dy / elapsed;
        gesture.readyToSend = dy < -56 || (dy < -32 && vy < -0.5);
        setActiveCardDrag({ ...gesture });
        return;
      }

      // Horizontal drag intent
      if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) {
        if (gesture.pointerType === 'mouse' && effectiveLayout === 'strip') {
          gesture.phase = 'mouse-scroll';
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore
          }
          if (handScrollRef.current) {
            handScrollRef.current.scrollLeft = gesture.scrollStartLeft - dx;
            syncScrollMetrics();
          }
        } else {
          // Touch/pen (or 2-row container): yield cleanly to native touch-pan-x scrolling
          cardGestureRef.current = null;
        }
        return;
      }

      // Downward cancel
      if (dy > 18 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        cardGestureRef.current = null;
      }
      return;
    }

    if (gesture.phase === 'vertical-throw') {
      const elapsed = Math.max(16, performance.now() - gesture.startTime);
      const vy = dy / elapsed;
      gesture.readyToSend = dy < -56 || (dy < -32 && vy < -0.5);
      setActiveCardDrag({ ...gesture });
      return;
    }

    if (gesture.phase === 'mouse-scroll' && handScrollRef.current) {
      handScrollRef.current.scrollLeft = gesture.scrollStartLeft - dx;
      syncScrollMetrics();
    }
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

    if (cancelled || gesture.phase === 'mouse-scroll') return;

    if (gesture.phase === 'vertical-throw') {
      if (gesture.readyToSend) {
        const idsToSend = validSelectedIds.includes(gesture.cardId)
          ? validSelectedIds
          : [gesture.cardId];
        const xHint = Math.max(-1, Math.min(1, gesture.dx / 140));
        const yHint = Math.max(-1, Math.min(1, -gesture.dy / 160));
        play('card');
        vibrate(18);
        onSendToCommunity(idsToSend, { xHint, yHint, rotateToSeat });
        setSelectedIds((prev) => prev.filter((id) => !idsToSend.includes(id)));
      }
      return;
    }

    // Ignore tap if horizontal scroll moved noticeably
    if (
      handScrollRef.current &&
      Math.abs(handScrollRef.current.scrollLeft - gesture.scrollStartLeft) > 4
    ) {
      return;
    }

    // Clean tap vs double-tap
    const now = Date.now();
    const prevTap = lastTapRef.current;
    if (prevTap && prevTap.cardId === gesture.cardId && now - prevTap.time < 380) {
      lastTapRef.current = null;
      play('flip');
      vibrate(14);
      onFlipCard(gesture.cardId);
      setSelectedIds((prev) => prev.filter((id) => id !== gesture.cardId));
    } else {
      lastTapRef.current = { cardId: gesture.cardId, time: now };
      play('tap');
      setSelectedIds((prev) =>
        prev.includes(gesture.cardId)
          ? prev.filter((id) => id !== gesture.cardId)
          : [...prev, gesture.cardId],
      );
    }
  };

  const handleCardKeyDown = (e: KeyboardEvent<HTMLDivElement>, cardId: string) => {
    if (privacyShield) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      play('tap');
      setSelectedIds((prev) =>
        prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
      );
    }
  };

  const handleMoveSelectedCard = (delta: -1 | 1) => {
    if (singleSelectedIndex < 0) return;
    const targetIndex = singleSelectedIndex + delta;
    if (targetIndex < 0 || targetIndex >= hand.length) return;
    const ordered = hand.map((c) => c.id);
    const [movedId] = ordered.splice(singleSelectedIndex, 1);
    if (!movedId) return;
    ordered.splice(targetIndex, 0, movedId);
    play('tap');
    vibrate(10);
    onReorderHand(ordered);

    window.requestAnimationFrame(() => {
      const cardEl = handScrollRef.current?.querySelector<HTMLElement>(
        `[data-hand-card-id="${movedId}"]`,
      );
      cardEl?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    });
  };

  const handleSendSelectedButton = () => {
    if (validSelectedIds.length === 0 || privacyShield) return;
    vibrate(18);
    play('card');
    onSendToCommunity(validSelectedIds, { rotateToSeat });
    setSelectedIds([]);
  };

  const recentCardIdSet = new Set(recentCardIds);
  const selectedCards = hand.filter((c) => validSelectedIds.includes(c.id));
  const allSelectedFaceDown =
    selectedCards.length > 0 && selectedCards.every((c) => !c.faceUp);
  const showRunwayBar =
    !compact &&
    !privacyShield &&
    Boolean(
      (canAdvanceTurn && onAdvanceTurn) ||
        (canReverseDirection && onReverseDirection) ||
        (canUndoLastSend && onUndoLastSend),
    );

  const handleToggleSelectedFaceDown = () => {
    if (selectedCards.length === 0 || privacyShield) return;
    const makeFaceDown = !allSelectedFaceDown;
    play('flip');
    vibrate(12);
    for (const card of selectedCards) {
      if (makeFaceDown && card.faceUp) {
        onFlipCard(card.id);
      } else if (!makeFaceDown && !card.faceUp) {
        onFlipCard(card.id);
      }
    }
  };

  const handleDrawButton = () => {
    if (!currentPlayer?.seat || drawPileCount <= 0) return;
    vibrate(12);
    play('card');
    onPullFromDrawPile();
  };

  const handleAdjustWizardBid = (delta: -1 | 1) => {
    if (!onSetMyBid) return;
    const maxBid = Math.max(1, roundNumber);
    const base = myBid === null || myBid === undefined ? 0 : myBid;
    const next = Math.max(0, Math.min(maxBid, base + delta));
    play('tap');
    onSetMyBid(next);
  };

  const isLaunchingUp = Boolean(activeCardDrag?.readyToSend);
  const isMyTurn = Boolean(turnPlayer && currentPlayer && turnPlayer.id === currentPlayer.id);
  const turnAccent = turnPlayer ? getSeatAccent(turnPlayer.accentId) : null;
  const dragCard = activeCardDrag
    ? (hand.find((c) => c.id === activeCardDrag.cardId) ?? null)
    : null;
  const dragBundleCount =
    activeCardDrag && validSelectedIds.includes(activeCardDrag.cardId)
      ? validSelectedIds.length
      : 1;

  const canScroll = effectiveLayout === 'strip' && scrollMetrics.maxScroll > 4;
  const canScrollLeft = canScroll && scrollMetrics.scrollLeft > 4;
  const canScrollRight = canScroll && scrollMetrics.scrollLeft < scrollMetrics.maxScroll - 4;
  const scrubberThumbPct =
    canScroll && scrollMetrics.scrollWidth > 0
      ? Math.max(16, Math.min(82, (scrollMetrics.clientWidth / scrollMetrics.scrollWidth) * 100))
      : 100;
  const scrubberProgress =
    canScroll && scrollMetrics.maxScroll > 0
      ? scrollMetrics.scrollLeft / scrollMetrics.maxScroll
      : 0;
  const scrubberLeftPct = scrubberProgress * (100 - scrubberThumbPct);

  // 2-row split computation when hand >= 7 and user selected 'rows'
  const splitRowIndex = Math.ceil(hand.length / 2);
  const handRows =
    effectiveLayout === 'rows' ? [hand.slice(0, splitRowIndex), hand.slice(splitRowIndex)] : [hand];

  const computeRowOverlap = (rowLen: number) => {
    if (rowLen <= 1) return 0;
    const targetTrackW = Math.max(180, cardAreaWidth - 22);
    const neededStep = (targetTrackW - scaledW) / Math.max(1, rowLen - 1);
    const computed = Math.round(scaledW - neededStep);
    return Math.max(
      Math.round(scaledW * 0.1),
      Math.min(Math.round(scaledW - Math.min(scaledW * 0.55, 34)), computed),
    );
  };

  const renderCardButton = (card: PrivateHandCard, index: number, totalCount: number, rowOverlapPx: number, enableFan: boolean) => {
    const isDraggingThis =
      activeCardDrag?.phase === 'vertical-throw' && activeCardDrag.cardId === card.id;
    const isSelected = validSelectedIds.includes(card.id);
    const isRecentlyDrawn = !isSelected && !isDraggingThis && recentCardIdSet.has(card.id);
    const centerIndex = (totalCount - 1) / 2;
    const fanAngle = enableFan
      ? Math.max(-maxFanAngleDeg, Math.min(maxFanAngleDeg, (index - centerIndex) * fanStepDeg))
      : 0;
    const fanDropY = enableFan
      ? Math.min(maxFanDrop, Math.abs(index - centerIndex) * 1.2)
      : 0;
    const ty = isSelected ? -selectedLiftPx : fanDropY;

    return (
      <div
        key={card.id}
        role="button"
        tabIndex={privacyShield ? -1 : 0}
        aria-pressed={isSelected}
        aria-label={getCardAriaLabel(card, t)}
        data-hand-card-id={card.id}
        data-selected={isSelected ? 'true' : 'false'}
        data-newly-drawn={isRecentlyDrawn ? 'true' : undefined}
        onPointerDown={(e) => handleCardPointerDown(e, card.id)}
        onPointerMove={handleCardPointerMove}
        onPointerUp={(e) => handleCardPointerEnd(e, false)}
        onPointerCancel={(e) => handleCardPointerEnd(e, true)}
        onKeyDown={(e) => handleCardKeyDown(e, card.id)}
        className={`relative flex shrink-0 touch-pan-x select-none items-end justify-center focus-visible:z-50 ${
          isDraggingThis
            ? 'opacity-30'
            : isSelected
              ? 'z-30 cursor-pointer'
              : 'cursor-pointer hover:z-40'
        }`}
        style={{
          width: `${Math.round(scaledW)}px`,
          height: `${Math.round(scaledH)}px`,
          marginLeft: index > 0 ? `${-rowOverlapPx}px` : undefined,
          transform: `translate3d(0, ${ty}px, 0) rotate(${fanAngle}deg)`,
          transformOrigin: 'bottom center',
          transition: isDraggingThis
            ? 'none'
            : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease',
        }}
      >
        <div
          style={{
            transform: `scale(${handCardScale})`,
            transformOrigin: 'bottom center',
          }}
        >
          <PlayingCard
            face={card.face}
            faceUp={card.faceUp}
            backStyle={card.backStyle}
            fourColorSuits={fourColorSuits}
            ownerPeek={true}
            hiddenPlayLabel={t.tabletop.hiddenPlayBadge}
            size={cardSize}
            selected={isSelected}
            newlyDrawn={isRecentlyDrawn}
            newBadgeLabel={t.ux.newCardBadge}
            dragging={isDraggingThis}
            dragAccentId={currentPlayer?.accentId ?? 'amber'}
          />
        </div>
      </div>
    );
  };

  return (
    <section
      data-private-hand-tray="true"
      className="zark-panel relative flex grow shrink-0 flex-col justify-between overflow-x-hidden rounded-2xl border-[3px] sm:rounded-3xl"
      style={{
        borderColor: isLaunchingUp
          ? accent.hex
          : currentPlayer?.seat
            ? `${accent.hex}aa`
            : 'var(--zark-border)',
        boxShadow: isLaunchingUp
          ? `0 0 36px ${accent.hex}`
          : currentPlayer?.seat
            ? `0 10px 28px ${accent.glow}`
            : undefined,
      }}
    >
      {/* Top Team Color Accent Line */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-1 rounded-t-[13px] sm:rounded-t-[21px]"
        style={{ backgroundColor: accent.hex }}
      />

      {/* Slim Single-Line Status Hairline (~30px, zero layout jump via absolute throw overlay) */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerEnd}
        onPointerCancel={handleHeaderPointerEnd}
        className="relative flex min-h-[34px] shrink-0 items-center justify-between gap-2 rounded-t-[13px] border-b border-[var(--zark-border)] px-2.5 py-1 transition-colors sm:rounded-t-[21px] sm:px-3"
        style={{
          background: `linear-gradient(180deg, ${accent.hex}18, transparent)`,
          paddingTop: edgePullDy > 0 ? `${4 + edgePullDy * 0.15}px` : undefined,
        }}
      >
        {/* Left: Avatar badge + card count + compact round */}
        <div className="flex min-w-0 items-center gap-1.5">
          <div
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border border-white/80 shadow-xs"
            style={{ backgroundColor: accent.hex }}
          >
            <PlayerAvatarIcon avatarId={currentPlayer?.avatarId} className="h-4 w-4" />
          </div>

          <span className="truncate font-mono text-[12px] font-extrabold leading-none text-[var(--zark-text)]">
            {hand.length} {t.tabletop.cardsCount}
          </span>

          <span
            title={`${t.assisted.round} ${roundNumber}`}
            className="shrink-0 rounded-md border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 font-mono text-[11px] font-extrabold leading-none text-[var(--zark-text-muted)]"
          >
            R{roundNumber}
          </span>
        </div>

        {/* Right: Single Authoritative Turn Pill + Wizard Quick-Bid Pill (when applicable) */}
        <div className="flex shrink-0 items-center gap-1.5">
          {turnPlayer && (
            <span
              data-hand-turn-pill="true"
              data-turn-pulse={turnPulseActive && isMyTurn ? 'true' : undefined}
              className={`inline-flex max-w-[168px] items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-extrabold leading-tight shadow-xs ${
                turnPulseActive && isMyTurn ? 'zark-turn-pulse ' : ''
              }${
                isMyTurn
                  ? 'bg-[var(--zark-accent)] text-[var(--zark-accent-text)]'
                  : 'border border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
              }`}
            >
              {isMyTurn ? (
                <>
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.ux.yourTurn}</span>
                  <span aria-hidden="true" className="font-mono">
                    {turnDirection === -1 ? '↺' : '↻'}
                  </span>
                </>
              ) : (
                <>
                  {turnAccent && (
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: turnAccent.hex }}
                    />
                  )}
                  <span className="truncate">{turnPlayer.name}</span>
                </>
              )}
            </span>
          )}

          {isWizardMode && currentPlayer?.seat && (
            <button
              type="button"
              data-wizard-bid-pill="true"
              onClick={() => {
                play('tap');
                if (onSetMyBid) {
                  setBidEditorOpen((v) => !v);
                } else if (onOpenScoreboard) {
                  onOpenScoreboard();
                }
              }}
              aria-expanded={onSetMyBid ? bidEditorOpen : undefined}
              className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1 rounded-xl px-2 py-1 font-mono text-[12px] font-extrabold leading-none ${
                myBid === null || myBid === undefined ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <span>
                {myBid === null || myBid === undefined
                  ? t.ux.setWizardBid
                  : `${t.ux.bidProgressLabel}: ${myTricks}/${myBid}`}
              </span>
            </button>
          )}
        </div>

        {/* Non-shifting Release-to-Send Banner Overlay while flicking card upward */}
        {isLaunchingUp && (
          <div className="font-display absolute inset-0 z-20 flex items-center justify-center gap-2 rounded-t-[13px] border-b border-[var(--zark-accent)] bg-[var(--zark-accent)] px-3 text-sm font-extrabold text-[var(--zark-accent-text)] shadow-md sm:rounded-t-[21px]">
            <ArrowUp className="h-4 w-4 shrink-0 animate-bounce" aria-hidden="true" />
            <span className="truncate">{t.tabletop.releaseToSend}</span>
          </div>
        )}
      </div>

      {/* Inline Wizard Quick-Bid Stepper Strip */}
      {bidEditorOpen && isWizardMode && currentPlayer?.seat && onSetMyBid && (
        <div
          data-wizard-bid-editor="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-1.5"
        >
          <span className="text-xs font-extrabold text-[var(--zark-text)]">
            {t.ux.setWizardBid} ({t.assisted.round} {roundNumber})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleAdjustWizardBid(-1)}
              disabled={(myBid ?? 0) <= 0}
              aria-label={`${t.ux.setWizardBid} -1`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="font-display min-w-[2.5rem] text-center text-lg font-bold tabular-nums text-[var(--zark-text)]">
              {myBid ?? 0}
            </span>
            <button
              type="button"
              onClick={() => handleAdjustWizardBid(1)}
              disabled={(myBid ?? 0) >= Math.max(1, roundNumber)}
              aria-label={`${t.ux.setWizardBid} +1`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                play('tap');
                if (myBid === null || myBid === undefined) {
                  onSetMyBid(0);
                }
                setBidEditorOpen(false);
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-3 text-xs font-extrabold"
            >
              {t.tabletop.closeSeatPicker}
            </button>
          </div>
        </div>
      )}

      {/* Seat Picker Action Strip (shown only when opened via Options -> Change Seat) */}
      {showSeatPicker && (
        <div
          data-seat-picker-controls="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2"
        >
          <span className="text-xs font-bold text-[var(--zark-text)]">
            {currentPlayer?.seat
              ? `${t.tabletop.seatedAt}: ${t.edges[currentPlayer.seat.edge]}`
              : t.tabletop.spectatorBanner}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {currentPlayer?.seat && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onLeaveSeat();
                  onToggleSeatPicker();
                }}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-center text-xs font-extrabold leading-tight whitespace-normal"
              >
                <Eye
                  className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
                <span>{t.ux.spectateLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                play('tap');
                onToggleSeatPicker();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-3.5 py-1.5 text-xs font-extrabold"
            >
              {t.tabletop.closeSeatPicker}
            </button>
          </div>
        </div>
      )}

      {/* Spectator Rejoin Banner when unseated player still holds cards */}
      {!currentPlayer?.seat && hand.length > 0 && !showSeatPicker && (
        <div
          data-spectator-rejoin-banner="true"
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2"
        >
          <span className="min-w-0 flex-1 text-xs font-bold text-[var(--zark-text)] sm:text-sm">
            {t.tabletop.spectatorBanner}
          </span>
          <button
            type="button"
            onClick={() => {
              play('tap');
              onToggleSeatPicker();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-extrabold sm:text-sm"
          >
            <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.lobby.takeSeat}</span>
          </button>
        </div>
      )}

      {/* Fanned / Aligned & Scrollable Card Hand Hero Area */}
      <div
        ref={cardAreaRef}
        className={`relative flex flex-1 flex-col items-center overflow-x-clip overflow-y-visible ${
          !isTightHeight && effectiveLayout === 'strip' && hand.length > 0
            ? `justify-end pb-2 ${showRunwayBar ? 'pt-[58px]' : ''}`
            : `justify-center ${showRunwayBar && effectiveLayout === 'strip' ? 'pt-[58px]' : ''}`
        }`}
        style={
          requiredCardAreaMinHeight > 0
            ? {
                minHeight: `${requiredCardAreaMinHeight + (showRunwayBar ? 58 : 0)}px`,
              }
            : undefined
        }
      >
        {/* Hand-Mode Runway Action Bar: Undo (left) + Reverse & End Turn (right) */}
        {showRunwayBar && (
          <div
            data-hand-runway-bar="true"
            className="pointer-events-none absolute inset-x-2 top-2 z-20 flex flex-nowrap items-center justify-between gap-[4px]"
          >
            <div className="flex min-w-0 items-center gap-[4px]">
              {canUndoLastSend && onUndoLastSend && (
                <button
                  type="button"
                  data-hand-undo="true"
                  aria-label={t.ux.undoPlayAria}
                  onClick={onUndoLastSend}
                  className="btn-tactile btn-tactile-gold pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-[4px] whitespace-nowrap rounded-[12px] px-[8px] py-[4px] text-[12px] font-extrabold leading-tight shadow-md sm:px-3 sm:text-[13px]"
                >
                  <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {t.ux.undoPlay}
                    {undoCount > 1 ? ` (${undoCount})` : ''}
                  </span>
                </button>
              )}
            </div>

            <div className="ml-auto flex shrink-0 items-center gap-[4px]">
              {canReverseDirection && onReverseDirection && (
                <button
                  type="button"
                  data-hand-reverse-turn="true"
                  aria-label={t.assisted.reverse}
                  title={t.assisted.reverse}
                  onClick={() => {
                    play('tap');
                    onReverseDirection();
                  }}
                  className="btn-tactile btn-tactile-surface pointer-events-auto inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-[3px] rounded-[12px] px-[6px] py-[4px] text-[12px] font-extrabold leading-tight shadow-md sm:px-2.5 sm:text-[13px]"
                >
                  <ArrowLeftRight
                    className="h-4 w-4 shrink-0 text-[var(--zark-danger)]"
                    aria-hidden="true"
                  />
                  <span className="font-mono text-[13px] leading-none sm:text-[14px]">
                    {turnDirection === -1 ? '↺' : '↻'}
                  </span>
                </button>
              )}

              {canAdvanceTurn && onAdvanceTurn && (
                <button
                  type="button"
                  data-hand-end-turn="true"
                  onClick={() => {
                    play('tap');
                    onAdvanceTurn();
                  }}
                  className={`btn-tactile pointer-events-auto inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-[4px] whitespace-nowrap rounded-[12px] px-[8px] py-[4px] text-[12px] font-extrabold leading-tight shadow-md sm:px-3 sm:text-[13px] ${
                    isMyTurn ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                  }`}
                >
                  <span>{t.ux.endTurn}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* Subtle non-interactive throw-to-table runway cue in full Hand strip mode */}
        {!isTightHeight &&
          handCardScale < 1.75 &&
          effectiveLayout === 'strip' &&
          hand.length > 0 &&
          !privacyShield && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-4 z-0 flex flex-col items-center gap-1 text-center opacity-55 ${
              showRunwayBar ? 'top-[62px]' : 'top-4'
            }`}
          >
            <ArrowUp className="h-5 w-5 text-[var(--zark-accent)]" />
            <span className="text-xs font-bold text-[var(--zark-text-muted)]">
              {t.tabletop.swipeUpHint}
            </span>
          </div>
        )}

        {hand.length === 0 ? (
          !currentPlayer?.seat ? (
            <div
              className={`mx-3 my-2 flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/70 px-4 py-5 text-center ${
                showRunwayBar ? 'mt-[58px]' : ''
              }`}
            >
              <p className="max-w-xs text-sm font-bold text-[var(--zark-text)]">
                {t.tabletop.spectatorBanner}
              </p>
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onToggleSeatPicker();
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] items-center justify-center gap-2 rounded-2xl px-5 py-2.5 text-sm font-extrabold sm:text-base"
              >
                <MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t.lobby.takeSeat}</span>
              </button>
            </div>
          ) : (
            <div
              className={`mx-3 my-2 flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/50 px-4 text-center ${
                isTightHeight ? 'py-4' : 'py-7'
              } ${showRunwayBar ? 'mt-[58px]' : ''}`}
            >
              <ArrowDown
                className="h-6 w-6 shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <p className="mt-1.5 max-w-xs text-sm font-semibold text-[var(--zark-text-muted)]">
                {t.tabletop.emptyHandHint}
              </p>
            </div>
          )
        ) : effectiveLayout === 'rows' ? (
          /* 2-Row Large-Hand View (all cards readable at a glance) */
          <div
            data-hand-rows="true"
            aria-hidden={privacyShield}
            className={`flex w-full flex-col justify-center gap-1 py-1.5 ${
              showRunwayBar ? 'pt-[58px]' : ''
            }`}
          >
            {handRows.map((rowCards, rowIdx) => {
              const rowOverlap = computeRowOverlap(rowCards.length);
              return (
                <div
                  key={rowIdx}
                  className="zark-hand-scroller flex w-full justify-start overflow-x-auto overscroll-x-contain touch-pan-x"
                >
                  <div
                    className="mx-auto flex w-max items-end"
                    style={{
                      paddingTop: `${selectedLiftPx + 4}px`,
                      paddingBottom: '4px',
                      paddingLeft: '10px',
                      paddingRight: '10px',
                    }}
                  >
                    {rowCards.map((card, cardIdx) =>
                      renderCardButton(card, cardIdx, rowCards.length, rowOverlap, false),
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Single-Row Scrollable Strip View with Non-Blocking Edge Cues */
          <>
            <div
              ref={handScrollRef}
              data-hand-scroller="true"
              onScroll={handleScrollerScroll}
              aria-hidden={privacyShield}
              className="zark-hand-scroller relative z-10 flex w-full justify-start overflow-x-auto overscroll-x-contain touch-pan-x"
            >
              <div
                data-hand-track="true"
                className="mx-auto flex w-max items-end"
                style={{
                  paddingTop: `${scrollerPaddingTop}px`,
                  paddingBottom: `${scrollerPaddingBottom}px`,
                  paddingLeft: `${scrollerPaddingX}px`,
                  paddingRight: `${scrollerPaddingX}px`,
                }}
              >
                {hand.map((card, index) =>
                  renderCardButton(card, index, hand.length, overlapPx, useGentleFan),
                )}
              </div>
            </div>

            {canScrollLeft && !privacyShield && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 z-30 w-6"
                style={{
                  background: 'linear-gradient(90deg, var(--zark-panel-solid) 0%, transparent 100%)',
                }}
              />
            )}

            {canScrollRight && !privacyShield && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 z-30 w-6"
                style={{
                  background: 'linear-gradient(270deg, var(--zark-panel-solid) 0%, transparent 100%)',
                }}
              />
            )}
          </>
        )}

        {/* Fully Opaque Privacy Shield Overlay */}
        {privacyShield && hand.length > 0 && (
          <button
            type="button"
            onClick={togglePrivacyShield}
            aria-label={t.tabletop.privacyTapToReveal}
            className="absolute inset-1.5 z-50 flex min-h-[56px] flex-col items-center justify-center gap-2.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-4 text-center shadow-xl transition hover:brightness-105"
          >
            <EyeOff className="h-8 w-8 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span className="font-display text-base font-bold text-[var(--zark-text)] sm:text-lg">
              {t.tabletop.privacyTapToReveal}
            </span>
          </button>
        )}
      </div>

      {/* Interactive Scrubbing Track for Multi-Card Hands (Non-Button Div so Touch Targets Stay Clean) */}
      {canScroll && !privacyShield && hand.length > 0 && (
        <div
          data-hand-scrubber="true"
          aria-hidden="true"
          title={t.ux.handScrollHint}
          onPointerDown={handleScrubberPointerDown}
          onPointerMove={handleScrubberPointerMove}
          onPointerUp={handleScrubberPointerEnd}
          onPointerCancel={handleScrubberPointerEnd}
          className="flex shrink-0 cursor-ew-resize select-none touch-none items-center gap-1.5 px-2.5 py-1"
        >
          <ChevronLeft className="pointer-events-none h-3.5 w-3.5 shrink-0 text-[var(--zark-text-muted)]" />
          <div ref={scrubberTrackRef} className="relative flex h-5 flex-1 items-center">
            <div className="h-2 w-full rounded-full border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]" />
            {validSelectedIds.map((sid) => {
              const sIdx = hand.findIndex((c) => c.id === sid);
              if (sIdx < 0) return null;
              const pct = hand.length > 1 ? (sIdx / (hand.length - 1)) * 100 : 50;
              return (
                <span
                  key={sid}
                  className="pointer-events-none absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[var(--zark-secondary)] shadow-xs"
                  style={{ left: `${pct}%` }}
                />
              );
            })}
            <div
              className="pointer-events-none absolute top-1/2 flex h-3.5 -translate-y-1/2 items-center justify-center gap-[2px] rounded-full bg-[var(--zark-accent)] shadow-sm"
              style={{
                width: `${scrubberThumbPct}%`,
                left: `${scrubberLeftPct}%`,
              }}
            >
              <span className="h-2 w-[1.5px] rounded-full bg-[var(--zark-accent-text)]/55" />
              <span className="h-2 w-[1.5px] rounded-full bg-[var(--zark-accent-text)]/55" />
              <span className="h-2 w-[1.5px] rounded-full bg-[var(--zark-accent-text)]/55" />
            </div>
          </div>
          <ChevronRight className="pointer-events-none h-3.5 w-3.5 shrink-0 text-[var(--zark-text-muted)]" />
        </div>
      )}

      {/* Single-Row Contextual Bottom Thumb Bar (Zero Height Shift Between Idle & Selected States) */}
      <div
        data-hand-thumb-bar="true"
        className="flex shrink-0 flex-nowrap items-stretch gap-[4px] rounded-b-[13px] border-t-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/85 px-[6px] py-[6px] sm:gap-1.5 sm:rounded-b-[21px] sm:px-3 sm:py-2 zark-landscape-tight"
      >
        {validSelectedIds.length > 0 && !privacyShield ? (
          <>
            {singleSelectedIndex !== -1 && hand.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => handleMoveSelectedCard(-1)}
                  disabled={singleSelectedIndex <= 0}
                  aria-label={t.ux.moveCardLeft}
                  title={t.ux.moveCardLeft}
                  className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center rounded-[14px] px-[4px] disabled:opacity-35"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => handleMoveSelectedCard(1)}
                  disabled={singleSelectedIndex >= hand.length - 1}
                  aria-label={t.ux.moveCardRight}
                  title={t.ux.moveCardRight}
                  className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center rounded-[14px] px-[4px] disabled:opacity-35"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            )}

            <button
              type="button"
              data-hand-flip-toggle="true"
              aria-pressed={allSelectedFaceDown}
              aria-label={allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
              title={allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
              onClick={handleToggleSelectedFaceDown}
              className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[4px] py-[4px] text-[10px] font-extrabold leading-none ${
                allSelectedFaceDown ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              {allSelectedFaceDown ? (
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <EyeOff
                  className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
              )}
              <span className="whitespace-nowrap">
                {allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
              </span>
            </button>

            <button
              type="button"
              onClick={handleSendSelectedButton}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-[4px] rounded-[14px] px-[6px] py-[6px] text-center text-[11px] min-[390px]:text-[12px] font-extrabold leading-tight sm:text-sm"
            >
              <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2 break-words">
                {t.tabletop.sendSelected} ({validSelectedIds.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                play('tap');
                setSelectedIds([]);
              }}
              aria-label={t.tabletop.clearSelection}
              title={t.tabletop.clearSelection}
              className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center gap-[4px] rounded-[14px] px-[6px] text-[12px] font-extrabold leading-tight"
            >
              <X className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t.tabletop.clearSelection}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={handleDrawButton}
              disabled={!currentPlayer?.seat || drawPileCount <= 0}
              title={!currentPlayer?.seat ? t.ux.seatRequiredError : t.tabletop.drawCard}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-[4px] rounded-[14px] px-[8px] py-[6px] text-center text-[11px] min-[390px]:text-[12px] font-extrabold leading-tight disabled:opacity-40 sm:text-sm"
            >
              <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="line-clamp-2 break-words">
                {t.tabletop.drawCard} ({drawPileCount})
              </span>
            </button>

            {hand.length >= 7 && (
              <button
                type="button"
                data-hand-layout-toggle="true"
                aria-pressed={effectiveLayout === 'rows'}
                aria-label={
                  effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows
                }
                title={
                  effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows
                }
                onClick={toggleHandLayout}
                className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none ${
                  effectiveLayout === 'rows' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                {effectiveLayout === 'rows' ? (
                  <GalleryHorizontalEnd className="h-4 w-4 shrink-0" aria-hidden="true" />
                ) : (
                  <LayoutGrid
                    className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                    aria-hidden="true"
                  />
                )}
                <span className="whitespace-nowrap">
                  {effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                play('shuffle');
                onSortHand();
              }}
              disabled={hand.length < 2 || privacyShield}
              aria-label={t.tabletop.sortHand}
              title={t.tabletop.sortHand}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none disabled:opacity-40"
            >
              <ArrowUpDown
                className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <span className="whitespace-nowrap">{t.tabletop.sortHand}</span>
            </button>

            <button
              type="button"
              data-privacy-shield-toggle="true"
              aria-pressed={privacyShield}
              aria-label={privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
              title={privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
              onClick={togglePrivacyShield}
              className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none ${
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

      {/* Portaled Unclipped Drag Ghost when Throwing Card Upward */}
      {activeCardDrag?.phase === 'vertical-throw' &&
        dragCard &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-[70]"
            style={{
              transform: `translate3d(${activeCardDrag.currentX}px, ${activeCardDrag.currentY}px, 0) translate(-50%, -65%) rotate(${Math.max(-18, Math.min(18, activeCardDrag.dx * 0.08))}deg) scale(${Math.min(1.4, handCardScale * 1.06)})`,
            }}
          >
            <div className="relative">
              <PlayingCard
                face={dragCard.face}
                faceUp={dragCard.faceUp}
                backStyle={dragCard.backStyle}
                fourColorSuits={fourColorSuits}
                ownerPeek={true}
                hiddenPlayLabel={t.tabletop.hiddenPlayBadge}
                size={cardSize}
                selected={activeCardDrag.readyToSend}
                dragging={true}
                dragAccentId={currentPlayer?.accentId ?? 'amber'}
              />
              {dragBundleCount > 1 && (
                <span className="font-display absolute -right-2 -top-2 flex h-7 min-w-[28px] items-center justify-center rounded-full border-2 border-white bg-[#f59e0b] px-1.5 text-xs font-black text-[#1f1408] shadow-lg">
                  ×{dragBundleCount}
                </span>
              )}
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
