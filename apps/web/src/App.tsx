import { useState } from 'react';
import { Activity, Layers, Wifi, WifiOff } from 'lucide-react';
import { ZARK_VERSION } from '@zark/shared';
import { ActiveTabletopView } from './components/ActiveTabletopView';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { LobbyView } from './components/LobbyView';
import { QrModal } from './components/QrModal';
import { StartScreen } from './components/StartScreen';
import { DisplayScaleControl } from './hooks/useDisplayScale';
import { useWakeLock } from './hooks/useWakeLock';
import { useZarkRoom } from './hooks/useZarkRoom';
import { LanguageSwitcher, useI18n } from './i18n';

export function App() {
  const { t } = useI18n();
  const zark = useZarkRoom();
  const [diagOpen, setDiagOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const wakeLockActive = useWakeLock(Boolean(zark.room));
  const joinUrl = zark.room ? zark.getJoinUrl(zark.room.code) : '';
  const isFullScreenTabletop = Boolean(
    zark.room && zark.room.phase === 'tabletop' && zark.role === 'table',
  );

  return (
    <div
      className={`studio-surface text-slate-100 ${
        isFullScreenTabletop ? 'h-[100dvh] w-full overflow-hidden' : 'min-h-screen'
      }`}
    >
      <div
        className={`flex flex-col ${
          isFullScreenTabletop
            ? 'h-full w-full gap-2 p-2 sm:p-3'
            : 'mx-auto min-h-screen max-w-6xl gap-4 px-3 py-3 sm:px-6 sm:py-4'
        }`}
      >
        {/* Global Studio Header (collapsed in full-screen tabletop mode to maximize play area) */}
        {!isFullScreenTabletop && (
          <header className="relative z-40 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/75 px-4 py-2.5 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/30 bg-slate-900 shadow-[0_0_20px_rgba(34,211,238,0.16)]">
                <Layers className="h-4 w-4 text-cyan-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base font-bold tracking-tight text-white">ZARK</h1>
                  <span className="hidden rounded-full border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] font-medium text-slate-400 sm:inline">
                    v{ZARK_VERSION}
                  </span>
                </div>
                <p className="hidden text-[11px] text-slate-400 md:block">{t.app.subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DisplayScaleControl />
              <LanguageSwitcher />

              <button
                type="button"
                onClick={() => setDiagOpen(true)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
                  zark.connState === 'connected'
                    ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-amber-400/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                }`}
                title={t.app.diagnosticsButton}
              >
                {zark.connState === 'connected' ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                <span className="hidden sm:inline">
                  {zark.connState === 'connected'
                    ? t.app.connected
                    : zark.connState === 'connecting'
                      ? t.app.connecting
                      : t.app.disconnected}
                </span>
                <Activity className="h-3 w-3 opacity-70" />
              </button>
            </div>
          </header>
        )}

        {/* Main Content */}
        <main className="flex min-h-0 flex-1 flex-col">
          {!zark.room ? (
            <StartScreen
              initialRoute={zark.initialRoute}
              isBusy={zark.isBusy}
              isAutoReconnecting={zark.isAutoReconnecting}
              errorCode={zark.errorCode}
              onClearError={zark.clearError}
              onCreateRoom={zark.createRoom}
              onJoinRoom={zark.joinRoom}
            />
          ) : zark.room.phase === 'lobby' ? (
            <LobbyView
              room={zark.room}
              role={zark.role}
              currentPlayerId={zark.playerId}
              joinUrl={joinUrl}
              onClaimSeat={(edge) => zark.claimSeat(edge)}
              onLeaveSeat={() => zark.leaveSeat()}
              onUpdateAccent={(accentId) => zark.updateProfile({ accentId })}
              onRemovePlayer={zark.removePlayer}
              onLaunchGame={zark.launchGame}
              onLeaveRoom={zark.leaveRoom}
            />
          ) : (
            <ActiveTabletopView
              room={zark.room}
              tabletop={zark.tabletop}
              role={zark.role}
              currentPlayerId={zark.playerId}
              connState={zark.connState}
              wakeLockActive={wakeLockActive}
              onClaimSeat={(edge) => zark.claimSeat(edge)}
              onLeaveSeat={() => zark.leaveSeat()}
              onRemovePlayer={zark.removePlayer}
              onBackToLobby={() => zark.setPhase('lobby')}
              onOpenQr={() => setQrOpen(true)}
              onOpenDiagnostics={() => setDiagOpen(true)}
              onSpawnDeck={(preset) => zark.spawnDeck(preset)}
              onNewRound={zark.newRound}
              onDealCards={zark.dealCards}
              onShuffleDeck={zark.shuffleDeck}
              onRecallAll={zark.recallAllCards}
              onStartCardDrag={zark.startCardDrag}
              onMoveCardDrag={zark.moveCardDrag}
              onEndCardDrag={zark.endCardDrag}
              onFlipCard={zark.flipCard}
              onSendToCommunity={zark.sendToCommunity}
              onPullToHand={zark.pullToHand}
              onReorderHand={zark.reorderHand}
              onSortHand={zark.sortHand}
              onAdvanceTurn={() => zark.advanceTurn()}
              onReverseDirection={zark.reverseDirection}
              onBetChips={zark.betChips}
              onAwardPot={zark.awardPot}
              onResetChips={() => zark.resetChips(1000)}
              onDealHoldemStage={zark.dealHoldemStage}
              onClaimTrick={zark.claimTrick}
              onSetBid={zark.setBid}
              onAdjustScore={zark.adjustScore}
              onCommitWizardRound={zark.commitWizardRound}
              onRollDice={zark.rollDice}
              onToggleDieLock={zark.toggleDieLock}
              onSetDiceCount={zark.setDiceCount}
              onMoveLudoPawn={zark.moveLudoPawn}
              onDragLudoPawn={zark.dragLudoPawn}
            />
          )}
        </main>
      </div>

      {/* Expandable QR Modal */}
      {zark.room && (
        <QrModal
          open={qrOpen}
          code={zark.room.code}
          joinUrl={joinUrl}
          onClose={() => setQrOpen(false)}
        />
      )}

      {/* M0 Diagnostics Drawer */}
      <DiagnosticsDrawer
        open={diagOpen}
        onClose={() => setDiagOpen(false)}
        connState={zark.connState}
        transport={zark.transport}
        socketId={zark.socketId}
        connectedClients={zark.connectedClients}
        samples={zark.samples}
        health={zark.health}
        isBursting={zark.isBursting}
        onPing={() => void zark.sendPing()}
        onBurst={() => void zark.runBurstPing()}
        onRefreshHealth={() => void zark.fetchHealth()}
      />
    </div>
  );
}
