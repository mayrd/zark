import {
  ArrowLeft,
  Eye,
  EyeOff,
  HelpCircle,
  Maximize2,
  Minimize2,
  QrCode,
  SlidersHorizontal,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  DeckPreset,
  GamePackDef,
  LudoPosition,
  RoomPlayer,
  RoomState,
  TableEdge,
  TabletopClientState,
  TeamId,
  ThrowAimUpdatedEvent,
  TrainPlayerColor,
  TrainRouteLength,
  TvDisplayUpdatePayload,
  YahtzeeCategory,
} from '@zark/shared';
import { DisplayScaleControl } from '../../hooks/useDisplayScale';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { AdaptiveTableCanvas } from '../AdaptiveTableCanvas';
import { CommunityTableSurface } from '../CommunityTableSurface';
import { LudoBoardSurface } from '../LudoBoardSurface';
import { ScoreboardDrawer } from '../ScoreboardDrawer';
import { SkyjoBoardSurface } from '../skyjo/SkyjoBoardSurface';
import { TicketToRideBoardSurface } from '../ticketToRide/TicketToRideBoardSurface';
import { TileRummyBoardSurface } from '../tileRummy/TileRummyBoardSurface';
import { WordAgentsBoardSurface } from '../wordAgents/WordAgentsBoardSurface';
import { YahtzeeBoardSurface } from '../yahtzee/YahtzeeBoardSurface';

export interface CenterTabletopShellProps {
  room: RoomState;
  tabletop: TabletopClientState | null;
  activePack: GamePackDef;
  gameTitle: string;
  isLudoMode: boolean;
  isYahtzeeMode: boolean;
  isWordAgentsMode: boolean;
  isTileRummyMode: boolean;
  isSkyjoMode: boolean;
  isTicketToRideMode: boolean;
  isPassiveTv: boolean;
  wakeLockActive: boolean;
  textScale: number;
  isShortViewport: boolean;
  zenMode: boolean;
  setZenMode: (next: boolean) => void;
  scoreboardOpen: boolean;
  setScoreboardOpen: (next: boolean) => void;
  backConfirmArmed: boolean;
  soundEnabled: boolean;
  toggleSound: () => void;
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  toggleFullscreen: () => Promise<void>;
  fourColorSuits: boolean;
  flatTableRotate: boolean;
  handleToggleFlatTableRotate: () => void;
  seatedPlayers: RoomPlayer[];
  highlightedSeatPlayerId: string | null;
  setHighlightedSeatPlayerId: (id: string | null) => void;
  chipsByPlayer?: Record<string, number>;
  betsByPlayer?: Record<string, number>;
  tricksByPlayer?: Record<string, number>;
  scoresByPlayer?: Record<string, number>;
  bidsByPlayer?: Record<string, number | null>;
  teamsByPlayer?: Record<string, TeamId | null>;
  discardPileCount?: number;
  remoteAims?: readonly ThrowAimUpdatedEvent[];
  markLocalTableAction: () => void;
  handleBackToLobbyTap: () => void;
  onOpenOptions: () => void;
  onOpenRules: () => void;
  onOpenQr: () => void;
  onUpdateTvDisplay: (patch: TvDisplayUpdatePayload) => void;
  onClaimSeat: (edge: TableEdge) => void;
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
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onDealHoldemStage: () => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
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
  onRevealWordAgentsCard: (cardId: string) => void;
  onEndWordAgentsTurn: () => void;
  onReturnTileRummyTile: (tileId: string, fromMeldId: string) => void;
  onDrawTileRummyDiscard?: () => void;
  onSkyjoNextRound?: () => void;
  onTtrDrawPile?: () => void;
  onTtrTakeMarket?: (slotIndex: number) => void;
  onTtrTakeDiscard?: () => void;
  onTtrShuffleDiscard?: () => void;
  onTtrRefreshMarket?: () => void;
  onTtrSetPlayerColor?: (color: TrainPlayerColor, playerId?: string) => void;
  onTtrScoreRoute?: (routeLength: TrainRouteLength, playerId?: string) => void;
  onTtrAdjustScore?: (delta: number, playerId?: string) => void;
  onTtrUndoScore?: (playerId?: string) => void;
  onTtrEndTurn?: () => void;
  onNotifyInfo: (msg: string) => void;
  play: (effect: SoundEffectName) => void;
}

export function CenterTabletopShell({
  room,
  tabletop,
  activePack,
  gameTitle,
  isLudoMode,
  isYahtzeeMode,
  isWordAgentsMode,
  isTileRummyMode,
  isSkyjoMode,
  isTicketToRideMode,
  isPassiveTv,
  wakeLockActive,
  textScale,
  isShortViewport,
  zenMode,
  setZenMode,
  scoreboardOpen,
  setScoreboardOpen,
  backConfirmArmed,
  soundEnabled,
  toggleSound,
  fullscreenSupported,
  isFullscreen,
  toggleFullscreen,
  fourColorSuits,
  flatTableRotate,
  handleToggleFlatTableRotate,
  seatedPlayers,
  highlightedSeatPlayerId,
  setHighlightedSeatPlayerId,
  chipsByPlayer,
  betsByPlayer,
  tricksByPlayer,
  scoresByPlayer,
  bidsByPlayer,
  teamsByPlayer,
  discardPileCount = 0,
  remoteAims,
  markLocalTableAction,
  handleBackToLobbyTap,
  onOpenOptions,
  onOpenRules,
  onOpenQr,
  onUpdateTvDisplay,
  onClaimSeat,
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
  onAdvanceTurn,
  onReverseDirection,
  onDealHoldemStage,
  onAwardPot,
  onResetChips,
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
  onRevealWordAgentsCard,
  onEndWordAgentsTurn,
  onReturnTileRummyTile,
  onDrawTileRummyDiscard,
  onSkyjoNextRound,
  onTtrDrawPile,
  onTtrTakeMarket,
  onTtrTakeDiscard,
  onTtrShuffleDiscard,
  onTtrRefreshMarket,
  onTtrSetPlayerColor,
  onTtrScoreRoute,
  onTtrAdjustScore,
  onTtrUndoScore,
  onTtrEndTurn,
  onNotifyInfo,
  play,
}: CenterTabletopShellProps) {
  const { t } = useI18n();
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
          <div
            className={`flex min-w-0 flex-wrap items-center ${compactCenterBarChrome ? 'gap-[6px]' : 'gap-2'}`}
          >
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
                {gameTitle}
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
              data-open-rules-btn="center"
              onClick={() => {
                play('tap');
                onOpenRules();
              }}
              aria-label={t.rulesUi.howToPlay}
              title={t.rulesUi.howToPlay}
              className={`btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center ${
                compactCenterBar ? 'rounded-[14px]' : 'rounded-2xl'
              }`}
            >
              <HelpCircle
                className={`${barIconCls} text-[var(--zark-accent)]`}
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                play('tap');
                onOpenOptions();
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
            <span className="font-display text-sm font-bold">{gameTitle}</span>
            <span className="rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
              #{tabletop?.roundNumber ?? 1}
            </span>
            <span className="font-mono tracking-wider text-[var(--zark-accent)]">{room.code}</span>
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

      {/* Bypass outer seat rails for board/dice/party/tile games on Center Screen so content maximizes 10-foot size */}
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
      ) : isYahtzeeMode && tabletop?.yahtzee ? (
        <div
          className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${
            zenMode && isPassiveTv ? 'pt-11' : ''
          }`}
        >
          <YahtzeeBoardSurface
            yahtzee={tabletop.yahtzee}
            dice={tabletop.dice}
            players={room.players}
            passiveTv={isPassiveTv}
            onRollDice={() => {
              markLocalTableAction();
              onRollDice();
            }}
            onToggleDieLock={(dieId) => {
              markLocalTableAction();
              onToggleDieLock(dieId);
            }}
            onScoreCategory={(category, targetPlayerId) => {
              markLocalTableAction();
              onScoreYahtzeeCategory(category, targetPlayerId);
            }}
            onNewRound={() => {
              markLocalTableAction();
              onNewRound();
            }}
          />
        </div>
      ) : isWordAgentsMode && tabletop?.wordAgents ? (
        <div
          className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${
            zenMode && isPassiveTv ? 'pt-11' : ''
          }`}
        >
          <WordAgentsBoardSurface
            wordAgents={tabletop.wordAgents}
            passiveTv={isPassiveTv}
            onRevealCard={(cardId) => {
              markLocalTableAction();
              onRevealWordAgentsCard(cardId);
            }}
            onEndTurn={() => {
              markLocalTableAction();
              onEndWordAgentsTurn();
            }}
            onNewRound={() => {
              markLocalTableAction();
              onNewRound();
            }}
          />
        </div>
      ) : isTileRummyMode && tabletop?.tileRummy ? (
        <div
          className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${
            zenMode && isPassiveTv ? 'pt-11' : ''
          }`}
        >
          <TileRummyBoardSurface
            tileRummy={tabletop.tileRummy}
            players={room.players}
            passiveTv={isPassiveTv}
            onReturnTile={(tileId, fromMeldId) => {
              markLocalTableAction();
              onReturnTileRummyTile(tileId, fromMeldId);
            }}
            onDrawDiscard={
              onDrawTileRummyDiscard
                ? () => {
                    markLocalTableAction();
                    onDrawTileRummyDiscard();
                  }
                : undefined
            }
            onNewRound={() => {
              markLocalTableAction();
              onNewRound();
            }}
          />
        </div>
      ) : isSkyjoMode && tabletop?.skyjo ? (
        <div
          className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${
            zenMode && isPassiveTv ? 'pt-11' : ''
          }`}
        >
          <SkyjoBoardSurface
            skyjo={tabletop.skyjo}
            players={room.players}
            passiveTv={isPassiveTv}
            onNextRound={
              onSkyjoNextRound
                ? () => {
                    markLocalTableAction();
                    onSkyjoNextRound();
                  }
                : undefined
            }
          />
        </div>
      ) : isTicketToRideMode && tabletop?.ticketToRide ? (
        <div
          className={`relative flex min-h-0 w-full flex-1 flex-col overflow-hidden ${
            zenMode && isPassiveTv ? 'pt-11' : ''
          }`}
        >
          <TicketToRideBoardSurface
            ticketToRide={tabletop.ticketToRide}
            players={room.players}
            passiveTv={isPassiveTv}
            onDrawPile={
              onTtrDrawPile
                ? () => {
                    markLocalTableAction();
                    onTtrDrawPile();
                  }
                : undefined
            }
            onTakeMarket={
              onTtrTakeMarket
                ? (slotIndex) => {
                    markLocalTableAction();
                    onTtrTakeMarket(slotIndex);
                  }
                : undefined
            }
            onTakeDiscard={
              onTtrTakeDiscard
                ? () => {
                    markLocalTableAction();
                    onTtrTakeDiscard();
                  }
                : undefined
            }
            onShuffleDiscard={
              onTtrShuffleDiscard
                ? () => {
                    markLocalTableAction();
                    onTtrShuffleDiscard();
                  }
                : undefined
            }
            onRefreshMarket={
              onTtrRefreshMarket
                ? () => {
                    markLocalTableAction();
                    onTtrRefreshMarket();
                  }
                : undefined
            }
            onSetPlayerColor={
              onTtrSetPlayerColor
                ? (color, playerId) => {
                    markLocalTableAction();
                    onTtrSetPlayerColor(color, playerId);
                  }
                : undefined
            }
            onScoreRoute={
              onTtrScoreRoute
                ? (routeLength, playerId) => {
                    markLocalTableAction();
                    onTtrScoreRoute(routeLength, playerId);
                  }
                : undefined
            }
            onAdjustScore={
              onTtrAdjustScore
                ? (delta, playerId) => {
                    markLocalTableAction();
                    onTtrAdjustScore(delta, playerId);
                  }
                : undefined
            }
            onUndoScore={
              onTtrUndoScore
                ? (playerId) => {
                    markLocalTableAction();
                    onTtrUndoScore(playerId);
                  }
                : undefined
            }
            onEndTurn={
              onTtrEndTurn
                ? () => {
                    markLocalTableAction();
                    onTtrEndTurn();
                  }
                : undefined
            }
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
          teamsByPlayer={teamsByPlayer}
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
            discardPileCount={discardPileCount}
            onPullDiscardPile={(targetPlayerId) => {
              markLocalTableAction();
              onPullDiscardPile(targetPlayerId);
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
            onNotify={onNotifyInfo}
            remoteAims={remoteAims}
          />
        </AdaptiveTableCanvas>
      )}

      {tabletop && activePack.modules.scoreSheet && (
        <ScoreboardDrawer
          open={scoreboardOpen || room.tvDisplay.activeOverlay === 'scoreboard'}
          readOnlyTv={room.tvDisplay.activeOverlay === 'scoreboard' && isPassiveTv}
          mode={activePack.modules.scoreSheet}
          showTeamPicker={activePack.modules.scoreSheet === 'standard'}
          players={room.players}
          tabletop={tabletop}
          onClose={() => {
            setScoreboardOpen(false);
            if (room.tvDisplay.activeOverlay === 'scoreboard') {
              onUpdateTvDisplay({ activeOverlay: 'none' });
            }
          }}
          onSetBid={onSetBid}
          onAdjustScore={onAdjustScore}
          onSetTeam={onSetPlayerTeam}
          onCommitWizardRound={onCommitWizardRound}
        />
      )}
    </div>
  );
}
