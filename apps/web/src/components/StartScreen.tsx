import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  LogIn,
  PlusCircle,
  Smartphone,
  Sparkles,
  Tv,
} from 'lucide-react';
import { SEAT_ACCENTS, type DeviceRole, type SupportedLocale } from '@zark/shared';
import {
  loadSavedAccent,
  loadSavedNickname,
  type ParsedRoute,
  type UiErrorCode,
} from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';

interface StartScreenProps {
  initialRoute: ParsedRoute;
  isBusy: boolean;
  isAutoReconnecting: boolean;
  errorCode: UiErrorCode | null;
  onClearError: () => void;
  onCreateRoom: (opts: {
    role: DeviceRole;
    playerName?: string;
    accentId?: string;
    locale?: SupportedLocale;
  }) => void;
  onJoinRoom: (opts: {
    code: string;
    role: DeviceRole;
    playerName?: string;
    accentId?: string;
    spectate?: boolean;
  }) => void;
}

type PanelMode = 'neutral' | 'create' | 'join';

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
  const isQrDeepLink = initialRoute.mode === 'join' && Boolean(initialRoute.code);

  const [panel, setPanel] = useState<PanelMode>(isQrDeepLink ? 'join' : 'neutral');
  const [role, setRole] = useState<DeviceRole>(isQrDeepLink ? 'player' : 'table');
  const [roomCode, setRoomCode] = useState(initialRoute.code);
  const [nickname, setNickname] = useState(() => loadSavedNickname());
  const [accentId, setAccentId] = useState(() => loadSavedAccent());
  const [spectate, setSpectate] = useState(false);

  const handleOpenPanel = (next: PanelMode) => {
    onClearError();
    setPanel(next);
    if (next === 'create') {
      setRole('table');
    } else if (next === 'join') {
      setRole('player');
    }
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    onCreateRoom({
      role,
      playerName: role === 'player' ? nickname : undefined,
      accentId: role === 'player' ? accentId : undefined,
      locale,
    });
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    onJoinRoom({
      code: roomCode,
      role,
      playerName: role === 'player' ? nickname : undefined,
      accentId: role === 'player' ? accentId : undefined,
      spectate: role === 'player' ? spectate : undefined,
    });
  };

  if (isAutoReconnecting) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-400/30 border-t-cyan-300" />
        <p className="text-sm font-medium text-slate-300">{t.start.reconnecting}</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 py-4 sm:py-8">
      {/* Error Banner */}
      {errorCode && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {t.errors[errorCode]}
        </div>
      )}

      {panel === 'neutral' ? (
        <>
          <div className="text-center">
            <div className="mx-auto inline-flex items-center gap-1.5 rounded-full border border-cyan-400/25 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              {t.app.tagline}
            </div>
            <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              {t.start.heroTitle}
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-400 sm:text-base">
              {t.start.heroDescription}
            </p>
          </div>

          {/* Neutral Equal Create / Join Cards */}
          <div className="mt-2 grid gap-5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleOpenPanel('create')}
              className="group flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-slate-950/80 p-6 text-left transition hover:border-cyan-400/50 hover:bg-slate-900/90 hover:shadow-[0_0_40px_rgba(34,211,238,0.14)]"
            >
              <div>
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300">
                  <PlusCircle className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-white">{t.start.createRoomTitle}</h3>
                <p className="mt-2 text-sm text-slate-400">{t.start.createRoomDescription}</p>
              </div>
              <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-cyan-300 transition group-hover:translate-x-1">
                {t.start.createRoomAction}
                <ArrowRight className="h-4 w-4" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPanel('join')}
              className="group flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-slate-950/80 p-6 text-left transition hover:border-violet-400/50 hover:bg-slate-900/90 hover:shadow-[0_0_40px_rgba(167,139,250,0.14)]"
            >
              <div>
                <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-violet-400/30 bg-violet-500/10 text-violet-300">
                  <LogIn className="h-6 w-6" />
                </div>
                <h3 className="mt-5 text-xl font-semibold text-white">{t.start.joinRoomTitle}</h3>
                <p className="mt-2 text-sm text-slate-400">{t.start.joinRoomDescription}</p>
              </div>
              <div className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-violet-300 transition group-hover:translate-x-1">
                {t.start.joinRoomAction}
                <ArrowRight className="h-4 w-4" />
              </div>
            </button>
          </div>
        </>
      ) : (
        <div className="mx-auto w-full max-w-lg rounded-3xl border border-slate-800/90 bg-slate-950/85 p-6 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClearError();
                setPanel('neutral');
                window.history.replaceState(null, '', '/');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.start.backToStart}
            </button>
            {isQrDeepLink && panel === 'join' && roomCode && (
              <span className="rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 font-mono text-xs font-semibold tracking-wider text-cyan-200">
                {roomCode}
              </span>
            )}
          </div>

          <div className="mt-5">
            <h2 className="text-xl font-semibold text-white">
              {panel === 'create'
                ? t.start.createRoomTitle
                : isQrDeepLink
                  ? t.start.joinDeepLinkTitle
                  : t.start.joinRoomTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {panel === 'create'
                ? t.start.createRoomDescription
                : isQrDeepLink
                  ? t.start.joinDeepLinkSubtitle
                  : t.start.joinRoomDescription}
            </p>
          </div>

          <form
            onSubmit={panel === 'create' ? handleCreateSubmit : handleJoinSubmit}
            className="mt-5 space-y-5"
          >
            {/* Room Code field when joining */}
            {panel === 'join' && (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  {t.start.roomCodeLabel}
                </label>
                <input
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder={t.start.roomCodePlaceholder}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  required
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 font-mono text-base font-semibold tracking-[0.12em] text-cyan-200 placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>
            )}

            {/* Device Role Picker (inline inside Create/Join, or subtle link on QR deep link) */}
            {!(isQrDeepLink && panel === 'join') ? (
              <div>
                <label className="block text-xs font-medium text-slate-300">
                  {t.start.roleLabel}
                </label>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setRole('table')}
                    className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                      role === 'table'
                        ? 'border-cyan-400/60 bg-cyan-500/12 shadow-[0_0_24px_rgba(34,211,238,0.14)]'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <Tv
                      className={`h-5 w-5 ${role === 'table' ? 'text-cyan-300' : 'text-slate-400'}`}
                    />
                    <span className="text-xs font-semibold text-white">{t.start.roleTable}</span>
                    <span className="text-[11px] leading-snug text-slate-400">
                      {t.start.roleTableHint}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('player')}
                    className={`flex flex-col items-start gap-1.5 rounded-2xl border p-3.5 text-left transition ${
                      role === 'player'
                        ? 'border-violet-400/60 bg-violet-500/12 shadow-[0_0_24px_rgba(167,139,250,0.14)]'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                    }`}
                  >
                    <Smartphone
                      className={`h-5 w-5 ${role === 'player' ? 'text-violet-300' : 'text-slate-400'}`}
                    />
                    <span className="text-xs font-semibold text-white">{t.start.rolePlayer}</span>
                    <span className="text-[11px] leading-snug text-slate-400">
                      {t.start.rolePlayerHint}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Player Profile fields (nickname + tappable neon accent) */}
            {role === 'player' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    {t.start.nicknameLabel}
                  </label>
                  <input
                    type="text"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder={t.start.nicknamePlaceholder}
                    maxLength={24}
                    required
                    autoFocus={isQrDeepLink}
                    className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300">
                    {t.start.accentColorLabel}
                  </label>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {SEAT_ACCENTS.map((accent) => {
                      const selected = accent.id === accentId;
                      return (
                        <button
                          key={accent.id}
                          type="button"
                          onClick={() => setAccentId(accent.id)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-2 text-xs transition ${
                            selected
                              ? 'border-white/50 bg-slate-900 text-white'
                              : 'border-slate-800 bg-slate-900/50 text-slate-400 hover:border-slate-700'
                          }`}
                          style={
                            selected
                              ? {
                                  borderColor: accent.hex,
                                  boxShadow: `0 0 16px ${accent.glow}`,
                                }
                              : undefined
                          }
                        >
                          <span
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: accent.hex }}
                          />
                          <span className="truncate text-[11px]">
                            {t.accents[accent.id] ?? accent.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {panel === 'join' && (
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/50 px-3.5 py-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={spectate}
                      onChange={(e) => setSpectate(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-cyan-400"
                    />
                    <span>{t.start.joinAsSpectator}</span>
                  </label>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-5 py-3 text-sm font-semibold text-slate-950 shadow-[0_0_28px_rgba(34,211,238,0.25)] transition hover:brightness-110 disabled:opacity-50"
            >
              {isBusy
                ? panel === 'create'
                  ? t.start.creating
                  : t.start.joining
                : panel === 'create'
                  ? t.start.createRoomAction
                  : t.start.joinRoomAction}
              <ArrowRight className="h-4 w-4" />
            </button>

            {/* Subtle toggle on QR deep links for connecting a secondary tablet/TV as Table Screen */}
            {isQrDeepLink && panel === 'join' && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setRole((prev) => (prev === 'player' ? 'table' : 'player'))}
                  className="text-xs font-medium text-slate-400 underline decoration-slate-600 underline-offset-4 transition hover:text-cyan-300"
                >
                  {role === 'player' ? t.start.useAsTableInstead : t.start.useAsPlayerInstead}
                </button>
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}
