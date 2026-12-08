import { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Eye,
  Hand,
  QrCode,
  Repeat,
  Sparkles,
  Sun,
  Tv,
} from 'lucide-react';
import { getSeatAccent, type DeviceRole, type RoomState, type TableEdge } from '@zark/shared';
import { useI18n } from '../i18n';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';

interface ActiveTabletopViewProps {
  room: RoomState;
  role: DeviceRole;
  currentPlayerId: string | null;
  wakeLockActive: boolean;
  onClaimSeat: (edge: TableEdge) => void;
  onLeaveSeat: () => void;
  onRemovePlayer: (playerId: string) => void;
  onBackToLobby: () => void;
  onOpenQr: () => void;
}

export function ActiveTabletopView({
  room,
  role,
  currentPlayerId,
  wakeLockActive,
  onClaimSeat,
  onLeaveSeat,
  onRemovePlayer,
  onBackToLobby,
  onOpenQr,
}: ActiveTabletopViewProps) {
  const { t } = useI18n();
  const isPhonesOnly = room.tableScreenCount === 0;

  // Seamless Hybrid: auto-expand Community Table view on phones whenever 0 Table Screens are connected
  const [showPhoneTableView, setShowPhoneTableView] = useState<boolean>(isPhonesOnly);
  const [showSeatPicker, setShowSeatPicker] = useState(false);

  useEffect(() => {
    setShowPhoneTableView(isPhonesOnly);
  }, [isPhonesOnly]);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;
  const accent = getSeatAccent(currentPlayer?.accentId ?? 'cyan');

  // --- CENTER TABLE SCREEN VIEW ---
  if (role === 'table') {
    return (
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
        {/* Compact Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-800/80 bg-slate-950/75 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToLobby}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50 hover:text-cyan-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {t.tabletop.backToLobby}
            </button>
            <span className="hidden text-xs font-semibold text-white sm:inline">
              {t.tabletop.activeTitle}
            </span>
            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                <Sun className="h-3 w-3" />
                {t.tabletop.wakeLockOn}
              </span>
            )}
          </div>

          {/* Always-expandable Corner Room Badge for latecomers */}
          <button
            type="button"
            onClick={onOpenQr}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span className="font-mono tracking-wider">{room.code}</span>
          </button>
        </div>

        {/* Full Community Tabletop Surface */}
        <AdaptiveTableCanvas
          room={room}
          currentPlayerId={null}
          canSelfSeat={false}
          onClaimSeat={onClaimSeat}
          onRemovePlayer={onRemovePlayer}
        >
          <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-10">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1 text-[11px] font-medium text-cyan-300">
              <Sparkles className="h-3.5 w-3.5" />
              {t.tabletop.readyForM2Badge}
            </span>
            <h2 className="text-xl font-semibold text-white">{t.tabletop.communitySurfaceTitle}</h2>
            <p className="text-xs leading-relaxed text-slate-400">
              {t.tabletop.communitySurfaceSubtitle}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2 text-[11px] text-slate-300">
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
                <ArrowUp className="h-3 w-3 text-cyan-400" />
                {t.tabletop.swipeUpHint}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
                <ArrowDown className="h-3 w-3 text-violet-400" />
                {t.tabletop.swipeDownHint}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
                <Repeat className="h-3 w-3 text-emerald-400" />
                {t.tabletop.doubleTapHint}
              </span>
            </div>
          </div>
        </AdaptiveTableCanvas>
      </div>
    );
  }

  // --- PLAYER DEVICE VIEW (Mobile Phone / Hybrid Mode) ---
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5">
      {/* Compact Player Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/80 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToLobby}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-cyan-400/50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.tabletop.backToLobby}
          </button>

          <button
            type="button"
            onClick={() => setShowPhoneTableView((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
              showPhoneTableView
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Tv className="h-3.5 w-3.5" />
            {showPhoneTableView ? t.tabletop.hideTableView : t.tabletop.toggleTableView}
            {showPhoneTableView ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenQr}
          className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1.5 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-500/20"
        >
          <QrCode className="h-3.5 w-3.5" />
          <span className="font-mono tracking-wider">{room.code}</span>
        </button>
      </div>

      {/* Hybrid Community Table Drawer / Split (auto-open in Phones-Only mode, toggleable otherwise) */}
      {(showPhoneTableView || showSeatPicker) && (
        <div className="space-y-2">
          {isPhonesOnly && (
            <div className="flex items-center justify-between rounded-xl border border-violet-400/30 bg-violet-500/10 px-3 py-1.5 text-[11px] font-medium text-violet-200">
              <span>{t.tabletop.phonesOnlyActive}</span>
              {showSeatPicker && (
                <button
                  type="button"
                  onClick={() => setShowSeatPicker(false)}
                  className="underline"
                >
                  {t.tabletop.closeSeatPicker}
                </button>
              )}
            </div>
          )}

          <AdaptiveTableCanvas
            room={room}
            currentPlayerId={currentPlayerId}
            canSelfSeat={true}
            compact={true}
            onClaimSeat={(edge) => {
              onClaimSeat(edge);
              setShowSeatPicker(false);
            }}
            onRemovePlayer={onRemovePlayer}
          >
            <div className="py-3">
              <p className="text-xs font-semibold text-white">{t.tabletop.communitySurfaceTitle}</p>
              <p className="mt-1 text-[11px] text-slate-400">{t.tabletop.readyForM2Badge}</p>
            </div>
          </AdaptiveTableCanvas>
        </div>
      )}

      {/* Personal Secret Hand Shell */}
      <section
        className="relative flex min-h-[260px] flex-col justify-between overflow-hidden rounded-3xl border bg-slate-950/90 p-5 shadow-2xl"
        style={{
          borderColor: currentPlayer?.seat ? `${accent.hex}66` : 'rgba(148,163,184,0.25)',
          boxShadow: currentPlayer?.seat ? `0 0 36px ${accent.glow}` : undefined,
        }}
      >
        {/* Top Glowing Transfer Edge */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1"
          style={{
            background: currentPlayer?.seat
              ? `linear-gradient(90deg, transparent, ${accent.hex}, transparent)`
              : 'linear-gradient(90deg, transparent, rgba(167,139,250,0.6), transparent)',
          }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-slate-950"
              style={{ backgroundColor: accent.hex }}
            >
              {currentPlayer?.initials ?? '??'}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-white">{t.tabletop.secretHandTitle}</h2>
              <p className="text-[11px] text-slate-400">
                {currentPlayer?.seat
                  ? `${t.tabletop.seatedAt}: ${t.edges[currentPlayer.seat.edge]}`
                  : t.tabletop.spectatorBanner}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {wakeLockActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-300">
                <Sun className="h-3 w-3" />
                {t.tabletop.wakeLockOn}
              </span>
            )}
            <button
              type="button"
              onClick={() => setShowSeatPicker((v) => !v)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-cyan-400/50 hover:text-white"
            >
              {showSeatPicker ? t.tabletop.closeSeatPicker : t.tabletop.changeSeat}
            </button>
            {currentPlayer?.seat && (
              <button
                type="button"
                onClick={onLeaveSeat}
                title={t.lobby.moveToSpectator}
                className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:text-violet-300"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Center Secret Hand Placeholder (ready for M2 cards) */}
        <div className="my-5 flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-800 bg-slate-900/40 px-4 py-6 text-center">
          <Hand className="h-7 w-7 text-slate-500" />
          <p className="mt-2.5 max-w-xs text-xs text-slate-400">{t.tabletop.secretHandSubtitle}</p>
        </div>

        {/* Gesture Legend Bar */}
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
            <ArrowUp className="h-3 w-3 text-cyan-400" />
            {t.tabletop.swipeUpHint}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
            <ArrowDown className="h-3 w-3 text-violet-400" />
            {t.tabletop.swipeDownHint}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1">
            <Repeat className="h-3 w-3 text-emerald-400" />
            {t.tabletop.doubleTapHint}
          </span>
        </div>
      </section>
    </div>
  );
}
