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
import {
  PLAYER_AVATARS,
  SEAT_ACCENTS,
  type DeviceRole,
  type PlayerAvatarId,
  type SupportedLocale,
} from '@zark/shared';
import { useSound } from '../hooks/useSound';
import {
  loadSavedAccent,
  loadSavedAvatar,
  loadSavedNickname,
  type ParsedRoute,
  type UiErrorCode,
} from '../hooks/useZarkRoom';
import { useI18n } from '../i18n';
import { FamilyHeroArt } from './art/GameCoverArt';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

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
    avatarId?: PlayerAvatarId;
    locale?: SupportedLocale;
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
  const isQrDeepLink = initialRoute.mode === 'join' && Boolean(initialRoute.code);

  const [panel, setPanel] = useState<PanelMode>(isQrDeepLink ? 'join' : 'neutral');
  const [role, setRole] = useState<DeviceRole>(isQrDeepLink ? 'player' : 'table');
  const [roomCode, setRoomCode] = useState(initialRoute.code);
  const [nickname, setNickname] = useState(() => loadSavedNickname());
  const [accentId, setAccentId] = useState(() => loadSavedAccent());
  const [avatarId, setAvatarId] = useState<PlayerAvatarId>(() => loadSavedAvatar());
  const [spectate, setSpectate] = useState(false);

  const handleOpenPanel = (next: PanelMode) => {
    play('tap');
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
    play('tap');
    onCreateRoom({
      role,
      playerName: role === 'player' ? nickname : undefined,
      accentId: role === 'player' ? accentId : undefined,
      avatarId: role === 'player' ? avatarId : undefined,
      locale,
    });
  };

  const handleJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    play('tap');
    onJoinRoom({
      code: roomCode,
      role,
      playerName: role === 'player' ? nickname : undefined,
      accentId: role === 'player' ? accentId : undefined,
      avatarId: role === 'player' ? avatarId : undefined,
      spectate: role === 'player' ? spectate : undefined,
    });
  };

  if (isAutoReconnecting) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 text-center">
        <div className="h-14 w-14 animate-spin rounded-full border-4 border-[var(--zark-border)] border-t-[var(--zark-accent)]" />
        <p className="font-display text-lg font-bold text-[var(--zark-text)]">
          {t.start.reconnecting}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 py-1 sm:py-3">
      {/* High-Contrast Error Banner */}
      {errorCode && (
        <div className="rounded-2xl border-2 border-rose-400 bg-rose-500/20 px-5 py-4 text-base font-bold text-[var(--zark-text)] shadow-md">
          {t.errors[errorCode]}
        </div>
      )}

      {panel === 'neutral' ? (
        <>
          <div className="text-center">
            <FamilyHeroArt />
            <div className="mx-auto mt-1 inline-flex items-center gap-2 rounded-full border-2 border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-4 py-1 text-sm font-bold text-[var(--zark-text)]">
              <Sparkles className="h-4 w-4 text-[var(--zark-accent)]" />
              {t.app.tagline}
            </div>
            <h2 className="font-display mt-2 text-3xl font-bold tracking-tight text-[var(--zark-text)] sm:text-4xl">
              {t.start.heroTitle}
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-base font-medium leading-relaxed text-[var(--zark-text-muted)]">
              {t.start.heroDescription}
            </p>
          </div>

          {/* Giant Tactile Create / Join Family Cards */}
          <div className="mt-1 grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => handleOpenPanel('create')}
              className="btn-tactile zark-panel group flex min-h-[188px] flex-col justify-between rounded-3xl border-2 border-b-[6px] p-5 text-left hover:border-[var(--zark-accent)] sm:p-6"
            >
              <div>
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 to-orange-500 text-[#1f1408] shadow-lg">
                  <PlusCircle className="h-8 w-8" />
                </div>
                <h3 className="font-display mt-3.5 text-2xl font-bold text-[var(--zark-text)]">
                  {t.start.createRoomTitle}
                </h3>
                <p className="mt-1.5 text-base font-medium leading-snug text-[var(--zark-text-muted)]">
                  {t.start.createRoomDescription}
                </p>
              </div>
              <div className="btn-tactile-gold mt-5 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold">
                {t.start.createRoomAction}
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => handleOpenPanel('join')}
              className="btn-tactile zark-panel group flex min-h-[188px] flex-col justify-between rounded-3xl border-2 border-b-[6px] p-5 text-left hover:border-[var(--zark-secondary)] sm:p-6"
            >
              <div>
                <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-400 to-teal-600 text-[#05261a] shadow-lg">
                  <LogIn className="h-8 w-8" />
                </div>
                <h3 className="font-display mt-3.5 text-2xl font-bold text-[var(--zark-text)]">
                  {t.start.joinRoomTitle}
                </h3>
                <p className="mt-1.5 text-base font-medium leading-snug text-[var(--zark-text-muted)]">
                  {t.start.joinRoomDescription}
                </p>
              </div>
              <div className="btn-tactile-emerald mt-5 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold">
                {t.start.joinRoomAction}
                <ArrowRight className="h-5 w-5 transition group-hover:translate-x-1" />
              </div>
            </button>
          </div>
        </>
      ) : (
        <div className="zark-panel mx-auto w-full max-w-xl rounded-3xl border-2 p-6 sm:p-8">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                play('tap');
                onClearError();
                setPanel('neutral');
                window.history.replaceState(null, '', '/');
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold"
            >
              <ArrowLeft className="h-5 w-5" />
              {t.start.backToStart}
            </button>
            {isQrDeepLink && panel === 'join' && roomCode && (
              <span className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-2 font-mono text-base font-extrabold tracking-wider text-[var(--zark-text)]">
                {roomCode}
              </span>
            )}
          </div>

          <div className="mt-6">
            <h2 className="font-display text-2xl font-bold text-[var(--zark-text)] sm:text-3xl">
              {panel === 'create'
                ? t.start.createRoomTitle
                : isQrDeepLink
                  ? t.start.joinDeepLinkTitle
                  : t.start.joinRoomTitle}
            </h2>
            <p className="mt-1.5 text-base text-[var(--zark-text-muted)]">
              {panel === 'create'
                ? t.start.createRoomDescription
                : isQrDeepLink
                  ? t.start.joinDeepLinkSubtitle
                  : t.start.joinRoomDescription}
            </p>
          </div>

          <form
            onSubmit={panel === 'create' ? handleCreateSubmit : handleJoinSubmit}
            className="mt-6 space-y-6"
          >
            {/* Room Code Input */}
            {panel === 'join' && (
              <div>
                <label className="block text-base font-bold text-[var(--zark-text)]">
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
                  className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 font-mono text-xl font-extrabold tracking-[0.12em] text-[var(--zark-text)] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-[var(--zark-text-muted)]/70 focus:border-[var(--zark-accent)] focus:outline-none"
                />
              </div>
            )}

            {/* Device Role Picker */}
            {!(isQrDeepLink && panel === 'join') ? (
              <div>
                <label className="block text-base font-bold text-[var(--zark-text)]">
                  {t.start.roleLabel}
                </label>
                <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      setRole('table');
                    }}
                    className={`btn-tactile flex min-h-[96px] flex-col items-start gap-2 rounded-2xl border-2 border-b-4 p-4 text-left transition ${
                      role === 'table'
                        ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)]'
                        : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]'
                    }`}
                  >
                    <Tv className="h-7 w-7 text-[var(--zark-accent)]" />
                    <span className="font-display text-base font-bold text-[var(--zark-text)]">
                      {t.start.roleTable}
                    </span>
                    <span className="text-sm leading-snug text-[var(--zark-text-muted)]">
                      {t.start.roleTableHint}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      setRole('player');
                    }}
                    className={`btn-tactile flex min-h-[96px] flex-col items-start gap-2 rounded-2xl border-2 border-b-4 p-4 text-left transition ${
                      role === 'player'
                        ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)]'
                        : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]'
                    }`}
                  >
                    <Smartphone className="h-7 w-7 text-[var(--zark-secondary)]" />
                    <span className="font-display text-base font-bold text-[var(--zark-text)]">
                      {t.start.rolePlayer}
                    </span>
                    <span className="text-sm leading-snug text-[var(--zark-text-muted)]">
                      {t.start.rolePlayerHint}
                    </span>
                  </button>
                </div>
              </div>
            ) : null}

            {/* Player Profile: Name, Family Avatar & Color */}
            {role === 'player' && (
              <>
                <div>
                  <label className="block text-base font-bold text-[var(--zark-text)]">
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
                    className="mt-2 min-h-[56px] w-full rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-3 text-lg font-bold text-[var(--zark-text)] placeholder:font-normal placeholder:text-[var(--zark-text-muted)]/70 focus:border-[var(--zark-accent)] focus:outline-none"
                  />
                </div>

                {/* Family Avatar Picker */}
                <div>
                  <label className="block text-base font-bold text-[var(--zark-text)]">
                    {t.avatars.pickerLabel}
                  </label>
                  <div className="mt-2.5 grid grid-cols-4 gap-2.5">
                    {PLAYER_AVATARS.map((av) => {
                      const selected = av.id === avatarId;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          onClick={() => {
                            play('tap');
                            setAvatarId(av.id);
                          }}
                          className={`btn-tactile flex min-h-[76px] flex-col items-center justify-center gap-1 rounded-2xl border-2 border-b-4 p-2 transition ${
                            selected
                              ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] ring-2 ring-[var(--zark-accent)]/40'
                              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] hover:border-[var(--zark-accent)]/60'
                          }`}
                        >
                          <PlayerAvatarIcon avatarId={av.id} className="h-10 w-10" />
                          <span className="text-xs font-extrabold text-[var(--zark-text)]">
                            {t.avatars[av.id]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accessible Color Picker */}
                <div>
                  <label className="block text-base font-bold text-[var(--zark-text)]">
                    {t.start.accentColorLabel}
                  </label>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {SEAT_ACCENTS.map((accent) => {
                      const selected = accent.id === accentId;
                      return (
                        <button
                          key={accent.id}
                          type="button"
                          onClick={() => {
                            play('tap');
                            setAccentId(accent.id);
                          }}
                          className={`btn-tactile flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-3 py-2 text-sm font-bold transition ${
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
                            className="h-5 w-5 shrink-0 rounded-full border-2 border-white/80 shadow"
                            style={{ backgroundColor: accent.hex }}
                          />
                          <span className="truncate">{t.accents[accent.id] ?? accent.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {panel === 'join' && (
                  <label className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-3 text-base font-semibold text-[var(--zark-text)]">
                    <input
                      type="checkbox"
                      checked={spectate}
                      onChange={(e) => setSpectate(e.target.checked)}
                      className="h-6 w-6 rounded-lg accent-amber-500"
                    />
                    <span>{t.start.joinAsSpectator}</span>
                  </label>
                )}
              </>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 py-3.5 text-lg font-extrabold disabled:opacity-50"
            >
              {isBusy
                ? panel === 'create'
                  ? t.start.creating
                  : t.start.joining
                : panel === 'create'
                  ? t.start.createRoomAction
                  : t.start.joinRoomAction}
              <ArrowRight className="h-5 w-5" />
            </button>

            {isQrDeepLink && panel === 'join' && (
              <div className="pt-1 text-center">
                <button
                  type="button"
                  onClick={() => setRole((prev) => (prev === 'player' ? 'table' : 'player'))}
                  className="min-h-[44px] px-3 text-sm font-bold text-[var(--zark-text-muted)] underline decoration-2 underline-offset-4 transition hover:text-[var(--zark-accent)]"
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
