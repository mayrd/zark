import { QrCode, RotateCcw, Smartphone, Sparkles, Tv, Users } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  MAX_SEATED_PLAYERS,
  getSeatAccent,
  type GamePackId,
  type RoomState,
} from '@zark/shared';
import { useOptionalAppActions } from '../hooks/useAppActions';
import { useI18n } from '../i18n';
import { getGameMeta } from '../i18n/gameMeta';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface TvPassiveLobbyProps {
  room: RoomState;
  joinUrl: string;
  canResumeActiveGame: boolean;
  activeGameId: GamePackId | null;
}

/**
 * Full-viewport 10-foot living-room lobby designed for non-interactive TVs.
 * Contains zero dead buttons: phones scan the giant QR code to join & launch
 * games, or enter the 4-digit TV Pair Code to link an existing Phones-Only room.
 */
export function TvPassiveLobby({
  room,
  joinUrl,
  canResumeActiveGame,
  activeGameId,
}: TvPassiveLobbyProps) {
  const { t, locale } = useI18n();
  const appActions = useOptionalAppActions();
  const seatedCount = room.players.filter((p) => p.seat !== null).length;

  return (
    <div
      data-tv-passive-lobby="true"
      className="flex h-full min-h-0 w-full flex-1 flex-col gap-3 overflow-hidden"
    >
      {/* Top Living-Room Brand Strip (non-interactive status only) */}
      <div className="zark-panel flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-3xl border-2 px-4 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 shadow-lg">
            <Tv className="h-6 w-6 text-[#1f1408]" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--zark-text)]">
              ZARK
            </h1>
            <p className="text-sm font-semibold text-[var(--zark-text-muted)]">
              {t.ux.tvControlledFromPhones}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {canResumeActiveGame && (
            <span className="inline-flex items-center gap-2 rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-4 py-2 text-sm font-extrabold text-[var(--zark-text)]">
              <RotateCcw className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
              <span>
                {t.ux.tvLobbyPausedGameHint}
                {activeGameId
                  ? ` (${getGameMeta(t, locale, activeGameId, appActions?.customPacks).title})`
                  : ''}
              </span>
            </span>
          )}

          <span className="inline-flex items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-2 text-base font-extrabold tabular-nums text-[var(--zark-text)]">
            <Users className="h-5 w-5 text-[var(--zark-secondary)]" aria-hidden="true" />
            <span>
              {t.lobby.playersCount}: {seatedCount}/{MAX_SEATED_PLAYERS}
            </span>
          </span>
        </div>
      </div>

      {/* Main 10-Foot Living-Room Split: Giant QR + Pair Code (Left) | Live Table & Roster (Right) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(360px,38%)_minmax(0,1fr)]">
        {/* Left: Giant Scannable QR & Room Code + Standby 4-Digit Pair Code */}
        <section className="zark-panel flex min-h-0 flex-col items-center justify-center gap-3.5 rounded-3xl border-2 p-4 sm:p-5 text-center backdrop-blur-md">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--zark-accent)]/60 bg-[var(--zark-accent-soft)] px-4 py-1.5 text-sm font-extrabold uppercase tracking-wider text-[var(--zark-text)]">
            <QrCode className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{t.lobby.roomCodeLabel}</span>
          </div>

          <div
            data-tv-room-code="true"
            className="font-display select-all break-words text-[clamp(2.25rem,4.4vw,4rem)] font-bold leading-none tracking-[0.08em] text-[var(--zark-accent)]"
          >
            {room.code}
          </div>

          <div className="inline-flex rounded-[2rem] border-4 border-[var(--zark-accent)] bg-white p-3.5 shadow-2xl">
            <QRCodeSVG
              value={joinUrl}
              size={380}
              level="M"
              bgColor="#ffffff"
              fgColor="#1c140f"
              className="h-[clamp(200px,min(26vw,40vh),380px)] w-[clamp(200px,min(26vw,40vh),380px)] max-w-full"
              role="img"
              aria-label={room.code}
            />
          </div>

          <div className="w-full max-w-md rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-4 py-2 font-mono text-sm font-bold text-[var(--zark-text)] break-all">
            {joinUrl}
          </div>

          {room.tvPairCode && room.players.length === 0 && (
            <div className="mt-1 flex w-full max-w-md flex-wrap items-center justify-center gap-3 rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-[var(--zark-secondary-soft)] px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--zark-text)]">
                <Smartphone className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
                <span>{t.ux.tvPairCodePrompt}</span>
              </div>
              <span
                data-tv-pair-code={room.tvPairCode}
                className="font-mono rounded-xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-panel-solid)] px-4 py-1 text-2xl font-black tracking-[0.22em] text-[var(--zark-text)] shadow-sm"
              >
                {room.tvPairCode}
              </span>
            </div>
          )}
        </section>

        {/* Right: Live Table Seats + Prompt */}
        <section className="flex min-h-0 flex-col gap-3">
          <div className="flex min-h-0 flex-1 flex-col">
            <AdaptiveTableCanvas
              room={room}
              currentPlayerId={null}
              canSelfSeat={false}
              fullHeight={true}
              onClaimSeat={() => {}}
              onRemovePlayer={() => {}}
            >
              <div className="mx-auto flex h-full max-w-lg flex-col items-center justify-center gap-4 p-6 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-3xl border-2 border-amber-300/70 bg-black/35 text-amber-200 shadow-lg">
                  <Sparkles className="h-8 w-8" aria-hidden="true" />
                </div>
                <div className="rounded-3xl border border-white/15 bg-black/40 px-6 py-4 backdrop-blur-sm">
                  <p className="font-display text-2xl font-bold leading-snug text-white">
                    {room.players.length === 0
                      ? t.ux.tvLobbyScanPrompt
                      : t.ux.tvLobbyPickGamePrompt}
                  </p>
                  {room.players.length > 0 && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                      {room.players.map((p) => {
                        const accent = getSeatAccent(p.accentId);
                        return (
                          <span
                            key={p.id}
                            className="inline-flex items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-solid)]/95 px-3.5 py-1.5 text-base font-extrabold text-[var(--zark-text)] shadow-md"
                            style={{ borderColor: accent.hex }}
                          >
                            <PlayerAvatarIcon avatarId={p.avatarId} className="h-7 w-7 shrink-0" />
                            <span>{p.name}</span>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </AdaptiveTableCanvas>
          </div>
        </section>
      </div>
    </div>
  );
}
