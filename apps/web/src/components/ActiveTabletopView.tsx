import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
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
  type LudoPosition,
  type RoomState,
  type TableEdge,
  type TabletopClientState,
} from '@zark/shared';
import { useSound } from '../hooks/useSound';
import type { ConnectionState } from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { CommunityTableSurface } from './CommunityTableSurface';
import { LudoBoardSurface } from './LudoBoardSurface';
import { LudoPhoneController } from './LudoPhoneController';
import { PokerChipTray } from './PokerChipTray';
import { PrivateHandTray } from './PrivateHandTray';
import { ScoreboardDrawer } from './ScoreboardDrawer';
import { TableOptionsDrawer } from './TableOptionsDrawer';

interface ActiveTabletopViewProps {
  room: RoomState;
  tabletop: TabletopClientState | null;
  role: DeviceRole;
  currentPlayerId: string | null;
  connState: ConnectionState;
  wakeLockActive: boolean;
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
  onPullToHand: (opts?: { cardId?: string; targetPlayerId?: string }) => void;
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

const FOUR_COLOR_STORAGE_KEY = 'zark.pref.fourColorSuits';

function loadFourColorPref(): boolean {
  try {
    return window.localStorage.getItem(FOUR_COLOR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function ActiveTabletopView({
  room,
  tabletop,
  role,
  currentPlayerId,
  connState,
  wakeLockActive,
  onClaimSeat,
  onLeaveSeat,
  onRemovePlayer,
  onBackToLobby,
  onOpenQr,
  onOpenDiagnostics,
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
  const { enabled: soundEnabled, toggleSound, play } = useSound();
  const isPhonesOnly = room.tableScreenCount === 0;
  const seatedPlayers = room.players.filter((p) => p.seat !== null);
  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox');
  const isLudoMode = activePack.modules.mode === 'ludo' && Boolean(tabletop?.ludo);
  const gameCopy = t.games[activePack.id];

  const [showPhoneTableView, setShowPhoneTableView] = useState<boolean>(isPhonesOnly);
  const [showSeatPicker, setShowSeatPicker] = useState(false);
  const [highlightedSeatPlayerId, setHighlightedSeatPlayerId] = useState<string | null>(null);
  const [flatTableRotate, setFlatTableRotate] = useState(false);
  const [scoreboardOpen, setScoreboardOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [fourColorSuits, setFourColorSuits] = useState<boolean>(() => loadFourColorPref());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );

  const fullscreenSupported =
    typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);

  useEffect(() => {
    setShowPhoneTableView(isPhonesOnly);
  }, [isPhonesOnly]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Ignore fullscreen rejections
    }
  };

  const toggleFourColor = () => {
    setFourColorSuits((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FOUR_COLOR_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;
  const showFrenchSuitToggle = !isLudoMode && activePack.deckPreset !== 'color-match-108';
  const chipsByPlayer = activePack.modules.chipsPot ? tabletop?.chips : undefined;
  const tricksByPlayer = activePack.modules.trickSweeper ? tabletop?.tricks : undefined;

  // --- CENTER TABLE SCREEN VIEW (Full-Viewport, Uncluttered All-Ages Bar) ---
  if (role === 'table') {
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
        <div className="zark-panel relative z-40 flex shrink-0 flex-wrap items-center justify-between gap-2.5 rounded-3xl border-2 px-3.5 py-2 backdrop-blur-md">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                play('tap');
                onBackToLobby();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <ArrowLeft className="h-4 w-4 text-[var(--zark-accent)]" />
              {t.tabletop.backToLobby}
            </button>

            <div className="flex items-center gap-2">
              <span className="font-display text-lg font-bold text-[var(--zark-text)]">
                {gameCopy.title}
              </span>
              <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1 font-mono text-xs font-extrabold text-[var(--zark-accent)]">
                {t.assisted.round} {tabletop?.roundNumber ?? 1}
              </span>
            </div>

            {wakeLockActive && (
              <span className="hidden items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-400 xl:inline-flex">
                <Sun className="h-4 w-4" />
                {t.tabletop.wakeLockOn}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activePack.modules.scoreSheet && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setScoreboardOpen(true);
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
              >
                <Trophy className="h-5 w-5" />
                <span>{t.assisted.scoreboard}</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleSound}
              title={soundEnabled ? t.options.soundOn : t.options.soundOff}
              aria-label={soundEnabled ? t.options.soundOn : t.options.soundOff}
              className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            >
              {soundEnabled ? (
                <Volume2 className="h-5 w-5 text-[var(--zark-secondary)]" />
              ) : (
                <VolumeX className="h-5 w-5 text-[var(--zark-text-muted)]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                play('tap');
                setOptionsOpen(true);
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <SlidersHorizontal className="h-5 w-5 text-[var(--zark-accent)]" />
              <span className="hidden sm:inline">{t.options.buttonLabel}</span>
            </button>

            {fullscreenSupported && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-bold"
                title={isFullscreen ? t.tabletop.exitFullscreen : t.tabletop.enterFullscreen}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-5 w-5" />
                ) : (
                  <Maximize2 className="h-5 w-5" />
                )}
                <span className="hidden lg:inline">
                  {isFullscreen ? t.tabletop.exitFullscreen : t.tabletop.enterFullscreen}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                play('tap');
                onOpenQr();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <QrCode className="h-5 w-5" />
              <span className="font-mono tracking-wider">{room.code}</span>
            </button>
          </div>
        </div>

        <AdaptiveTableCanvas
          room={room}
          currentPlayerId={null}
          canSelfSeat={false}
          fullHeight={true}
          handCounts={isLudoMode ? undefined : (tabletop?.handCounts ?? {})}
          turnPlayerId={activePack.modules.turnTracker ? tabletop?.turnPlayerId : null}
          chipsByPlayer={chipsByPlayer}
          tricksByPlayer={tricksByPlayer}
          highlightedPlayerId={highlightedSeatPlayerId}
          onClaimSeat={onClaimSeat}
          onRemovePlayer={onRemovePlayer}
        >
          {isLudoMode && tabletop?.ludo ? (
            <LudoBoardSurface
              ludo={tabletop.ludo}
              dice={tabletop.dice}
              players={room.players}
              turnPlayerId={tabletop.turnPlayerId}
              onRollDice={onRollDice}
              onMovePawn={onMoveLudoPawn}
              onDragPawn={onDragLudoPawn}
              onAdvanceTurn={onAdvanceTurn}
              onNewRound={onNewRound}
            />
          ) : (
            <CommunityTableSurface
              tabletop={tabletop}
              seatedPlayers={seatedPlayers}
              fourColorSuits={fourColorSuits}
              currentPlayerId={null}
              flatTableRotate={flatTableRotate}
              onToggleFlatTableRotate={() => setFlatTableRotate((v) => !v)}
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
            />
          )}
        </AdaptiveTableCanvas>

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

        <TableOptionsDrawer
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          connState={connState}
          onOpenDiagnostics={onOpenDiagnostics}
          showFourColorToggle={showFrenchSuitToggle}
          fourColorSuits={fourColorSuits}
          onToggleFourColor={toggleFourColor}
        />
      </div>
    );
  }

  // --- PLAYER DEVICE VIEW (Mobile Phone / Seamless Hybrid Phones-Only Mode) ---
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      <div className="zark-panel flex flex-wrap items-center justify-between gap-2 rounded-3xl border-2 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              play('tap');
              onBackToLobby();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold"
          >
            <ArrowLeft className="h-4 w-4 text-[var(--zark-accent)]" />
            {t.tabletop.backToLobby}
          </button>

          <button
            type="button"
            onClick={() => {
              play('tap');
              setShowPhoneTableView((v) => !v);
            }}
            className={`btn-tactile inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
              showPhoneTableView ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            <Tv className="h-4 w-4" />
            {isLudoMode
              ? showPhoneTableView
                ? t.board.hideBoard
                : t.board.showBoard
              : showPhoneTableView
                ? t.tabletop.hideTableView
                : t.tabletop.toggleTableView}
            {showPhoneTableView ? (
              <ChevronUp className="h-4 w-4" />
            ) : (
              <ChevronDown className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {activePack.modules.scoreSheet && (
            <button
              type="button"
              onClick={() => setScoreboardOpen(true)}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold"
            >
              <Trophy className="h-4 w-4" />
              <span className="hidden sm:inline">{t.assisted.scoreboard}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOptionsOpen(true)}
            title={t.options.buttonLabel}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
          >
            <SlidersHorizontal className="h-5 w-5 text-[var(--zark-accent)]" />
          </button>

          <button
            type="button"
            onClick={onOpenQr}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold"
          >
            <QrCode className="h-4 w-4 text-[var(--zark-accent)]" />
            <span className="font-mono tracking-wider">{room.code}</span>
          </button>
        </div>
      </div>

      {/* Live Community Board / Table Drawer (auto-open in Phones-Only mode per REQ-001) */}
      {(showPhoneTableView || showSeatPicker) && (
        <div className="space-y-2">
          {isPhonesOnly && (
            <div className="flex items-center justify-between rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-4 py-2 text-sm font-bold text-[var(--zark-text)]">
              <span>
                {gameCopy.title} · {t.assisted.round} {tabletop?.roundNumber ?? 1}
              </span>
              {showSeatPicker && (
                <button
                  type="button"
                  onClick={() => setShowSeatPicker(false)}
                  className="underline"
                >
                  {t.tabletop.closeSeatPicker}
                </button>
              )}
            </div>
          )}

          {isLudoMode && tabletop?.ludo ? (
            <div className="zark-wood-frame overflow-hidden rounded-3xl border-[3px]">
              <LudoBoardSurface
                ludo={tabletop.ludo}
                dice={tabletop.dice}
                players={room.players}
                turnPlayerId={tabletop.turnPlayerId}
                compact={true}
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
              canSelfSeat={showSeatPicker || !currentPlayer?.seat}
              compact={true}
              handCounts={tabletop?.handCounts ?? {}}
              turnPlayerId={activePack.modules.turnTracker ? tabletop?.turnPlayerId : null}
              chipsByPlayer={chipsByPlayer}
              tricksByPlayer={tricksByPlayer}
              highlightedPlayerId={highlightedSeatPlayerId}
              onClaimSeat={(edge) => {
                onClaimSeat(edge);
                setShowSeatPicker(false);
              }}
              onRemovePlayer={onRemovePlayer}
            >
              <CommunityTableSurface
                tabletop={tabletop}
                seatedPlayers={seatedPlayers}
                compact={true}
                fourColorSuits={fourColorSuits}
                currentPlayerId={currentPlayerId}
                flatTableRotate={flatTableRotate}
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
              />
            </AdaptiveTableCanvas>
          )}
        </div>
      )}

      {/* Personal Ludo Controller OR Poker Chips + Private Card Hand */}
      {isLudoMode && tabletop?.ludo ? (
        <LudoPhoneController
          ludo={tabletop.ludo}
          dice={tabletop.dice}
          currentPlayer={currentPlayer}
          turnPlayerId={tabletop.turnPlayerId}
          onRollDice={onRollDice}
          onMovePawn={onMoveLudoPawn}
          onAdvanceTurn={onAdvanceTurn}
        />
      ) : (
        <>
          {activePack.modules.chipsPot && currentPlayerId && tabletop && (
            <PokerChipTray
              myChips={tabletop.chips[currentPlayerId] ?? 0}
              myBet={tabletop.playerBets[currentPlayerId] ?? 0}
              pot={tabletop.pot}
              onBet={onBetChips}
            />
          )}

          <PrivateHandTray
            currentPlayer={currentPlayer}
            hand={tabletop?.myHand ?? []}
            drawPileCount={tabletop?.drawPileCount ?? 0}
            fourColorSuits={fourColorSuits}
            wakeLockActive={wakeLockActive}
            showSeatPicker={showSeatPicker}
            rotateToSeat={flatTableRotate}
            onToggleSeatPicker={() => setShowSeatPicker((v) => !v)}
            onLeaveSeat={onLeaveSeat}
            onSendToCommunity={onSendToCommunity}
            onPullFromDrawPile={() => onPullToHand({})}
            onFlipCard={onFlipCard}
            onReorderHand={onReorderHand}
            onSortHand={onSortHand}
          />
        </>
      )}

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

      <TableOptionsDrawer
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        connState={connState}
        onOpenDiagnostics={onOpenDiagnostics}
        showFourColorToggle={showFrenchSuitToggle}
        fourColorSuits={fourColorSuits}
        onToggleFourColor={toggleFourColor}
      />
    </div>
  );
}
