import { useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Eye,
  Gamepad2,
  LayoutGrid,
  LogOut,
  Play,
  QrCode,
  Smartphone,
  Tv,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  GAME_PACKS,
  MAX_SEATED_PLAYERS,
  PLAYER_AVATARS,
  SEAT_ACCENTS,
  getSeatAccent,
  type DeviceRole,
  type GameCategory,
  type GamePackId,
  type PlayerAvatarId,
  type RoomState,
  type TableEdge,
} from '@zark/shared';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { GameCoverArt } from './art/GameCoverArt';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface LobbyViewProps {
  room: RoomState;
  role: DeviceRole;
  currentPlayerId: string | null;
  joinUrl: string;
  onClaimSeat: (edge: TableEdge) => void;
  onLeaveSeat: () => void;
  onUpdateAccent: (accentId: string) => void;
  onUpdateAvatar: (avatarId: PlayerAvatarId) => void;
  onRemovePlayer: (playerId: string) => void;
  onLaunchGame: (gameId: GamePackId) => void;
  onLeaveRoom: () => void;
}

const CATEGORIES: readonly GameCategory[] = [
  'board',
  'action',
  'casino',
  'classic',
  'trick-taking',
  'sandbox',
] as const;

export function LobbyView({
  room,
  role,
  currentPlayerId,
  joinUrl,
  onClaimSeat,
  onLeaveSeat,
  onUpdateAccent,
  onUpdateAvatar,
  onRemovePlayer,
  onLaunchGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [copied, setCopied] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<'all' | GameCategory>('all');
  const [showSeatMap, setShowSeatMap] = useState(false);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;
  const seatedCount = room.players.filter((p) => p.seat !== null).length;

  const filteredPacks =
    selectedCategory === 'all'
      ? GAME_PACKS
      : GAME_PACKS.filter((p) => p.category === selectedCategory);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      play('tap');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Top Spacious Room Bar */}
      <div className="zark-panel flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--zark-text)]">
            {role === 'table' ? (
              <Tv className="h-4 w-4 text-[var(--zark-accent)]" />
            ) : (
              <Smartphone className="h-4 w-4 text-[var(--zark-accent)]" />
            )}
            {role === 'table' ? t.lobby.tableScreenRoleBadge : t.lobby.playerRoleBadge}
          </span>

          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--zark-text)]">
            <Tv className="h-4 w-4 text-[var(--zark-accent)]" />
            {t.lobby.tableScreensCount}:{' '}
            <strong className="tabular-nums">{room.tableScreenCount}</strong>
          </span>

          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--zark-text)]">
            <Users className="h-4 w-4 text-[var(--zark-secondary)]" />
            {t.lobby.playersCount}:{' '}
            <strong className="tabular-nums">
              {seatedCount}/{MAX_SEATED_PLAYERS}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              play('tap');
              setShowSeatMap((v) => !v);
            }}
            className={`btn-tactile inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
              showSeatMap ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            {showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}
          </button>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onLeaveRoom();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold hover:border-rose-400"
          >
            <LogOut className="h-4 w-4 text-rose-400" />
            {t.lobby.leaveRoom}
          </button>
        </div>
      </div>

      {/* Phones-Only Hybrid Notice */}
      {room.tableScreenCount === 0 && (
        <div className="rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-5 py-3.5 text-sm font-bold text-[var(--zark-text)]">
          {t.lobby.noTableScreenBanner}
        </div>
      )}

      {/* Main Split: QR Join Card + Illustrated Game Box Shelf */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Spoken Room Code, QR Join Card & Connected Family Players */}
        <section className="zark-panel flex flex-col gap-5 rounded-3xl border-2 p-5 backdrop-blur-md lg:sticky lg:top-4 lg:col-span-4 lg:self-start">
          <div className="text-center">
            <div className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
              <QrCode className="h-4 w-4 text-[var(--zark-accent)]" />
              {t.lobby.roomCodeLabel}
            </div>
            <div className="font-display mt-2 text-3xl font-bold tracking-[0.12em] text-[var(--zark-accent)] sm:text-4xl">
              {room.code}
            </div>
            <p className="mt-1.5 text-sm font-medium text-[var(--zark-text-muted)]">
              {t.lobby.scanToJoin}
            </p>

            <div className="mx-auto mt-4 inline-flex rounded-3xl border-4 border-[var(--zark-accent)]/60 bg-white p-4 shadow-xl">
              <QRCodeSVG value={joinUrl} size={172} level="M" bgColor="#ffffff" fgColor="#1c140f" />
            </div>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="btn-tactile btn-tactile-surface mt-4 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-base font-bold"
            >
              {copied ? (
                <Check className="h-5 w-5 text-emerald-400" />
              ) : (
                <Copy className="h-5 w-5 text-[var(--zark-accent)]" />
              )}
              {copied ? t.lobby.linkCopied : t.lobby.copyLink}
            </button>
          </div>

          {/* Connected Players + Quick Avatar & Color Customizer */}
          <div className="border-t-2 border-[var(--zark-border)] pt-4">
            <div className="flex items-center justify-between text-sm font-bold text-[var(--zark-text-muted)]">
              <span>
                {t.lobby.playersCount} ({seatedCount})
              </span>
              {role === 'player' && currentPlayer?.seat && (
                <button
                  type="button"
                  onClick={onLeaveSeat}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 text-sm font-bold text-[var(--zark-accent)] hover:underline"
                >
                  <Eye className="h-4 w-4" />
                  {t.lobby.moveToSpectator}
                </button>
              )}
            </div>

            {room.players.length === 0 ? (
              <p className="mt-2 text-sm text-[var(--zark-text-muted)]">
                {t.lobby.waitingForPlayers}
              </p>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                {room.players.map((p) => {
                  const accent = getSeatAccent(p.accentId);
                  return (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-alt)] px-3 py-1.5 text-sm font-bold text-[var(--zark-text)]"
                      style={{ borderColor: accent.hex }}
                    >
                      <PlayerAvatarIcon avatarId={p.avatarId} className="h-6 w-6 shrink-0" />
                      <span>{p.name}</span>
                      {p.seat && (
                        <span className="rounded-md bg-black/15 px-1.5 py-0.5 text-xs font-extrabold uppercase">
                          {t.edges[p.seat.edge].slice(0, 1)}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Quick Avatar & Color Switcher for Joined Player */}
            {role === 'player' && currentPlayer && (
              <div className="mt-4 space-y-3 border-t border-[var(--zark-border)] pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {PLAYER_AVATARS.map((av) => {
                    const selected = (currentPlayer.avatarId ?? 'fox') === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => {
                          play('tap');
                          onUpdateAvatar(av.id);
                        }}
                        title={t.avatars[av.id]}
                        className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 transition ${
                          selected
                            ? 'scale-105 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)]'
                            : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] opacity-75 hover:opacity-100'
                        }`}
                      >
                        <PlayerAvatarIcon avatarId={av.id} className="h-8 w-8" />
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap gap-2">
                  {SEAT_ACCENTS.map((accent) => {
                    const selected = currentPlayer.accentId === accent.id;
                    return (
                      <button
                        key={accent.id}
                        type="button"
                        onClick={() => {
                          play('tap');
                          onUpdateAccent(accent.id);
                        }}
                        title={t.accents[accent.id] ?? accent.label}
                        className={`h-9 w-9 rounded-full border-[3px] transition ${
                          selected
                            ? 'scale-110 border-white shadow-lg'
                            : 'border-transparent opacity-70 hover:opacity-100'
                        }`}
                        style={{
                          backgroundColor: accent.hex,
                          boxShadow: selected ? `0 0 14px ${accent.hex}` : undefined,
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right: Illustrated Game Box Shelf OR Interactive Seat Map */}
        <section className="flex flex-col gap-4 lg:col-span-8">
          {showSeatMap ? (
            <AdaptiveTableCanvas
              room={room}
              currentPlayerId={currentPlayerId}
              canSelfSeat={role === 'player'}
              onClaimSeat={onClaimSeat}
              onRemovePlayer={onRemovePlayer}
            >
              <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
                <p className="font-display text-lg font-bold text-amber-200">
                  {t.library.seatingToggleShow}
                </p>
                <p className="text-base font-medium text-white/90">
                  {currentPlayer && !currentPlayer.seat
                    ? t.lobby.spectatingNotice
                    : t.lobby.seatingHint}
                </p>
                <button
                  type="button"
                  onClick={() => setShowSeatMap(false)}
                  className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] items-center gap-2 rounded-2xl px-5 py-2.5 text-base font-extrabold"
                >
                  <Gamepad2 className="h-5 w-5" />
                  {t.library.seatingToggleHide}
                </button>
              </div>
            </AdaptiveTableCanvas>
          ) : (
            <div className="zark-panel flex flex-col gap-5 rounded-3xl border-2 p-5 backdrop-blur-md">
              <div className="flex flex-col gap-3">
                <div>
                  <h2 className="font-display flex items-center gap-2.5 text-2xl font-bold text-[var(--zark-text)]">
                    <Gamepad2 className="h-7 w-7 text-[var(--zark-accent)]" />
                    {t.library.title}
                  </h2>
                  <p className="mt-1 text-base text-[var(--zark-text-muted)]">
                    {t.library.subtitle}
                  </p>
                </div>

                {/* Large Elder-Friendly Category Filter Pills */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      setSelectedCategory('all');
                    }}
                    className={`btn-tactile min-h-[44px] rounded-2xl px-4 py-2 text-sm font-extrabold ${
                      selectedCategory === 'all' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                    }`}
                  >
                    {t.library.filterAll}
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        play('tap');
                        setSelectedCategory(cat);
                      }}
                      className={`btn-tactile min-h-[44px] rounded-2xl px-4 py-2 text-sm font-extrabold ${
                        selectedCategory === cat ? 'btn-tactile-gold' : 'btn-tactile-surface'
                      }`}
                    >
                      {t.library.categories[cat]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Illustrated Game Box Cards Grid */}
              <div className="grid gap-4 sm:grid-cols-2">
                {filteredPacks.map((pack) => {
                  const copy = t.games[pack.id];
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => {
                        play('card');
                        onLaunchGame(pack.id);
                      }}
                      className="btn-tactile group flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-b-[5px] border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-left shadow-lg hover:border-[var(--zark-accent)]"
                    >
                      {/* Handcrafted Box Cover Illustration */}
                      <div className="relative h-32 w-full overflow-hidden border-b-2 border-[var(--zark-border)]">
                        <GameCoverArt
                          gameId={pack.id}
                          className="h-full w-full transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute left-3 top-3 rounded-xl border border-white/40 bg-black/60 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white backdrop-blur-sm">
                          {t.library.categories[pack.category]}
                        </span>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-display text-xl font-bold text-[var(--zark-text)]">
                              {copy.title}
                            </h3>
                          </div>
                          <p className="mt-1.5 text-sm font-medium leading-relaxed text-[var(--zark-text-muted)]">
                            {copy.description}
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--zark-border)] pt-3">
                          <span className="inline-flex items-center gap-3 text-sm font-bold text-[var(--zark-text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-4 w-4 text-[var(--zark-accent)]" />
                              {pack.minPlayers}–{pack.maxPlayers}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-4 w-4 text-[var(--zark-secondary)]" />
                              {pack.durationMinutes}
                            </span>
                          </span>

                          <span className="btn-tactile-gold inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold">
                            <Play className="h-4 w-4 fill-current" />
                            {t.library.launchGame}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
