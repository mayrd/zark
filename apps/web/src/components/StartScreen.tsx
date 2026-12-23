import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  LogIn,
  Smartphone,
  Sparkles,
  Tv,
  Users,
  X,
} from 'lucide-react';
import {
  MAX_SEATED_PLAYERS,
  PLAYER_AVATARS,
  SEAT_ACCENTS,
  compactRoomCode,
  normalizeRoomCode,
  type DeviceRole,
  type PlayerAvatarId,
  type RoomLookupResponse,
  type SupportedLocale,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import { useSound } from '../hooks/useSound';
import {
  loadSavedAccent,
  loadSavedAvatar,
  loadSavedNickname,
  type ParsedRoute,
  type UiErrorCode,
} from '../hooks/useZarkRoom';
import { getLocalizedError, useI18n } from '../i18n';
import { FamilyHeroArt } from './art/GameCoverArt';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

export interface StartScreenProps {
  initialRoute: ParsedRoute;
  isBusy: boolean;
  isAutoReconnecting: boolean;
  errorCode: UiErrorCode | null;
  onClearError: () => void;
  onCreateRoom: (opts: {
    role: DeviceRole;
    playerName?: string;
    accentId?: string;
    avatarId?: PlayerAvatarId;
    locale?: SupportedLocale;
    passiveTv?: boolean;
    lobbyPin?: string;
  }) => void;
  onJoinRoom: (opts: {
    code: string;
    role: DeviceRole;
    playerName?: string;
    accentId?: string;
    avatarId?: PlayerAvatarId;
    spectate?: boolean;
  }) => void;
}

type PanelMode = 'neutral' | 'create' | 'join';

type RoomPreviewState =
  | { status: 'idle' }
  | { status: 'checking'; code: string }
  | { status: 'ready'; data: RoomLookupResponse };

// Module-level one-shot guards survive React 19 <StrictMode> double-invocation
// and prevents auto-recreate loops after errors or leaving a room.
let tableDeepLinkTriggered = false;
let tvDeepLinkTriggered = false;

function isCurrentPathCodeDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/(?:join|room)\/[^/]+\/?$/i.test(window.location.pathname);
}

function isCurrentPathTableDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/(?:table|host)\/?$/i.test(window.location.pathname);
}

function isCurrentPathTvDeepLink(): boolean {
  if (typeof window === 'undefined') return false;
  return /^\/(?:tv|display)\/?$/i.test(window.location.pathname);
}

export function StartScreen({
  initialRoute,
  isBusy,
  isAutoReconnecting,
  errorCode,
  onClearError,
  onCreateRoom,
  onJoinRoom,
}: StartScreenProps) {
  const { locale, t } = useI18n();
  const { play } = useSound();
  const { createCenterTableQuick, createPassiveTvQuick, connState, pinRequired } = useAppActions();

  const roomCodeId = useId();
  const nicknameId = useId();
  const lobbyPinId = useId();
  const previewRequestIdRef = useRef(0);
  const [lobbyPin, setLobbyPin] = useState('');

  const isActiveTableDeepLink =
    initialRoute.mode === 'table' && isCurrentPathTableDeepLink();
  const isActiveTvDeepLink =
    initialRoute.mode === 'tv' && !initialRoute.code && isCurrentPathTvDeepLink();

  const [isCodeDeepLink, setIsCodeDeepLink] = useState(
    () =>
      (initialRoute.mode === 'join' || initialRoute.mode === 'room') &&
      Boolean(initialRoute.code) &&
      isCurrentPathCodeDeepLink(),
  );

  const [panel, setPanel] = useState<PanelMode>(() =>
    (initialRoute.mode === 'join' || initialRoute.mode === 'room') &&
    Boolean(initialRoute.code) &&
    isCurrentPathCodeDeepLink()
      ? 'join'
      : 'neutral',
  );
  const [role, setRole] = useState<DeviceRole>('player');
  const [roomCode, setRoomCode] = useState(() =>
    (initialRoute.mode === 'join' || initialRoute.mode === 'room') &&
    Boolean(initialRoute.code) &&
    isCurrentPathCodeDeepLink()
      ? initialRoute.code
      : '',
  );
  const [savedNicknameOnMount] = useState(() => loadSavedNickname());
  const [nickname, setNickname] = useState(() => savedNicknameOnMount);
  const [accentId, setAccentId] = useState(() => loadSavedAccent());
  const [avatarId, setAvatarId] = useState<PlayerAvatarId>(() => loadSavedAvatar());
  const [spectate, setSpectate] = useState(false);
  const [roomPreview, setRoomPreview] = useState<RoomPreviewState>({ status: 'idle' });

  const normalizedCode = useMemo(() => normalizeRoomCode(roomCode), [roomCode]);
  const compactCode = useMemo(() => compactRoomCode(normalizedCode), [normalizedCode]);
  const previewMatchesInput =
    roomPreview.status === 'ready' &&
    roomPreview.data.exists &&
    compactRoomCode(roomPreview.data.code) === compactCode;
  const resolvedCode = previewMatchesInput ? roomPreview.data.code : normalizedCode;

  const showNormalizationHint =
    roomCode.trim().length > 0 &&
    resolvedCode.length > 0 &&
    roomCode.trim() !== resolvedCode;

  const isWaitingForTableAutoLaunch =
    ((isActiveTableDeepLink && !tableDeepLinkTriggered) ||
      (isActiveTvDeepLink && !tvDeepLinkTriggered)) &&
    !errorCode &&
    panel === 'neutral';

  // Auto-launch Center Screen once for /table and /host deep links once connected.
  useEffect(() => {
    if (!isActiveTableDeepLink || tableDeepLinkTriggered) return;
    if (connState !== 'connected' || isBusy || isAutoReconnecting || errorCode || pinRequired) return;
    tableDeepLinkTriggered = true;
    createCenterTableQuick();
  }, [
    connState,
    createCenterTableQuick,
    errorCode,
    isActiveTableDeepLink,
    isAutoReconnecting,
    isBusy,
    pinRequired,
  ]);

  // Auto-launch Passive TV room once for /tv and /display deep links once connected.
  useEffect(() => {
    if (!isActiveTvDeepLink || tvDeepLinkTriggered) return;
    if (connState !== 'connected' || isBusy || isAutoReconnecting || errorCode || pinRequired) return;
    tvDeepLinkTriggered = true;
    createPassiveTvQuick();
  }, [
    connState,
    createPassiveTvQuick,
    errorCode,
    isActiveTvDeepLink,
    isAutoReconnecting,
    isBusy,
    pinRequired,
  ]);

  // Live optional GET /api/rooms/:code preview with debounce, AbortController & race guard.
  useEffect(() => {
    if (panel !== 'join' || compactCode.length < 3) {
      previewRequestIdRef.current += 1;
      setRoomPreview({ status: 'idle' });
      return;
    }

    const controller = new AbortController();
    const reqId = ++previewRequestIdRef.current;
    let cancelled = false;
    const isInitialDeepLinkCode = isCodeDeepLink && normalizedCode === initialRoute.code;
    const delayMs = isInitialDeepLinkCode ? 0 : 250;

    const timer = window.setTimeout(async () => {
      if (cancelled || reqId !== previewRequestIdRef.current) return;
      setRoomPreview({ status: 'checking', code: normalizedCode });

      try {
        const res = await fetch(`/api/rooms/${encodeURIComponent(normalizedCode)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        });
        if (cancelled || reqId !== previewRequestIdRef.current) return;
        if (!res.ok) {
          setRoomPreview({ status: 'idle' });
          return;
        }
        const data = (await res.json()) as Partial<RoomLookupResponse>;
        if (cancelled || reqId !== previewRequestIdRef.current) return;
        if (!data || typeof data.exists !== 'boolean' || typeof data.code !== 'string') {
          setRoomPreview({ status: 'idle' });
          return;
        }
        setRoomPreview({ status: 'ready', data: data as RoomLookupResponse });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!cancelled && reqId === previewRequestIdRef.current) {
          setRoomPreview({ status: 'idle' });
        }
      }
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [compactCode.length, initialRoute.code, isCodeDeepLink, normalizedCode, panel]);

  const handleStartCenterScreen = () => {
    tableDeepLinkTriggered = true;
    play('tap');
    onClearError();
    if (pinRequired) {
      setRole('table');
      setPanel('create');
      return;
    }
    createCenterTableQuick();
  };

  const handleOpenPanel = (next: PanelMode) => {
    tableDeepLinkTriggered = true;
    play('tap');
    onClearError();
    setPanel(next);
    if (next === 'create') {
      // REQ-001: Phones-Only smart default opens with player profile prefilled.
      setRole('player');
    } else if (next === 'join') {
      setRole('player');
    }
  };

  const handleBackToStart = () => {
    tableDeepLinkTriggered = true;
    previewRequestIdRef.current += 1;
    play('tap');
    onClearError();
    setIsCodeDeepLink(false);
    setRoomCode('');
    setSpectate(false);
    setPanel('neutral');
    setRoomPreview({ status: 'idle' });
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/');
    }
  };

  const submitJoin = (overrideName?: string) => {
    const codeToJoin = resolvedCode || roomCode.trim();
    if (!codeToJoin) return;
    const resolvedName = (overrideName ?? nickname).trim();
    if (role === 'player' && !resolvedName) return;
    play('tap');
    onJoinRoom({
      code: codeToJoin,
      role,
      playerName: role === 'player' ? resolvedName : undefined,
      accentId: role === 'player' ? accentId : undefined,
      avatarId: role === 'player' ? avatarId : undefined,
      spectate: role === 'player' ? spectate : undefined,
    });
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    play('tap');
    onCreateRoom({
      role,
      playerName: role === 'player' ? nickname.trim() : undefined,
      accentId: role === 'player' ? accentId : undefined,
      avatarId: role === 'player' ? avatarId : undefined,
      locale,
      passiveTv: role === 'table' && isActiveTvDeepLink ? true : undefined,
      lobbyPin: pinRequired && lobbyPin.trim() ? lobbyPin.trim() : undefined,
    });
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitJoin();
  };

  const showDirectJoinCard =
    panel === 'join' &&
    role === 'player' &&
    savedNicknameOnMount.trim().length > 0 &&
    compactCode.length >= 3;

  const effectiveQuickName = nickname.trim() || savedNicknameOnMount.trim();

  if (isAutoReconnecting) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
        <div
          className="h-14 w-14 animate-spin rounded-full border-4 border-[var(--zark-border)] border-t-[var(--zark-accent)]"
          aria-hidden="true"
        />
        <p className="font-display text-lg font-bold text-[var(--zark-text)]">
          {t.start.reconnecting}
        </p>
      </div>
    );
  }

  return (
    <div className="zark-landscape-tight flex w-full flex-1 flex-col justify-center gap-3 py-0.5 sm:gap-5 sm:py-2">
      {/* High-Contrast Localized Error Banner */}
      {errorCode && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-4 py-3 text-sm font-bold text-[var(--zark-text)] shadow-md sm:px-5 sm:text-base"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AlertCircle
              className="h-5 w-5 shrink-0 text-[var(--zark-danger)]"
              aria-hidden="true"
            />
            <span className="min-w-0 break-words">{getLocalizedError(t, errorCode)}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              play('tap');
              onClearError();
            }}
            aria-label={t.ux.dismissNotification}
            className="btn-tactile inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-[var(--zark-danger)]/50 bg-[var(--zark-panel-solid)] text-[var(--zark-text)] hover:border-[var(--zark-danger)]"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      {panel === 'neutral' ? (
        <>
          {/* Compact Above-the-Fold Hero on 360x667, Rich Hero on Tablet/Desktop/TV */}
          <div className="text-center">
            <div className="zark-landscape-compact-hide hidden sm:block">
              <FamilyHeroArt />
            </div>
            <div className="zark-landscape-compact-hide mx-auto mt-1 hidden items-center gap-2 rounded-full border-2 border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-4 py-1 text-sm font-bold text-[var(--zark-text)] sm:inline-flex">
              <Sparkles className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
              {t.app.tagline}
            </div>
            <h2 className="font-display text-xl font-bold leading-tight tracking-tight text-[var(--zark-text)] sm:mt-2 sm:text-3xl lg:text-4xl">
              {t.start.heroTitle}
            </h2>
            <p className="zark-landscape-compact-hide mx-auto mt-1 max-w-3xl text-sm font-medium leading-snug text-[var(--zark-text-muted)] sm:mt-2 sm:text-base">
              {t.start.heroDescription}
            </p>
          </div>

          {/* 3-Mode Onboarding Grid: Center Screen (1-tap), Join Room, Play Phones-Only */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3 md:gap-4 lg:gap-5">
            {/* Mode 1: Start Center Screen (1-tap instant launch) */}
            <button
              type="button"
              onClick={handleStartCenterScreen}
              disabled={isBusy}
              className="btn-tactile zark-panel group flex min-h-[84px] min-w-0 items-center gap-3.5 overflow-hidden rounded-3xl border-2 border-b-[6px] border-[var(--zark-accent)]/70 p-3.5 text-left hover:border-[var(--zark-accent)] disabled:opacity-60 md:min-h-[250px] md:flex-col md:items-stretch md:justify-between md:p-5 lg:min-h-[290px] lg:p-6"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5 md:flex-col md:items-start md:gap-3">
                <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--zark-accent)] bg-gradient-to-br from-amber-400 to-orange-500 text-[#1f1408] shadow-lg md:h-14 md:w-14">
                  {isBusy || isWaitingForTableAutoLaunch ? (
                    <Loader2 className="h-6 w-6 animate-spin md:h-7 md:w-7" aria-hidden="true" />
                  ) : (
                    <Tv className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
                  )}
                </div>
                <div className="w-full min-w-0 flex-1">
                  <h3 className="font-display w-full min-w-0 break-words hyphens-auto text-lg font-bold leading-tight text-[var(--zark-text)] md:text-xl lg:text-2xl">
                    {isBusy || isWaitingForTableAutoLaunch
                      ? t.start.creating
                      : t.ux.startCenterScreen}
                  </h3>
                  <p className="mt-0.5 w-full min-w-0 break-words hyphens-auto text-xs font-medium leading-snug text-[var(--zark-text-muted)] md:mt-1.5 md:text-sm lg:text-base">
                    {t.ux.startCenterScreenDesc}
                  </p>
                </div>
              </div>
              <ArrowRight
                className="h-5 w-5 shrink-0 text-[var(--zark-accent)] transition group-hover:translate-x-1 md:hidden"
                aria-hidden="true"
              />
              <div className="btn-tactile-gold mt-4 hidden min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center text-sm font-extrabold leading-tight md:inline-flex">
                <span className="min-w-0 break-words hyphens-auto">
                  {isBusy || isWaitingForTableAutoLaunch
                    ? t.start.creating
                    : t.ux.startCenterScreen}
                </span>
                <ArrowRight
                  className="h-5 w-5 shrink-0 transition group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </button>

            {/* Mode 2: Join a Room */}
            <button
              type="button"
              onClick={() => handleOpenPanel('join')}
              className="btn-tactile zark-panel group flex min-h-[84px] min-w-0 items-center gap-3.5 overflow-hidden rounded-3xl border-2 border-b-[6px] p-3.5 text-left hover:border-[var(--zark-secondary)] md:min-h-[250px] md:flex-col md:items-stretch md:justify-between md:p-5 lg:min-h-[290px] lg:p-6"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5 md:flex-col md:items-start md:gap-3">
                <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-gradient-to-br from-emerald-400 to-teal-600 text-[#05261a] shadow-lg md:h-14 md:w-14">
                  <LogIn className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
                </div>
                <div className="w-full min-w-0 flex-1">
                  <h3 className="font-display w-full min-w-0 break-words hyphens-auto text-lg font-bold leading-tight text-[var(--zark-text)] md:text-xl lg:text-2xl">
                    {t.start.joinRoomTitle}
                  </h3>
                  <p className="mt-0.5 w-full min-w-0 break-words hyphens-auto text-xs font-medium leading-snug text-[var(--zark-text-muted)] md:mt-1.5 md:text-sm lg:text-base">
                    {t.start.joinRoomDescription}
                  </p>
                </div>
              </div>
              <ArrowRight
                className="h-5 w-5 shrink-0 text-[var(--zark-secondary)] transition group-hover:translate-x-1 md:hidden"
                aria-hidden="true"
              />
              <div className="btn-tactile-emerald mt-4 hidden min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center text-sm font-extrabold leading-tight md:inline-flex">
                <span className="min-w-0 break-words hyphens-auto">{t.start.joinRoomAction}</span>
                <ArrowRight
                  className="h-5 w-5 shrink-0 transition group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </button>

            {/* Mode 3: Play Phones-Only (REQ-001) */}
            <button
              type="button"
              onClick={() => handleOpenPanel('create')}
              className="btn-tactile zark-panel group flex min-h-[84px] min-w-0 items-center gap-3.5 overflow-hidden rounded-3xl border-2 border-b-[6px] p-3.5 text-left hover:border-[var(--zark-secondary)] md:min-h-[250px] md:flex-col md:items-stretch md:justify-between md:p-5 lg:min-h-[290px] lg:p-6"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3.5 md:flex-col md:items-start md:gap-3">
                <div className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--zark-border-strong)] bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg md:h-14 md:w-14">
                  <Smartphone className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
                </div>
                <div className="w-full min-w-0 flex-1">
                  <h3 className="font-display w-full min-w-0 break-words hyphens-auto text-lg font-bold leading-tight text-[var(--zark-text)] md:text-xl lg:text-2xl">
                    {t.ux.startPhonesOnly}
                  </h3>
                  <p className="mt-0.5 w-full min-w-0 break-words hyphens-auto text-xs font-medium leading-snug text-[var(--zark-text-muted)] md:mt-1.5 md:text-sm lg:text-base">
                    {t.ux.startPhonesOnlyDesc}
                  </p>
                </div>
              </div>
              <ArrowRight
                className="h-5 w-5 shrink-0 text-[var(--zark-text-muted)] transition group-hover:translate-x-1 group-hover:text-[var(--zark-accent)] md:hidden"
                aria-hidden="true"
              />
              <div className="btn-tactile-sky mt-4 hidden min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-center text-sm font-extrabold leading-tight md:inline-flex">
                <span className="min-w-0 break-words hyphens-auto">{t.start.createRoomAction}</span>
                <ArrowRight
                  className="h-5 w-5 shrink-0 transition group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </div>
            </button>
          </div>
        </>
      ) : (
        <div className="zark-panel mx-auto w-full max-w-5xl min-w-0 rounded-3xl border-2 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleBackToStart}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold"
            >
              <ArrowLeft className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.start.backToStart}</span>
            </button>
            {isCodeDeepLink && panel === 'join' && resolvedCode && (
              <span className="min-w-0 max-w-full break-words rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-1.5 font-mono text-sm font-extrabold tracking-wider text-[var(--zark-text)] sm:text-base">
                {resolvedCode}
              </span>
            )}
          </div>

          <div className="mt-4 sm:mt-5">
            <h2 className="font-display text-2xl font-bold leading-tight text-[var(--zark-text)] sm:text-3xl">
              {panel === 'create'
                ? role === 'player'
                  ? t.ux.startPhonesOnly
                  : t.ux.startCenterScreen
                : isCodeDeepLink
                  ? t.start.joinDeepLinkTitle
                  : t.start.joinRoomTitle}
            </h2>
            <p className="mt-1 text-sm text-[var(--zark-text-muted)] sm:text-base">
              {panel === 'create'
                ? role === 'player'
                  ? t.ux.startPhonesOnlyDesc
                  : t.ux.startCenterScreenDesc
                : isCodeDeepLink
                  ? t.start.joinDeepLinkSubtitle
                  : t.start.joinRoomDescription}
            </p>
          </div>

          {/* Returning-Player Elevated Direct-Join CTA */}
          {showDirectJoinCard && (
            <div className="mt-4 rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] p-3.5 sm:p-4">
              <div className="flex items-center gap-3">
                <PlayerAvatarIcon avatarId={avatarId} className="h-11 w-11 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold uppercase tracking-wide text-[var(--zark-text-muted)]">
                    {t.ux.quickJoinAs}
                  </p>
                  <p className="truncate font-display text-lg font-bold text-[var(--zark-text)]">
                    {effectiveQuickName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isBusy || !effectiveQuickName}
                onClick={() => submitJoin(effectiveQuickName)}
                className="btn-tactile btn-tactile-emerald mt-3 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold disabled:opacity-50"
              >
                <span>{isBusy ? t.start.joining : t.ux.joinDirectlyCta}</span>
                <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
              </button>
            </div>
          )}

          <form
            onSubmit={panel === 'create' ? handleCreateSubmit : handleJoinSubmit}
            className="mt-5 space-y-5"
          >
            {role === 'player' ? (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
                {/* Left column: Room Code + Preview + Nickname + Spectator / PIN */}
                <div className="min-w-0 space-y-5">
                  {panel === 'join' && (
                    <div className="min-w-0">
                      <label
                        htmlFor={roomCodeId}
                        className="block text-base font-bold text-[var(--zark-text)]"
                      >
                        {t.start.roomCodeLabel}
                      </label>
                      <input
                        id={roomCodeId}
                        type="text"
                        value={roomCode}
                        onChange={(e) => setRoomCode(e.target.value)}
                        placeholder={t.start.roomCodePlaceholder}
                        autoComplete="off"
                        autoCapitalize="characters"
                        autoCorrect="off"
                        spellCheck={false}
                        enterKeyHint="go"
                        required
                        className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 font-mono text-lg font-extrabold tracking-[0.08em] text-[var(--zark-text)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--zark-text-muted)]/85 focus:border-[var(--zark-accent)] sm:text-xl sm:tracking-[0.12em]"
                      />

                      {/* Forgiving Code Normalization Hint */}
                      {showNormalizationHint && (
                        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                          <span>{t.ux.normalizedCodeHint}</span>
                          <span className="break-all rounded-lg border border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-2 py-0.5 font-mono font-extrabold tracking-wider text-[var(--zark-text)]">
                            {resolvedCode}
                          </span>
                        </p>
                      )}

                      {/* Live Room Preview Region */}
                      <div aria-live="polite" aria-atomic="true" className="mt-2.5">
                        {roomPreview.status === 'checking' && (
                          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-1.5 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                            <Loader2 className="h-4 w-4 animate-spin text-[var(--zark-accent)]" aria-hidden="true" />
                            <span>{t.ux.roomPreviewChecking}</span>
                          </div>
                        )}

                        {roomPreview.status === 'ready' && !roomPreview.data.exists && (
                          <div className="rounded-xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3.5 py-2 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                            {t.ux.roomPreviewNotFound}
                          </div>
                        )}

                        {roomPreview.status === 'ready' && roomPreview.data.exists && (
                          <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-[var(--zark-panel-solid)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm">
                            {(roomPreview.data.tableScreenCount ?? 0) > 0 ? (
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-2.5 py-1 text-[var(--zark-text)]">
                                <Tv className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
                                <span>{t.ux.roomPreviewOnline}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2.5 py-1 text-[var(--zark-text)]">
                                <Smartphone className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                                <span>{t.ux.roomPreviewPhonesOnly}</span>
                              </span>
                            )}

                            <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1 text-[var(--zark-text)]">
                              {roomPreview.data.phase === 'tabletop'
                                ? t.ux.roomPreviewInGame
                                : t.ux.roomPreviewInLobby}
                            </span>

                            <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1 tabular-nums text-[var(--zark-text-muted)]">
                              <Users className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                              <span>
                                {roomPreview.data.seatedCount ?? 0}/
                                {roomPreview.data.maxSeated ?? MAX_SEATED_PLAYERS}
                              </span>
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="min-w-0">
                    <label
                      htmlFor={nicknameId}
                      className="block text-base font-bold text-[var(--zark-text)]"
                    >
                      {t.start.nicknameLabel}
                    </label>
                    <input
                      id={nicknameId}
                      type="text"
                      value={nickname}
                      onChange={(e) => setNickname(e.target.value)}
                      placeholder={t.start.nicknamePlaceholder}
                      maxLength={24}
                      autoComplete="nickname"
                      enterKeyHint="go"
                      required
                      autoFocus={isCodeDeepLink && !savedNicknameOnMount.trim()}
                      className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 text-lg font-bold text-[var(--zark-text)] placeholder:font-normal placeholder:text-[var(--zark-text-muted)]/85 focus:border-[var(--zark-accent)]"
                    />
                  </div>

                  {panel === 'join' && (
                    <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-3 text-base font-semibold text-[var(--zark-text)]">
                      <input
                        type="checkbox"
                        checked={spectate}
                        onChange={(e) => setSpectate(e.target.checked)}
                        className="h-[24px] w-[24px] shrink-0 rounded-lg accent-[var(--zark-accent)]"
                      />
                      <span className="min-w-0">{t.start.joinAsSpectator}</span>
                    </label>
                  )}

                  {panel === 'create' && pinRequired && (
                    <div className="min-w-0">
                      <label
                        htmlFor={lobbyPinId}
                        className="block text-base font-bold text-[var(--zark-text)]"
                      >
                        {t.ux.lobbyPinLabel}
                      </label>
                      <input
                        id={lobbyPinId}
                        type="password"
                        inputMode="text"
                        autoComplete="off"
                        value={lobbyPin}
                        onChange={(e) => setLobbyPin(e.target.value)}
                        placeholder={t.ux.lobbyPinPlaceholder}
                        required
                        className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 text-lg font-bold tracking-widest text-[var(--zark-text)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--zark-text-muted)]/85 focus:border-[var(--zark-accent)]"
                      />
                    </div>
                  )}
                </div>

                {/* Right column: Family Avatar Picker & Accessible Color Picker */}
                <div className="min-w-0 space-y-5">
                  <fieldset className="min-w-0">
                    <legend className="block text-base font-bold text-[var(--zark-text)]">
                      {t.avatars.pickerLabel}
                    </legend>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
                      {PLAYER_AVATARS.map((av) => {
                        const selected = av.id === avatarId;
                        return (
                          <button
                            key={av.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              play('tap');
                              setAvatarId(av.id);
                            }}
                            className={`btn-tactile flex min-h-[68px] min-w-[48px] w-full flex-col items-center justify-center gap-1 overflow-hidden rounded-2xl border-2 border-b-4 px-2 py-2 text-center transition ${
                              selected
                                ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] ring-2 ring-[var(--zark-accent)]/40'
                                : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] hover:border-[var(--zark-accent)]/60'
                            }`}
                          >
                            <PlayerAvatarIcon avatarId={av.id} className="h-9 w-9 shrink-0" />
                            <span
                              title={t.avatars[av.id]}
                              className="w-full min-w-0 break-words hyphens-auto text-center text-xs font-extrabold leading-tight text-[var(--zark-text)]"
                            >
                              {t.avatars[av.id]}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>

                  <fieldset className="min-w-0">
                    <legend className="block text-base font-bold text-[var(--zark-text)]">
                      {t.start.accentColorLabel}
                    </legend>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-2.5">
                      {SEAT_ACCENTS.map((accent) => {
                        const selected = accent.id === accentId;
                        return (
                          <button
                            key={accent.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              play('tap');
                              setAccentId(accent.id);
                            }}
                            className={`btn-tactile flex min-h-[48px] min-w-[48px] w-full items-center gap-2 rounded-2xl border-2 px-3 py-2 text-sm font-bold transition ${
                              selected
                                ? 'bg-[var(--zark-panel-solid)] text-[var(--zark-text)] ring-2'
                                : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
                            }`}
                            style={
                              selected
                                ? {
                                    borderColor: accent.hex,
                                    boxShadow: `0 0 14px ${accent.glow}`,
                                  }
                                : undefined
                            }
                          >
                            <span
                              className="h-5 w-5 shrink-0 rounded-full border-2 border-[var(--zark-panel-solid)] ring-1 ring-[var(--zark-border-strong)] shadow"
                              style={{ backgroundColor: accent.hex }}
                              aria-hidden="true"
                            />
                            <span className="min-w-0 truncate">
                              {t.accents[accent.id] ?? accent.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                </div>
              </div>
            ) : (
              <>
                {panel === 'join' && (
                  <div className="min-w-0">
                    <label
                      htmlFor={roomCodeId}
                      className="block text-base font-bold text-[var(--zark-text)]"
                    >
                      {t.start.roomCodeLabel}
                    </label>
                    <input
                      id={roomCodeId}
                      type="text"
                      value={roomCode}
                      onChange={(e) => setRoomCode(e.target.value)}
                      placeholder={t.start.roomCodePlaceholder}
                      autoComplete="off"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="go"
                      required
                      className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 font-mono text-lg font-extrabold tracking-[0.08em] text-[var(--zark-text)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--zark-text-muted)]/85 focus:border-[var(--zark-accent)] sm:text-xl sm:tracking-[0.12em]"
                    />

                    {showNormalizationHint && (
                      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                        <span>{t.ux.normalizedCodeHint}</span>
                        <span className="break-all rounded-lg border border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-2 py-0.5 font-mono font-extrabold tracking-wider text-[var(--zark-text)]">
                          {resolvedCode}
                        </span>
                      </p>
                    )}

                    <div aria-live="polite" aria-atomic="true" className="mt-2.5">
                      {roomPreview.status === 'checking' && (
                        <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-1.5 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                          <Loader2 className="h-4 w-4 animate-spin text-[var(--zark-accent)]" aria-hidden="true" />
                          <span>{t.ux.roomPreviewChecking}</span>
                        </div>
                      )}

                      {roomPreview.status === 'ready' && !roomPreview.data.exists && (
                        <div className="rounded-xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3.5 py-2 text-xs font-bold text-[var(--zark-text-muted)] sm:text-sm">
                          {t.ux.roomPreviewNotFound}
                        </div>
                      )}

                      {roomPreview.status === 'ready' && roomPreview.data.exists && (
                        <div className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-[var(--zark-panel-solid)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm">
                          {(roomPreview.data.tableScreenCount ?? 0) > 0 ? (
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-2.5 py-1 text-[var(--zark-text)]">
                              <Tv className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
                              <span>{t.ux.roomPreviewOnline}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2.5 py-1 text-[var(--zark-text)]">
                              <Smartphone className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                              <span>{t.ux.roomPreviewPhonesOnly}</span>
                            </span>
                          )}

                          <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1 text-[var(--zark-text)]">
                            {roomPreview.data.phase === 'tabletop'
                              ? t.ux.roomPreviewInGame
                              : t.ux.roomPreviewInLobby}
                          </span>

                          <span className="inline-flex items-center gap-1 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1 tabular-nums text-[var(--zark-text-muted)]">
                            <Users className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                            <span>
                              {roomPreview.data.seatedCount ?? 0}/
                              {roomPreview.data.maxSeated ?? MAX_SEATED_PLAYERS}
                            </span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {panel === 'create' && pinRequired && (
                  <div className="min-w-0">
                    <label
                      htmlFor={lobbyPinId}
                      className="block text-base font-bold text-[var(--zark-text)]"
                    >
                      {t.ux.lobbyPinLabel}
                    </label>
                    <input
                      id={lobbyPinId}
                      type="password"
                      inputMode="text"
                      autoComplete="off"
                      value={lobbyPin}
                      onChange={(e) => setLobbyPin(e.target.value)}
                      placeholder={t.ux.lobbyPinPlaceholder}
                      required
                      className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 text-lg font-bold tracking-widest text-[var(--zark-text)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--zark-text-muted)]/85 focus:border-[var(--zark-accent)]"
                    />
                  </div>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-lg font-extrabold disabled:opacity-50"
            >
              <span>
                {isBusy
                  ? panel === 'create'
                    ? t.start.creating
                    : t.start.joining
                  : panel === 'create'
                    ? t.start.createRoomAction
                    : t.start.joinRoomAction}
              </span>
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden="true" />
            </button>

            {/* Switch between Player Phone & Center Screen Role (>= 48px touch target) */}
            <div className="pt-1 text-center">
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setRole((prev) => (prev === 'player' ? 'table' : 'player'));
                }}
                className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl px-3 py-2 text-sm font-bold text-[var(--zark-text-muted)] underline decoration-2 underline-offset-4 transition hover:text-[var(--zark-accent)]"
              >
                {role === 'player' ? t.start.useAsTableInstead : t.start.useAsPlayerInstead}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
