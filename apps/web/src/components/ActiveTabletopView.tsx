import { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Maximize2,
  Minimize2,
  QrCode,
  Sun,
  Tv,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DeckPreset,
  DeviceRole,
  RoomState,
  TableEdge,
  TabletopClientState,
} from '@zark/shared';
import type { ConnectionState } from '../hooks/useZarkRoom';
import { LanguageSwitcher, useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { CommunityTableSurface } from './CommunityTableSurface';
import { PrivateHandTray } from './PrivateHandTray';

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
}: ActiveTabletopViewProps) {
  const { t } = useI18n();
  const isPhonesOnly = room.tableScreenCount === 0;
  const hasSeatedPlayers = room.players.some((p) => p.seat !== null);

  // Seamless Hybrid (REQ-001): auto-open Community Table on phones whenever 0 Table Screens are active
  const [showPhoneTableView, setShowPhoneTableView] = useState<boolean>(isPhonesOnly);
  const [showSeatPicker, setShowSeatPicker] = useState(false);
  const [highlightedSeatPlayerId, setHighlightedSeatPlayerId] = useState<string | null>(null);
  const [flatTableRotate, setFlatTableRotate] = useState(false);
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
      // Ignore fullscreen rejections (e.g., unsupported browser context)
    }
  };

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;

  // --- CENTER TABLE SCREEN VIEW (Full-Viewport Layout) ---
  if (role === 'table') {
    return (
      <div className="flex min-h-0 w-full flex-1 flex-col gap-2">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/75 px-3 py-1.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToLobby}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.tabletop.backToLobby}
            </button>
            <span className="hidden text-xs font-semibold text-white sm:inline">
              {t.tabletop.activeTitle}
            </span>
            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                <Sun className="h-3 w-3" />
                {t.tabletop.wakeLockOn}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <LanguageSwitcher />

            <button
              type="button"
              onClick={onOpenDiagnostics}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-medium transition ${
                connState === 'connected'
                  ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-amber-400/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
              }`}
              title={t.app.diagnosticsButton}
            >
              {connState === 'connected' ? (
                <Wifi className="h-3.5 w-3.5" />
              ) : (
                <WifiOff className="h-3.5 w-3.5" />
              )}
              <Activity className="h-3 w-3 opacity-70" />
            </button>

            {fullscreenSupported && (
              <button
                type="button"
                onClick={() => void toggleFullscreen()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
                title={isFullscreen ? t.tabletop.exitFullscreen : t.tabletop.enterFullscreen}
              >
                {isFullscreen ? (
                  <Minimize2 className="h-3.5 w-3.5" />
                ) : (
                  <Maximize2 className="h-3.5 w-3.5" />
                )}
                <span className="hidden md:inline">
                  {isFullscreen ? t.tabletop.exitFullscreen : t.tabletop.enterFullscreen}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenQr}
              className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span className="font-mono tracking-wider">{room.code}</span>
            </button>
          </div>
        </div>

        <AdaptiveTableCanvas
          room={room}
          currentPlayerId={null}
          canSelfSeat={false}
          fullHeight={true}
          handCounts={tabletop?.handCounts ?? {}}
          highlightedPlayerId={highlightedSeatPlayerId}
          onClaimSeat={onClaimSeat}
          onRemovePlayer={onRemovePlayer}
        >
          <CommunityTableSurface
            tabletop={tabletop}
            currentPlayerId={null}
            hasSeatedPlayers={hasSeatedPlayers}
            flatTableRotate={flatTableRotate}
            onToggleFlatTableRotate={() => setFlatTableRotate((v) => !v)}
            onHighlightSeatPlayer={setHighlightedSeatPlayerId}
            onSpawnDeck={onSpawnDeck}
            onDealCards={onDealCards}
            onShuffleDeck={onShuffleDeck}
            onRecallAll={onRecallAll}
            onStartCardDrag={onStartCardDrag}
            onMoveCardDrag={onMoveCardDrag}
            onEndCardDrag={onEndCardDrag}
            onFlipCard={onFlipCard}
            onPullToHand={onPullToHand}
          />
        </AdaptiveTableCanvas>
      </div>
    );
  }

  // --- PLAYER DEVICE VIEW (Mobile Phone / Seamless Hybrid Phones-Only Mode) ---
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3">
      {/* Compact Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.tabletop.backToLobby}
          </button>

          <button
            type="button"
            onClick={() => setShowPhoneTableView((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              showPhoneTableView
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Tv className="h-3.5 w-3.5" />
            {showPhoneTableView ? t.tabletop.hideTableView : t.tabletop.toggleTableView}
            {showPhoneTableView ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenQr}
          className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
        >
          <QrCode className="h-3.5 w-3.5" />
          <span className="font-mono tracking-wider">{room.code}</span>
        </button>
      </div>

      {/* Live Community Table Drawer / Split (auto-open in Phones-Only mode per REQ-001) */}
      {(showPhoneTableView || showSeatPicker) && (
        <div className="space-y-2">
          {isPhonesOnly && (
            <div className="flex items-center justify-between rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-1.5 text-[11px] font-medium text-violet-200">
              <span>{t.tabletop.phonesOnlyActive}</span>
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

          <AdaptiveTableCanvas
            room={room}
            currentPlayerId={currentPlayerId}
            canSelfSeat={showSeatPicker || !currentPlayer?.seat}
            compact={true}
            handCounts={tabletop?.handCounts ?? {}}
            highlightedPlayerId={highlightedSeatPlayerId}
            onClaimSeat={(edge) => {
              onClaimSeat(edge);
              setShowSeatPicker(false);
            }}
            onRemovePlayer={onRemovePlayer}
          >
            <CommunityTableSurface
              tabletop={tabletop}
              compact={true}
              currentPlayerId={currentPlayerId}
              hasSeatedPlayers={hasSeatedPlayers}
              flatTableRotate={flatTableRotate}
              onHighlightSeatPlayer={setHighlightedSeatPlayerId}
              onSpawnDeck={onSpawnDeck}
              onDealCards={onDealCards}
              onShuffleDeck={onShuffleDeck}
              onRecallAll={onRecallAll}
              onStartCardDrag={onStartCardDrag}
              onMoveCardDrag={onMoveCardDrag}
              onEndCardDrag={onEndCardDrag}
              onFlipCard={onFlipCard}
              onPullToHand={onPullToHand}
            />
          </AdaptiveTableCanvas>
        </div>
      )}

      {/* Personal Secret Hand Tray */}
      <PrivateHandTray
        currentPlayer={currentPlayer}
        hand={tabletop?.myHand ?? []}
        drawPileCount={tabletop?.drawPileCount ?? 0}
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
    </div>
  );
}
