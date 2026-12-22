import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import { ZARK_VERSION, type GamePackId } from '@zark/shared';
import { ActiveTabletopView } from './components/ActiveTabletopView';
import { DiagnosticsDrawer } from './components/DiagnosticsDrawer';
import { GameNightHistoryModal } from './components/GameNightHistoryModal';
import { HowToPlayModal } from './components/HowToPlayModal';
import { LobbyView } from './components/LobbyView';
import { QrModal } from './components/QrModal';
import { StartScreen } from './components/StartScreen';
import { TableOptionsDrawer } from './components/TableOptionsDrawer';
import {
  AppActionsProvider,
  type AppActionsContextValue,
  type NotifyOptions,
  type ToastAction,
  type ToastTone,
} from './hooks/useAppActions';
import { DisplayScaleControl, useDisplayScale } from './hooks/useDisplayScale';
import { useSound } from './hooks/useSound';
import { useTheme } from './hooks/useTheme';
import { useWakeLock } from './hooks/useWakeLock';
import { useZarkRoom } from './hooks/useZarkRoom';
import { LanguageSwitcher, getLocalizedError, useI18n } from './i18n';

const FOUR_COLOR_STORAGE_KEY = 'zark.pref.fourColorSuits';

function loadFourColorSuits(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(FOUR_COLOR_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  action?: ToastAction;
  replaceKey?: string;
}

export function App() {
  const { locale, setLocale, t } = useI18n();
  const { enabled: soundEnabled, toggleSound, setEnabled: setSoundEnabled, play } = useSound();
  const { setTextScale, setItemScale } = useDisplayScale();
  const { setTheme } = useTheme();
  const zark = useZarkRoom();
  const [diagOpen, setDiagOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesGameId, setRulesGameId] = useState<GamePackId>('ludo');
  const [showSeatPicker, setShowSeatPicker] = useState(false);
  const [fourColorSuits, setFourColorSuits] = useState<boolean>(() => loadFourColorSuits());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);
  const [showColdConnecting, setShowColdConnecting] = useState(false);

  const toastSeqRef = useRef(0);
  const toastTimersRef = useRef<Map<number, number>>(new Map());
  const lastAppliedTvDisplayRef = useRef<{ code: string; revision: number } | null>(null);

  const mainRef = useRef<HTMLElement | null>(null);

  const wakeLockActive = useWakeLock(Boolean(zark.room));
  const joinUrl = zark.room ? zark.getJoinUrl(zark.room.code) : '';

  const isTabletopPhase = Boolean(zark.room && zark.room.phase === 'tabletop');
  const isCenterTabletop = Boolean(isTabletopPhase && zark.role === 'table');
  const isPlayerTabletop = Boolean(isTabletopPhase && zark.role === 'player');
  const isLobbyTable = Boolean(zark.room && zark.room.phase === 'lobby' && zark.role === 'table');
  const isPassiveTvLobby = Boolean(
    isLobbyTable && zark.room && (zark.isPassiveTv || zark.room.tvDisplay.cleanMode),
  );
  const isFullViewportLayout = isTabletopPhase || isPassiveTvLobby;
  const currentPlayer = useMemo(
    () => zark.room?.players.find((p) => p.id === zark.playerId) ?? null,
    [zark.playerId, zark.room?.players],
  );
  const activeGameId = zark.tabletop?.activeGameId ?? 'sandbox';
  const isNonCardActive =
    activeGameId === 'ludo' ||
    activeGameId === 'yahtzee' ||
    activeGameId === 'word-agents' ||
    activeGameId === 'tile-rummy' ||
    activeGameId === 'skyjo' ||
    activeGameId === 'ticket-to-ride';
  const viewKey = !zark.room ? 'start' : `${zark.room.code}:${zark.room.phase}`;

  // Apply room-synced TV Display settings onto Center Screen / Passive TV clients
  useEffect(() => {
    if (!zark.room || zark.role !== 'table') {
      lastAppliedTvDisplayRef.current = null;
      return;
    }
    const tv = zark.room.tvDisplay;
    const prev = lastAppliedTvDisplayRef.current;
    if (prev && prev.code === zark.room.code && prev.revision === tv.revision) {
      return;
    }
    lastAppliedTvDisplayRef.current = { code: zark.room.code, revision: tv.revision };
    if (prev !== null || zark.isPassiveTv || tv.revision > 0) {
      setTheme(tv.theme);
      setLocale(tv.locale);
      setTextScale(tv.textScale);
      setItemScale(tv.itemScale);
      setFourColorSuits(tv.fourColorSuits);
      setSoundEnabled(!tv.muted);
    }
  }, [
    setItemScale,
    setLocale,
    setSoundEnabled,
    setTextScale,
    setTheme,
    zark.isPassiveTv,
    zark.role,
    zark.room,
  ]);

  // Reset scroll cleanly to top whenever transitioning between Start Screen, Lobby, and Tabletop
  useLayoutEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [viewKey]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo(0, 0);
    }
    if (typeof document !== 'undefined') {
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [viewKey]);

  // Close QR & History modals automatically if the room ends or user leaves/is removed
  useEffect(() => {
    if (!zark.room) {
      setQrOpen(false);
      setHistoryOpen(false);
      setRulesOpen(false);
    }
  }, [zark.room]);

  // Close seat picker automatically when leaving player card tabletop
  useEffect(() => {
    if (!isPlayerTabletop || isNonCardActive) {
      setShowSeatPicker(false);
    }
  }, [isPlayerTabletop, isNonCardActive]);

  // Track initial connection & 700ms grace period to avoid cold-start banner flicker
  useEffect(() => {
    if (zark.connState === 'connected') {
      setHasConnectedOnce(true);
      setShowColdConnecting(false);
      return;
    }
    if (zark.connState === 'connecting' && !hasConnectedOnce) {
      const timer = window.setTimeout(() => {
        setShowColdConnecting(true);
      }, 700);
      return () => window.clearTimeout(timer);
    }
  }, [hasConnectedOnce, zark.connState]);

  // Cleanup toast timers on unmount
  useEffect(() => {
    const timers = toastTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const dismissToast = useCallback((id: number) => {
    const timer = toastTimersRef.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      toastTimersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const notify = useCallback(
    (message: string, toneOrOpts?: ToastTone | NotifyOptions, action?: ToastAction) => {
      const opts: NotifyOptions =
        typeof toneOrOpts === 'string'
          ? { tone: toneOrOpts, action }
          : { ...(toneOrOpts ?? {}), action: toneOrOpts?.action ?? action };

      const id = ++toastSeqRef.current;
      const tone: ToastTone = opts.tone ?? 'info';
      const durationMs = opts.durationMs ?? 4500;

      setToasts((prev) => {
        const filtered = opts.replaceKey
          ? prev.filter((item) => {
              if (item.replaceKey !== opts.replaceKey) return true;
              const oldTimer = toastTimersRef.current.get(item.id);
              if (oldTimer !== undefined) {
                window.clearTimeout(oldTimer);
                toastTimersRef.current.delete(item.id);
              }
              return false;
            })
          : prev;

        const next = [
          ...filtered,
          { id, message, tone, action: opts.action, replaceKey: opts.replaceKey },
        ];
        if (next.length > 3) {
          const evicted = next.shift();
          if (evicted) {
            const oldTimer = toastTimersRef.current.get(evicted.id);
            if (oldTimer !== undefined) {
              window.clearTimeout(oldTimer);
              toastTimersRef.current.delete(evicted.id);
            }
          }
        }
        return next;
      });

      if (durationMs > 0) {
        const timerId = window.setTimeout(() => {
          toastTimersRef.current.delete(id);
          setToasts((prev) => prev.filter((item) => item.id !== id));
        }, durationMs);
        toastTimersRef.current.set(id, timerId);
      }
    },
    [],
  );

  const toggleFourColor = useCallback(() => {
    setFourColorSuits((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(FOUR_COLOR_STORAGE_KEY, next ? 'true' : 'false');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const openQr = useCallback(() => setQrOpen(true), []);
  const openOptions = useCallback(() => setOptionsOpen(true), []);
  const openDiagnostics = useCallback(() => setDiagOpen(true), []);
  const openHistory = useCallback(() => setHistoryOpen(true), []);
  const openRules = useCallback(
    (gameId?: GamePackId) => {
      setRulesGameId(gameId ?? zark.tabletop?.activeGameId ?? 'ludo');
      setRulesOpen(true);
    },
    [zark.tabletop?.activeGameId],
  );
  const resumeActiveGame = useCallback(() => zark.setPhase('tabletop'), [zark.setPhase]);
  const createCenterTableQuick = useCallback(
    () => zark.createRoom({ role: 'table', locale }),
    [locale, zark.createRoom],
  );
  const createPassiveTvQuick = useCallback(
    () => zark.createRoom({ role: 'table', locale, passiveTv: true }),
    [locale, zark.createRoom],
  );

  const appActions = useMemo<AppActionsContextValue>(
    () => ({
      openQr,
      openOptions,
      openDiagnostics,
      openHistory,
      openRules,
      notify,
      connState: zark.connState,
      initialRoute: zark.initialRoute,
      pinRequired: zark.pinRequired,
      customPacks: zark.customPacks,
      canResumeActiveGame: zark.canResumeActiveGame,
      activeGameId: zark.tabletop?.activeGameId ?? null,
      resumeActiveGame,
      claimSeat: zark.claimSeat,
      leaveSeat: zark.leaveSeat,
      removePlayer: zark.removePlayer,
      createCenterTableQuick,
      createPassiveTvQuick,
      isPassiveTv: zark.isPassiveTv,
      updateTvDisplay: zark.updateTvDisplay,
      claimTv: zark.claimTv,
      fourColorSuits,
      toggleFourColor,
    }),
    [
      createCenterTableQuick,
      createPassiveTvQuick,
      fourColorSuits,
      notify,
      openDiagnostics,
      openHistory,
      openOptions,
      openQr,
      openRules,
      resumeActiveGame,
      toggleFourColor,
      zark.canResumeActiveGame,
      zark.claimSeat,
      zark.claimTv,
      zark.connState,
      zark.customPacks,
      zark.initialRoute,
      zark.isPassiveTv,
      zark.leaveSeat,
      zark.pinRequired,
      zark.removePlayer,
      zark.tabletop?.activeGameId,
      zark.updateTvDisplay,
    ],
  );

  const showConnectionBanner =
    zark.connState === 'disconnected' ||
    (zark.connState === 'connecting' && (hasConnectedOnce || showColdConnecting));

  const showInRoomErrorToast = Boolean(zark.room && zark.errorCode);
  const hasNotifications = zark.removedNotice || showInRoomErrorToast || toasts.length > 0;
  const isRemoteTvQrOpen = Boolean(
    zark.room && zark.role === 'table' && zark.room.tvDisplay.activeOverlay === 'qr',
  );

  return (
    <AppActionsProvider value={appActions}>
      <div
        className={`studio-surface ${
          isFullViewportLayout
            ? 'h-[100dvh] w-full overflow-hidden'
            : 'min-h-[100dvh] w-full overflow-x-hidden'
        }`}
      >
        {/* Global Dismissible Toast / Error / Eviction Stack */}
        {hasNotifications && (
          <div
            aria-live="polite"
            className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top,0px)+0.75rem)] z-[60] mx-auto flex max-w-md flex-col gap-2"
          >
            {zark.removedNotice && (
              <div
                role="alert"
                className="zark-panel pointer-events-auto flex items-center gap-3 rounded-2xl border-2 border-[var(--zark-accent)] px-3.5 py-2.5 text-sm font-bold text-[var(--zark-text)] shadow-2xl"
              >
                <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                <span className="min-w-0 flex-1 leading-snug">{t.ux.removedFromRoomBanner}</span>
                <button
                  type="button"
                  onClick={zark.clearRemovedNotice}
                  aria-label={t.ux.dismissNotification}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}

            {showInRoomErrorToast && zark.errorCode && (
              <div
                role="alert"
                className="zark-panel pointer-events-auto flex items-center gap-3 rounded-2xl border-2 border-[var(--zark-danger)] px-3.5 py-2.5 text-sm font-bold text-[var(--zark-text)] shadow-2xl"
              >
                <AlertTriangle className="h-5 w-5 shrink-0 text-[var(--zark-danger)]" />
                <span className="min-w-0 flex-1 leading-snug">
                  {getLocalizedError(t, zark.errorCode)}
                </span>
                <button
                  type="button"
                  onClick={zark.clearError}
                  aria-label={t.ux.dismissNotification}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}

            {toasts.map((toast) => {
              const borderClass =
                toast.tone === 'error'
                  ? 'border-[var(--zark-danger)]'
                  : toast.tone === 'warning'
                    ? 'border-[var(--zark-accent)]'
                    : toast.tone === 'success'
                      ? 'border-[var(--zark-secondary)]'
                      : 'border-[var(--zark-border-strong)]';
              return (
                <div
                  key={toast.id}
                  role="status"
                  className={`zark-panel pointer-events-auto flex items-center gap-2.5 rounded-2xl border-2 px-3.5 py-2 text-sm font-bold text-[var(--zark-text)] shadow-2xl ${borderClass}`}
                >
                  {toast.tone === 'error' || toast.tone === 'warning' ? (
                    <AlertTriangle
                      className={`h-5 w-5 shrink-0 ${
                        toast.tone === 'error'
                          ? 'text-[var(--zark-danger)]'
                          : 'text-[var(--zark-accent)]'
                      }`}
                    />
                  ) : toast.tone === 'success' ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--zark-secondary)]" />
                  ) : (
                    <Info className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                  )}
                  <span className="min-w-0 flex-1 leading-snug">{toast.message}</span>
                  {toast.action && (
                    <button
                      type="button"
                      onClick={() => {
                        toast.action?.onClick();
                        dismissToast(toast.id);
                      }}
                      className="btn-tactile btn-tactile-gold min-h-[48px] min-w-[48px] shrink-0 rounded-xl px-3 py-1.5 text-xs font-extrabold"
                    >
                      {toast.action.label}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    aria-label={t.ux.dismissNotification}
                    className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div
          className={`flex flex-col ${
            isFullViewportLayout
              ? 'h-full w-full gap-[6px] zark-safe-table'
              : `mx-auto min-h-[100dvh] w-full gap-2 sm:gap-4 zark-safe-page ${
                  isLobbyTable ? 'max-w-[1600px]' : 'max-w-6xl'
                }`
          }`}
        >
          {/* Non-blocking Live Connection Status Banner */}
          {showConnectionBanner && (
            <div
              role="status"
              aria-live="polite"
              className="mx-auto flex w-full max-w-xl items-center justify-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-4 py-2 text-center text-sm font-extrabold text-[var(--zark-text)] shadow-lg"
            >
              <WifiOff className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" />
              <span>
                {zark.connState === 'disconnected'
                  ? t.ux.offlineBanner
                  : t.ux.reconnectingBanner}
              </span>
            </div>
          )}

          {/* Warm Family Studio Header (collapsed during active tabletop AND Passive TV Lobby) */}
          {!isFullViewportLayout && (
            <header className="zark-panel relative z-40 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 rounded-2xl border-2 px-2.5 py-2 backdrop-blur-md sm:gap-3 sm:rounded-3xl sm:px-4 sm:py-3">
              <div className="flex items-center gap-2 sm:gap-3">
                {/* Handcrafted Zark Tabletop Emblem */}
                <div className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 shadow-lg sm:h-12 sm:w-12 sm:rounded-2xl">
                  <svg viewBox="0 0 36 36" className="h-7 w-7 sm:h-8 sm:w-8" aria-hidden="true">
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
                    <path
                      d="M22 22.8C22 22.8 18.2 20.3 18.2 17.7C18.2 16.4 19.2 15.5 20.4 15.5C21.1 15.5 21.7 15.9 22 16.4C22.3 15.9 22.9 15.5 23.6 15.5C24.8 15.5 25.8 16.4 25.8 17.7C25.8 20.3 22 22.8 22 22.8Z"
                      fill="#dc2626"
                    />
                  </svg>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-xl font-bold tracking-tight text-[var(--zark-text)] sm:text-2xl">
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

              {/* Right Utility Buttons (Row 1 right on mobile; merges right of LanguageSwitcher on sm+) */}
              <div className="flex flex-wrap items-center justify-end gap-1.5 sm:order-3 sm:gap-2">
                <DisplayScaleControl />

                <button
                  type="button"
                  onClick={toggleSound}
                  title={soundEnabled ? t.options.soundOn : t.options.soundOff}
                  aria-label={soundEnabled ? t.options.soundOn : t.options.soundOff}
                  aria-pressed={soundEnabled}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl"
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
                  aria-label={t.options.buttonLabel}
                  title={t.options.buttonLabel}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-2xl px-2.5 py-2 text-sm font-extrabold sm:px-4"
                >
                  <SlidersHorizontal className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" />
                  <span className="hidden sm:inline">{t.options.buttonLabel}</span>
                </button>
              </div>

              {/* Language Switcher (Row 2 full-width on <sm mobile; inline before utilities on sm+) */}
              <div className="w-full sm:order-2 sm:ml-auto sm:w-auto">
                <LanguageSwitcher variant="compact" />
              </div>
            </header>
          )}

          {/* Main Content */}
          <main
            ref={mainRef}
            className={`flex min-h-0 flex-1 flex-col ${
              isPlayerTabletop
                ? 'overflow-y-auto overflow-x-hidden'
                : isCenterTabletop || isPassiveTvLobby
                  ? 'overflow-hidden'
                  : ''
            }`}
          >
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
                showSeatPicker={showSeatPicker}
                onSetShowSeatPicker={setShowSeatPicker}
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
                remoteAims={zark.remoteAims}
                onEmitThrowAim={zark.emitThrowAim}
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
                onSetPlayerTeam={zark.setPlayerTeam}
                onPullDiscardPile={zark.pullDiscardPile}
                onCommitWizardRound={zark.commitWizardRound}
                onRollDice={zark.rollDice}
                onToggleDieLock={zark.toggleDieLock}
                onSetDiceCount={zark.setDiceCount}
                onMoveLudoPawn={zark.moveLudoPawn}
                onDragLudoPawn={zark.dragLudoPawn}
                onScoreYahtzeeCategory={zark.scoreYahtzeeCategory}
                onSetWordAgentsRole={zark.setWordAgentsRole}
                onGiveWordAgentsClue={zark.giveWordAgentsClue}
                onRevealWordAgentsCard={zark.revealWordAgentsCard}
                onEndWordAgentsTurn={zark.endWordAgentsTurn}
                onDrawTileRummyTile={zark.drawTileRummyTile}
                onDiscardTileRummyTile={zark.discardTileRummyTile}
                onDrawTileRummyDiscard={zark.drawTileRummyDiscard}
                onPlayTileRummyMeld={zark.playTileRummyMeld}
                onAddTileRummyToMeld={zark.addTileRummyToMeld}
                onReturnTileRummyTile={zark.returnTileRummyTile}
                onSortTileRummyRack={zark.sortTileRummyRack}
                onUndoTileRummyTurn={zark.undoTileRummyTurn}
                onEndTileRummyTurn={zark.endTileRummyTurn}
                onSkyjoFlipCard={zark.skyjoFlipCard}
                onSkyjoDrawPile={zark.skyjoDrawPile}
                onSkyjoTakeDiscard={zark.skyjoTakeDiscard}
                onSkyjoSwapSlot={zark.skyjoSwapSlot}
                onSkyjoDiscardHeld={zark.skyjoDiscardHeld}
                onSkyjoCancelHeld={zark.skyjoCancelHeld}
                onSkyjoNextRound={zark.skyjoNextRound}
                onTtrDrawPile={zark.ttrDrawPile}
                onTtrTakeMarket={zark.ttrTakeMarket}
                onTtrDiscardCards={zark.ttrDiscardCards}
                onTtrTakeDiscard={zark.ttrTakeDiscard}
                onTtrShuffleDiscard={zark.ttrShuffleDiscard}
                onTtrRefreshMarket={zark.ttrRefreshMarket}
                onTtrSortHand={zark.ttrSortHand}
                onTtrSetPlayerColor={zark.ttrSetPlayerColor}
                onTtrScoreRoute={zark.ttrScoreRoute}
                onTtrAdjustScore={zark.ttrAdjustScore}
                onTtrUndoScore={zark.ttrUndoScore}
                onTtrEndTurn={zark.ttrEndTurn}
              />
            )}
          </main>
        </div>

        {/* Expandable QR Modal (also driven remotely when a phone toggles Show QR on TV) */}
        {zark.room && (
          <QrModal
            open={qrOpen || isRemoteTvQrOpen}
            readOnlyTv={isRemoteTvQrOpen && zark.isPassiveTv}
            code={zark.room.code}
            joinUrl={joinUrl}
            onClose={() => {
              setQrOpen(false);
              if (isRemoteTvQrOpen) {
                zark.updateTvDisplay({ activeOverlay: 'none' });
              }
            }}
          />
        )}

        {/* Global Table & Comfort Settings Drawer (Theme, Scale, Language, Sound, 4-Color, Seat & Hints, QR, History, Rules, Diagnostics) */}
        <TableOptionsDrawer
          open={optionsOpen}
          onClose={() => setOptionsOpen(false)}
          connState={zark.connState}
          onOpenDiagnostics={() => setDiagOpen(true)}
          showFourColorToggle={Boolean(zark.room?.phase === 'tabletop' && !isNonCardActive)}
          fourColorSuits={fourColorSuits}
          onToggleFourColor={toggleFourColor}
          roomCode={zark.room?.code ?? null}
          onOpenQr={zark.room ? openQr : undefined}
          onOpenHistory={zark.room ? openHistory : undefined}
          onOpenRules={() => openRules(activeGameId)}
          showPlayerSeatTools={Boolean(isPlayerTabletop && !isNonCardActive)}
          currentSeatEdge={currentPlayer?.seat?.edge ?? null}
          onOpenSeatPicker={() => setShowSeatPicker(true)}
          onLeaveSeat={zark.leaveSeat}
        />

        {/* Accessible How to Play Rules Modal */}
        <HowToPlayModal
          open={rulesOpen}
          gameId={rulesGameId}
          customPacks={zark.customPacks}
          onClose={() => setRulesOpen(false)}
        />

        {/* Saved Games & Game-Night Leaderboard Modal */}
        <GameNightHistoryModal
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          room={zark.room}
          customPacks={zark.customPacks}
          canSaveTable={Boolean(zark.tabletop)}
          onSaveGame={async (label) => {
            const ok = await zark.saveGame(label);
            if (ok) notify(t.ux.savedGameSuccess, 'success');
            return ok;
          }}
          onLoadSavedGame={async (saveId) => {
            const ok = await zark.loadSavedGame(saveId);
            if (ok) notify(t.ux.loadedSaveSuccess, 'success');
            return ok;
          }}
          onDeleteSavedGame={async (saveId) => {
            const ok = await zark.deleteSavedGame(saveId);
            if (ok) notify(t.ux.deletedSaveSuccess, 'info');
            return ok;
          }}
          onRecordHistory={async () => {
            const ok = await zark.recordSessionHistory();
            if (ok) notify(t.ux.historyLoggedSuccess, 'success');
            return ok;
          }}
        />

        {/* Diagnostics Drawer */}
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
    </AppActionsProvider>
  );
}
