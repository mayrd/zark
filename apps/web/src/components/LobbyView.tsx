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
  SEAT_ACCENTS,
  getSeatAccent,
  type DeviceRole,
  type GameCategory,
  type GamePackId,
  type RoomState,
  type TableEdge,
} from '@zark/shared';
import { useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';

interface LobbyViewProps {
  room: RoomState;
  role: DeviceRole;
  currentPlayerId: string | null;
  joinUrl: string;
  onClaimSeat: (edge: TableEdge) => void;
  onLeaveSeat: () => void;
  onUpdateAccent: (accentId: string) => void;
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
  onRemovePlayer,
  onLaunchGame,
  onLeaveRoom,
}: LobbyViewProps) {
  const { t } = useI18n();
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
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      {/* Top Action & Role Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/80 bg-slate-950/75 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              role === 'table'
                ? 'border-cyan-400/35 bg-cyan-500/10 text-cyan-200'
                : 'border-violet-400/35 bg-violet-500/10 text-violet-200'
            }`}
          >
            {role === 'table' ? (
              <Tv className="h-3.5 w-3.5" />
            ) : (
              <Smartphone className="h-3.5 w-3.5" />
            )}
            {role === 'table' ? t.lobby.tableScreenRoleBadge : t.lobby.playerRoleBadge}
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-300">
            <Tv className="h-3.5 w-3.5 text-cyan-400" />
            {t.lobby.tableScreensCount}: <strong className="text-white">{room.tableScreenCount}</strong>
          </span>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs text-slate-300">
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            {t.lobby.playersCount}:{' '}
            <strong className="text-white">
              {seatedCount}/{MAX_SEATED_PLAYERS}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSeatMap((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
              showSeatMap
                ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-400/40'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            {showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.lobby.leaveRoom}
          </button>
        </div>
      </div>

      {/* Phones-Only Hybrid Notice */}
      {room.tableScreenCount === 0 && (
        <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-xs text-violet-200">
          {t.lobby.noTableScreenBanner}
        </div>
      )}

      {/* Main Split: QR Join Card + Game Library (or Adaptive Seat Map) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Spoken Room Code, QR Join Card & Connected Players */}
        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-800/80 bg-slate-950/75 p-5 backdrop-blur-md lg:col-span-4">
          <div className="text-center">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-widest text-slate-400">
              <QrCode className="h-3.5 w-3.5 text-cyan-400" />
              {t.lobby.roomCodeLabel}
            </div>
            <div className="mt-2 font-mono text-3xl font-bold tracking-[0.14em] text-cyan-300">
              {room.code}
            </div>
            <p className="mt-1 text-xs text-slate-400">{t.lobby.scanToJoin}</p>

            <div className="mx-auto mt-4 inline-flex rounded-2xl border border-cyan-400/25 bg-white p-3 shadow-[0_0_28px_rgba(34,211,238,0.16)]">
              <QRCodeSVG value={joinUrl} size={156} level="M" bgColor="#ffffff" fgColor="#080b12" />
            </div>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? t.lobby.linkCopied : t.lobby.copyLink}
            </button>
          </div>

          {/* Connected Seated Players Compact List */}
          <div className="border-t border-slate-800/80 pt-3.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                {t.lobby.playersCount} ({seatedCount})
              </span>
              {role === 'player' && currentPlayer?.seat && (
                <button
                  type="button"
                  onClick={onLeaveSeat}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-violet-200"
                >
                  <Eye className="h-3 w-3" />
                  {t.lobby.moveToSpectator}
                </button>
              )}
            </div>

            {room.players.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500">{t.lobby.waitingForPlayers}</p>
            ) : (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {room.players.map((p) => {
                  const accent = getSeatAccent(p.accentId);
                  return (
                    <span
                      key={p.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200"
                      style={{ borderColor: `${accent.hex}55` }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: accent.hex }}
                      />
                      {p.name}
                      {p.seat && (
                        <span className="text-[9px] uppercase text-slate-500">
                          {t.edges[p.seat.edge].slice(0, 1)}
                        </span>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Player neon color swatch picker */}
            {role === 'player' && currentPlayer && (
              <div className="mt-3.5 flex flex-wrap gap-1.5">
                {SEAT_ACCENTS.map((accent) => {
                  const selected = currentPlayer.accentId === accent.id;
                  return (
                    <button
                      key={accent.id}
                      type="button"
                      onClick={() => onUpdateAccent(accent.id)}
                      title={t.accents[accent.id] ?? accent.label}
                      className={`h-6 w-6 rounded-full border-2 transition ${
                        selected
                          ? 'scale-110 border-white'
                          : 'border-transparent opacity-65 hover:opacity-100'
                      }`}
                      style={{
                        backgroundColor: accent.hex,
                        boxShadow: selected ? `0 0 12px ${accent.hex}` : undefined,
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right: Main Screen Game Library Grid OR Interactive 4-Edge Seat Map */}
        <section className="flex flex-col gap-4 lg:col-span-8">
          {showSeatMap ? (
            <AdaptiveTableCanvas
              room={room}
              currentPlayerId={currentPlayerId}
              canSelfSeat={role === 'player'}
              onClaimSeat={onClaimSeat}
              onRemovePlayer={onRemovePlayer}
            >
              <div className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-3 p-6 text-center">
                <p className="text-xs font-medium uppercase tracking-widest text-cyan-300/80">
                  {t.library.seatingToggleShow}
                </p>
                <p className="text-sm text-slate-300">
                  {currentPlayer && !currentPlayer.seat
                    ? t.lobby.spectatingNotice
                    : t.lobby.seatingHint}
                </p>
                <button
                  type="button"
                  onClick={() => setShowSeatMap(false)}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/25"
                >
                  <Gamepad2 className="h-4 w-4" />
                  {t.library.seatingToggleHide}
                </button>
              </div>
            </AdaptiveTableCanvas>
          ) : (
            <div className="flex flex-col gap-4 rounded-3xl border border-slate-800/80 bg-slate-950/75 p-5 backdrop-blur-md">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-semibold text-white">
                    <Gamepad2 className="h-5 w-5 text-cyan-400" />
                    {t.library.title}
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-400">{t.library.subtitle}</p>
                </div>

                {/* Category Filter Pills */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                      selectedCategory === 'all'
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {t.library.filterAll}
                  </button>
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                        selectedCategory === cat
                          ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {t.library.categories[cat]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Game Pack Cards Grid */}
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredPacks.map((pack) => {
                  const accent = getSeatAccent(pack.accentId);
                  const copy = t.games[pack.id];
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      onClick={() => onLaunchGame(pack.id)}
                      className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4 text-left transition hover:-translate-y-0.5 hover:bg-slate-900"
                      style={{
                        boxShadow: `inset 0 1px 0 ${accent.hex}33`,
                      }}
                    >
                      <div
                        className="pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-70 transition group-hover:opacity-100"
                        style={{
                          background: `linear-gradient(90deg, transparent, ${accent.hex}, transparent)`,
                        }}
                      />

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
                            style={{
                              borderColor: `${accent.hex}55`,
                              color: accent.hex,
                              backgroundColor: `${accent.hex}15`,
                            }}
                          >
                            {t.library.categories[pack.category]}
                          </span>

                          <span className="inline-flex items-center gap-2 text-[11px] text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {pack.minPlayers}–{pack.maxPlayers}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {pack.durationMinutes}
                            </span>
                          </span>
                        </div>

                        <h3 className="mt-2.5 text-base font-semibold text-white group-hover:text-cyan-100">
                          {copy.title}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {copy.description}
                        </p>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-slate-800/70 pt-3">
                        <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500">
                          {pack.deckPreset}
                        </span>
                        <span
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold text-slate-950 transition group-hover:brightness-110"
                          style={{ backgroundColor: accent.hex }}
                        >
                          <Play className="h-3 w-3 fill-current" />
                          {t.library.launchGame}
                        </span>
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
