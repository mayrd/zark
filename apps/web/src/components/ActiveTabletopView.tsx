import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getGamePack,
  type DeckPreset,
  type DeviceRole,
  type GamePackId,
  type LudoPosition,
  type RoomState,
  type TableEdge,
  type TabletopClientState,
  type TeamId,
  type ThrowAimPreviewPayload,
  type ThrowAimUpdatedEvent,
  type TrainPlayerColor,
  type TrainRouteLength,
  type YahtzeeCategory,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useShortViewport } from '../hooks/useShortViewport';
import { useSound } from '../hooks/useSound';
import { useTabletopFoley } from '../hooks/useTabletopFoley';
import { useTabletopShortcuts } from '../hooks/useTabletopShortcuts';
import type { ConnectionState } from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';
import { getGameMeta } from '../i18n/gameMeta';
import { CenterTabletopShell } from './tabletop/CenterTabletopShell';
import { PhoneTabletopShell, type PhoneViewMode } from './tabletop/PhoneTabletopShell';

export interface ActiveTabletopViewProps {
  room: RoomState;
  tabletop: TabletopClientState | null;
  role: DeviceRole;
  currentPlayerId: string | null;
  connState: ConnectionState;
  wakeLockActive: boolean;
  showSeatPicker: boolean;
  onSetShowSeatPicker: (open: boolean) => void;
  onClaimSeat: (edge: TableEdge) => void;
  onLeaveSeat: () => void;
  onRemovePlayer: (playerId: string) => void;
  onBackToLobby: () => void;
  onOpenQr: () => void;
  onOpenDiagnostics: () => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onNewRound: () => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onRecallAll: () => void;
  onStartCardDrag: (cardId: string) => Promise<boolean>;
  onMoveCardDrag: (cardId: string, x: number, y: number) => void;
  onEndCardDrag: (cardId: string, x: number, y: number) => void;
  onFlipCard: (cardId: string) => void;
  onSendToCommunity: (
    cardIds: string[],
    opts?: {
      xHint?: number;
      yHint?: number;
      rotateToSeat?: boolean;
      targetX?: number;
      targetY?: number;
      targetZoneId?: string;
      faceUp?: boolean;
    },
  ) => void;
  remoteAims?: readonly ThrowAimUpdatedEvent[];
  onEmitThrowAim?: (payload: ThrowAimPreviewPayload) => void;
  onPullToHand: (opts?: { cardId?: string; cardIds?: string[]; targetPlayerId?: string }) => void;
  onReorderHand: (orderedCardIds: string[]) => void;
  onSortHand: () => void;
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onBetChips: (amount: number, allIn?: boolean) => void;
  onFoldHand: () => void;
  onCheckTurn: () => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
  onDealHoldemStage: () => void;
  onClaimTrick: (winnerPlayerId: string) => void;
  onSetBid: (playerId: string, bid: number | null) => void;
  onAdjustScore: (playerId: string, delta: number) => void;
  onSetPlayerTeam: (playerId: string, team: TeamId | null) => void;
  onPullDiscardPile: (targetPlayerId?: string) => void;
  onCommitWizardRound: () => void;
  onRollDice: () => void;
  onToggleDieLock: (dieId: string) => void;
  onSetDiceCount: (count: number) => void;
  onMoveLudoPawn: (pawnId: string) => void;
  onDragLudoPawn: (pawnId: string, target: LudoPosition) => void;
  onScoreYahtzeeCategory: (category: YahtzeeCategory, targetPlayerId?: string) => void;
  onDrawTileRummyTile: () => void;
  onDiscardTileRummyTile: (tileId: string) => void;
  onDrawTileRummyDiscard: () => void;
  onPlayTileRummyMeld: (tileIds: string[]) => void;
  onAddTileRummyToMeld: (tileIds: string | string[], meldId: string, position?: 'start' | 'end') => void;
  onReturnTileRummyTile: (tileId: string, fromMeldId: string) => void;
  onSortTileRummyRack: (mode: 'color' | 'number') => void;
  onUndoTileRummyTurn: () => void;
  onEndTileRummyTurn: () => void;
  onSkyjoFlipCard: (slotIndex: number) => void;
  onSkyjoDrawPile: () => void;
  onSkyjoTakeDiscard: () => void;
  onSkyjoSwapSlot: (slotIndex: number) => void;
  onSkyjoDiscardHeld: () => void;
  onSkyjoCancelHeld: () => void;
  onSkyjoNextRound: () => void;
  onTtrDrawPile: () => void;
  onTtrTakeMarket: (slotIndex: number) => void;
  onTtrDiscardCards: (cardIds: string[], routeLength?: TrainRouteLength) => void;
  onTtrTakeDiscard: () => void;
  onTtrShuffleDiscard: () => void;
  onTtrRefreshMarket: () => void;
  onTtrSortHand: () => void;
  onTtrSetPlayerColor: (color: TrainPlayerColor, playerId?: string) => void;
  onTtrScoreRoute: (routeLength: TrainRouteLength, playerId?: string) => void;
  onTtrAdjustScore: (delta: number, playerId?: string) => void;
  onTtrUndoScore: (playerId?: string) => void;
  onTtrEndTurn: () => void;
}

interface LastSentBatch {
  cardIds: string[];
  gameId: GamePackId;
  roundNumber: number;
  confirmedOnTable: boolean;
}

const CONFIRM_TIMEOUT_MS = 4000;
const UNDO_PLAY_TIMEOUT_MS = 8000;
const TURN_PULSE_DURATION_MS = 1600;
const FLAT_ROTATE_STORAGE_KEY = 'zark.pref.flatTableRotate';
const COMPACT_LANDSCAPE_QUERY = '(max-height: 460px) and (orientation: landscape)';
const WIDE_SPLIT_QUERY =
  '(min-width: 768px) and (orientation: landscape), (min-width: 1180px)';

function loadFlatTableRotatePref(): boolean {
  try {
    const raw = window.localStorage.getItem(FLAT_ROTATE_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches);
    setMatches(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}

function useIsCompactLandscape(): boolean {
  return useMediaQuery(COMPACT_LANDSCAPE_QUERY);
}

function useIsWideSplit(): boolean {
  return useMediaQuery(WIDE_SPLIT_QUERY);
}

export function ActiveTabletopView({
  room,
  tabletop,
  role,
  currentPlayerId,
  wakeLockActive,
  showSeatPicker,
  onSetShowSeatPicker,
  onClaimSeat,
  onLeaveSeat,
  onRemovePlayer,
  onBackToLobby,
  onOpenQr,
  onSpawnDeck,
  onNewRound,
  onDealCards,
  onShuffleDeck,
  onRecallAll,
  onStartCardDrag,
  onMoveCardDrag,
  onEndCardDrag,
  onFlipCard,
  onSendToCommunity,
  remoteAims,
  onEmitThrowAim,
  onPullToHand,
  onReorderHand,
  onSortHand,
  onAdvanceTurn,
  onReverseDirection,
  onBetChips,
  onFoldHand,
  onCheckTurn,
  onAwardPot,
  onResetChips,
  onDealHoldemStage,
  onClaimTrick,
  onSetBid,
  onAdjustScore,
  onSetPlayerTeam,
  onPullDiscardPile,
  onCommitWizardRound,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
  onMoveLudoPawn,
  onDragLudoPawn,
  onScoreYahtzeeCategory,
  onDrawTileRummyTile,
  onDiscardTileRummyTile,
  onDrawTileRummyDiscard,
  onPlayTileRummyMeld,
  onAddTileRummyToMeld,
  onReturnTileRummyTile,
  onSortTileRummyRack,
  onUndoTileRummyTurn,
  onEndTileRummyTurn,
  onSkyjoFlipCard,
  onSkyjoDrawPile,
  onSkyjoTakeDiscard,
  onSkyjoSwapSlot,
  onSkyjoDiscardHeld,
  onSkyjoCancelHeld,
  onSkyjoNextRound,
  onTtrDrawPile,
  onTtrTakeMarket,
  onTtrDiscardCards,
  onTtrTakeDiscard,
  onTtrShuffleDiscard,
  onTtrRefreshMarket,
  onTtrSortHand,
  onTtrSetPlayerColor,
  onTtrScoreRoute,
  onTtrAdjustScore,
  onTtrUndoScore,
  onTtrEndTurn,
}: ActiveTabletopViewProps) {
  const { t, locale } = useI18n();
  const appActions = useAppActions();
  const { textScale, itemScale, stepItemScale } = useDisplayScale();
  const { enabled: soundEnabled, toggleSound, play } = useSound();
  const isCompactLandscape = useIsCompactLandscape();
  const isWideSplit = useIsWideSplit();
  const isShortViewport = useShortViewport();

  const fourColorSuits = appActions.fourColorSuits;
  const isPhonesOnly = room.tableScreenCount === 0;
  const seatedPlayers = useMemo(
    () => room.players.filter((p) => p.seat !== null),
    [room.players],
  );
  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox', appActions.customPacks);
  const mode = activePack.modules.mode ?? 'cards';
  const isLudoMode = mode === 'ludo' && Boolean(tabletop?.ludo);
  const isYahtzeeMode = mode === 'yahtzee' && Boolean(tabletop?.yahtzee);
  const isTileRummyMode = mode === 'tile-rummy' && Boolean(tabletop?.tileRummy);
  const isSkyjoMode = Boolean(tabletop?.skyjo);
  const isTicketToRideMode = mode === 'ticket-to-ride' && Boolean(tabletop?.ticketToRide);
  const gameCopy = getGameMeta(t, locale, activePack.id, appActions.customPacks);

  // Mobile & tablet 3-way view mode: default to smart Split view regardless of Center Screen presence
  const [phoneViewMode, setPhoneViewMode] = useState<PhoneViewMode>('split');
  const phoneViewModeRef = useRef<PhoneViewMode>(phoneViewMode);
  phoneViewModeRef.current = phoneViewMode;

  const prevTableScreenCountRef = useRef<number>(room.tableScreenCount);
  const prevRoomCodeRef = useRef<string>(room.code);

  const isPassiveTv = appActions.isPassiveTv;
  const [highlightedSeatPlayerId, setHighlightedSeatPlayerId] = useState<string | null>(null);
  const [flatTableRotate, setFlatTableRotate] = useState<boolean>(() =>
    role === 'table' && (isPassiveTv || room.tvDisplay.revision > 0)
      ? room.tvDisplay.flatTableRotate
      : loadFlatTableRotatePref(),
  );
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [tvDealerOpen, setTvDealerOpen] = useState(false);
  const [zenMode, setZenMode] = useState<boolean>(() =>
    Boolean(role === 'table' && (isPassiveTv || room.tvDisplay.cleanMode)),
  );
  const lastTvDisplaySyncRef = useRef<{ code: string; revision: number } | null>(null);
  const [backConfirmArmed, setBackConfirmArmed] = useState(false);
  const backConfirmTimerRef = useRef<number | null>(null);
  const [lastSentBatch, setLastSentBatch] = useState<LastSentBatch | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const [turnPulseActive, setTurnPulseActive] = useState(false);
  const turnPulseTimerRef = useRef<number | null>(null);
  const prevPlayerTurnRef = useRef<{ gameId: GamePackId; turnPlayerId: string | null } | null>(
    null,
  );

  // Sync TV Clean Mode & Card Orientation when controlled remotely from a phone
  useEffect(() => {
    if (role !== 'table') return;
    const prev = lastTvDisplaySyncRef.current;
    if (prev && prev.code === room.code && prev.revision === room.tvDisplay.revision) {
      return;
    }
    lastTvDisplaySyncRef.current = { code: room.code, revision: room.tvDisplay.revision };
    if (prev || isPassiveTv || room.tvDisplay.revision > 0 || room.tvDisplay.cleanMode) {
      setZenMode(room.tvDisplay.cleanMode);
      setFlatTableRotate(room.tvDisplay.flatTableRotate);
    }
  }, [
    isPassiveTv,
    role,
    room.code,
    room.tvDisplay.cleanMode,
    room.tvDisplay.flatTableRotate,
    room.tvDisplay.revision,
  ]);

  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);

  // Remote-driven Foley audio refs (Center Screen)
  const lastLocalTableActionAtRef = useRef<number>(0);

  const markLocalTableAction = useCallback(() => {
    lastLocalTableActionAtRef.current = Date.now();
  }, []);

  const clearBackConfirmArm = useCallback(() => {
    if (backConfirmTimerRef.current !== null) {
      window.clearTimeout(backConfirmTimerRef.current);
      backConfirmTimerRef.current = null;
    }
    setBackConfirmArmed(false);
  }, []);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (backConfirmTimerRef.current !== null) {
        window.clearTimeout(backConfirmTimerRef.current);
      }
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      if (turnPulseTimerRef.current !== null) {
        window.clearTimeout(turnPulseTimerRef.current);
      }
    };
  }, []);

  // Allow Escape to disarm 2-tap Back to Lobby confirmation cleanly (matches PokerChipTray)
  useEffect(() => {
    if (!backConfirmArmed) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearBackConfirmArm();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [backConfirmArmed, clearBackConfirmArm]);

  const handleBackToLobbyTap = useCallback(() => {
    if (backConfirmArmed) {
      clearBackConfirmArm();
      play('tap');
      onBackToLobby();
      return;
    }
    play('tap');
    setBackConfirmArmed(true);
    if (backConfirmTimerRef.current !== null) {
      window.clearTimeout(backConfirmTimerRef.current);
    }
    backConfirmTimerRef.current = window.setTimeout(() => {
      backConfirmTimerRef.current = null;
      setBackConfirmArmed(false);
    }, CONFIRM_TIMEOUT_MS);
  }, [backConfirmArmed, clearBackConfirmArm, onBackToLobby, play]);

  const handleToggleFlatTableRotate = useCallback(() => {
    setFlatTableRotate((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FLAT_ROTATE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Transition-aware TV attach / detach handling on mobile phones (never collapses pinned Split/Table)
  useEffect(() => {
    if (role !== 'player') {
      prevTableScreenCountRef.current = room.tableScreenCount;
      prevRoomCodeRef.current = room.code;
      return;
    }

    if (prevRoomCodeRef.current !== room.code) {
      prevRoomCodeRef.current = room.code;
      prevTableScreenCountRef.current = room.tableScreenCount;
      setPhoneViewMode('split');
      return;
    }

    const prevCount = prevTableScreenCountRef.current;
    const currCount = room.tableScreenCount;
    prevTableScreenCountRef.current = currCount;

    if (prevCount === 0 && currCount > 0) {
      const isShowingTable = phoneViewModeRef.current !== 'hand';
      appActions.notify(t.ux.tvConnectedToast, {
        tone: 'info',
        replaceKey: 'tv-connection',
        action: isShowingTable
          ? {
              label: t.ux.hideTableAction,
              onClick: () => {
                onSetShowSeatPicker(false);
                setPhoneViewMode('hand');
              },
            }
          : undefined,
      });
    } else if (prevCount > 0 && currCount === 0) {
      setPhoneViewMode((prev) => (prev === 'hand' ? 'split' : prev));
      appActions.notify(t.ux.tvDisconnectedToast, {
        tone: 'info',
        replaceKey: 'tv-connection',
      });
    }
  }, [
    role,
    room.code,
    room.tableScreenCount,
    appActions,
    onSetShowSeatPicker,
    t.ux.tvConnectedToast,
    t.ux.tvDisconnectedToast,
    t.ux.hideTableAction,
  ]);

  // Fullscreen listener
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections
    }
  }, []);

  // Center Screen keyboard & TV-remote shortcuts (F / Q / S / + / - / H / Space / Escape)
  useTabletopShortcuts({
    role,
    scoreboardOpen,
    setScoreboardOpen,
    zenMode,
    setZenMode,
    fullscreenSupported,
    toggleFullscreen,
    activePack,
    isLudoMode,
    tabletop,
    seatedPlayerCount: seatedPlayers.length,
    stepItemScale,
    play,
    onOpenQr,
    onRollDice,
    onAdvanceTurn,
    markLocalTableAction,
  });

  // Remote-driven Foley audio diff effect (Center Screen only; skips Ludo 'win' since LudoBoardSurface plays it once)
  useTabletopFoley(role, tabletop, isLudoMode, play, lastLocalTableActionAtRef);

  const currentPlayer = useMemo(
    () => room.players.find((p) => p.id === currentPlayerId) ?? null,
    [room.players, currentPlayerId],
  );

  // Player-side Turn-Start chime, haptic pulse & visual spotlight pulse (Cards & Ludo)
  useEffect(() => {
    const hasTurnTracking = Boolean(activePack.modules.turnTracker || isLudoMode);
    if (role !== 'player' || !currentPlayerId || !tabletop || !hasTurnTracking) {
      prevPlayerTurnRef.current = null;
      setTurnPulseActive(false);
      return;
    }

    const currTurn = tabletop.turnPlayerId;
    const prev = prevPlayerTurnRef.current;
    prevPlayerTurnRef.current = { gameId: tabletop.activeGameId, turnPlayerId: currTurn };

    if (!prev || prev.gameId !== tabletop.activeGameId) {
      return;
    }

    if (
      seatedPlayers.length >= 2 &&
      prev.turnPlayerId !== currentPlayerId &&
      currTurn === currentPlayerId
    ) {
      play('turn');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.([18, 55, 28]);
      }
      setTurnPulseActive(true);
      if (turnPulseTimerRef.current !== null) {
        window.clearTimeout(turnPulseTimerRef.current);
      }
      turnPulseTimerRef.current = window.setTimeout(() => {
        turnPulseTimerRef.current = null;
        setTurnPulseActive(false);
      }, TURN_PULSE_DURATION_MS);
    } else if (currTurn !== currentPlayerId && turnPulseActive) {
      setTurnPulseActive(false);
    }
  }, [
    activePack.modules.turnTracker,
    currentPlayerId,
    isLudoMode,
    play,
    role,
    seatedPlayers.length,
    tabletop,
    turnPulseActive,
  ]);

  // Keep Undo batch valid only while sent cards remain unlocked on table in same game/round
  useEffect(() => {
    if (!lastSentBatch) return;
    if (
      !tabletop ||
      !currentPlayer?.seat ||
      lastSentBatch.gameId !== tabletop.activeGameId ||
      lastSentBatch.roundNumber !== tabletop.roundNumber
    ) {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      setLastSentBatch(null);
      return;
    }

    const communityById = new Map(tabletop.communityCards.map((c) => [c.id, c]));
    const anyArrivedOnTable = lastSentBatch.cardIds.some((id) => communityById.has(id));
    if (!lastSentBatch.confirmedOnTable && anyArrivedOnTable) {
      setLastSentBatch((prev) => (prev ? { ...prev, confirmedOnTable: true } : null));
      return;
    }

    if (lastSentBatch.confirmedOnTable) {
      const remainingUnlocked = lastSentBatch.cardIds.filter((id) => {
        const card = communityById.get(id);
        return Boolean(card && !card.lockedBy);
      });
      if (remainingUnlocked.length === 0) {
        if (undoTimerRef.current !== null) {
          window.clearTimeout(undoTimerRef.current);
          undoTimerRef.current = null;
        }
        setLastSentBatch(null);
      }
    }
  }, [currentPlayer?.seat, lastSentBatch, tabletop]);

  const recallableUndoCardIds = useMemo(() => {
    if (
      !lastSentBatch ||
      !tabletop ||
      !currentPlayer?.seat ||
      lastSentBatch.gameId !== tabletop.activeGameId ||
      lastSentBatch.roundNumber !== tabletop.roundNumber
    ) {
      return [];
    }
    if (!lastSentBatch.confirmedOnTable) {
      return lastSentBatch.cardIds;
    }
    const communityById = new Map(tabletop.communityCards.map((c) => [c.id, c]));
    return lastSentBatch.cardIds.filter((id) => {
      const card = communityById.get(id);
      return Boolean(card && !card.lockedBy);
    });
  }, [currentPlayer?.seat, lastSentBatch, tabletop]);

  const canUndoLastSend = Boolean(
    currentPlayerId && currentPlayer?.seat && lastSentBatch && recallableUndoCardIds.length > 0,
  );
  const undoCount = recallableUndoCardIds.length;

  const handlePlayerSendToCommunity = useCallback(
    (
      cardIds: string[],
      opts?: {
        xHint?: number;
        yHint?: number;
        rotateToSeat?: boolean;
        targetX?: number;
        targetY?: number;
        targetZoneId?: string;
        faceUp?: boolean;
      },
    ) => {
      onSendToCommunity(cardIds, opts);
      if (!tabletop || cardIds.length === 0) return;
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
      setLastSentBatch({
        cardIds: [...cardIds],
        gameId: tabletop.activeGameId,
        roundNumber: tabletop.roundNumber,
        confirmedOnTable: false,
      });
      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null;
        setLastSentBatch(null);
      }, UNDO_PLAY_TIMEOUT_MS);
    },
    [onSendToCommunity, tabletop],
  );

  const handleUndoLastSend = useCallback(() => {
    if (!canUndoLastSend || !currentPlayerId) return;
    const idsToRecall = [...recallableUndoCardIds];
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    setLastSentBatch(null);
    play('undo');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(14);
    }
    onPullToHand({ cardIds: idsToRecall, targetPlayerId: currentPlayerId });
  }, [canUndoLastSend, currentPlayerId, onPullToHand, play, recallableUndoCardIds]);

  // Derived HUD maps for M4 AdaptiveTableCanvas props
  const chipsByPlayer = activePack.modules.chipsPot ? tabletop?.chips : undefined;
  const betsByPlayer = activePack.modules.chipsPot ? tabletop?.playerBets : undefined;
  const tricksByPlayer = activePack.modules.trickSweeper ? tabletop?.tricks : undefined;
  const scoresByPlayer = activePack.modules.scoreSheet ? tabletop?.scores : undefined;
  const bidsByPlayer =
    activePack.modules.scoreSheet === 'wizard-bids' ? tabletop?.bids : undefined;
  const teamsByPlayer = tabletop?.teams;

  const discardPileCount = useMemo(() => {
    if (!activePack.modules.takeDiscardPile || !tabletop) return 0;
    const discardZone = activePack.zones.find((z) => z.kind === 'discard') ?? {
      id: 'discard',
      kind: 'discard' as const,
      x: 0.58,
      y: 0.5,
      w: 0.14,
      h: 0.26,
    };
    return tabletop.communityCards.filter(
      (c) =>
        !c.lockedBy &&
        Math.abs(c.x - discardZone.x) <= discardZone.w / 2 + 0.03 &&
        Math.abs(c.y - discardZone.y) <= discardZone.h / 2 + 0.015,
    ).length;
  }, [activePack.modules.takeDiscardPile, activePack.zones, tabletop]);

  const activeTurnPlayer = useMemo(() => {
    if (!activePack.modules.turnTracker || !tabletop?.turnPlayerId) return null;
    return room.players.find((p) => p.id === tabletop.turnPlayerId) ?? null;
  }, [activePack.modules.turnTracker, room.players, tabletop?.turnPlayerId]);

  const notifyInfo = useCallback(
    (msg: string) => {
      appActions.notify(msg, 'info');
    },
    [appActions],
  );

  if (!tabletop) {
    return (
      <div
        data-tabletop-syncing="true"
        role="status"
        aria-live="polite"
        className="mx-auto flex h-full min-h-[240px] w-full max-w-md flex-1 items-center justify-center p-6"
      >
        <div className="zark-panel flex flex-col items-center gap-3 rounded-3xl border-2 px-6 py-5 text-center shadow-xl">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[var(--zark-border)] border-t-[var(--zark-accent)]" />
          <p className="text-sm font-extrabold text-[var(--zark-text)]">
            {t.ux.reconnectingBanner}
          </p>
        </div>
      </div>
    );
  }

  // --- CENTER TABLE SCREEN VIEW (Full-Viewport Living-Room TV + Zen Mode + Shortcuts) ---
  if (role === 'table') {
    return (
      <CenterTabletopShell
        room={room}
        tabletop={tabletop}
        activePack={activePack}
        gameTitle={gameCopy.title}
        isLudoMode={isLudoMode}
        isYahtzeeMode={isYahtzeeMode}
        isTileRummyMode={isTileRummyMode}
        isSkyjoMode={isSkyjoMode}
        isTicketToRideMode={isTicketToRideMode}
        isPassiveTv={isPassiveTv}
        wakeLockActive={wakeLockActive}
        textScale={textScale}
        isShortViewport={isShortViewport}
        zenMode={zenMode}
        setZenMode={setZenMode}
        scoreboardOpen={scoreboardOpen}
        setScoreboardOpen={setScoreboardOpen}
        backConfirmArmed={backConfirmArmed}
        soundEnabled={soundEnabled}
        toggleSound={toggleSound}
        fullscreenSupported={fullscreenSupported}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        fourColorSuits={fourColorSuits}
        flatTableRotate={flatTableRotate}
        handleToggleFlatTableRotate={handleToggleFlatTableRotate}
        seatedPlayers={seatedPlayers}
        highlightedSeatPlayerId={highlightedSeatPlayerId}
        setHighlightedSeatPlayerId={setHighlightedSeatPlayerId}
        chipsByPlayer={chipsByPlayer}
        betsByPlayer={betsByPlayer}
        tricksByPlayer={tricksByPlayer}
        scoresByPlayer={scoresByPlayer}
        bidsByPlayer={bidsByPlayer}
        teamsByPlayer={teamsByPlayer}
        discardPileCount={discardPileCount}
        remoteAims={remoteAims}
        markLocalTableAction={markLocalTableAction}
        handleBackToLobbyTap={handleBackToLobbyTap}
        onOpenOptions={appActions.openOptions}
        onOpenRules={() => appActions.openRules(activePack.id)}
        onOpenQr={onOpenQr}
        onUpdateTvDisplay={appActions.updateTvDisplay}
        onClaimSeat={onClaimSeat}
        onRemovePlayer={onRemovePlayer}
        onSpawnDeck={onSpawnDeck}
        onNewRound={onNewRound}
        onDealCards={onDealCards}
        onShuffleDeck={onShuffleDeck}
        onRecallAll={onRecallAll}
        onStartCardDrag={onStartCardDrag}
        onMoveCardDrag={onMoveCardDrag}
        onEndCardDrag={onEndCardDrag}
        onFlipCard={onFlipCard}
        onPullToHand={onPullToHand}
        onPullDiscardPile={onPullDiscardPile}
        onAdvanceTurn={onAdvanceTurn}
        onReverseDirection={onReverseDirection}
        onDealHoldemStage={onDealHoldemStage}
        onAwardPot={onAwardPot}
        onResetChips={onResetChips}
        onClaimTrick={onClaimTrick}
        onSetBid={onSetBid}
        onAdjustScore={onAdjustScore}
        onSetPlayerTeam={onSetPlayerTeam}
        onCommitWizardRound={onCommitWizardRound}
        onRollDice={onRollDice}
        onToggleDieLock={onToggleDieLock}
        onSetDiceCount={onSetDiceCount}
        onMoveLudoPawn={onMoveLudoPawn}
        onDragLudoPawn={onDragLudoPawn}
        onScoreYahtzeeCategory={onScoreYahtzeeCategory}
        onReturnTileRummyTile={onReturnTileRummyTile}
        onDrawTileRummyDiscard={onDrawTileRummyDiscard}
        onSkyjoNextRound={onSkyjoNextRound}
        onTtrDrawPile={onTtrDrawPile}
        onTtrTakeMarket={onTtrTakeMarket}
        onTtrTakeDiscard={onTtrTakeDiscard}
        onTtrShuffleDiscard={onTtrShuffleDiscard}
        onTtrRefreshMarket={onTtrRefreshMarket}
        onTtrSetPlayerColor={onTtrSetPlayerColor}
        onTtrScoreRoute={onTtrScoreRoute}
        onTtrAdjustScore={onTtrAdjustScore}
        onTtrUndoScore={onTtrUndoScore}
        onTtrEndTurn={onTtrEndTurn}
        onNotifyInfo={notifyInfo}
        play={play}
      />
    );
  }

  // --- PLAYER DEVICE VIEW (Mobile Phone / Seamless Hybrid & Phones-Only Mode) ---
  return (
    <PhoneTabletopShell
      room={room}
      tabletop={tabletop}
      activePack={activePack}
      currentPlayer={currentPlayer}
      currentPlayerId={currentPlayerId}
      seatedPlayers={seatedPlayers}
      activeTurnPlayer={activeTurnPlayer}
      isLudoMode={isLudoMode}
      isYahtzeeMode={isYahtzeeMode}
      isTileRummyMode={isTileRummyMode}
      isSkyjoMode={isSkyjoMode}
      isTicketToRideMode={isTicketToRideMode}
      isPhonesOnly={isPhonesOnly}
      isCompactLandscape={isCompactLandscape}
      isWideSplit={isWideSplit}
      phoneViewMode={phoneViewMode}
      setPhoneViewMode={setPhoneViewMode}
      textScale={textScale}
      itemScale={itemScale}
      wakeLockActive={wakeLockActive}
      showSeatPicker={showSeatPicker}
      onSetShowSeatPicker={onSetShowSeatPicker}
      backConfirmArmed={backConfirmArmed}
      handleBackToLobbyTap={handleBackToLobbyTap}
      scoreboardOpen={scoreboardOpen}
      setScoreboardOpen={setScoreboardOpen}
      tvDealerOpen={tvDealerOpen}
      setTvDealerOpen={setTvDealerOpen}
      fourColorSuits={fourColorSuits}
      flatTableRotate={flatTableRotate}
      handleToggleFlatTableRotate={handleToggleFlatTableRotate}
      highlightedSeatPlayerId={highlightedSeatPlayerId}
      setHighlightedSeatPlayerId={setHighlightedSeatPlayerId}
      turnPulseActive={turnPulseActive}
      canUndoLastSend={canUndoLastSend}
      undoCount={undoCount}
      handleUndoLastSend={handleUndoLastSend}
      handlePlayerSendToCommunity={handlePlayerSendToCommunity}
      remoteAims={remoteAims}
      onEmitThrowAim={onEmitThrowAim}
      chipsByPlayer={chipsByPlayer}
      betsByPlayer={betsByPlayer}
      tricksByPlayer={tricksByPlayer}
      scoresByPlayer={scoresByPlayer}
      bidsByPlayer={bidsByPlayer}
      teamsByPlayer={teamsByPlayer}
      discardPileCount={discardPileCount}
      onOpenOptions={appActions.openOptions}
      onOpenQr={onOpenQr}
      onClaimSeat={onClaimSeat}
      onLeaveSeat={onLeaveSeat}
      onRemovePlayer={onRemovePlayer}
      onSpawnDeck={onSpawnDeck}
      onNewRound={onNewRound}
      onDealCards={onDealCards}
      onShuffleDeck={onShuffleDeck}
      onRecallAll={onRecallAll}
      onStartCardDrag={onStartCardDrag}
      onMoveCardDrag={onMoveCardDrag}
      onEndCardDrag={onEndCardDrag}
      onFlipCard={onFlipCard}
      onPullToHand={onPullToHand}
      onPullDiscardPile={onPullDiscardPile}
      onReorderHand={onReorderHand}
      onSortHand={onSortHand}
      onAdvanceTurn={onAdvanceTurn}
      onReverseDirection={onReverseDirection}
      onBetChips={onBetChips}
      onFoldHand={onFoldHand}
      onCheckTurn={onCheckTurn}
      onAwardPot={onAwardPot}
      onResetChips={onResetChips}
      onDealHoldemStage={onDealHoldemStage}
      onClaimTrick={onClaimTrick}
      onSetBid={onSetBid}
      onAdjustScore={onAdjustScore}
      onSetPlayerTeam={onSetPlayerTeam}
      onCommitWizardRound={onCommitWizardRound}
      onRollDice={onRollDice}
      onToggleDieLock={onToggleDieLock}
      onSetDiceCount={onSetDiceCount}
      onMoveLudoPawn={onMoveLudoPawn}
      onDragLudoPawn={onDragLudoPawn}
      onScoreYahtzeeCategory={onScoreYahtzeeCategory}
      onDrawTileRummyTile={onDrawTileRummyTile}
      onDiscardTileRummyTile={onDiscardTileRummyTile}
      onDrawTileRummyDiscard={onDrawTileRummyDiscard}
      onPlayTileRummyMeld={onPlayTileRummyMeld}
      onAddTileRummyToMeld={onAddTileRummyToMeld}
      onReturnTileRummyTile={onReturnTileRummyTile}
      onSortTileRummyRack={onSortTileRummyRack}
      onUndoTileRummyTurn={onUndoTileRummyTurn}
      onEndTileRummyTurn={onEndTileRummyTurn}
      onSkyjoFlipCard={onSkyjoFlipCard}
      onSkyjoDrawPile={onSkyjoDrawPile}
      onSkyjoTakeDiscard={onSkyjoTakeDiscard}
      onSkyjoSwapSlot={onSkyjoSwapSlot}
      onSkyjoDiscardHeld={onSkyjoDiscardHeld}
      onSkyjoCancelHeld={onSkyjoCancelHeld}
      onSkyjoNextRound={onSkyjoNextRound}
      onTtrDrawPile={onTtrDrawPile}
      onTtrTakeMarket={onTtrTakeMarket}
      onTtrDiscardCards={onTtrDiscardCards}
      onTtrTakeDiscard={onTtrTakeDiscard}
      onTtrShuffleDiscard={onTtrShuffleDiscard}
      onTtrRefreshMarket={onTtrRefreshMarket}
      onTtrSortHand={onTtrSortHand}
      onTtrSetPlayerColor={onTtrSetPlayerColor}
      onTtrScoreRoute={onTtrScoreRoute}
      onTtrAdjustScore={onTtrAdjustScore}
      onTtrUndoScore={onTtrUndoScore}
      onTtrEndTurn={onTtrEndTurn}
      onNotifyInfo={notifyInfo}
      play={play}
    />
  );
}
