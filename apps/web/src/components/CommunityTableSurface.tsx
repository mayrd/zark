import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ChevronRight,
  Coins,
  Dices,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings2,
  Sparkles,
  Trophy,
  Undo2,
  X,
} from 'lucide-react';
import {
  getEffectivePackZones,
  getGamePack,
  getSeatAccent,
  type DeckPreset,
  type GamePackId,
  type PublicCommunityCard,
  type RoomPlayer,
  type TableEdge,
  type TabletopClientState,
  type ThrowAimUpdatedEvent,
} from '@zark/shared';
import { useOptionalAppActions } from '../hooks/useAppActions';
import { QuickItemScaleButtons, useDisplayScale } from '../hooks/useDisplayScale';
import { useShortViewport } from '../hooks/useShortViewport';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { ConfettiBurst } from './ConfettiBurst';
import { DiceTrayWidget } from './DiceTrayWidget';
import { TEAM_BADGE_STYLES } from './tabletop/teamStyles';
import { PlayingCard } from './PlayingCard';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';
import { PokerChipSvg } from './art/PokerChipSvg';
import {
  CONFIRM_TIMEOUT_MS,
  DOUBLE_TAP_WINDOW_MS,
  FLAT_TABLE_ROTATE_KEY,
  FLIP_TIP_DISMISSED_KEY,
  RESET_CHIPS_SUPPRESS_TTL_MS,
  clamp,
  findSeatPlayerAtPoint,
  getCardDisplayRotation,
  readStoredBoolPref,
  saveBoolPref,
  type DestructiveActionId,
} from './tabletop/communityGeometry';
import { TableControlsSheet } from './tabletop/TableControlsSheet';
import type { LocalThrowAim } from './tabletop/throwAiming';

export interface CommunityTableSurfaceProps {
  tabletop: TabletopClientState | null;
  seatedPlayers: RoomPlayer[];
  compact?: boolean;
  fourColorSuits: boolean;
  currentPlayerId: string | null;
  flatTableRotate?: boolean;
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
  onPullToHand: (opts: { cardId?: string; cardIds?: string[]; targetPlayerId?: string }) => void;
  discardPileCount?: number;
  onPullDiscardPile?: (targetPlayerId?: string) => void;
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onDealHoldemStage: () => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
  onClaimTrick: (winnerPlayerId: string) => void;
  onRollDice?: () => void;
  onToggleDieLock?: (dieId: string) => void;
  onSetDiceCount?: (count: number) => void;
  /** Optional M4/M5 polish props */
  zenMode?: boolean;
  passiveTv?: boolean;
  controllingTvLive?: boolean;
  hideTurnSpotlight?: boolean;
  hideTurnActionsInSplit?: boolean;
  turnDirection?: 1 | -1;
  roundNumber?: number;
  seatedPlayerCount?: number;
  canUndoLastSend?: boolean;
  undoCount?: number;
  onUndoLastSend?: () => void;
  onOpenQr?: () => void;
  onNotify?: (message: string) => void;
  remoteAims?: readonly ThrowAimUpdatedEvent[];
  localAim?: LocalThrowAim | null;
}

interface ActivePointerDrag {
  pointerId: number;
  cardId: string;
  lastOriginEdge?: TableEdge;
  displayRotation: number;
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
  discardPileCount = 0,
  onPullDiscardPile,
  onAdvanceTurn,
  onReverseDirection,
  onDealHoldemStage,
  onAwardPot,
  onResetChips,
  onClaimTrick,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
  zenMode = false,
  passiveTv = false,
  controllingTvLive = false,
  hideTurnSpotlight = false,
  hideTurnActionsInSplit = false,
  turnDirection,
  roundNumber,
  seatedPlayerCount,
  canUndoLastSend = false,
  undoCount = 0,
  onUndoLastSend,
  onOpenQr,
  onNotify,
  remoteAims,
  localAim,
}: CommunityTableSurfaceProps) {
  const { t } = useI18n();
  const { textScale, itemScale } = useDisplayScale();
  const { play } = useSound();
  const isShortViewport = useShortViewport();
  const compactCenterToolbar = !compact && textScale > 1.0;
  const compactCenterToolbarChrome =
    !compact && (isShortViewport || textScale > 1.0 || itemScale > 1.15);
  const compactCenterSpotlight = !compact && textScale > 1.0;
  const optionalAppActions = useOptionalAppActions();
  const controlsTitleId = useId();

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const controlsDialogRef = useRef<HTMLDivElement | null>(null);
  const suppressResetChipsUntilRef = useRef<number>(0);
  const seatedPlayersRef = useRef(seatedPlayers);
  seatedPlayersRef.current = seatedPlayers;
  const prevTabletopRef = useRef<TabletopClientState | null>(null);
  const dragsRef = useRef<Map<number, ActivePointerDrag>>(new Map());
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const confettiTimerRef = useRef<number | null>(null);
  const spotlightPulseTimerRef = useRef<number | null>(null);
  const prevSpotlightPlayerIdRef = useRef<string | null>(null);

  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { x: number; y: number; pullBelow: boolean }>
  >({});
  const [pickerMode, setPickerMode] = useState<'none' | 'award_pot' | 'claim_trick' | 'take_discard'>('none');
  const [diceTrayOpen, setDiceTrayOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<DestructiveActionId | null>(null);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [flipTipDismissed, setFlipTipDismissed] = useState<boolean>(
    () => readStoredBoolPref(FLIP_TIP_DISMISSED_KEY) === true,
  );
  const [celebrating, setCelebrating] = useState(false);
  const [spotlightPulse, setSpotlightPulse] = useState(false);
  const [surfaceSize, setSurfaceSize] = useState<{ width: number; height: number } | null>(null);

  // Per-device persisted flatTableRotate (reload-toggle-safe against ephemeral parent state)
  const [localFlatRotate, setLocalFlatRotate] = useState<boolean>(() => {
    const stored = readStoredBoolPref(FLAT_TABLE_ROTATE_KEY);
    return stored !== null ? stored : Boolean(flatTableRotate);
  });
  const prevPropFlatRotateRef = useRef(flatTableRotate);
  const ignoreNextPropSyncRef = useRef(false);

  useEffect(() => {
    if (flatTableRotate === prevPropFlatRotateRef.current) return;
    prevPropFlatRotateRef.current = flatTableRotate;
    if (ignoreNextPropSyncRef.current) {
      ignoreNextPropSyncRef.current = false;
      return;
    }
    if (typeof flatTableRotate === 'boolean') {
      setLocalFlatRotate(flatTableRotate);
      saveBoolPref(FLAT_TABLE_ROTATE_KEY, flatTableRotate);
    }
  }, [flatTableRotate]);

  const handleToggleFlatTableRotate = useCallback(() => {
    play('tap');
    ignoreNextPropSyncRef.current = Boolean(onToggleFlatTableRotate);
    setLocalFlatRotate((prev) => {
      const next = !prev;
      saveBoolPref(FLAT_TABLE_ROTATE_KEY, next);
      return next;
    });
    onToggleFlatTableRotate?.();
  }, [onToggleFlatTableRotate, play]);

  const handleOpenQr = onOpenQr ?? optionalAppActions?.openQr;
  const handleNotify = useCallback(
    (message: string) => {
      if (onNotify) {
        onNotify(message);
      } else if (optionalAppActions) {
        optionalAppActions.notify(message, 'info');
      }
    },
    [onNotify, optionalAppActions],
  );

  const activePack = getGamePack(
    tabletop?.activeGameId ?? 'sandbox',
    optionalAppActions?.customPacks,
  );
  const communityCards = tabletop?.communityCards ?? [];
  const drawPileCount = tabletop?.drawPileCount ?? 0;
  const effectiveSeatedCount = seatedPlayerCount ?? seatedPlayers.length;
  const hasSeatedPlayers = effectiveSeatedCount > 0;
  const isCurrentPlayerSeated = Boolean(
    currentPlayerId && seatedPlayers.some((p) => p.id === currentPlayerId),
  );
  const effectiveTurnDirection: 1 | -1 = turnDirection ?? tabletop?.turnDirection ?? 1;
  const effectiveRoundNumber = roundNumber ?? tabletop?.roundNumber ?? 1;
  const showRoundBadge = roundNumber !== undefined || effectiveRoundNumber > 1;

  const turnPlayer = useMemo(() => {
    if (!activePack.modules.turnTracker || !tabletop?.turnPlayerId) return null;
    return seatedPlayers.find((p) => p.id === tabletop.turnPlayerId) ?? null;
  }, [activePack.modules.turnTracker, seatedPlayers, tabletop?.turnPlayerId]);

  const isMyTurn = Boolean(turnPlayer && currentPlayerId && turnPlayer.id === currentPlayerId);

  const activeSelectedCard = useMemo(() => {
    if (!selectedCardId) return null;
    return communityCards.find((c) => c.id === selectedCardId) ?? null;
  }, [communityCards, selectedCardId]);

  // Brief attention pulse on Center Screen Turn Spotlight when turn transitions between players
  useEffect(() => {
    const nextId = turnPlayer?.id ?? null;
    const prevId = prevSpotlightPlayerIdRef.current;
    prevSpotlightPlayerIdRef.current = nextId;
    if (!compact && prevId && nextId && prevId !== nextId) {
      setSpotlightPulse(true);
      if (spotlightPulseTimerRef.current !== null) {
        window.clearTimeout(spotlightPulseTimerRef.current);
      }
      spotlightPulseTimerRef.current = window.setTimeout(() => {
        spotlightPulseTimerRef.current = null;
        setSpotlightPulse(false);
      }, 1200);
    }
  }, [compact, turnPlayer?.id]);

  const clearPendingConfirm = useCallback(() => {
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = null;
    }
    setPendingConfirm(null);
  }, []);

  const closeControlsSheet = useCallback(() => {
    clearPendingConfirm();
    setControlsOpen(false);
  }, [clearPendingConfirm]);

  const handleDestructiveAction = useCallback(
    (actionId: DestructiveActionId, execute: () => void) => {
      if (pendingConfirm === actionId) {
        clearPendingConfirm();
        if (actionId === 'reset_chips') {
          suppressResetChipsUntilRef.current = Date.now() + RESET_CHIPS_SUPPRESS_TTL_MS;
        }
        execute();
        setControlsOpen(false);
        return;
      }
      clearPendingConfirm();
      play('tap');
      setPendingConfirm(actionId);
      confirmTimerRef.current = window.setTimeout(() => {
        confirmTimerRef.current = null;
        setPendingConfirm(null);
      }, CONFIRM_TIMEOUT_MS);
    },
    [clearPendingConfirm, pendingConfirm, play],
  );

  const dismissFlipTip = useCallback(() => {
    setFlipTipDismissed(true);
    saveBoolPref(FLIP_TIP_DISMISSED_KEY, true);
  }, []);

  const triggerCelebration = useCallback(() => {
    if (confettiTimerRef.current !== null) {
      window.clearTimeout(confettiTimerRef.current);
    }
    setCelebrating(true);
    confettiTimerRef.current = window.setTimeout(() => {
      confettiTimerRef.current = null;
      setCelebrating(false);
    }, 3200);
  }, []);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      if (confettiTimerRef.current !== null) {
        window.clearTimeout(confettiTimerRef.current);
        confettiTimerRef.current = null;
      }
      if (spotlightPulseTimerRef.current !== null) {
        window.clearTimeout(spotlightPulseTimerRef.current);
        spotlightPulseTimerRef.current = null;
      }
    };
  }, []);

  // Auto-close overlays when entering Zen mode
  useEffect(() => {
    if (!zenMode) return;
    closeControlsSheet();
    setPickerMode('none');
    setDiceTrayOpen(false);
  }, [closeControlsSheet, zenMode]);

  // Escape key dismissal for Table Controls sheet (topmost modal only) and inline player picker
  useEffect(() => {
    if (!controlsOpen && pickerMode === 'none') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (controlsOpen) {
        const topDialog = openDialogs.length > 0 ? openDialogs[openDialogs.length - 1] : null;
        if (controlsDialogRef.current && topDialog === controlsDialogRef.current) {
          event.preventDefault();
          event.stopImmediatePropagation();
          closeControlsSheet();
        }
        return;
      }
      if (pickerMode !== 'none') {
        if (openDialogs.length > 0) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        setPickerMode('none');
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [closeControlsSheet, controlsOpen, pickerMode]);

  // Observe felt surface dimensions for 130%-200% zoom resilience & dynamic clamping
  useEffect(() => {
    const el = surfaceRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setSurfaceSize((prev) =>
        prev !== null &&
        Math.abs(prev.width - rect.width) < 1 &&
        Math.abs(prev.height - rect.height) < 1
          ? prev
          : { width: rect.width, height: rect.height },
      );
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Synced celebration detector for pot wins and card hand-out wins
  const prevCelebrationSnapRef = useRef<{
    gameId: GamePackId;
    round: number;
    pot: number;
    chips: Record<string, number>;
    playerBetsKeys: string[];
    handCounts: Record<string, number>;
    faceUpCount: number;
    totalCommunityCards: number;
  } | null>(null);

  useEffect(() => {
    if (!tabletop) {
      prevTabletopRef.current = null;
      prevCelebrationSnapRef.current = null;
      suppressResetChipsUntilRef.current = 0;
      return;
    }

    if (tabletop === prevTabletopRef.current) {
      return;
    }
    prevTabletopRef.current = tabletop;

    const snap = {
      gameId: tabletop.activeGameId,
      round: tabletop.roundNumber,
      pot: tabletop.pot,
      chips: { ...tabletop.chips },
      playerBetsKeys: Object.keys(tabletop.playerBets),
      handCounts: { ...tabletop.handCounts },
      faceUpCount: tabletop.communityCards.filter((c) => c.faceUp).length,
      totalCommunityCards: tabletop.communityCards.length,
    };

    const prev = prevCelebrationSnapRef.current;
    if (!prev || prev.gameId !== snap.gameId || prev.round !== snap.round) {
      suppressResetChipsUntilRef.current = 0;
      prevCelebrationSnapRef.current = snap;
      return;
    }

    // Clear stale reset suppression only from a pot-0 baseline (never while pot stays > 0)
    if (prev.pot === 0 && snap.pot > 0) {
      suppressResetChipsUntilRef.current = 0;
    } else if (prev.pot === 0 && snap.pot === 0 && suppressResetChipsUntilRef.current > 0) {
      const chipKeys = new Set([...Object.keys(prev.chips), ...Object.keys(snap.chips)]);
      let anyChipChanged = false;
      for (const pid of chipKeys) {
        if ((prev.chips[pid] ?? 0) !== (snap.chips[pid] ?? 0)) {
          anyChipChanged = true;
          break;
        }
      }
      if (anyChipChanged) {
        suppressResetChipsUntilRef.current = 0;
      }
    }

    let potAwarded = false;
    if (prev.pot > 0 && snap.pot === 0) {
      const suppressedByLocalReset =
        suppressResetChipsUntilRef.current > 0 &&
        Date.now() <= suppressResetChipsUntilRef.current;
      suppressResetChipsUntilRef.current = 0;

      if (!suppressedByLocalReset) {
        const pack = getGamePack(snap.gameId, optionalAppActions?.customPacks);
        const allChipPlayerIds = Array.from(
          new Set([...Object.keys(prev.chips), ...Object.keys(snap.chips)]),
        );
        let exactWinnerCount = 0;
        let otherNonZeroDelta = false;
        for (const pid of allChipPlayerIds) {
          const delta = (snap.chips[pid] ?? 0) - (prev.chips[pid] ?? 0);
          if (delta === prev.pot) {
            exactWinnerCount += 1;
          } else if (delta !== 0) {
            otherNonZeroDelta = true;
          }
        }

        const snapBetKeySet = new Set(snap.playerBetsKeys);
        const playerBetsShrank = prev.playerBetsKeys.some((pid) => !snapBetKeySet.has(pid));

        const startingChips = pack.startingChips ?? (pack.modules.chipsPot ? 1000 : undefined);
        const currentSeatedIds = seatedPlayersRef.current.map((p) => p.id);
        const resetCheckIds =
          snap.playerBetsKeys.length > 0
            ? snap.playerBetsKeys
            : currentSeatedIds.length > 0
              ? currentSeatedIds
              : allChipPlayerIds;
        const allResetToStartingChips =
          typeof startingChips === 'number' &&
          resetCheckIds.length > 0 &&
          resetCheckIds.every((pid) => (snap.chips[pid] ?? 0) === startingChips);

        potAwarded =
          exactWinnerCount === 1 &&
          !otherNonZeroDelta &&
          !playerBetsShrank &&
          !allResetToStartingChips;
      }
    }

    let handEmptiedWin = false;
    if (
      snap.gameId === 'color-match' ||
      snap.gameId === 'mau-mau' ||
      snap.gameId === 'canasta'
    ) {
      const prevPlayerIds = Object.keys(prev.handCounts);
      const emptiedIds = prevPlayerIds.filter(
        (pid) => (prev.handCounts[pid] ?? 0) > 0 && (snap.handCounts[pid] ?? 0) === 0,
      );
      if (emptiedIds.length === 1) {
        const emptiedId = emptiedIds[0]!;
        const isStillSeated = seatedPlayersRef.current.some((p) => p.id === emptiedId);
        const playedCardToTable =
          snap.faceUpCount > prev.faceUpCount ||
          (prev.handCounts[emptiedId] === 1 &&
            snap.totalCommunityCards > prev.totalCommunityCards);
        if (isStillSeated && snap.faceUpCount >= prev.faceUpCount && playedCardToTable) {
          handEmptiedWin = true;
        }
      }
    }

    if (potAwarded || handEmptiedWin) {
      triggerCelebration();
    }

    prevCelebrationSnapRef.current = snap;
  }, [optionalAppActions?.customPacks, tabletop, triggerCelebration]);

  const baseCardW = compact ? 66 : 86;
  const baseCardH = compact ? 92 : 120;
  const hasCenterTurnSpotlight = !compact && !zenMode && hasSeatedPlayers && Boolean(turnPlayer);
  // Strictly clears the Center Screen Turn Spotlight pill (46px at >1.00, 52px at 1.00) with >= 8px visual breathing room
  const topSpotlightReservePx = hasCenterTurnSpotlight ? 60 : 8;
  const bottomEdgePadPx = 8;
  const availCardHeightPx =
    surfaceSize === null
      ? 0
      : Math.max(1, surfaceSize.height - topSpotlightReservePx - bottomEdgePadPx);
  const maxFitHeightPx =
    surfaceSize === null
      ? 0
      : hasCenterTurnSpotlight
        ? Math.min(surfaceSize.height * 0.78, Math.max(baseCardH * 0.65, availCardHeightPx * 0.9))
        : surfaceSize.height * (compact ? 0.68 : 0.78);
  const maxFitScale =
    surfaceSize === null
      ? 1.0
      : surfaceSize.width > 0 && surfaceSize.height > 0
        ? Math.min(
            (surfaceSize.width * (compact ? 0.42 : 0.46)) / baseCardW,
            maxFitHeightPx / baseCardH,
          )
        : 0.65;
  const effectiveCardScale = clamp(itemScale, 0.65, Math.max(0.65, Math.min(2.0, maxFitScale)));

  const getCardBounds = useCallback(
    (edge?: TableEdge, rotationDeg?: number, scaleMultiplier = 1) => {
      if (!surfaceSize || surfaceSize.width <= 0 || surfaceSize.height <= 0) {
        return { minX: 0.06, maxX: 0.94, minY: 0.08, maxY: 0.92 };
      }
      const effectiveRot =
        typeof rotationDeg === 'number'
          ? rotationDeg
          : localFlatRotate && (edge === 'east' || edge === 'west')
            ? 90
            : 0;
      const rad = (Math.abs(effectiveRot) * Math.PI) / 180;
      const cos = Math.abs(Math.cos(rad));
      const sin = Math.abs(Math.sin(rad));
      const rawW = baseCardW * effectiveCardScale * scaleMultiplier;
      const rawH = baseCardH * effectiveCardScale * scaleMultiplier;
      const cardW = rawW * cos + rawH * sin;
      const cardH = rawW * sin + rawH * cos;
      // Add 8px edge margin (and topSpotlightReservePx below Center Screen Turn Spotlight) so cards NEVER protrude or overlap the spotlight
      const padX = clamp((cardW / 2 + 8) / surfaceSize.width, 0.05, 0.49);
      const rawMinY = (cardH / 2 + topSpotlightReservePx) / surfaceSize.height;
      const rawMaxY = 1 - (cardH / 2 + bottomEdgePadPx) / surfaceSize.height;
      let minY: number;
      let maxY: number;
      if (rawMinY <= rawMaxY) {
        minY = clamp(rawMinY, 0.06, 0.94);
        maxY = clamp(rawMaxY, minY, 0.94);
      } else {
        const safeCenter = clamp(
          (topSpotlightReservePx + (surfaceSize.height - bottomEdgePadPx)) /
            2 /
            surfaceSize.height,
          0.06,
          0.94,
        );
        minY = safeCenter;
        maxY = safeCenter;
      }
      return { minX: padX, maxX: 1 - padX, minY, maxY };
    },
    [
      baseCardH,
      baseCardW,
      bottomEdgePadPx,
      effectiveCardScale,
      localFlatRotate,
      surfaceSize,
      topSpotlightReservePx,
    ],
  );

  const potChipSize = Math.round(clamp(34 * itemScale, 28, compact ? 48 : 64));
  const potAmountFontPx = Math.round(
    clamp(20 * Math.min(itemScale, compact ? 1.4 : 1.75), 16, compact ? 28 : 34),
  );

  const drawZone = activePack.zones.find((z) => z.kind === 'draw');
  const drawX = drawZone?.x ?? 0.24;
  const drawY = drawZone?.y ?? 0.5;
  const disablePlayerDraw = Boolean(activePack.modules.disablePlayerDraw);

  const playerById = useMemo(() => {
    const map = new Map<string, RoomPlayer>();
    for (const p of seatedPlayers) {
      map.set(p.id, p);
    }
    return map;
  }, [seatedPlayers]);

  const highestBet = useMemo(() => {
    if (!activePack.modules.chipsPot || !tabletop) return 0;
    return Math.max(0, ...seatedPlayers.map((p) => tabletop.playerBets[p.id] ?? 0));
  }, [activePack.modules.chipsPot, seatedPlayers, tabletop]);

  const isLockedDrawPileCard = useCallback(
    (card: PublicCommunityCard) =>
      disablePlayerDraw &&
      !card.faceUp &&
      !card.playedByPlayerId &&
      Math.hypot(card.x - drawX, card.y - drawY) <= 0.14,
    [disablePlayerDraw, drawX, drawY],
  );

  const topDrawCardId = useMemo(() => {
    if (drawPileCount <= 1) return null;
    for (let i = communityCards.length - 1; i >= 0; i--) {
      const card = communityCards[i]!;
      if (!card.faceUp && !card.playedByPlayerId && Math.hypot(card.x - drawX, card.y - drawY) <= 0.14) {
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
        !card.playedByPlayerId &&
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

  const activeAims = useMemo(() => {
    const byPlayer = new Map<
      string,
      {
        playerId: string;
        playerName: string;
        accentId: string;
        avatarId: RoomPlayer['avatarId'];
        x: number;
        y: number;
        zoneId: string | null;
        cardCount: number;
        ready: boolean;
      }
    >();
    if (remoteAims) {
      for (const aim of remoteAims) {
        if (!aim.active) continue;
        byPlayer.set(aim.playerId, {
          playerId: aim.playerId,
          playerName: aim.playerName,
          accentId: aim.accentId,
          avatarId: aim.avatarId,
          x: aim.x,
          y: aim.y,
          zoneId: aim.zoneId ?? null,
          cardCount: aim.cardCount,
          ready: true,
        });
      }
    }
    if (localAim) {
      byPlayer.set(localAim.playerId, {
        playerId: localAim.playerId,
        playerName: localAim.playerName,
        accentId: localAim.accentId,
        avatarId: localAim.avatarId,
        x: localAim.x,
        y: localAim.y,
        zoneId: localAim.zoneId,
        cardCount: localAim.cardCount,
        ready: localAim.ready,
      });
    }
    return Array.from(byPlayer.values());
  }, [localAim, remoteAims]);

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

  const handleTapPullToHand = useCallback(() => {
    if (!currentPlayerId || !isCurrentPlayerSeated) return;
    play('card');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(14);
    }
    if (activeSelectedCard) {
      onPullToHand({ cardId: activeSelectedCard.id, targetPlayerId: currentPlayerId });
      setSelectedCardId(null);
    } else {
      onPullToHand({ targetPlayerId: currentPlayerId });
    }
  }, [activeSelectedCard, currentPlayerId, isCurrentPlayerSeated, onPullToHand, play]);

  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>, card: PublicCommunityCard) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (isLockedDrawPileCard(card)) return;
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
      lastOriginEdge: card.lastOriginEdge,
      displayRotation: getCardDisplayRotation(card, localFlatRotate),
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
    const bounds = getCardBounds(drag.lastOriginEdge, drag.displayRotation, 1.08);
    const normX = clamp(
      drag.startNormX + dxPx / Math.max(rect.width, 1),
      bounds.minX,
      bounds.maxX,
    );
    const normY = clamp(
      drag.startNormY + dyPx / Math.max(rect.height, 1),
      bounds.minY,
      bounds.maxY,
    );

    drag.currentNormX = normX;
    drag.currentNormY = normY;

    const seatPlayerId = disablePlayerDraw ? null : findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (seatPlayerId !== drag.hoveredSeatPlayerId) {
      drag.hoveredSeatPlayerId = seatPlayerId;
      onHighlightSeatPlayer(seatPlayerId);
    }

    const pullBelow = Boolean(
      !disablePlayerDraw && currentPlayerId && !seatPlayerId && e.clientY > rect.bottom + 12,
    );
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
      if (prevTap && prevTap.cardId === drag.cardId && now - prevTap.time < DOUBLE_TAP_WINDOW_MS) {
        lastTapRef.current = null;
        setSelectedCardId(null);
        dismissFlipTip();
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(12);
        }
        onFlipCard(drag.cardId);
      } else {
        lastTapRef.current = { cardId: drag.cardId, time: now };
        setSelectedCardId((prev) => (prev === drag.cardId ? null : drag.cardId));
      }
      return;
    }

    if (!disablePlayerDraw) {
      const dropSeatPlayerId = drag.hoveredSeatPlayerId ?? findSeatPlayerAtPoint(e.clientX, e.clientY);
      if (dropSeatPlayerId) {
        setSelectedCardId(null);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(18);
        }
        onPullToHand({ cardId: drag.cardId, targetPlayerId: dropSeatPlayerId });
        return;
      }

      if (drag.pullBelowActive && currentPlayerId) {
        setSelectedCardId(null);
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(18);
        }
        onPullToHand({ cardId: drag.cardId, targetPlayerId: currentPlayerId });
        return;
      }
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

  const turnAccent = turnPlayer ? getSeatAccent(turnPlayer.accentId) : null;

  const renderConfirmedActionButton = (opts: {
    id: DestructiveActionId;
    label: string;
    icon: typeof RefreshCw;
    toneClass: string;
    primaryHeight?: boolean;
    onConfirm: () => void;
  }) => {
    const isArmed = pendingConfirm === opts.id;
    const IconComp = isArmed ? AlertTriangle : opts.icon;
    return (
      <button
        type="button"
        aria-live="polite"
        onClick={() => handleDestructiveAction(opts.id, opts.onConfirm)}
        className={`btn-tactile inline-flex min-w-[48px] items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold ${
          opts.primaryHeight ? 'min-h-[56px]' : 'min-h-[48px]'
        } ${isArmed ? 'btn-tactile-rose' : opts.toneClass}`}
      >
        <IconComp className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="text-center leading-tight">
          {isArmed ? `${t.ux.tapAgainConfirm} · ${opts.label}` : opts.label}
        </span>
      </button>
    );
  };

  const tbIconCls = compactCenterToolbar ? 'h-[18px] w-[18px] shrink-0' : 'h-4 w-4 shrink-0';
  const tbPrimaryBtnCls = compact
    ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-[4px] rounded-[12px] px-[10px] py-[4px] text-[13px] leading-tight font-extrabold sm:px-3 sm:text-sm'
    : compactCenterToolbar
      ? 'btn-tactile inline-flex min-h-[56px] min-w-[48px] items-center gap-[6px] whitespace-nowrap rounded-[14px] px-[12px] py-[4px] text-[17px] leading-tight font-extrabold'
      : compactCenterToolbarChrome
        ? 'btn-tactile inline-flex min-h-[56px] min-w-[48px] items-center gap-1.5 rounded-[14px] px-3.5 py-[4px] text-sm font-extrabold'
        : 'btn-tactile inline-flex min-h-[56px] min-w-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold';
  const tbSecondaryBtnCls = compact
    ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-[4px] rounded-[12px] px-[10px] py-[4px] text-[13px] leading-tight font-extrabold sm:px-3 sm:text-sm'
    : compactCenterToolbar
      ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-[6px] whitespace-nowrap rounded-[14px] px-[10px] py-[4px] text-[16px] leading-tight font-extrabold'
      : compactCenterToolbarChrome
        ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-[14px] px-3 py-[4px] text-sm font-extrabold'
        : 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold';

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      {/* 1. Streamlined Live-Turn Tabletop Toolbar (z-30, hidden in Zen Mode) */}
      {!zenMode && (
        <div
          className={`zark-panel zark-landscape-tight relative z-30 flex shrink-0 flex-wrap items-center justify-between border-b-2 backdrop-blur-md ${
            compact
              ? 'gap-[4px] px-1.5 py-[3px]'
              : compactCenterToolbarChrome
                ? 'gap-[6px] px-[10px] py-[4px]'
                : 'gap-2 px-2.5 py-2 sm:px-3'
          }`}
        >
          {/* Left: Primary Live Turn Actions ONLY */}
          <div
            className={`flex min-w-0 flex-wrap items-center ${
              compact ? 'gap-[4px]' : compactCenterToolbarChrome ? 'gap-[6px]' : 'gap-2'
            }`}
          >
            {activePack.modules.holdemBoard &&
              (tabletop?.potAwardedWinnerId ? (
                <button
                  type="button"
                  data-holdem-table-new-round="true"
                  onClick={() => {
                    play('card');
                    onNewRound();
                  }}
                  className={`${tbPrimaryBtnCls} btn-tactile-gold`}
                >
                  <RotateCcw className={tbIconCls} aria-hidden="true" />
                  <span>{t.assisted.newRound}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={tabletop?.holdemStage === 'river'}
                  onClick={() => {
                    play('card');
                    onDealHoldemStage();
                  }}
                  className={`${tbPrimaryBtnCls} btn-tactile-emerald disabled:opacity-40`}
                >
                  <Sparkles className={tbIconCls} aria-hidden="true" />
                  <span>{holdemStageLabel}</span>
                </button>
              ))}

            {activePack.modules.chipsPot && (
              <button
                type="button"
                disabled={!hasSeatedPlayers}
                onClick={() => {
                  play('tap');
                  setPickerMode((m) => (m === 'award_pot' ? 'none' : 'award_pot'));
                }}
                className={`${tbSecondaryBtnCls} disabled:opacity-40 ${
                  pickerMode === 'award_pot' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                <Coins
                  className={`${tbIconCls} ${
                    pickerMode === 'award_pot' ? '' : 'text-[var(--zark-accent)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{t.assisted.awardPot}</span>
              </button>
            )}

            {activePack.modules.trickSweeper && (
              <button
                type="button"
                disabled={!hasSeatedPlayers}
                onClick={() => {
                  play('tap');
                  setPickerMode((m) => (m === 'claim_trick' ? 'none' : 'claim_trick'));
                }}
                className={`${tbSecondaryBtnCls} disabled:opacity-40 ${
                  pickerMode === 'claim_trick' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                <Trophy
                  className={`${tbIconCls} ${
                    pickerMode === 'claim_trick' ? '' : 'text-[var(--zark-accent)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{t.assisted.claimTrick}</span>
              </button>
            )}

            {activePack.modules.takeDiscardPile && onPullDiscardPile && (
              <button
                type="button"
                data-take-discard-btn="true"
                disabled={discardPileCount <= 0 || (!currentPlayerId && !hasSeatedPlayers)}
                onClick={() => {
                  play('card');
                  if (currentPlayerId) {
                    onPullDiscardPile(currentPlayerId);
                  } else {
                    setPickerMode((m) => (m === 'take_discard' ? 'none' : 'take_discard'));
                  }
                }}
                className={`${tbSecondaryBtnCls} disabled:opacity-40 ${
                  pickerMode === 'take_discard' ? 'btn-tactile-gold' : 'btn-tactile-emerald'
                }`}
              >
                <ArrowDown className={tbIconCls} aria-hidden="true" />
                <span>
                  {t.tabletop.takeDiscardPile} ({discardPileCount})
                </span>
              </button>
            )}

            {!hideTurnActionsInSplit && activePack.modules.turnTracker && hasSeatedPlayers && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onAdvanceTurn();
                }}
                className={`${tbPrimaryBtnCls} btn-tactile-emerald`}
              >
                <span>{t.assisted.nextTurn}</span>
                <ChevronRight className={tbIconCls} aria-hidden="true" />
              </button>
            )}

            {!hideTurnActionsInSplit && activePack.modules.reverseDirection && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onReverseDirection();
                }}
                className={`${tbSecondaryBtnCls} btn-tactile-surface`}
                title={t.assisted.reverse}
                aria-label={t.assisted.reverse}
              >
                <ArrowLeftRight
                  className={`${tbIconCls} text-[var(--zark-danger)]`}
                  aria-hidden="true"
                />
                <span className={compactCenterToolbar ? 'font-mono text-[17px] font-extrabold' : 'font-mono text-base font-extrabold'}>
                  {effectiveTurnDirection === -1 ? '↺' : '↻'}
                </span>
              </button>
            )}

            {activePack.modules.diceTray && onRollDice && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setDiceTrayOpen((v) => !v);
                }}
                aria-expanded={diceTrayOpen}
                className={`${
                  activePack.id === 'sandbox' ? tbPrimaryBtnCls : tbSecondaryBtnCls
                } ${diceTrayOpen ? 'btn-tactile-gold' : 'btn-tactile-surface'}`}
              >
                <Dices
                  className={compactCenterToolbar ? 'h-[20px] w-[20px] shrink-0' : 'h-5 w-5 shrink-0'}
                  aria-hidden="true"
                />
                <span>{t.board.diceTray}</span>
              </button>
            )}
          </div>

          {/* Right: Desktop/TV Quick Zoom (!compact) + 1-Tap Table Controls Sheet Trigger */}
          <div className={`flex flex-wrap items-center ${compactCenterToolbar ? 'gap-[6px]' : 'gap-2'}`}>
            {!compact && (
              <div className="hidden md:inline-flex">
                <QuickItemScaleButtons />
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                play('tap');
                setControlsOpen(true);
              }}
              aria-expanded={controlsOpen}
              aria-haspopup="dialog"
              className={`${tbSecondaryBtnCls} ${
                controlsOpen ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <Settings2
                className={`${tbIconCls} ${controlsOpen ? '' : 'text-[var(--zark-accent)]'}`}
                aria-hidden="true"
              />
              <span>{t.ux.tableControls}</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Inline Award Pot / Claim Trick / Take Discard Player Picker (z-30, hidden in Zen Mode) */}
      {!zenMode && pickerMode !== 'none' && (
        <div
          className={`zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between border-b-2 text-sm ${
            compactCenterToolbar ? 'gap-[8px] px-[10px] py-[6px]' : 'gap-2.5 px-3 py-2.5 sm:px-4'
          }`}
        >
          <span className="font-display text-base font-bold text-[var(--zark-text)]">
            {pickerMode === 'award_pot'
              ? t.assisted.awardPotTo
              : pickerMode === 'take_discard'
                ? t.tabletop.takeDiscardFor
                : t.assisted.claimTrickFor}
            :
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {seatedPlayers.map((p) => {
              const accent = getSeatAccent(p.accentId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (pickerMode === 'award_pot') {
                      play('win');
                      suppressResetChipsUntilRef.current = 0;
                      if ((tabletop?.pot ?? 0) > 0) {
                        triggerCelebration();
                      }
                      onAwardPot(p.id);
                    } else if (pickerMode === 'take_discard') {
                      play('card');
                      onPullDiscardPile?.(p.id);
                    } else if (pickerMode === 'claim_trick') {
                      play('win');
                      onClaimTrick(p.id);
                    }
                    setPickerMode('none');
                  }}
                  className="btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--zark-text)] hover:scale-105"
                  style={{ borderColor: accent.hex }}
                >
                  <PlayerAvatarIcon avatarId={p.avatarId} className="h-6 w-6 shrink-0" />
                  <span>{p.name}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => {
                play('tap');
                setPickerMode('none');
              }}
              aria-label={t.assisted.close}
              title={t.assisted.close}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* 3. Reusable 1-6 Dice Tray Widget (z-30 inside DiceTrayWidget, hidden in Zen Mode) */}
      {!zenMode &&
        diceTrayOpen &&
        activePack.modules.diceTray &&
        tabletop &&
        onRollDice &&
        onToggleDieLock &&
        onSetDiceCount && (
          <DiceTrayWidget
            diceState={tabletop.dice}
            compact={compact}
            onRoll={onRollDice}
            onToggleLock={onToggleDieLock}
            onSetCount={onSetDiceCount}
            onClose={() => setDiceTrayOpen(false)}
          />
        )}

      {/* 4. Felt Stage Wrapper: isolated z-0 card plane + sibling z-20 HUD overlays */}
      <div
        className={`relative flex flex-1 flex-col ${
          compact
            ? textScale >= 1.3
              ? 'min-h-[112px]'
              : 'min-h-[112px] sm:min-h-[140px]'
            : 'min-h-0'
        }`}
      >
        {/* 4A. Isolated Multi-Touch Card Felt Surface (`isolate z-0` traps ALL card zIndex!) */}
        <div
          ref={surfaceRef}
          data-community-felt="true"
          onPointerDown={() => setSelectedCardId(null)}
          className="relative isolate z-0 min-h-0 flex-1 touch-none select-none overflow-visible"
        >
          {/* Declarative Gold-Trimmed Felt Mat Zones + Per-Player Edge Meld Zones */}
          {getEffectivePackZones(activePack, seatedPlayers).map((zone) => {
            const isPot = zone.kind === 'pot';
            const isPlayerMeld = Boolean(zone.ownerPlayerId);
            const isTargeted = activeAims.some((a) => a.ready && a.zoneId === zone.id);
            const ownerAccent = isPlayerMeld
              ? getSeatAccent(zone.ownerAccentId ?? 'sky')
              : null;
            const ownerTeam =
              isPlayerMeld && zone.ownerPlayerId
                ? (tabletop?.teams[zone.ownerPlayerId] ?? null)
                : null;
            const ownerTeamStyle = ownerTeam ? TEAM_BADGE_STYLES[ownerTeam] : null;
            const cardsInZoneCount = isPlayerMeld
              ? visibleCards.filter(
                  (c) =>
                    Math.abs(c.x - zone.x) <= zone.w / 2 &&
                    Math.abs(c.y - zone.y) <= zone.h / 2,
                ).length
              : 0;
            return (
              <div
                key={zone.id}
                data-zone-id={zone.id}
                data-player-meld-zone={zone.ownerPlayerId}
                data-meld-edge={zone.ownerEdge}
                className={`pointer-events-none absolute flex flex-col rounded-2xl border-2 border-dashed transition-all duration-100 ${
                  isTargeted
                    ? `${isPlayerMeld ? 'items-start justify-start p-1' : 'items-center justify-start pt-1.5'} border-amber-300 bg-amber-300/20 shadow-[0_0_24px_rgba(251,191,36,0.35)]`
                    : isPot
                      ? 'items-center justify-center border-amber-300/75 bg-amber-400/15 shadow-[inset_0_0_24px_rgba(251,191,36,0.2)]'
                      : isPlayerMeld
                        ? compact
                          ? 'items-start justify-start p-0.5'
                          : 'items-start justify-start p-1.5'
                        : zone.kind === 'trump' || zone.kind === 'blind'
                          ? 'items-center justify-start border-amber-200/50 bg-black/15 pt-1.5'
                          : 'items-center justify-start border-white/25 bg-black/15 pt-1.5'
                }`}
                style={{
                  left: `${zone.x * 100}%`,
                  top: `${zone.y * 100}%`,
                  width: `${zone.w * 100}%`,
                  height: `${zone.h * 100}%`,
                  transform: 'translate(-50%, -50%)',
                  ...(ownerAccent && !isTargeted
                    ? {
                        borderColor: `${ownerAccent.hex}aa`,
                        backgroundColor: `${ownerAccent.hex}18`,
                      }
                    : {}),
                }}
              >
                {isPot ? (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-amber-100 px-2">
                    <PokerChipSvg label="$" color="amber" size={potChipSize} />
                    <div className="text-left">
                      <div className="text-xs font-extrabold uppercase tracking-widest text-amber-200">
                        {t.zones.pot}
                      </div>
                      <div
                        className="font-display font-bold leading-none text-white tabular-nums"
                        style={{ fontSize: `${potAmountFontPx}px` }}
                      >
                        {(tabletop?.pot ?? 0).toLocaleString()}
                      </div>
                    </div>
                    {highestBet > 0 && (
                      <div
                        data-table-high-bet={highestBet}
                        className="ml-1 border-l border-amber-200/40 pl-2 text-left"
                      >
                        <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-200">
                          {t.assisted.highBet}
                        </div>
                        <div
                          className="font-display font-bold leading-none text-amber-100 tabular-nums"
                          style={{ fontSize: `${Math.max(14, Math.round(potAmountFontPx * 0.78))}px` }}
                        >
                          {highestBet.toLocaleString()}
                        </div>
                      </div>
                    )}
                  </div>
                ) : isPlayerMeld && ownerAccent ? (
                  <span
                    className={`inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-0.5 font-display font-bold leading-none ${
                      compact ? 'text-[9px]' : 'text-[11px]'
                    } ${
                      isTargeted ? 'bg-amber-300 text-[#1f1408]' : 'bg-black/45 text-white'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full border border-white/70"
                      style={{ backgroundColor: ownerAccent.hex }}
                    />
                    <span className="min-w-0 truncate">
                      {zone.ownerName ?? t.zones.melds}
                      {!compact ? ` · ${t.zones.melds}` : ''}
                    </span>
                    {ownerTeam && ownerTeamStyle && (
                      <span
                        className="shrink-0 rounded px-1 py-0.5 font-mono text-[9px] font-black leading-none"
                        style={{
                          backgroundColor: ownerTeamStyle.bg,
                          color: ownerTeamStyle.text,
                        }}
                      >
                        {ownerTeam}
                      </span>
                    )}
                    {cardsInZoneCount > 0 && (
                      <span className="shrink-0 rounded bg-white/20 px-1 py-0.5 font-mono text-[9px] font-black leading-none tabular-nums">
                        {cardsInZoneCount}
                      </span>
                    )}
                  </span>
                ) : (
                  <span
                    className={`font-display rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-widest ${
                      isTargeted ? 'bg-amber-300 text-[#1f1408]' : 'bg-black/30 text-white'
                    }`}
                  >
                    {t.zones[zone.kind]}
                  </span>
                )}
              </div>
            );
          })}

          {/* Empty table prompt */}
          {communityCards.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <Sparkles className="h-7 w-7 text-amber-300/80" aria-hidden="true" />
              <p className="mt-2 max-w-sm text-base font-bold text-white/85">
                {t.tabletop.emptyTableHint}
              </p>
            </div>
          )}

          {/* Rendered Handcrafted Community Cards */}
          {visibleCards.map((card) => {
            const override = localOverrides[card.id];
            const rawX = override ? override.x : card.x;
            const rawY = override ? override.y : card.y;
            const isLocalDrag = Boolean(override);
            const isRemoteDrag = Boolean(card.lockedBy);
            const isDrawLocked = isLockedDrawPileCard(card);
            const ownerPlayer =
              activePack.modules.holdemBoard && card.playedByPlayerId
                ? playerById.get(card.playedByPlayerId)
                : undefined;
            const displayRotation = getCardDisplayRotation(card, localFlatRotate);
            const bounds = getCardBounds(card.lastOriginEdge, displayRotation);
            const displayX = isLocalDrag ? rawX : clamp(rawX, bounds.minX, bounds.maxX);
            const displayY = isLocalDrag ? rawY : clamp(rawY, bounds.minY, bounds.maxY);
            const isSelected = Boolean(activeSelectedCard && activeSelectedCard.id === card.id);

            return (
              <div
                key={card.id}
                onPointerDown={(e) => handleCardPointerDown(e, card)}
                onPointerMove={handleCardPointerMove}
                onPointerUp={(e) => finishCardPointer(e, false)}
                onPointerCancel={(e) => finishCardPointer(e, true)}
                className={`card-enter absolute touch-none ${
                  isDrawLocked ? 'cursor-default' : isLocalDrag ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                style={{
                  left: `${displayX * 100}%`,
                  top: `${displayY * 100}%`,
                  zIndex: isLocalDrag ? 9999 : card.zIndex,
                  transform: `translate(-50%, -50%) rotate(${displayRotation}deg) scale(${
                    (isLocalDrag ? 1.08 : 1) * effectiveCardScale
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
                  selected={isSelected}
                  dragging={isLocalDrag || isRemoteDrag}
                  dragAccentId={card.lockedBy?.accentId ?? (isLocalDrag ? 'amber' : undefined)}
                  stackBadge={card.id === topDrawCardId ? drawPileCount : undefined}
                  ownerBadge={
                    ownerPlayer ? { name: ownerPlayer.name, accentId: ownerPlayer.accentId } : undefined
                  }
                />
              </div>
            );
          })}
        </div>

        {/* 4B. Sibling Felt HUD Overlay Layer (z-20 — NEVER obscured by z-0 cards!) */}
        <div className="pointer-events-none absolute inset-0 z-20">
          {/* Live Card-Throw Landing Reticles (from local Split drag or remote phone aim preview) */}
          {activeAims.map((aim) => {
            const aimAccent = getSeatAccent(aim.accentId);
            const reticleW = Math.round(baseCardW * effectiveCardScale);
            const reticleH = Math.round(baseCardH * effectiveCardScale);
            return (
              <div
                key={aim.playerId}
                data-table-aim-reticle={aim.playerId}
                className={`absolute transition-[left,top,opacity] duration-75 ease-linear ${
                  aim.ready ? 'opacity-100' : 'opacity-40'
                }`}
                style={{
                  left: `${aim.x * 100}%`,
                  top: `${aim.y * 100}%`,
                  width: `${reticleW}px`,
                  height: `${reticleH}px`,
                  transform: 'translate(-50%, -50%)',
                }}
              >
                <div
                  className="flex h-full w-full items-center justify-center rounded-xl border-2 border-dashed"
                  style={{
                    borderColor: aimAccent.hex,
                    backgroundColor: `${aimAccent.hex}24`,
                    boxShadow: aim.ready
                      ? `0 0 24px ${aimAccent.hex}, inset 0 0 14px ${aimAccent.glow}`
                      : undefined,
                  }}
                >
                  <span
                    className="h-3 w-3 rounded-full border-2 border-white shadow"
                    style={{ backgroundColor: aimAccent.hex }}
                  />
                </div>
                {aim.playerName && (
                  <div
                    className="absolute bottom-[calc(100%+4px)] left-1/2 flex max-w-[160px] -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border border-white/80 bg-[var(--zark-panel-solid)]/95 px-2 py-0.5 text-[11px] font-extrabold text-[var(--zark-text)] shadow-lg"
                    style={{ borderColor: aimAccent.hex }}
                  >
                    <PlayerAvatarIcon avatarId={aim.avatarId} className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{aim.playerName}</span>
                    {aim.cardCount > 1 && (
                      <span className="font-mono text-[10px] font-black text-[var(--zark-accent)]">
                        ×{aim.cardCount}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Subtle live remote-control indicator when phone is in Table view paired with a TV */}
          {controllingTvLive && (
            <div
              data-controlling-tv-live="true"
              className="absolute right-2 top-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--zark-secondary)]/80 bg-[var(--zark-panel-solid)]/90 px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--zark-text)] shadow-md backdrop-blur-sm"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full bg-[var(--zark-secondary)]"
              />
              <span>{t.ux.controllingTvLive}</span>
            </div>
          )}

          {/* Top-Center Slot: Hold'em Winner Banner OR Floating Turn Spotlight Pill */}
          {activePack.modules.holdemBoard && tabletop?.potAwardedWinnerId && (() => {
            const winner = seatedPlayers.find((p) => p.id === tabletop.potAwardedWinnerId) ?? null;
            return (
              <div
                data-holdem-winner-banner="true"
                aria-live="polite"
                className="absolute left-1/2 top-2 z-30 flex max-w-[calc(100%-16px)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-3.5 py-2 shadow-2xl"
              >
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--zark-text)] sm:text-base">
                  <Trophy
                    className="h-5 w-5 shrink-0 text-[var(--zark-accent)]"
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {winner ? `${winner.name} ` : ''}
                    {t.assisted.winsRound}
                  </span>
                </div>
                {!passiveTv && (
                  <button
                    type="button"
                    data-holdem-felt-new-round="true"
                    onClick={() => {
                      play('card');
                      onNewRound();
                    }}
                    className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold sm:text-sm"
                  >
                    <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.assisted.newRound}</span>
                  </button>
                )}
              </div>
            );
          })()}

          {(!zenMode || passiveTv) &&
            !(activePack.modules.holdemBoard && tabletop?.potAwardedWinnerId) &&
            !hideTurnSpotlight &&
            hasSeatedPlayers &&
            turnPlayer &&
            turnAccent && (
            <div
              data-turn-spotlight="true"
              data-turn-pulse={spotlightPulse ? 'true' : undefined}
              aria-live="polite"
              className={`absolute left-1/2 flex max-w-[calc(100%-16px)] -translate-x-1/2 items-center overflow-hidden rounded-full border-2 bg-[var(--zark-panel-solid)] shadow-xl ${
                spotlightPulse ? 'zark-turn-pulse' : ''
              } ${
                compactCenterSpotlight
                  ? 'top-[6px] gap-[8px] px-[12px] py-[4px]'
                  : 'top-2 gap-2 px-3 py-1.5'
              }`}
              style={{
                borderColor: turnAccent.hex,
                boxShadow: `0 4px 18px ${turnAccent.glow}`,
              }}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-full border-2 border-white/80 shadow-sm ${
                  compactCenterSpotlight ? 'h-[28px] w-[28px]' : 'h-7 w-7'
                }`}
                style={{ backgroundColor: turnAccent.hex }}
              >
                <PlayerAvatarIcon
                  avatarId={turnPlayer.avatarId}
                  className={compactCenterSpotlight ? 'h-[20px] w-[20px]' : 'h-5 w-5'}
                />
              </span>
              <span
                className={`min-w-0 truncate font-extrabold text-[var(--zark-text)] ${
                  compactCenterSpotlight
                    ? 'max-w-[200px] text-[15px] leading-tight'
                    : 'max-w-[130px] text-sm sm:max-w-[200px]'
                }`}
              >
                {turnPlayer.name}
              </span>
              <span
                className={`min-w-0 truncate font-extrabold uppercase tracking-wide text-[var(--zark-accent)] ${
                  compactCenterSpotlight ? 'text-[13px] leading-tight' : 'text-xs'
                }`}
              >
                {isMyTurn ? t.ux.yourTurn : t.ux.playerTurn}
              </span>
              <span
                aria-hidden="true"
                className={`shrink-0 font-mono font-extrabold text-[var(--zark-secondary)] ${
                  compactCenterSpotlight ? 'text-[15px] leading-none' : 'text-sm'
                }`}
              >
                {effectiveTurnDirection === -1 ? '↺' : '↻'}
              </span>
              {showRoundBadge && (
                <span
                  title={`${t.assisted.round} ${effectiveRoundNumber}`}
                  className={`shrink-0 rounded-full border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] font-mono font-extrabold tabular-nums text-[var(--zark-text-muted)] ${
                    compactCenterSpotlight
                      ? 'px-[8px] py-[2px] text-[12px] leading-none'
                      : 'px-2 py-0.5 text-[11px]'
                  }`}
                >
                  #{effectiveRoundNumber}
                </span>
              )}
            </div>
          )}

          {!zenMode && !hasSeatedPlayers && handleOpenQr && (
            <div className="absolute left-1/2 top-2 max-w-[calc(100%-1rem)] -translate-x-1/2">
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  handleOpenQr();
                }}
                className="btn-tactile btn-tactile-gold pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-full px-4 py-2 text-sm font-extrabold shadow-xl"
              >
                <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.ux.scanQrToDeal}</span>
              </button>
            </div>
          )}

          {/* Bottom Controls Row: Take Card + Explicit Flip Selected Card + Undo / Flip Tip */}
          {!anyPullBelow && (
            <div className="absolute inset-x-2 bottom-2 flex flex-wrap items-end justify-between gap-[6px]">
              <div className="flex flex-wrap items-center gap-[6px]">
                {!disablePlayerDraw && !zenMode && isCurrentPlayerSeated && communityCards.length > 0 && (
                  <button
                    type="button"
                    onClick={handleTapPullToHand}
                    className={`btn-tactile pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center gap-[4px] font-extrabold shadow-lg ${
                      compact
                        ? 'rounded-[14px] px-[9px] py-[4px] text-[12px] leading-tight'
                        : 'rounded-2xl px-3.5 py-2 text-sm'
                    } ${activeSelectedCard ? 'btn-tactile-gold' : 'btn-tactile-surface'}`}
                  >
                    <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.ux.pullToHand}</span>
                  </button>
                )}

                {!zenMode && activeSelectedCard && (
                  <button
                    type="button"
                    data-community-flip-button="true"
                    onClick={() => {
                      play('flip');
                      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                        navigator.vibrate?.(12);
                      }
                      dismissFlipTip();
                      onFlipCard(activeSelectedCard.id);
                    }}
                    className={`btn-tactile pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center gap-[4px] font-extrabold shadow-lg ${
                      compact
                        ? 'rounded-[14px] px-[9px] py-[4px] text-[12px] leading-tight'
                        : 'rounded-2xl px-3.5 py-2 text-sm'
                    } ${!isCurrentPlayerSeated ? 'btn-tactile-gold' : 'btn-tactile-surface'}`}
                  >
                    <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{t.ux.flipCard}</span>
                  </button>
                )}
              </div>

              {!zenMode && !hideTurnActionsInSplit && canUndoLastSend && onUndoLastSend ? (
                <button
                  type="button"
                  data-community-undo-button="true"
                  aria-label={t.ux.undoPlayAria}
                  onClick={onUndoLastSend}
                  className={`btn-tactile btn-tactile-gold pointer-events-auto inline-flex min-h-[48px] min-w-[48px] items-center gap-[4px] font-extrabold shadow-lg ${
                    compact
                      ? 'rounded-[14px] px-[9px] py-[4px] text-[12px] leading-tight'
                      : 'rounded-2xl px-3.5 py-2 text-sm'
                  }`}
                >
                  <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {t.ux.undoPlay}
                    {undoCount > 1 ? ` (${undoCount})` : ''}
                  </span>
                </button>
              ) : (
                !zenMode &&
                !compact &&
                !flipTipDismissed &&
                communityCards.length > 0 && (
                  <div className="pointer-events-auto inline-flex max-w-full items-center gap-2 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 py-1 pl-3 pr-1 text-xs font-bold text-[var(--zark-text)] shadow-xl backdrop-blur-md">
                    <span className="leading-snug">{t.ux.doubleTapFlipTip}</span>
                    <button
                      type="button"
                      onClick={() => {
                        play('tap');
                        dismissFlipTip();
                      }}
                      className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl px-3 text-xs font-extrabold"
                    >
                      {t.ux.dismissTip}
                    </button>
                  </div>
                )
              )}
            </div>
          )}

          {/* Split-Mode Pull-Down Target Banner (z-20 strictly above z-0 cards!) */}
          {anyPullBelow && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-500/95 px-4 py-2.5 text-sm font-extrabold text-[#1f1408] shadow-xl">
              <ArrowDown className="h-5 w-5 animate-bounce" aria-hidden="true" />
              <span>{t.tabletop.dropToPullHand}</span>
            </div>
          )}
        </div>
      </div>

      {/* 5. Portaled 1-Tap "Table Controls" Sheet (z-50 on document.body -> NEVER clips!) */}
      {!zenMode && (
        <TableControlsSheet
          open={controlsOpen}
          titleId={controlsTitleId}
          dialogRef={controlsDialogRef}
          activePack={activePack}
          tabletop={tabletop}
          hasSeatedPlayers={hasSeatedPlayers}
          communityCardCount={communityCards.length}
          localFlatRotate={localFlatRotate}
          handleOpenQr={handleOpenQr}
          closeControlsSheet={closeControlsSheet}
          handleToggleFlatTableRotate={handleToggleFlatTableRotate}
          handleNotify={handleNotify}
          onDealCards={onDealCards}
          onShuffleDeck={onShuffleDeck}
          onNewRound={onNewRound}
          onRecallAll={onRecallAll}
          onSpawnDeck={onSpawnDeck}
          onResetChips={onResetChips}
          play={play}
          renderConfirmedActionButton={renderConfirmedActionButton}
        />
      )}

      {/* 6. Portaled Celebration Confetti (z-50 on document.body) */}
      {celebrating &&
        typeof document !== 'undefined' &&
        createPortal(<ConfettiBurst active={true} />, document.body)}
    </div>
  );
}
