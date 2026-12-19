import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  QrCode,
  SlidersHorizontal,
  Sun,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  getGamePack,
  type DeckPreset,
  type DeviceRole,
  type GamePackId,
  type LudoPosition,
  type RoomState,
  type TableEdge,
  type TabletopClientState,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import { DisplayScaleControl, useDisplayScale } from '../hooks/useDisplayScale';
import { useShortViewport } from '../hooks/useShortViewport';
import { useSound } from '../hooks/useSound';
import type { ConnectionState } from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { CommunityTableSurface } from './CommunityTableSurface';
import { LudoBoardSurface } from './LudoBoardSurface';
import { LudoPhoneController } from './LudoPhoneController';
import { PhoneTvDealerSheet } from './PhoneTvDealerSheet';
import { PokerChipTray } from './PokerChipTray';
import { PrivateHandTray } from './PrivateHandTray';
import { ScoreboardDrawer } from './ScoreboardDrawer';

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
    opts?: { xHint?: number; yHint?: number; rotateToSeat?: boolean },
  ) => void;
  onPullToHand: (opts?: { cardId?: string; cardIds?: string[]; targetPlayerId?: string }) => void;
  onReorderHand: (orderedCardIds: string[]) => void;
  onSortHand: () => void;
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onBetChips: (amount: number, allIn?: boolean) => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
  onDealHoldemStage: () => void;
  onClaimTrick: (winnerPlayerId: string) => void;
  onSetBid: (playerId: string, bid: number | null) => void;
  onAdjustScore: (playerId: string, delta: number) => void;
  onCommitWizardRound: () => void;
  onRollDice: () => void;
  onToggleDieLock: (dieId: string) => void;
  onSetDiceCount: (count: number) => void;
  onMoveLudoPawn: (pawnId: string) => void;
  onDragLudoPawn: (pawnId: string, target: LudoPosition) => void;
}

type PhoneViewMode = 'split' | 'table' | 'hand';

interface LastSentBatch {
  cardIds: string[];
  gameId: GamePackId;
  roundNumber: number;
  confirmedOnTable: boolean;
}

interface FoleySnapshot {
  gameId: GamePackId;
  roundNumber: number;
  turnPlayerId: string | null;
  turnDirection: 1 | -1;
  communityCount: number;
  communityFaceUpMap: Record<string, boolean>;
  totalHandCount: number;
  drawPileCount: number;
  pot: number;
  totalBets: number;
  chips: Record<string, number>;
  diceRollNonce: number;
  ludoLastCaptureAt: number | null;
  ludoPawnPositions: Record<string, string>;
}

const CONFIRM_TIMEOUT_MS = 4000;
const UNDO_PLAY_TIMEOUT_MS = 8000;
const TURN_PULSE_DURATION_MS = 1600;
const FLAT_ROTATE_STORAGE_KEY = 'zark.pref.flatTableRotate';
const COMPACT_LANDSCAPE_QUERY = '(max-height: 460px) and (orientation: landscape)';

function loadFlatTableRotatePref(): boolean {
  try {
    const raw = window.localStorage.getItem(FLAT_ROTATE_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

function useIsCompactLandscape(): boolean {
  const [compactLandscape, setCompactLandscape] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(COMPACT_LANDSCAPE_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia(COMPACT_LANDSCAPE_QUERY);
    const onChange = (event: MediaQueryListEvent) => setCompactLandscape(event.matches);
    setCompactLandscape(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return compactLandscape;
}

function buildFoleySnapshot(tabletop: TabletopClientState): FoleySnapshot {
  const communityFaceUpMap: Record<string, boolean> = {};
  for (const card of tabletop.communityCards) {
    communityFaceUpMap[card.id] = card.faceUp;
  }

  let totalHandCount = 0;
  for (const count of Object.values(tabletop.handCounts)) {
    totalHandCount += count;
  }

  let totalBets = 0;
  for (const bet of Object.values(tabletop.playerBets)) {
    totalBets += bet;
  }

  const ludoPawnPositions: Record<string, string> = {};
  if (tabletop.ludo) {
    for (const pawn of tabletop.ludo.pawns) {
      ludoPawnPositions[pawn.id] =
        pawn.pos.kind === 'track'
          ? `track:${pawn.pos.index}`
          : `${pawn.pos.kind}:${pawn.pos.slot}`;
    }
  }

  return {
    gameId: tabletop.activeGameId,
    roundNumber: tabletop.roundNumber,
    turnPlayerId: tabletop.turnPlayerId,
    turnDirection: tabletop.turnDirection,
    communityCount: tabletop.communityCards.length,
    communityFaceUpMap,
    totalHandCount,
    drawPileCount: tabletop.drawPileCount,
    pot: tabletop.pot,
    totalBets,
    chips: { ...tabletop.chips },
    diceRollNonce: tabletop.dice.rollNonce,
    ludoLastCaptureAt: tabletop.ludo?.lastCapture?.at ?? null,
    ludoPawnPositions,
  };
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
  onPullToHand,
  onReorderHand,
  onSortHand,
  onAdvanceTurn,
  onReverseDirection,
  onBetChips,
  onAwardPot,
  onResetChips,
  onDealHoldemStage,
  onClaimTrick,
  onSetBid,
  onAdjustScore,
  onCommitWizardRound,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
  onMoveLudoPawn,
  onDragLudoPawn,
}: ActiveTabletopViewProps) {
  const { t } = useI18n();
  const appActions = useAppActions();
  const { textScale, itemScale, stepItemScale } = useDisplayScale();
  const { enabled: soundEnabled, toggleSound, play } = useSound();
  const isCompactLandscape = useIsCompactLandscape();
  const isShortViewport = useShortViewport();

  const fourColorSuits = appActions.fourColorSuits;
  const isPhonesOnly = room.tableScreenCount === 0;
  const seatedPlayers = useMemo(
    () => room.players.filter((p) => p.seat !== null),
    [room.players],
  );
  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox');
  const isLudoMode = activePack.modules.mode === 'ludo' && Boolean(tabletop?.ludo);
  const gameCopy = t.games[activePack.id];

  // Mobile 3-way view mode: auto-expand to Split when no Center Screen is connected (REQ-001)
  const [phoneViewMode, setPhoneViewMode] = useState<PhoneViewMode>(() =>
    room.tableScreenCount === 0 ? 'split' : 'hand',
  );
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
  const prevFoleyTabletopRef = useRef<TabletopClientState | null>(null);
  const prevFoleySnapRef = useRef<FoleySnapshot | null>(null);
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
      setPhoneViewMode(room.tableScreenCount === 0 ? 'split' : 'hand');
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
  useEffect(() => {
    if (role !== 'table') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');

      // Modal guard: only allow 's' to close ScoreboardDrawer when it's the sole open dialog
      if (openDialogs.length > 0) {
        if (key === 's' && !event.repeat && scoreboardOpen && openDialogs.length === 1) {
          event.preventDefault();
          play('tap');
          setScoreboardOpen(false);
        }
        return;
      }

      // Escape exits Clean/Zen mode when no dialog is open
      if (event.key === 'Escape') {
        if (zenMode) {
          event.preventDefault();
          setZenMode(false);
        }
        return;
      }

      // Item scale quick zoom (+/-)
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        stepItemScale(1);
        return;
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        stepItemScale(-1);
        return;
      }

      if (event.repeat) return;

      if (key === 'f' && fullscreenSupported) {
        event.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (key === 'q') {
        event.preventDefault();
        play('tap');
        onOpenQr();
        return;
      }
      if (key === 's' && activePack.modules.scoreSheet) {
        event.preventDefault();
        play('tap');
        setScoreboardOpen((v) => !v);
        return;
      }
      if (key === 'h') {
        event.preventDefault();
        play('tap');
        setZenMode((v) => !v);
        return;
      }

      // Spacebar: Roll Ludo die / Advance Turn (never hijack focused buttons/links)
      if (event.code === 'Space' || event.key === ' ') {
        if (target?.closest('button, a, [role="button"]')) return;
        event.preventDefault();

        if (isLudoMode && tabletop?.ludo) {
          if (tabletop.ludo.winnerCorner !== null || Boolean(tabletop.ludo.winnerPlayerId)) {
            return;
          }
          const hasUnusedRoll = !tabletop.dice.rollUsed && tabletop.dice.activeRollValue !== null;
          if (!hasUnusedRoll) {
            markLocalTableAction();
            play('dice');
            onRollDice();
          } else if (tabletop.ludo.validMoves.length === 0) {
            markLocalTableAction();
            play('tap');
            onAdvanceTurn();
          }
          return;
        }

        if (activePack.modules.turnTracker && seatedPlayers.length > 0) {
          markLocalTableAction();
          play('tap');
          onAdvanceTurn();
        } else if (activePack.modules.diceTray) {
          markLocalTableAction();
          play('dice');
          onRollDice();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    role,
    scoreboardOpen,
    zenMode,
    fullscreenSupported,
    toggleFullscreen,
    activePack.modules.scoreSheet,
    activePack.modules.turnTracker,
    activePack.modules.diceTray,
    isLudoMode,
    tabletop,
    seatedPlayers.length,
    stepItemScale,
    play,
    onOpenQr,
    onRollDice,
    onAdvanceTurn,
    markLocalTableAction,
  ]);

  // Remote-driven Foley audio diff effect (Center Screen only; skips Ludo 'win' since LudoBoardSurface plays it once)
  useEffect(() => {
    if (role !== 'table' || !tabletop) {
      prevFoleyTabletopRef.current = null;
      prevFoleySnapRef.current = null;
      return;
    }

    if (tabletop === prevFoleyTabletopRef.current) return;
    prevFoleyTabletopRef.current = tabletop;

    const snap = buildFoleySnapshot(tabletop);
    const prev = prevFoleySnapRef.current;
    prevFoleySnapRef.current = snap;

    // Skip initial mount & game-pack transitions
    if (!prev || prev.gameId !== snap.gameId) return;

    // Suppress duplicate echo right after a TV-initiated local interaction
    if (Date.now() - lastLocalTableActionAtRef.current < 350) return;

    // Priority 1: Remote Poker pot award -> 'win'
    if (prev.pot > 0 && snap.pot === 0) {
      let winnerCount = 0;
      let matchedPotDelta = false;
      for (const [playerId, currChips] of Object.entries(snap.chips)) {
        const delta = currChips - (prev.chips[playerId] ?? 0);
        if (delta > 0) {
          winnerCount += 1;
          if (delta === prev.pot) {
            matchedPotDelta = true;
          }
        }
      }
      if (winnerCount === 1 && matchedPotDelta) {
        play('win');
        return;
      }
    }

    // Priority 2: Ludo Capture
    if (snap.ludoLastCaptureAt !== null && snap.ludoLastCaptureAt !== prev.ludoLastCaptureAt) {
      play('capture');
      return;
    }

    // Priority 3: Dice Roll (via rollNonce)
    if (snap.diceRollNonce > prev.diceRollNonce) {
      play('dice');
      return;
    }

    // Priority 4: Round reset on card games
    if (snap.roundNumber !== prev.roundNumber && !isLudoMode) {
      play('shuffle');
      return;
    }

    // Priority 5: Ludo pawn hop/drag (1-2 pawns moved; excludes 16-pawn board reset)
    let movedPawns = 0;
    for (const [pawnId, posStr] of Object.entries(snap.ludoPawnPositions)) {
      if (prev.ludoPawnPositions[pawnId] && prev.ludoPawnPositions[pawnId] !== posStr) {
        movedPawns += 1;
      }
    }
    if (movedPawns > 0 && movedPawns <= 2) {
      play('pawn');
      return;
    }

    // Priority 6: Chips bet
    if (snap.pot > prev.pot || snap.totalBets > prev.totalBets) {
      play('chip');
      return;
    }

    // Priority 7: Card flip on community table
    for (const [cardId, faceUp] of Object.entries(snap.communityFaceUpMap)) {
      if (cardId in prev.communityFaceUpMap && prev.communityFaceUpMap[cardId] !== faceUp) {
        play('flip');
        return;
      }
    }

    // Priority 8: Card deal / swipe / draw
    const commDelta = Math.abs(snap.communityCount - prev.communityCount);
    const handDelta = Math.abs(snap.totalHandCount - prev.totalHandCount);
    const drawDelta = Math.abs(snap.drawPileCount - prev.drawPileCount);
    if (commDelta >= 8 || handDelta >= 4) {
      play('shuffle');
    } else if (commDelta > 0 || handDelta > 0 || drawDelta > 0) {
      play('card');
    } else if (snap.turnDirection !== prev.turnDirection) {
      play('flip');
    } else if (snap.turnPlayerId && prev.turnPlayerId && snap.turnPlayerId !== prev.turnPlayerId) {
      play('turn');
    }
  }, [role, tabletop, isLudoMode, play]);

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
    (cardIds: string[], opts?: { xHint?: number; yHint?: number; rotateToSeat?: boolean }) => {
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

  // --- CENTER TABLE SCREEN VIEW (Full-Viewport Living-Room TV + Zen Mode + Shortcuts) ---
  if (role === 'table') {
    const compactCenterBar = textScale > 1.0;
    const compactCenterBarChrome = compactCenterBar || isShortViewport;
    const barIconCls = compactCenterBar ? 'h-[20px] w-[20px] shrink-0' : 'h-5 w-5 shrink-0';
    const barBtnBase = compactCenterBar
      ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-[6px] whitespace-nowrap rounded-[14px] px-[10px] py-[4px] text-[17px] leading-tight font-extrabold'
      : compactCenterBarChrome
        ? 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-[14px] px-3 py-[4px] text-sm font-extrabold'
        : 'btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold';

    return (
      <div
        data-zen-mode={zenMode ? 'true' : 'false'}
        className="relative flex h-full min-h-0 w-full flex-1 flex-col gap-[6px] overflow-hidden"
      >
        {/* Single Clean Top Bar (hidden in Clean / Zen Mode) */}
        {!zenMode && (
          <div
            className={`zark-panel relative z-40 flex shrink-0 flex-wrap items-center justify-between border-2 backdrop-blur-md ${
              compactCenterBarChrome
                ? 'gap-[6px] rounded-[20px] px-[10px] py-[4px]'
                : 'gap-2 rounded-3xl px-3 py-1.5 sm:px-3.5 sm:py-2'
            }`}
          >
            <div className={`flex min-w-0 flex-wrap items-center ${compactCenterBarChrome ? 'gap-[6px]' : 'gap-2'}`}>
              <button
                type="button"
                aria-live="polite"
                onClick={handleBackToLobbyTap}
                aria-label={
                  backConfirmArmed
                    ? `${t.tabletop.backToLobby}: ${t.ux.tapAgainConfirm}`
                    : t.tabletop.backToLobby
                }
                className={`${barBtnBase} ${
                  backConfirmArmed
                    ? 'border-2 border-b-4 border-[#881337] bg-[#be123c] text-white shadow-[0_6px_18px_rgba(159,18,57,0.34)] hover:brightness-105'
                    : 'btn-tactile-surface'
                }`}
                style={
                  backConfirmArmed
                    ? { background: 'linear-gradient(180deg, #be123c 0%, #9f1239 100%)' }
                    : undefined
                }
              >
                <ArrowLeft
                  className={`${compactCenterBar ? 'h-[18px] w-[18px]' : 'h-4 w-4'} shrink-0 ${
                    backConfirmArmed ? '' : 'text-[var(--zark-accent)]'
                  }`}
                  aria-hidden="true"
                />
                <span>{backConfirmArmed ? t.ux.tapAgainConfirm : t.ux.shortBack}</span>
              </button>

              <div className={`flex min-w-0 items-center ${compactCenterBar ? 'gap-[6px]' : 'gap-2'}`}>
                <span
                  className={`font-display font-bold text-[var(--zark-text)] ${
                    compactCenterBar ? 'max-w-[230px] truncate text-[20px] leading-tight' : 'text-lg'
                  }`}
                >
                  {gameCopy.title}
                </span>
                <span
                  className={`shrink-0 whitespace-nowrap rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] font-mono font-extrabold text-[var(--zark-text)] ${
                    compactCenterBar ? 'px-[8px] py-[3px] text-[14px] leading-tight' : 'px-2.5 py-1 text-xs'
                  }`}
                >
                  {t.assisted.round} {tabletop?.roundNumber ?? 1}
                </span>
              </div>

              {wakeLockActive && !compactCenterBar && (
                <span className="hidden items-center gap-1.5 rounded-xl border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-2.5 py-1 text-xs font-bold text-[var(--zark-text)] 2xl:inline-flex">
                  <Sun
                    className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]"
                    aria-hidden="true"
                  />
                  <span>{t.tabletop.wakeLockOn}</span>
                </span>
              )}
            </div>

            <div className={`flex flex-wrap items-center ${compactCenterBar ? 'gap-[6px]' : 'gap-2'}`}>
              <DisplayScaleControl variant="inline" />

              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setZenMode(true);
                }}
                aria-label={t.ux.cleanMode}
                aria-pressed={zenMode}
                title={t.ux.keyboardShortcutsHint}
                className={`${barBtnBase} btn-tactile-surface`}
              >
                <EyeOff
                  className={`${barIconCls} text-[var(--zark-accent)]`}
                  aria-hidden="true"
                />
                {!compactCenterBar && <span className="hidden md:inline">{t.ux.cleanMode}</span>}
              </button>

              {activePack.modules.scoreSheet && (
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    setScoreboardOpen(true);
                  }}
                  aria-label={t.assisted.scoreboard}
                  className={`${barBtnBase} btn-tactile-gold`}
                >
                  <Trophy className={barIconCls} aria-hidden="true" />
                  <span>{t.assisted.scoreboard}</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleSound}
                aria-pressed={soundEnabled}
                title={soundEnabled ? t.options.soundOn : t.options.soundOff}
                aria-label={soundEnabled ? t.options.soundOn : t.options.soundOff}
                className={`btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center ${
                  compactCenterBar ? 'rounded-[14px]' : 'rounded-2xl'
                }`}
              >
                {soundEnabled ? (
                  <Volume2
                    className={`${barIconCls} text-[var(--zark-secondary)]`}
                    aria-hidden="true"
                  />
                ) : (
                  <VolumeX
                    className={`${barIconCls} text-[var(--zark-text-muted)]`}
                    aria-hidden="true"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  play('tap');
                  appActions.openOptions();
                }}
                aria-label={t.options.buttonLabel}
                title={t.options.buttonLabel}
                className={`${barBtnBase} btn-tactile-surface`}
              >
                <SlidersHorizontal
                  className={`${barIconCls} text-[var(--zark-accent)]`}
                  aria-hidden="true"
                />
                {!compactCenterBar && <span className="hidden lg:inline">{t.options.buttonLabel}</span>}
              </button>

              {fullscreenSupported && (
                <button
                  type="button"
                  onClick={() => void toggleFullscreen()}
                  aria-label={isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                  title={isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                  className={`${barBtnBase} btn-tactile-surface`}
                >
                  {isFullscreen ? (
                    <Minimize2 className={barIconCls} aria-hidden="true" />
                  ) : (
                    <Maximize2 className={barIconCls} aria-hidden="true" />
                  )}
                  {!compactCenterBar && (
                    <span className="hidden xl:inline">
                      {isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                    </span>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onOpenQr();
                }}
                aria-label={`${t.tabletop.showQr} (${room.code})`}
                className={`${barBtnBase} btn-tactile-gold`}
              >
                <QrCode className={barIconCls} aria-hidden="true" />
                <span className="font-mono tracking-wider">{room.code}</span>
              </button>
            </div>
          </div>
        )}

        {/* Minimal High-Contrast Safe-Area Zen Restore Pill (interactive /table) OR Non-Interactive Passive TV Status Badge */}
        {zenMode &&
          (isPassiveTv ? (
            <div
              data-tv-passive-badge="true"
              className="pointer-events-none fixed left-[calc(env(safe-area-inset-left,0px)+0.75rem)] top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-40 inline-flex items-center gap-2 rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/85 px-3.5 py-1.5 text-xs font-extrabold text-[var(--zark-text)] shadow-lg backdrop-blur-md"
            >
              <span className="font-display text-sm font-bold">{gameCopy.title}</span>
              <span className="rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                #{tabletop?.roundNumber ?? 1}
              </span>
              <span className="font-mono tracking-wider text-[var(--zark-accent)]">
                {room.code}
              </span>
            </div>
          ) : (
            <button
              type="button"
              data-zen-restore="true"
              onClick={() => {
                play('tap');
                setZenMode(false);
              }}
              title={t.ux.keyboardShortcutsHint}
              className="btn-tactile fixed right-[calc(env(safe-area-inset-right,0px)+0.75rem)] top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-40 inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-4 py-2 text-sm font-extrabold text-[var(--zark-text)] shadow-2xl"
            >
              <Eye className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{t.ux.exitCleanMode}</span>
              <kbd className="hidden rounded-lg border border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 font-mono text-xs font-extrabold text-[var(--zark-text)] sm:inline">
                H
              </kbd>
            </button>
          ))}

        {/* Bypass outer seat rails for Ludo on Center Screen so the 1:1 wooden board maximizes 10-foot size */}
        {isLudoMode && tabletop?.ludo ? (
          <div className="zark-wood-frame relative flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-[2rem] border-[3px] p-1.5 sm:p-2">
            <LudoBoardSurface
              ludo={tabletop.ludo}
              dice={tabletop.dice}
              players={room.players}
              turnPlayerId={tabletop.turnPlayerId}
              zenMode={zenMode}
              passiveTv={isPassiveTv}
              onRollDice={() => {
                markLocalTableAction();
                onRollDice();
              }}
              onMovePawn={(pawnId) => {
                markLocalTableAction();
                onMoveLudoPawn(pawnId);
              }}
              onDragPawn={(pawnId, target) => {
                markLocalTableAction();
                onDragLudoPawn(pawnId, target);
              }}
              onAdvanceTurn={() => {
                markLocalTableAction();
                onAdvanceTurn();
              }}
              onNewRound={() => {
                markLocalTableAction();
                onNewRound();
              }}
            />
          </div>
        ) : (
          <AdaptiveTableCanvas
            room={room}
            currentPlayerId={null}
            canSelfSeat={false}
            fullHeight={true}
            collapseEmptyRails={true}
            handCounts={tabletop?.handCounts ?? {}}
            turnPlayerId={activePack.modules.turnTracker ? tabletop?.turnPlayerId : null}
            chipsByPlayer={chipsByPlayer}
            betsByPlayer={betsByPlayer}
            tricksByPlayer={tricksByPlayer}
            scoresByPlayer={scoresByPlayer}
            bidsByPlayer={bidsByPlayer}
            highlightedPlayerId={highlightedSeatPlayerId}
            onClaimSeat={onClaimSeat}
            onRemovePlayer={onRemovePlayer}
          >
            <CommunityTableSurface
              tabletop={tabletop}
              seatedPlayers={seatedPlayers}
              fourColorSuits={fourColorSuits}
              currentPlayerId={null}
              flatTableRotate={flatTableRotate}
              onToggleFlatTableRotate={handleToggleFlatTableRotate}
              onHighlightSeatPlayer={setHighlightedSeatPlayerId}
              onSpawnDeck={(preset) => {
                markLocalTableAction();
                onSpawnDeck(preset);
              }}
              onNewRound={() => {
                markLocalTableAction();
                onNewRound();
              }}
              onDealCards={(count) => {
                markLocalTableAction();
                onDealCards(count);
              }}
              onShuffleDeck={() => {
                markLocalTableAction();
                onShuffleDeck();
              }}
              onRecallAll={() => {
                markLocalTableAction();
                onRecallAll();
              }}
              onStartCardDrag={onStartCardDrag}
              onMoveCardDrag={onMoveCardDrag}
              onEndCardDrag={(cardId, x, y) => {
                markLocalTableAction();
                onEndCardDrag(cardId, x, y);
              }}
              onFlipCard={(cardId) => {
                markLocalTableAction();
                onFlipCard(cardId);
              }}
              onPullToHand={(opts) => {
                markLocalTableAction();
                onPullToHand(opts);
              }}
              onAdvanceTurn={() => {
                markLocalTableAction();
                onAdvanceTurn();
              }}
              onReverseDirection={() => {
                markLocalTableAction();
                onReverseDirection();
              }}
              onDealHoldemStage={() => {
                markLocalTableAction();
                onDealHoldemStage();
              }}
              onAwardPot={(winnerId) => {
                markLocalTableAction();
                onAwardPot(winnerId);
              }}
              onResetChips={() => {
                markLocalTableAction();
                onResetChips();
              }}
              onClaimTrick={(winnerId) => {
                markLocalTableAction();
                onClaimTrick(winnerId);
              }}
              onRollDice={() => {
                markLocalTableAction();
                onRollDice();
              }}
              onToggleDieLock={onToggleDieLock}
              onSetDiceCount={onSetDiceCount}
              zenMode={zenMode}
              passiveTv={isPassiveTv}
              turnDirection={tabletop?.turnDirection}
              roundNumber={tabletop?.roundNumber}
              seatedPlayerCount={seatedPlayers.length}
              onOpenQr={onOpenQr}
              onNotify={notifyInfo}
            />
          </AdaptiveTableCanvas>
        )}

        {tabletop && activePack.modules.scoreSheet && (
          <ScoreboardDrawer
            open={scoreboardOpen || room.tvDisplay.activeOverlay === 'scoreboard'}
            readOnlyTv={room.tvDisplay.activeOverlay === 'scoreboard' && isPassiveTv}
            mode={activePack.modules.scoreSheet}
            players={room.players}
            tabletop={tabletop}
            onClose={() => {
              setScoreboardOpen(false);
              if (room.tvDisplay.activeOverlay === 'scoreboard') {
                appActions.updateTvDisplay({ activeOverlay: 'none' });
              }
            }}
            onSetBid={onSetBid}
            onAdjustScore={onAdjustScore}
            onCommitWizardRound={onCommitWizardRound}
          />
        )}
      </div>
    );
  }

  // --- PLAYER DEVICE VIEW (Mobile Phone / Seamless Hybrid & Phones-Only Mode) ---
  const showTablePane =
    phoneViewMode === 'split' || phoneViewMode === 'table' || (showSeatPicker && !isLudoMode);
  const showHandPane = phoneViewMode === 'split' || phoneViewMode === 'hand';
  const isSplitLayout = showTablePane && showHandPane;
  const isPortraitLudoSplit = isLudoMode && isSplitLayout && !isCompactLandscape;
  const isLudoTableOnly = isLudoMode && phoneViewMode === 'table';
  const unlockLudoVerticalScroll = isPortraitLudoSplit || isLudoTableOnly;
  const ludoHasWinner = Boolean(
    tabletop?.ludo && (tabletop.ludo.winnerPlayerId || tabletop.ludo.winnerCorner !== null),
  );

  const myWizardBid =
    currentPlayerId && tabletop ? (tabletop.bids[currentPlayerId] ?? null) : null;
  const myWizardTricks =
    currentPlayerId && tabletop ? (tabletop.tricks[currentPlayerId] ?? 0) : 0;

  const viewModes: readonly { mode: PhoneViewMode; label: string }[] = [
    { mode: 'split', label: t.ux.viewSplit },
    { mode: 'table', label: t.ux.viewTable },
    { mode: 'hand', label: t.ux.viewHand },
  ];

  const compactMobileBar = textScale > 1.0;

  const lockSingleViewport =
    (phoneViewMode === 'table' && !isLudoMode) ||
    (phoneViewMode === 'hand' &&
      !isLudoMode &&
      !isCompactLandscape &&
      textScale <= 1.2 &&
      itemScale <= 1.35) ||
    (isCompactLandscape && isSplitLayout);

  const tablePaneClass =
    phoneViewMode === 'table'
      ? isLudoMode
        ? 'flex min-w-0 flex-1 flex-col overflow-hidden'
        : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden'
      : isCompactLandscape
        ? isLudoMode
          ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
          : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden'
        : showSeatPicker && !isLudoMode
          ? 'flex max-h-[44dvh] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
          : isLudoMode
            ? ludoHasWinner
              ? 'flex min-h-[220px] min-w-0 flex-1 flex-col overflow-hidden'
              : 'flex min-h-[220px] max-h-[52dvh] min-w-0 flex-1 flex-col overflow-hidden'
            : compactMobileBar
              ? 'flex h-[31dvh] min-h-[202px] max-h-[245px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
              : 'flex h-[40dvh] min-h-[225px] max-h-[340px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden';

  const handPaneClass =
    isCompactLandscape && isSplitLayout
      ? 'relative z-10 flex min-h-0 min-w-0 flex-[0_0_50%] max-w-[50%] flex-col gap-1.5 overflow-y-auto overflow-x-hidden'
      : phoneViewMode === 'hand'
        ? 'relative z-10 flex min-h-0 min-w-0 flex-1 flex-col gap-1.5'
        : isLudoMode
          ? 'relative z-10 flex min-w-0 shrink-0 flex-col gap-1.5'
          : compactMobileBar
            ? 'relative z-10 flex min-w-0 flex-1 flex-col gap-[4px]'
            : 'relative z-10 flex min-w-0 flex-1 flex-col gap-1.5';

  const showConditionalSubStrip =
    (showSeatPicker && !isLudoMode) ||
    (activePack.modules.scoreSheet === 'wizard-bids' &&
      !showHandPane &&
      Boolean(currentPlayer?.seat) &&
      Boolean(tabletop));

  return (
    <div
      data-mobile-view-mode={phoneViewMode}
      data-phones-only={isPhonesOnly ? 'true' : 'false'}
      className={`mx-auto flex w-full max-w-3xl flex-col overflow-x-hidden ${
        compactMobileBar ? 'gap-[4px]' : 'gap-1.5 sm:gap-2'
      } ${lockSingleViewport ? 'h-full min-h-0 flex-1' : 'min-h-full flex-none'}`}
    >
      {/* Single Slim Mobile Top Navigation Row (~56px) */}
      <div className="zark-panel zark-landscape-tight relative z-30 flex shrink-0 flex-col gap-[4px] rounded-2xl border-2 px-[4px] py-[4px] backdrop-blur-md sm:rounded-3xl sm:px-2.5 sm:py-1.5">
        <div className="flex flex-nowrap items-center justify-between gap-[4px] md:gap-2">
          {/* Left: 2-Tap Back Guard */}
          <button
            type="button"
            aria-live="polite"
            onClick={handleBackToLobbyTap}
            aria-label={
              backConfirmArmed
                ? `${t.tabletop.backToLobby}: ${t.ux.tapAgainConfirm}`
                : t.tabletop.backToLobby
            }
            className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl text-[13px] font-extrabold leading-tight md:rounded-2xl md:px-3 md:text-[14px] ${
              backConfirmArmed
                ? 'border-2 border-b-4 border-[#881337] bg-[#be123c] px-2.5 text-white shadow-[0_6px_18px_rgba(159,18,57,0.34)] hover:brightness-105'
                : 'btn-tactile-surface px-2'
            }`}
            style={
              backConfirmArmed
                ? { background: 'linear-gradient(180deg, #be123c 0%, #9f1239 100%)' }
                : undefined
            }
          >
            <ArrowLeft
              className={`h-[18px] w-[18px] shrink-0 ${
                backConfirmArmed ? '' : 'text-[var(--zark-accent)]'
              }`}
              aria-hidden="true"
            />
            {backConfirmArmed ? (
              <span className="whitespace-nowrap">{t.ux.tapAgainConfirm}</span>
            ) : (
              <span className="hidden whitespace-nowrap md:inline">{t.ux.shortBack}</span>
            )}
          </button>

          {/* Center: Compact 3-Way Split / Table / Hand Switcher */}
          <div
            role="group"
            aria-label={t.tabletop.activeTitle}
            className={`${
              backConfirmArmed ? 'hidden md:grid' : 'grid'
            } min-w-0 flex-1 max-w-[236px] grid-cols-3 gap-[2px] rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-[2px] md:max-w-[280px] md:gap-1 md:p-1`}
          >
            {viewModes.map(({ mode, label }) => {
              const active = phoneViewMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  data-view-mode={mode}
                  aria-pressed={active}
                  onClick={() => {
                    play('tap');
                    if (mode === 'hand') {
                      onSetShowSeatPicker(false);
                    }
                    setPhoneViewMode(mode);
                  }}
                  className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-lg px-[2px] py-[2px] text-center text-[11px] min-[390px]:text-[12px] md:text-[14px] font-extrabold leading-none ${
                    active
                      ? 'btn-tactile-gold'
                      : 'bg-transparent text-[var(--zark-text)] hover:bg-[var(--zark-panel-solid)]/60'
                  }`}
                >
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Right: Score (when applicable), TV & Dealer Remote, Options, QR (>=480px) */}
          <div className="flex shrink-0 items-center gap-[4px] md:gap-1.5">
            {activePack.modules.scoreSheet && (
              <button
                type="button"
                aria-label={t.assisted.scoreboard}
                onClick={() => {
                  play('tap');
                  setScoreboardOpen(true);
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-extrabold leading-tight md:rounded-2xl md:px-3 md:text-[14px]"
              >
                <Trophy className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="hidden whitespace-nowrap md:inline">{t.ux.shortScore}</span>
              </button>
            )}

            <button
              type="button"
              data-phone-tv-dealer-btn="true"
              onClick={() => {
                play('tap');
                setTvDealerOpen(true);
              }}
              aria-label={t.ux.tvAndDealerTitle}
              title={t.ux.tvAndDealerTitle}
              className={`btn-tactile relative inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-extrabold leading-tight md:rounded-2xl md:px-3 md:text-[14px] ${
                room.tvDisplay.activeOverlay !== 'none' && room.tableScreenCount > 0
                  ? 'btn-tactile-gold'
                  : 'btn-tactile-surface'
              }`}
            >
              <Tv
                className={`h-[18px] w-[18px] shrink-0 ${
                  room.tvDisplay.activeOverlay !== 'none' && room.tableScreenCount > 0
                    ? ''
                    : 'text-[var(--zark-accent)]'
                }`}
                aria-hidden="true"
              />
              <span className="hidden whitespace-nowrap md:inline">
                {room.tableScreenCount > 0 ? t.ux.tvRemoteShort : t.ux.dealerTab}
              </span>
              {room.tableScreenCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--zark-secondary)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                play('tap');
                appActions.openOptions();
              }}
              aria-label={t.options.buttonLabel}
              title={t.options.buttonLabel}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-extrabold leading-tight md:rounded-2xl md:px-3 md:text-[14px]"
            >
              <SlidersHorizontal
                className="h-[18px] w-[18px] shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <span className="hidden whitespace-nowrap md:inline">{t.options.buttonLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                play('tap');
                onOpenQr();
              }}
              aria-label={`${t.tabletop.showQr} (${room.code})`}
              title={`${t.tabletop.showQr} — ${room.code}`}
              className="btn-tactile btn-tactile-surface hidden min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-extrabold leading-tight min-[480px]:inline-flex md:rounded-2xl md:px-3 md:text-[14px]"
            >
              <QrCode
                className="h-[18px] w-[18px] shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <span className="hidden font-mono text-[12px] tracking-wider md:inline">
                {room.code}
              </span>
            </button>
          </div>
        </div>

        {/* Conditional Sub-Strip ONLY when Seat Picker is active or Wizard Table-only Bid Pill is needed */}
        {showConditionalSubStrip && (
          <div className="flex flex-wrap items-center justify-end gap-[6px] border-t border-[var(--zark-border)] pt-[4px]">
            {activePack.modules.scoreSheet === 'wizard-bids' &&
              !showHandPane &&
              currentPlayer?.seat &&
              tabletop && (
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    setScoreboardOpen(true);
                  }}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-1 rounded-xl px-[10px] py-[4px] font-mono text-[13px] font-extrabold leading-tight"
                >
                  {myWizardBid === null
                    ? t.ux.setWizardBid
                    : `${t.ux.bidProgressLabel} ${myWizardTricks}/${myWizardBid}`}
                </button>
              )}

            {showSeatPicker && !isLudoMode && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onSetShowSeatPicker(false);
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center rounded-xl px-[12px] py-[6px] text-[13px] font-extrabold leading-tight"
              >
                {t.tabletop.closeSeatPicker}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Content Area: Vertical Split in Portrait, Side-by-Side in Compact Landscape */}
      <div
        className={`flex flex-1 ${compactMobileBar ? 'gap-[4px]' : 'gap-1.5 sm:gap-2'} ${
          lockSingleViewport ? 'min-h-0' : ''
        } ${isCompactLandscape && isSplitLayout ? 'flex-row items-stretch' : 'flex-col'}`}
      >
        {/* Community Board / Table Pane */}
        {showTablePane && (
          <div className={tablePaneClass}>
            {isLudoMode && tabletop?.ludo ? (
              <div
                className={`zark-wood-frame flex w-full flex-1 flex-col overflow-hidden rounded-2xl border-[3px] sm:rounded-3xl ${
                  unlockLudoVerticalScroll ? '' : 'h-full min-h-0'
                }`}
              >
                <LudoBoardSurface
                  ludo={tabletop.ludo}
                  dice={tabletop.dice}
                  players={room.players}
                  turnPlayerId={tabletop.turnPlayerId}
                  compact={true}
                  hideControls={showHandPane}
                  minBoardSize={
                    isPortraitLudoSplit
                      ? 202
                      : isLudoTableOnly
                        ? isCompactLandscape
                          ? 202
                          : 240
                        : undefined
                  }
                  onRollDice={onRollDice}
                  onMovePawn={onMoveLudoPawn}
                  onDragPawn={onDragLudoPawn}
                  onAdvanceTurn={onAdvanceTurn}
                  onNewRound={onNewRound}
                />
              </div>
            ) : (
              <AdaptiveTableCanvas
                room={room}
                currentPlayerId={currentPlayerId}
                canSelfSeat={showSeatPicker}
                compact={true}
                fullHeight={!showSeatPicker}
                mobileStripMode={true}
                handCounts={tabletop?.handCounts ?? {}}
                turnPlayerId={activePack.modules.turnTracker ? tabletop?.turnPlayerId : null}
                chipsByPlayer={chipsByPlayer}
                betsByPlayer={betsByPlayer}
                tricksByPlayer={tricksByPlayer}
                scoresByPlayer={scoresByPlayer}
                bidsByPlayer={bidsByPlayer}
                highlightedPlayerId={highlightedSeatPlayerId}
                onClaimSeat={(edge) => {
                  onClaimSeat(edge);
                  onSetShowSeatPicker(false);
                }}
                onRemovePlayer={onRemovePlayer}
              >
                <CommunityTableSurface
                  tabletop={tabletop}
                  seatedPlayers={seatedPlayers}
                  compact={true}
                  controllingTvLive={phoneViewMode === 'table' && room.tableScreenCount > 0}
                  hideTurnSpotlight={isSplitLayout}
                  fourColorSuits={fourColorSuits}
                  currentPlayerId={currentPlayerId}
                  flatTableRotate={flatTableRotate}
                  onToggleFlatTableRotate={handleToggleFlatTableRotate}
                  onHighlightSeatPlayer={setHighlightedSeatPlayerId}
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
                  onAdvanceTurn={onAdvanceTurn}
                  onReverseDirection={onReverseDirection}
                  onDealHoldemStage={onDealHoldemStage}
                  onAwardPot={onAwardPot}
                  onResetChips={onResetChips}
                  onClaimTrick={onClaimTrick}
                  onRollDice={onRollDice}
                  onToggleDieLock={onToggleDieLock}
                  onSetDiceCount={onSetDiceCount}
                  turnDirection={tabletop?.turnDirection}
                  roundNumber={tabletop?.roundNumber}
                  seatedPlayerCount={seatedPlayers.length}
                  canUndoLastSend={canUndoLastSend}
                  undoCount={undoCount}
                  onUndoLastSend={handleUndoLastSend}
                  onOpenQr={onOpenQr}
                  onNotify={notifyInfo}
                />
              </AdaptiveTableCanvas>
            )}
          </div>
        )}

        {/* Personal Ludo Controller OR Poker Chips + Private Card Hand Pane */}
        {showHandPane && (
          <div className={handPaneClass}>
            {isLudoMode && tabletop?.ludo ? (
              <LudoPhoneController
                ludo={tabletop.ludo}
                dice={tabletop.dice}
                currentPlayer={currentPlayer}
                players={room.players}
                turnPlayerId={tabletop.turnPlayerId}
                docked={isSplitLayout || isCompactLandscape}
                turnPulseActive={turnPulseActive}
                onClaimSeat={onClaimSeat}
                onLeaveSeat={onLeaveSeat}
                onRemovePlayer={onRemovePlayer}
                onNewRound={onNewRound}
                onRollDice={onRollDice}
                onMovePawn={onMoveLudoPawn}
                onAdvanceTurn={onAdvanceTurn}
              />
            ) : (
              (() => {
                const pokerChipTray =
                  activePack.modules.chipsPot && currentPlayerId && tabletop ? (
                    <PokerChipTray
                      myChips={tabletop.chips[currentPlayerId] ?? 0}
                      myBet={tabletop.playerBets[currentPlayerId] ?? 0}
                      pot={tabletop.pot}
                      compact={isSplitLayout || isCompactLandscape}
                      disabled={!currentPlayer?.seat}
                      onBet={onBetChips}
                    />
                  ) : null;
                const placeHandBeforeChips = isSplitLayout && !isCompactLandscape;

                return (
                  <>
                    {!placeHandBeforeChips && pokerChipTray}

                    <PrivateHandTray
                      currentPlayer={currentPlayer}
                      hand={tabletop?.myHand ?? []}
                      drawPileCount={tabletop?.drawPileCount ?? 0}
                      fourColorSuits={fourColorSuits}
                      wakeLockActive={wakeLockActive}
                      showSeatPicker={showSeatPicker}
                      rotateToSeat={flatTableRotate}
                      compact={isSplitLayout || isCompactLandscape}
                      activeGameId={tabletop?.activeGameId}
                      turnPlayer={activeTurnPlayer}
                      turnDirection={tabletop?.turnDirection}
                      roundNumber={tabletop?.roundNumber}
                      canAdvanceTurn={Boolean(
                        activePack.modules.turnTracker && seatedPlayers.length > 0,
                      )}
                      canReverseDirection={Boolean(activePack.modules.reverseDirection)}
                      onAdvanceTurn={onAdvanceTurn}
                      onReverseDirection={onReverseDirection}
                      canUndoLastSend={canUndoLastSend}
                      undoCount={undoCount}
                      onUndoLastSend={handleUndoLastSend}
                      turnPulseActive={turnPulseActive}
                      isWizardMode={activePack.modules.scoreSheet === 'wizard-bids'}
                      myBid={myWizardBid}
                      myTricks={myWizardTricks}
                      onSetMyBid={
                        currentPlayerId && currentPlayer?.seat
                          ? (bid) => onSetBid(currentPlayerId, bid)
                          : undefined
                      }
                      onOpenScoreboard={
                        activePack.modules.scoreSheet ? () => setScoreboardOpen(true) : undefined
                      }
                      onToggleSeatPicker={() => onSetShowSeatPicker(!showSeatPicker)}
                      onLeaveSeat={onLeaveSeat}
                      onSendToCommunity={handlePlayerSendToCommunity}
                      onPullFromDrawPile={() => onPullToHand({})}
                      onFlipCard={onFlipCard}
                      onReorderHand={onReorderHand}
                      onSortHand={onSortHand}
                    />

                    {placeHandBeforeChips && pokerChipTray}
                  </>
                );
              })()
            )}
          </div>
        )}
      </div>

      {tabletop && activePack.modules.scoreSheet && (
        <ScoreboardDrawer
          open={scoreboardOpen}
          mode={activePack.modules.scoreSheet}
          players={room.players}
          tabletop={tabletop}
          onClose={() => setScoreboardOpen(false)}
          onSetBid={onSetBid}
          onAdjustScore={onAdjustScore}
          onCommitWizardRound={onCommitWizardRound}
        />
      )}

      <PhoneTvDealerSheet
        open={tvDealerOpen}
        onClose={() => setTvDealerOpen(false)}
        context="tabletop"
        room={room}
        tabletop={tabletop}
        currentPlayerId={currentPlayerId}
        onSwitchToTableView={() => {
          onSetShowSeatPicker(false);
          setPhoneViewMode('table');
        }}
        onOpenPhoneQr={onOpenQr}
        onDealCards={onDealCards}
        onShuffleDeck={onShuffleDeck}
        onNewRound={onNewRound}
        onRecallAll={onRecallAll}
        onSpawnDeck={onSpawnDeck}
        onDealHoldemStage={onDealHoldemStage}
        onAwardPot={onAwardPot}
        onResetChips={onResetChips}
        onClaimTrick={onClaimTrick}
        onAdvanceTurn={onAdvanceTurn}
        onRollDice={onRollDice}
        onToggleDieLock={onToggleDieLock}
        onSetDiceCount={onSetDiceCount}
      />
    </div>
  );
}
