import { useEffect, useState } from 'react';
import { ArrowLeft, QrCode, SlidersHorizontal, Trophy, Tv } from 'lucide-react';
import {
  getEffectivePackZones,
  type DeckPreset,
  type GamePackDef,
  type LudoPosition,
  type RoomPlayer,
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
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { AdaptiveTableCanvas } from '../AdaptiveTableCanvas';
import { CommunityTableSurface } from '../CommunityTableSurface';
import { LudoBoardSurface } from '../LudoBoardSurface';
import { LudoPhoneController } from '../LudoPhoneController';
import { PhoneTvDealerSheet } from '../PhoneTvDealerSheet';
import { PokerChipTray } from '../PokerChipTray';
import { PrivateHandTray } from '../PrivateHandTray';
import { ScoreboardDrawer } from '../ScoreboardDrawer';
import { SkyjoBoardSurface } from '../skyjo/SkyjoBoardSurface';
import { SkyjoPhoneController } from '../skyjo/SkyjoPhoneController';
import { TicketToRideBoardSurface } from '../ticketToRide/TicketToRideBoardSurface';
import { TicketToRidePhoneController } from '../ticketToRide/TicketToRidePhoneController';
import { TileRummyBoardSurface } from '../tileRummy/TileRummyBoardSurface';
import { TileRummyPhoneController } from '../tileRummy/TileRummyPhoneController';
import { YahtzeeBoardSurface } from '../yahtzee/YahtzeeBoardSurface';
import { YahtzeePhoneController } from '../yahtzee/YahtzeePhoneController';
import type { LocalThrowAim } from './throwAiming';

export type PhoneViewMode = 'split' | 'table' | 'hand';

export interface PhoneTabletopShellProps {
  room: RoomState;
  tabletop: TabletopClientState | null;
  activePack: GamePackDef;
  currentPlayer: RoomPlayer | null;
  currentPlayerId: string | null;
  seatedPlayers: RoomPlayer[];
  activeTurnPlayer: RoomPlayer | null;
  isLudoMode: boolean;
  isYahtzeeMode: boolean;
  isTileRummyMode: boolean;
  isSkyjoMode: boolean;
  isTicketToRideMode: boolean;
  isPhonesOnly: boolean;
  isCompactLandscape: boolean;
  isWideSplit?: boolean;
  phoneViewMode: PhoneViewMode;
  setPhoneViewMode: (mode: PhoneViewMode) => void;
  textScale: number;
  itemScale: number;
  wakeLockActive: boolean;
  showSeatPicker: boolean;
  onSetShowSeatPicker: (open: boolean) => void;
  backConfirmArmed: boolean;
  handleBackToLobbyTap: () => void;
  scoreboardOpen: boolean;
  setScoreboardOpen: (open: boolean) => void;
  tvDealerOpen: boolean;
  setTvDealerOpen: (open: boolean) => void;
  fourColorSuits: boolean;
  flatTableRotate: boolean;
  handleToggleFlatTableRotate: () => void;
  highlightedSeatPlayerId: string | null;
  setHighlightedSeatPlayerId: (id: string | null) => void;
  turnPulseActive: boolean;
  canUndoLastSend: boolean;
  undoCount: number;
  handleUndoLastSend: () => void;
  handlePlayerSendToCommunity: (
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
  chipsByPlayer?: Record<string, number>;
  betsByPlayer?: Record<string, number>;
  tricksByPlayer?: Record<string, number>;
  scoresByPlayer?: Record<string, number>;
  bidsByPlayer?: Record<string, number | null>;
  teamsByPlayer?: Record<string, TeamId | null>;
  discardPileCount?: number;
  onOpenOptions: () => void;
  onOpenQr: () => void;
  onClaimSeat: (edge: TableEdge) => void;
  onLeaveSeat: () => void;
  onRemovePlayer: (playerId: string) => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onNewRound: () => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onRecallAll: () => void;
  onStartCardDrag: (cardId: string) => Promise<boolean>;
  onMoveCardDrag: (cardId: string, x: number, y: number) => void;
  onEndCardDrag: (cardId: string, x: number, y: number) => void;
  onFlipCard: (cardId: string) => void;
  onPullToHand: (opts?: { cardId?: string; cardIds?: string[]; targetPlayerId?: string }) => void;
  onPullDiscardPile: (targetPlayerId?: string) => void;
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
  onNotifyInfo: (msg: string) => void;
  play: (effect: SoundEffectName) => void;
}

export function PhoneTabletopShell({
  room,
  tabletop,
  activePack,
  currentPlayer,
  currentPlayerId,
  seatedPlayers,
  activeTurnPlayer,
  isLudoMode,
  isYahtzeeMode,
  isTileRummyMode,
  isSkyjoMode,
  isTicketToRideMode,
  isPhonesOnly,
  isCompactLandscape,
  isWideSplit = false,
  phoneViewMode,
  setPhoneViewMode,
  textScale,
  itemScale,
  wakeLockActive,
  showSeatPicker,
  onSetShowSeatPicker,
  backConfirmArmed,
  handleBackToLobbyTap,
  scoreboardOpen,
  setScoreboardOpen,
  tvDealerOpen,
  setTvDealerOpen,
  fourColorSuits,
  flatTableRotate,
  handleToggleFlatTableRotate,
  highlightedSeatPlayerId,
  setHighlightedSeatPlayerId,
  turnPulseActive,
  canUndoLastSend,
  undoCount,
  handleUndoLastSend,
  handlePlayerSendToCommunity,
  remoteAims,
  onEmitThrowAim,
  chipsByPlayer,
  betsByPlayer,
  tricksByPlayer,
  scoresByPlayer,
  bidsByPlayer,
  teamsByPlayer,
  discardPileCount = 0,
  onOpenOptions,
  onOpenQr,
  onClaimSeat,
  onLeaveSeat,
  onRemovePlayer,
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
  onPullDiscardPile,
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
  onNotifyInfo,
  play,
}: PhoneTabletopShellProps) {
  const { t } = useI18n();
  const [localThrowAim, setLocalThrowAim] = useState<LocalThrowAim | null>(null);
  const [selectedTileIds, setSelectedTileIds] = useState<string[]>([]);
  const isSpecialMode =
    isLudoMode || isYahtzeeMode || isTileRummyMode || isSkyjoMode || isTicketToRideMode;

  useEffect(() => {
    setLocalThrowAim(null);
  }, [phoneViewMode, room.code]);

  useEffect(() => {
    setSelectedTileIds([]);
  }, [room.code, tabletop?.activeGameId, tabletop?.roundNumber, phoneViewMode]);

  useEffect(() => {
    const myRack = tabletop?.tileRummy?.myRack;
    if (!myRack) {
      setSelectedTileIds((prev) => (prev.length === 0 ? prev : []));
      return;
    }
    const rackSet = new Set(myRack.map((tile) => tile.id));
    setSelectedTileIds((prev) => {
      const next = prev.filter((id) => rackSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [tabletop?.tileRummy?.myRack]);

  const showTablePane =
    phoneViewMode === 'split' || phoneViewMode === 'table' || (showSeatPicker && !isSpecialMode);
  const showHandPane = phoneViewMode === 'split' || phoneViewMode === 'hand';
  const isSplitLayout = showTablePane && showHandPane;
  const isWideSideBySideSplit =
    isSpecialMode && isSplitLayout && !isCompactLandscape && isWideSplit;
  const isWideCardSplit = !isSpecialMode && isSplitLayout && !isCompactLandscape && isWideSplit;
  const isSideBySideSplit = (isCompactLandscape && isSplitLayout) || isWideSideBySideSplit;
  const isPortraitLudoSplit =
    isLudoMode && isSplitLayout && !isCompactLandscape && !isWideSideBySideSplit;
  const isLudoTableOnly = isLudoMode && phoneViewMode === 'table';
  const ludoHasWinner = Boolean(
    tabletop?.ludo && (tabletop.ludo.winnerPlayerId || tabletop.ludo.winnerCorner !== null),
  );
  const unlockLudoVerticalScroll =
    (isPortraitLudoSplit && (ludoHasWinner || textScale > 1.2 || itemScale > 1.35)) ||
    isLudoTableOnly;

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
      !activePack.modules.chipsPot &&
      !isCompactLandscape &&
      textScale <= 1.2 &&
      itemScale <= 1.35) ||
    (isWideCardSplit &&
      !activePack.modules.chipsPot &&
      textScale <= 1.2 &&
      itemScale <= 1.35) ||
    (isSplitLayout &&
      !isLudoMode &&
      !activePack.modules.chipsPot &&
      textScale <= 1.2 &&
      itemScale <= 1.35) ||
    (isPortraitLudoSplit && !ludoHasWinner && textScale <= 1.2 && itemScale <= 1.35) ||
    (isSkyjoMode && textScale <= 1.2 && itemScale <= 1.35) ||
    isSideBySideSplit;

  const skyjoOpponentCount =
    isSkyjoMode && tabletop?.skyjo
      ? tabletop.skyjo.playerOrder.filter((pid) => pid !== currentPlayerId).length
      : 0;
  const skyjoTwoRowOpponents = skyjoOpponentCount >= 4;

  const wideTableFlexClass = isSkyjoMode
    ? 'flex min-h-0 min-w-0 flex-[1_1_40%] flex-col overflow-hidden'
    : isLudoMode
      ? 'flex min-h-0 min-w-0 flex-[1_1_58%] flex-col overflow-hidden'
      : isYahtzeeMode
        ? 'flex min-h-0 min-w-0 flex-[1_1_44%] flex-col overflow-y-auto overflow-x-hidden'
        : isTileRummyMode
          ? 'flex min-h-0 min-w-0 flex-[1_1_46%] flex-col overflow-y-auto overflow-x-hidden'
          : isTicketToRideMode
            ? 'flex min-h-0 min-w-0 flex-[1_1_48%] flex-col overflow-y-auto overflow-x-hidden'
            : 'flex min-h-0 min-w-0 flex-[1_1_48%] flex-col overflow-y-auto overflow-x-hidden';

  const wideHandFlexClass = isSkyjoMode
    ? 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_60%] flex-col gap-1 overflow-hidden'
    : isLudoMode
      ? 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_42%] flex-col gap-1 overflow-y-auto overflow-x-hidden'
      : isYahtzeeMode
        ? 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_56%] flex-col gap-1 overflow-y-auto overflow-x-hidden'
        : isTileRummyMode
          ? 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_54%] flex-col gap-1 overflow-y-auto overflow-x-hidden'
          : isTicketToRideMode
            ? 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_52%] flex-col gap-1 overflow-y-auto overflow-x-hidden'
            : 'relative z-10 flex min-h-0 min-w-0 flex-[1_1_52%] flex-col gap-1 overflow-y-auto overflow-x-hidden';

  const tablePaneClass =
    phoneViewMode === 'table'
      ? isLudoMode
        ? 'flex min-w-0 flex-1 flex-col overflow-hidden'
        : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden'
      : isWideSideBySideSplit
        ? wideTableFlexClass
        : isCompactLandscape
          ? isLudoMode
            ? 'flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'
            : 'flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden'
          : showSeatPicker && !isLudoMode
            ? 'flex max-h-[44dvh] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
            : isLudoMode
              ? ludoHasWinner
                ? 'flex min-h-[202px] min-w-0 flex-1 flex-col overflow-hidden'
                : 'flex min-h-[202px] max-h-[52dvh] min-w-0 flex-1 flex-col overflow-hidden'
              : isSkyjoMode && isSplitLayout
                ? skyjoTwoRowOpponents
                  ? compactMobileBar
                    ? 'flex h-[29dvh] min-h-[184px] max-h-[235px] min-w-0 shrink-0 flex-col overflow-hidden'
                    : 'flex h-[31dvh] min-h-[192px] max-h-[268px] min-w-0 shrink-0 flex-col overflow-hidden'
                  : compactMobileBar
                    ? 'flex h-[23dvh] min-h-[128px] max-h-[190px] min-w-0 shrink-0 flex-col overflow-hidden'
                    : 'flex h-[25dvh] min-h-[136px] max-h-[210px] min-w-0 shrink-0 flex-col overflow-hidden'
                : isYahtzeeMode && isSplitLayout
                  ? compactMobileBar
                    ? 'flex h-[19dvh] min-h-[108px] max-h-[175px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                    : 'flex h-[21dvh] min-h-[116px] max-h-[200px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                  : isTileRummyMode && isSplitLayout
                    ? compactMobileBar
                      ? 'flex h-[27dvh] min-h-[148px] max-h-[225px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                      : 'flex h-[31dvh] min-h-[156px] max-h-[300px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                    : isTicketToRideMode && isSplitLayout
                      ? compactMobileBar
                        ? 'flex h-[30dvh] min-h-[168px] max-h-[250px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                        : 'flex h-[34dvh] min-h-[182px] max-h-[320px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                      : isWideCardSplit
                        ? compactMobileBar
                          ? 'flex h-[34dvh] min-h-[185px] max-h-[265px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                          : 'flex h-[40dvh] min-h-[200px] max-h-[370px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                        : compactMobileBar
                          ? 'flex h-[30dvh] min-h-[168px] max-h-[240px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden'
                          : 'flex h-[34dvh] min-h-[176px] max-h-[315px] min-w-0 shrink-0 flex-col overflow-y-auto overflow-x-hidden';

  const handPaneClass =
    isWideSideBySideSplit
      ? wideHandFlexClass
      : isCompactLandscape && isSplitLayout
        ? 'relative z-10 flex min-h-0 min-w-0 flex-[0_0_50%] max-w-[50%] flex-col gap-1 overflow-y-auto overflow-x-hidden'
        : isSkyjoMode && lockSingleViewport && !isCompactLandscape
          ? 'relative z-10 flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-hidden'
          : (isYahtzeeMode || isTileRummyMode || isTicketToRideMode) &&
              lockSingleViewport &&
              !isCompactLandscape
            ? 'relative z-10 flex min-h-0 min-w-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden'
            : lockSingleViewport && !isCompactLandscape && !isLudoMode
              ? 'relative z-10 flex min-h-0 min-w-0 flex-1 flex-col gap-1'
              : phoneViewMode === 'hand'
                ? 'relative z-10 flex min-h-0 min-w-0 flex-1 flex-col gap-1.5'
                : isLudoMode
                  ? 'relative z-10 flex min-w-0 shrink-0 flex-col gap-1'
                  : compactMobileBar
                    ? 'relative z-10 flex min-w-0 flex-1 flex-col gap-[4px]'
                    : 'relative z-10 flex min-w-0 flex-1 flex-col gap-1.5';

  const showConditionalSubStrip =
    (showSeatPicker && !isSpecialMode) ||
    (activePack.modules.scoreSheet === 'wizard-bids' &&
      !showHandPane &&
      Boolean(currentPlayer?.seat) &&
      Boolean(tabletop));

  return (
    <div
      data-mobile-view-mode={phoneViewMode}
      data-phones-only={isPhonesOnly ? 'true' : 'false'}
      data-split-orientation={isSplitLayout ? (isSideBySideSplit ? 'side-by-side' : 'stacked') : 'none'}
      className={`flex w-full flex-col overflow-x-hidden ${
        compactMobileBar ? 'gap-[4px]' : 'gap-[4px] sm:gap-1.5'
      } ${lockSingleViewport ? 'h-full min-h-0 flex-1' : 'min-h-full flex-none'}`}
    >
      {/* Single Slim Mobile Top Navigation Row */}
      <div className="zark-panel zark-landscape-tight relative z-30 flex shrink-0 flex-col gap-[4px] rounded-xl border-2 px-[4px] py-[3px] backdrop-blur-md sm:rounded-2xl sm:px-2 sm:py-1">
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
                onOpenOptions();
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

            {showSeatPicker && !isSpecialMode && (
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

      {/* Main Content Area: Vertical Split in Portrait, Side-by-Side in Compact Landscape or Wide Skyjo Split */}
      <div
        className={`flex flex-1 ${compactMobileBar ? 'gap-[4px]' : 'gap-1.5 sm:gap-2'} ${
          lockSingleViewport ? 'min-h-0' : ''
        } ${isSideBySideSplit ? 'flex-row items-stretch' : 'flex-col'}`}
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
            ) : isYahtzeeMode && tabletop?.yahtzee ? (
              <YahtzeeBoardSurface
                yahtzee={tabletop.yahtzee}
                dice={tabletop.dice}
                players={room.players}
                compact={true}
                hideControls={isSplitLayout}
                splitMode={isSplitLayout}
                wideSplit={isWideSideBySideSplit}
                onRollDice={onRollDice}
                onToggleDieLock={onToggleDieLock}
                onScoreCategory={onScoreYahtzeeCategory}
                onNewRound={onNewRound}
              />
            ) : isTileRummyMode && tabletop?.tileRummy ? (
              <TileRummyBoardSurface
                tileRummy={tabletop.tileRummy}
                players={room.players}
                compact={true}
                hideControls={isSplitLayout}
                splitMode={isSplitLayout}
                selectedTileIds={selectedTileIds}
                onAddSelectedToMeld={(meldId) => {
                  if (selectedTileIds.length > 0) {
                    onAddTileRummyToMeld(selectedTileIds, meldId);
                    setSelectedTileIds([]);
                  }
                }}
                onReturnTile={onReturnTileRummyTile}
                onDrawDiscard={onDrawTileRummyDiscard}
                onNewRound={onNewRound}
              />
            ) : isSkyjoMode && tabletop?.skyjo ? (
              <SkyjoBoardSurface
                skyjo={tabletop.skyjo}
                players={room.players}
                compact={true}
                splitMode={isSplitLayout}
                wideSplit={isWideSideBySideSplit}
                viewerPlayerId={currentPlayerId}
                onNextRound={onSkyjoNextRound}
              />
            ) : isTicketToRideMode && tabletop?.ticketToRide ? (
              <TicketToRideBoardSurface
                ticketToRide={tabletop.ticketToRide}
                players={room.players}
                compact={true}
                onDrawPile={onTtrDrawPile}
                onTakeMarket={onTtrTakeMarket}
                onTakeDiscard={onTtrTakeDiscard}
                onShuffleDiscard={onTtrShuffleDiscard}
                onRefreshMarket={onTtrRefreshMarket}
                onSetPlayerColor={onTtrSetPlayerColor}
                onScoreRoute={onTtrScoreRoute}
                onAdjustScore={onTtrAdjustScore}
                onUndoScore={onTtrUndoScore}
                onEndTurn={onTtrEndTurn}
              />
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
                foldedPlayerIds={tabletop?.foldedPlayerIds}
                checkedPlayerIds={tabletop?.checkedPlayerIds}
                tricksByPlayer={tricksByPlayer}
                scoresByPlayer={scoresByPlayer}
                bidsByPlayer={bidsByPlayer}
                teamsByPlayer={teamsByPlayer}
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
                  hideTurnActionsInSplit={isSplitLayout && !isCompactLandscape}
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
                  discardPileCount={discardPileCount}
                  onPullDiscardPile={onPullDiscardPile}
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
                  onNotify={onNotifyInfo}
                  remoteAims={remoteAims}
                  localAim={localThrowAim}
                />
              </AdaptiveTableCanvas>
            )}
          </div>
        )}

        {/* Personal Controller OR Poker Chips + Private Card Hand Pane */}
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
            ) : isYahtzeeMode && tabletop?.yahtzee ? (
              <YahtzeePhoneController
                yahtzee={tabletop.yahtzee}
                dice={tabletop.dice}
                currentPlayer={currentPlayer}
                players={room.players}
                compact={isSplitLayout || isCompactLandscape}
                wideSplit={isWideSideBySideSplit}
                onRollDice={onRollDice}
                onToggleDieLock={onToggleDieLock}
                onScoreCategory={onScoreYahtzeeCategory}
                onNewRound={onNewRound}
              />
            ) : isTileRummyMode && tabletop?.tileRummy ? (
              <TileRummyPhoneController
                tileRummy={tabletop.tileRummy}
                currentPlayerId={currentPlayerId}
                players={room.players}
                compact={isSplitLayout || isCompactLandscape}
                selectedIds={selectedTileIds}
                onSelectedIdsChange={setSelectedTileIds}
                hideMeldsCarousel={isSplitLayout}
                onDrawTile={onDrawTileRummyTile}
                onDiscardTile={onDiscardTileRummyTile}
                onDrawDiscard={onDrawTileRummyDiscard}
                onPlayMeld={onPlayTileRummyMeld}
                onAddToMeld={onAddTileRummyToMeld}
                onReturnTile={onReturnTileRummyTile}
                onSortRack={onSortTileRummyRack}
                onUndoTurn={onUndoTileRummyTurn}
                onEndTurn={onEndTileRummyTurn}
                onNewRound={onNewRound}
              />
            ) : isSkyjoMode && tabletop?.skyjo ? (
              <SkyjoPhoneController
                skyjo={tabletop.skyjo}
                currentPlayerId={currentPlayerId}
                players={room.players}
                compact={isSplitLayout || isCompactLandscape}
                fitViewport={lockSingleViewport}
                hideOpponentsStrip={isSplitLayout}
                onOpenSeats={() => setTvDealerOpen(true)}
                onFlipCard={onSkyjoFlipCard}
                onDrawPile={onSkyjoDrawPile}
                onTakeDiscard={onSkyjoTakeDiscard}
                onSwapSlot={onSkyjoSwapSlot}
                onDiscardHeld={onSkyjoDiscardHeld}
                onCancelHeld={onSkyjoCancelHeld}
                onNextRound={onSkyjoNextRound}
              />
            ) : isTicketToRideMode && tabletop?.ticketToRide ? (
              <TicketToRidePhoneController
                ticketToRide={tabletop.ticketToRide}
                currentPlayerId={currentPlayerId}
                players={room.players}
                compact={isSplitLayout || isCompactLandscape}
                wideSplit={isWideSideBySideSplit}
                onDrawPile={onTtrDrawPile}
                onTakeMarket={onTtrTakeMarket}
                onDiscardCards={onTtrDiscardCards}
                onTakeDiscard={onTtrTakeDiscard}
                onShuffleDiscard={onTtrShuffleDiscard}
                onRefreshMarket={onTtrRefreshMarket}
                onSortHand={onTtrSortHand}
                onSetPlayerColor={onTtrSetPlayerColor}
                onScoreRoute={onTtrScoreRoute}
                onAdjustScore={onTtrAdjustScore}
                onUndoScore={onTtrUndoScore}
                onEndTurn={onTtrEndTurn}
              />
            ) : (
              (() => {
                const pokerChipTray =
                  activePack.modules.chipsPot && currentPlayerId && tabletop ? (
                    <PokerChipTray
                      myChips={tabletop.chips[currentPlayerId] ?? 0}
                      myBet={tabletop.playerBets[currentPlayerId] ?? 0}
                      pot={tabletop.pot}
                      currentPlayerId={currentPlayerId}
                      turnPlayerId={tabletop.turnPlayerId}
                      seatedPlayers={seatedPlayers}
                      chipsByPlayer={tabletop.chips}
                      betsByPlayer={tabletop.playerBets}
                      foldedPlayerIds={tabletop.foldedPlayerIds}
                      checkedPlayerIds={tabletop.checkedPlayerIds}
                      potAwardedWinnerId={tabletop.potAwardedWinnerId}
                      roundNumber={tabletop.roundNumber}
                      holdemStage={tabletop.holdemStage}
                      compact={isSplitLayout || isCompactLandscape}
                      disabled={!currentPlayer?.seat}
                      onBet={onBetChips}
                      onFold={onFoldHand}
                      onCheck={onCheckTurn}
                      onDealHoldemStage={onDealHoldemStage}
                      onAwardPot={onAwardPot}
                      onNewRound={onNewRound}
                      onResetChips={onResetChips}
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
                      canDrawCards={!activePack.modules.disablePlayerDraw}
                      isHoldemMode={Boolean(activePack.modules.holdemBoard)}
                      isHoldemFolded={Boolean(
                        activePack.modules.holdemBoard &&
                          currentPlayer &&
                          tabletop?.foldedPlayerIds?.includes(currentPlayer.id),
                      )}
                      canTakeDiscardPile={Boolean(activePack.modules.takeDiscardPile)}
                      discardPileCount={discardPileCount}
                      onPullDiscardPile={() => onPullDiscardPile(currentPlayerId ?? undefined)}
                      fourColorSuits={fourColorSuits}
                      wakeLockActive={wakeLockActive}
                      showSeatPicker={showSeatPicker}
                      rotateToSeat={flatTableRotate}
                      compact={isSplitLayout || isCompactLandscape}
                      fitHeight={
                        lockSingleViewport &&
                        isSplitLayout &&
                        !isCompactLandscape &&
                        !activePack.modules.chipsPot
                      }
                      activeGameId={tabletop?.activeGameId}
                      activePackZones={getEffectivePackZones(activePack, seatedPlayers)}
                      communityCards={tabletop?.communityCards ?? []}
                      seatedPlayers={seatedPlayers}
                      handCounts={tabletop?.handCounts}
                      turnPlayer={activeTurnPlayer}
                      turnDirection={tabletop?.turnDirection}
                      roundNumber={tabletop?.roundNumber}
                      canAdvanceTurn={
                        !activePack.modules.holdemBoard &&
                        Boolean(activePack.modules.turnTracker && seatedPlayers.length > 0)
                      }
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
                      onEmitThrowAim={onEmitThrowAim}
                      onLocalThrowAimChange={setLocalThrowAim}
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
          showTeamPicker={activePack.modules.scoreSheet === 'standard'}
          players={room.players}
          tabletop={tabletop}
          onClose={() => setScoreboardOpen(false)}
          onSetBid={onSetBid}
          onAdjustScore={onAdjustScore}
          onSetTeam={onSetPlayerTeam}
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
        onEndTileRummyTurn={onEndTileRummyTurn}
        onTtrShuffleDiscard={onTtrShuffleDiscard}
        onTtrRefreshMarket={onTtrRefreshMarket}
      />
    </div>
  );
}
