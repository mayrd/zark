import { useState } from 'react';
import { SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import { ZARK_VERSION } from '@zark/shared';
import { ActiveTabletopView } from './components/ActiveTabletopView';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { LobbyView } from './components/LobbyView';
import { QrModal } from './components/QrModal';
import { StartScreen } from './components/StartScreen';
import { TableOptionsDrawer } from './components/TableOptionsDrawer';
import { DisplayScaleControl } from './hooks/useDisplayScale';
import { useSound } from './hooks/useSound';
import { useWakeLock } from './hooks/useWakeLock';
import { useZarkRoom } from './hooks/useZarkRoom';
import { LanguageSwitcher, useI18n } from './i18n';

export function App() {
  const { t } = useI18n();
  const { enabled: soundEnabled, toggleSound, play } = useSound();
  const zark = useZarkRoom();
  const [diagOpen, setDiagOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const wakeLockActive = useWakeLock(Boolean(zark.room));
  const joinUrl = zark.room ? zark.getJoinUrl(zark.room.code) : '';
  const isFullScreenTabletop = Boolean(
    zark.room && zark.room.phase === 'tabletop' && zark.role === 'table',
  );

  return (
    <div
      className={`studio-surface ${
        isFullScreenTabletop ? 'h-[100dvh] w-full overflow-hidden' : 'min-h-screen'
      }`}
    >
      <div
        className={`flex flex-col ${
          isFullScreenTabletop
            ? 'h-full w-full gap-2 p-2 sm:p-3'
            : 'mx-auto min-h-screen max-w-6xl gap-4 px-3 py-3 sm:px-6 sm:py-5'
        }`}
      >
        {/* Warm Family Studio Header (collapsed in full-screen tabletop mode to maximize play area) */}
        {!isFullScreenTabletop && (
          <header className="zark-panel relative z-40 flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 px-4 py-3 backdrop-blur-md">
            <div className="flex items-center gap-3">
              {/* Handcrafted Zark Tabletop Emblem */}
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 shadow-lg">
                <svg viewBox="0 0 36 36" className="h-8 w-8" aria-hidden="true">
                  <rect
                    x="5"
                    y="7"
                    width="15"
                    height="21"
                    rx="3"
                    transform="rotate(-10 12 18)"
                    fill="#fffdf7"
                    stroke="#78350f"
                    strokeWidth="2"
                  />
                  <rect
                    x="15"
                    y="7"
                    width="15"
                    height="21"
                    rx="3"
                    transform="rotate(10 22 18)"
                    fill="#fffdf7"
                    stroke="#78350f"
                    strokeWidth="2"
                  />
                  <text
                    x="22"
                    y="22"
                    textAnchor="middle"
                    fill="#dc2626"
                    fontSize="11"
                    fontWeight="900"
                  >
                    ♥
                  </text>
                </svg>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--zark-text)]">
                    ZARK
                  </h1>
                  <span className="hidden rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-0.5 text-xs font-bold text-[var(--zark-text-muted)] sm:inline">
                    v{ZARK_VERSION}
                  </span>
                </div>
                <p className="hidden text-sm font-medium text-[var(--zark-text-muted)] md:block">
                  {t.app.subtitle}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <DisplayScaleControl />
              <div className="hidden sm:block">
                <LanguageSwitcher />
              </div>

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
                <span>{t.options.buttonLabel}</span>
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
              onUpdateAvatar={(avatarId) => zark.updateProfile({ avatarId })}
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

      {/* Global Table & Comfort Settings Drawer (Theme, Scale, Language, Sound, Diagnostics) */}
      <TableOptionsDrawer
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        connState={zark.connState}
        onOpenDiagnostics={() => setDiagOpen(true)}
      />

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
