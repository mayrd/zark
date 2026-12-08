import { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  LogOut,
  Play,
  QrCode,
  Smartphone,
  Tv,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  MAX_SEATED_PLAYERS,
  SEAT_ACCENTS,
  type DeviceRole,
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
  onLaunchTabletop: () => void;
  onLeaveRoom: () => void;
}

export function LobbyView({
  room,
  role,
  currentPlayerId,
  joinUrl,
  onClaimSeat,
  onLeaveSeat,
  onUpdateAccent,
  onRemovePlayer,
  onLaunchTabletop,
  onLeaveRoom,
}: LobbyViewProps) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;
  const seatedCount = room.players.filter((p) => p.seat !== null).length;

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
            onClick={onLeaveRoom}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t.lobby.leaveRoom}
          </button>

          <button
            type="button"
            onClick={onLaunchTabletop}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-[0_0_24px_rgba(34,211,238,0.28)] transition hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {t.lobby.launchTabletop}
          </button>
        </div>
      </div>

      {/* Phones-Only Hybrid Notice */}
      {room.tableScreenCount === 0 && (
        <div className="rounded-2xl border border-violet-400/30 bg-violet-500/10 px-4 py-3 text-xs text-violet-200">
          {t.lobby.noTableScreenBanner}
        </div>
      )}

      {/* Main Split: QR Join Card + Adaptive 4-Edge Table Map */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Left: Spoken Room Code & QR Join Card */}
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

            <div className="mx-auto mt-4 inline-flex rounded-2xl border border-cyan-400/25 bg-white p-3.5 shadow-[0_0_28px_rgba(34,211,238,0.16)]">
              <QRCodeSVG value={joinUrl} size={172} level="M" bgColor="#ffffff" fgColor="#080b12" />
            </div>

            <button
              type="button"
              onClick={() => void handleCopy()}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              {copied ? t.lobby.linkCopied : t.lobby.copyLink}
            </button>
          </div>

          {/* Player quick controls: color swatch switcher & spectator toggle */}
          {role === 'player' && currentPlayer && (
            <div className="border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{t.start.accentColorLabel}</span>
                {currentPlayer.seat ? (
                  <button
                    type="button"
                    onClick={onLeaveSeat}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-300 hover:text-violet-200"
                  >
                    <Eye className="h-3 w-3" />
                    {t.lobby.moveToSpectator}
                  </button>
                ) : null}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SEAT_ACCENTS.map((accent) => {
                  const selected = currentPlayer.accentId === accent.id;
                  return (
                    <button
                      key={accent.id}
                      type="button"
                      onClick={() => onUpdateAccent(accent.id)}
                      title={t.accents[accent.id] ?? accent.label}
                      className={`h-7 w-7 rounded-full border-2 transition ${
                        selected ? 'scale-110 border-white' : 'border-transparent opacity-70 hover:opacity-100'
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
        </section>

        {/* Right: Adaptive 4-Edge Rectangular Seating Map */}
        <section className="flex flex-col gap-3 lg:col-span-8">
          <AdaptiveTableCanvas
            room={room}
            currentPlayerId={currentPlayerId}
            canSelfSeat={role === 'player'}
            onClaimSeat={onClaimSeat}
            onRemovePlayer={onRemovePlayer}
          >
            <div className="mx-auto max-w-sm space-y-3 py-4">
              <p className="text-xs font-medium uppercase tracking-widest text-cyan-300/80">
                {t.lobby.title}
              </p>
              <p className="text-sm text-slate-300">
                {room.players.length === 0
                  ? t.lobby.waitingForPlayers
                  : currentPlayer && !currentPlayer.seat
                    ? t.lobby.spectatingNotice
                    : t.lobby.seatingHint}
              </p>
              <button
                type="button"
                onClick={onLaunchTabletop}
                className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 to-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-[0_0_30px_rgba(34,211,238,0.28)] transition hover:brightness-110"
              >
                <Play className="h-4 w-4 fill-current" />
                {t.lobby.launchTabletop}
              </button>
            </div>
          </AdaptiveTableCanvas>
        </section>
      </div>
    </div>
  );
}
