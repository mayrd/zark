import { useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  Gamepad2,
  History,
  LayoutGrid,
  LogOut,
  Maximize2,
  Minimize2,
  Play,
  QrCode,
  RotateCcw,
  Share2,
  Smartphone,
  Tv,
  UserMinus,
  UserX,
  Users,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import {
  EDGE_CAPACITY,
  GAME_PACKS,
  MAX_SEATED_PLAYERS,
  TABLE_EDGES,
  getSeatAccent,
  type DeviceRole,
  type GameCategory,
  type GamePackId,
  type PlayerAvatarId,
  type RoomPlayer,
  type RoomState,
  type TableEdge,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { getGameMeta } from '../i18n/gameMeta';
import { copyTextWithFallback, shareRoomInvite } from '../utils/shareInvite';
import { AdaptiveTableCanvas } from './AdaptiveTableCanvas';
import { PhoneTvDealerSheet } from './PhoneTvDealerSheet';
import { TvPassiveLobby } from './TvPassiveLobby';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';
import { GameLibrarySection } from './lobby/GameLibrarySection';
import { LobbyRosterSection } from './lobby/LobbyRosterSection';

export interface LobbyViewProps {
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
  'dice',
  'party',
  'action',
  'casino',
  'classic',
  'trick-taking',
  'sandbox',
] as const;

const EDGE_ARROWS: Readonly<Record<TableEdge, string>> = {
  north: '↑',
  south: '↓',
  east: '→',
  west: '←',
};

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
  const { t, locale } = useI18n();
  const { play } = useSound();
  const {
    openQr,
    openHistory,
    notify,
    customPacks,
    canResumeActiveGame,
    activeGameId,
    resumeActiveGame,
    claimSeat,
    leaveSeat,
    removePlayer,
    isPassiveTv,
  } = useAppActions();

  const [selectedCategory, setSelectedCategory] = useState<'all' | GameCategory>('all');
  const [showSeatMap, setShowSeatMap] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [assigningPlayerId, setAssigningPlayerId] = useState<string | null>(null);
  const [tvSheetOpen, setTvSheetOpen] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'code' | 'link' | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );
  const copyTimerRef = useRef<number | null>(null);

  const fullscreenSupported =
    typeof document !== 'undefined' &&
    document.fullscreenEnabled === true &&
    typeof document.documentElement?.requestFullscreen === 'function';

  // Keep fullscreen button state in sync with Escape key / OS fullscreen exits.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  // Clear copied feedback timer on unmount.
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Reset expanded host seat-assignment state if that player leaves the room.
  useEffect(() => {
    if (assigningPlayerId && !room.players.some((p) => p.id === assigningPlayerId)) {
      setAssigningPlayerId(null);
    }
  }, [assigningPlayerId, room.players]);

  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;
  const seatedCount = room.players.filter((p) => p.seat !== null).length;

  // Render dedicated clutter-free 10-foot living-room lobby on passive / clean TVs
  if (role === 'table' && (isPassiveTv || room.tvDisplay.cleanMode)) {
    return (
      <TvPassiveLobby
        room={room}
        joinUrl={joinUrl}
        canResumeActiveGame={canResumeActiveGame}
        activeGameId={activeGameId}
      />
    );
  }

  const allPacks = [...GAME_PACKS, ...customPacks];
  const visibleCategories = CATEGORIES.filter((cat) =>
    allPacks.some((pack) => pack.category === cat),
  );
  const effectiveCategory =
    selectedCategory === 'all' || visibleCategories.includes(selectedCategory)
      ? selectedCategory
      : 'all';
  const filteredPacks =
    effectiveCategory === 'all'
      ? allPacks
      : allPacks.filter((p) => p.category === effectiveCategory);

  const formatEdgeLabel = (edge: TableEdge): string => `${EDGE_ARROWS[edge]} ${t.edges[edge]}`;

  const flashCopied = (kind: 'code' | 'link') => {
    setCopiedKind(kind);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedKind(null);
      copyTimerRef.current = null;
    }, 2000);
  };

  const handleShareInvite = async () => {
    const result = await shareRoomInvite({
      title: t.ux.shareRoomTitle,
      text: `${t.ux.shareRoomText} ${room.code}`,
      url: joinUrl,
    });
    if (result === 'shared') {
      play('tap');
    } else if (result === 'copied') {
      play('tap');
      flashCopied('link');
      notify(t.ux.linkCopied, 'success');
    } else if (result === 'failed') {
      notify(t.ux.copyFailed, 'warning');
    }
    // 'cancelled' is intentionally silent.
  };

  const handleCopyCode = async () => {
    const ok = await copyTextWithFallback(room.code);
    if (ok) {
      play('tap');
      flashCopied('code');
      notify(t.ux.codeCopied, 'success');
    } else {
      notify(t.ux.copyFailed, 'warning');
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextWithFallback(joinUrl);
    if (ok) {
      play('tap');
      flashCopied('link');
      notify(t.ux.linkCopied, 'success');
    } else {
      notify(t.ux.copyFailed, 'warning');
    }
  };

  const handleToggleFullscreen = async () => {
    if (!fullscreenSupported) return;
    play('tap');
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // Gracefully ignore gesture/sandbox rejections.
    }
  };

  const getEdgeOccupancy = (edge: TableEdge): number =>
    room.players.filter((p) => p.seat?.edge === edge).length;

  const renderHostSeatEdgeGrid = (player: RoomPlayer) => {
    return (
      <div className="grid grid-cols-2 gap-2">
        {TABLE_EDGES.map((edge) => {
          const edgeCount = getEdgeOccupancy(edge);
          const isCurrentEdge = player.seat?.edge === edge;
          const isEdgeFull = !isCurrentEdge && edgeCount >= EDGE_CAPACITY[edge];
          const isRoomFullForUnseated = player.seat === null && seatedCount >= MAX_SEATED_PLAYERS;
          const disabled = isEdgeFull || isRoomFullForUnseated;

          return (
            <button
              key={edge}
              type="button"
              disabled={disabled}
              aria-pressed={isCurrentEdge}
              onClick={() => {
                play('tap');
                claimSeat(edge, player.id);
              }}
              className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-between gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold leading-tight disabled:opacity-45 sm:text-sm ${
                isCurrentEdge ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <span className="truncate">{formatEdgeLabel(edge)}</span>
              <span className="shrink-0 tabular-nums opacity-80">
                {edgeCount}/{EDGE_CAPACITY[edge]}
              </span>
            </button>
          );
        })}

        {player.seat !== null && (
          <button
            type="button"
            onClick={() => {
              play('tap');
              leaveSeat(player.id);
            }}
            className="btn-tactile btn-tactile-surface col-span-2 inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-xs font-extrabold sm:text-sm"
          >
            <UserMinus className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{t.ux.unseatPlayer}</span>
          </button>
        )}
      </div>
    );
  };

  const seatMapSelectedPlayer =
    room.players.find((p) => p.id === assigningPlayerId) ?? room.players[0] ?? null;

  return (
    <div
      className={`mx-auto flex w-full flex-col gap-2 sm:gap-5 ${
        role === 'table' ? 'max-w-[1600px]' : 'max-w-6xl'
      }`}
    >
      {/* Prominent Resume Active Game Banner */}
      {canResumeActiveGame && (
        <div className="flex flex-col gap-3 rounded-3xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-4 py-3.5 shadow-lg sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <RotateCcw
                className="h-5 w-5 shrink-0 text-[var(--zark-secondary)]"
                aria-hidden="true"
              />
              <span className="font-display text-lg font-bold text-[var(--zark-text)] sm:text-xl">
                {t.ux.resumeActiveGame}
              </span>
              {activeGameId && (
                <span className="rounded-xl border border-[var(--zark-secondary)] bg-[var(--zark-panel-solid)] px-2.5 py-0.5 text-xs font-extrabold text-[var(--zark-text)] sm:text-sm">
                  {getGameMeta(t, locale, activeGameId, customPacks).title}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm font-medium text-[var(--zark-text)]/90">
              {t.ux.resumeActiveGameHint}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              play('card');
              resumeActiveGame();
            }}
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[56px] w-full shrink-0 items-center justify-center gap-2 rounded-2xl px-6 py-3 text-base font-extrabold sm:w-auto"
          >
            <Play className="h-5 w-5 shrink-0 fill-current" aria-hidden="true" />
            <span>{t.ux.resumeActiveGame}</span>
          </button>
        </div>
      )}

      {/* Compact Mobile (<lg) Room Code + Share / Copy / QR Bar — Keeps Game Library Above the Fold */}
      <div className="zark-panel flex flex-col gap-1.5 rounded-2xl border-2 p-2 backdrop-blur-md sm:gap-2 sm:rounded-3xl sm:p-3.5 lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-display min-w-0 select-all break-words text-[clamp(1.125rem,4.6vw,1.625rem)] font-bold leading-tight tracking-[0.06em] text-[var(--zark-accent)]">
              {room.code}
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-0.5 text-xs font-extrabold tabular-nums text-[var(--zark-text)]">
              <Users className="h-3.5 w-3.5 text-[var(--zark-secondary)]" aria-hidden="true" />
              {seatedCount}/{MAX_SEATED_PLAYERS}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {role === 'player' && (
              <button
                type="button"
                data-lobby-tv-btn="true"
                aria-label={room.tableScreenCount > 0 ? t.ux.tvRemoteTab : t.ux.connectTv}
                title={room.tableScreenCount > 0 ? t.ux.tvRemoteTab : t.ux.connectTv}
                onClick={() => {
                  play('tap');
                  setTvSheetOpen(true);
                }}
                className="btn-tactile btn-tactile-surface relative inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-extrabold leading-tight sm:px-3 sm:text-sm"
              >
                <Tv className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span className="hidden sm:inline">
                  {room.tableScreenCount > 0 ? t.ux.tvRemoteShort : t.ux.connectTv}
                </span>
                {room.tableScreenCount > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[var(--zark-secondary)]"
                  />
                )}
              </button>
            )}

            {role === 'table' && fullscreenSupported && (
              <button
                type="button"
                aria-label={isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                title={isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                aria-pressed={isFullscreen}
                onClick={() => void handleToggleFullscreen()}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-extrabold leading-tight sm:px-3 sm:text-sm"
              >
                {isFullscreen ? (
                  <Minimize2
                    className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                    aria-hidden="true"
                  />
                ) : (
                  <Maximize2
                    className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                    aria-hidden="true"
                  />
                )}
                <span className="hidden sm:inline">
                  {isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}
                </span>
              </button>
            )}

            <button
              type="button"
              aria-label={t.lobby.leaveRoom}
              title={t.lobby.leaveRoom}
              onClick={() => {
                play('tap');
                onLeaveRoom();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-bold leading-tight hover:border-[var(--zark-danger)] sm:px-3 sm:text-sm"
            >
              <LogOut className="h-4 w-4 shrink-0 text-[var(--zark-danger)]" aria-hidden="true" />
              <span className="hidden sm:inline">{t.lobby.leaveRoom}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleShareInvite()}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-fit max-w-full flex-[1_0_auto] items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold leading-tight sm:text-sm"
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.ux.shareInvite}</span>
          </button>

          <button
            type="button"
            aria-label={copiedKind === 'code' ? t.ux.codeCopied : t.ux.copyCode}
            title={copiedKind === 'code' ? t.ux.codeCopied : t.ux.copyCode}
            onClick={() => void handleCopyCode()}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-extrabold leading-tight sm:px-3 sm:text-sm"
          >
            {copiedKind === 'code' ? (
              <Check className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {copiedKind === 'code' ? t.ux.codeCopied : t.ux.copyCode}
            </span>
          </button>

          <button
            type="button"
            aria-label={t.ux.showQr}
            title={t.ux.showQr}
            onClick={() => {
              play('tap');
              openQr();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-extrabold leading-tight sm:px-3 sm:text-sm"
          >
            <QrCode className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span className="hidden sm:inline">{t.ux.showQr}</span>
          </button>

          <button
            type="button"
            aria-label={showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}
            title={showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}
            aria-pressed={showSeatMap}
            onClick={() => {
              play('tap');
              setShowSeatMap((v) => !v);
            }}
            className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 text-xs font-extrabold leading-tight sm:px-3 sm:text-sm ${
              showSeatMap ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">
              {showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}
            </span>
          </button>
        </div>
      </div>

      {/* Desktop / 10-Foot Living-Room Top Status Bar (lg+) */}
      <div className="zark-panel hidden flex-wrap items-center justify-between gap-3 rounded-3xl border-2 px-4 py-3 backdrop-blur-md lg:flex">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--zark-text)]">
            {role === 'table' ? (
              <Tv className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            ) : (
              <Smartphone className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            )}
            <span>
              {role === 'table' ? t.lobby.tableScreenRoleBadge : t.lobby.playerRoleBadge}
            </span>
          </span>

          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--zark-text)]">
            <Tv className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>
              {t.lobby.tableScreensCount}:{' '}
              <strong className="tabular-nums">{room.tableScreenCount}</strong>
            </span>
          </span>

          <span className="inline-flex min-h-[42px] items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-bold text-[var(--zark-text)]">
            <Users className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]" aria-hidden="true" />
            <span>
              {t.lobby.playersCount}:{' '}
              <strong className="tabular-nums">
                {seatedCount}/{MAX_SEATED_PLAYERS}
              </strong>
            </span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {role === 'player' && (
            <button
              type="button"
              data-lobby-tv-btn="true"
              onClick={() => {
                play('tap');
                setTvSheetOpen(true);
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <Tv className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{room.tableScreenCount > 0 ? t.ux.tvRemoteTab : t.ux.connectTv}</span>
            </button>
          )}

          <button
            type="button"
            data-open-history-btn="lobby"
            onClick={() => {
              play('tap');
              openHistory();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
          >
            <History className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>{t.ux.historyButton}</span>
          </button>

          <button
            type="button"
            aria-pressed={showSeatMap}
            onClick={() => {
              play('tap');
              setShowSeatMap((v) => !v);
            }}
            className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
              showSeatMap ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{showSeatMap ? t.library.seatingToggleHide : t.library.seatingToggleShow}</span>
          </button>

          {role === 'table' && fullscreenSupported && (
            <button
              type="button"
              aria-pressed={isFullscreen}
              onClick={() => void handleToggleFullscreen()}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              )}
              <span>{isFullscreen ? t.ux.exitFullscreen : t.ux.fullscreen}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              play('tap');
              onLeaveRoom();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold hover:border-[var(--zark-danger)]"
          >
            <LogOut className="h-4 w-4 shrink-0 text-[var(--zark-danger)]" aria-hidden="true" />
            <span>{t.lobby.leaveRoom}</span>
          </button>
        </div>
      </div>

      {/* Phones-Only Hybrid Notice + 1-Tap Connect TV CTA (sm+; mobile <sm uses Row 1 TV button to keep Library above the fold) */}
      {room.tableScreenCount === 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-3 py-1.5 text-xs font-bold leading-snug text-[var(--zark-text)] sm:px-4 sm:py-2.5 sm:text-sm">
          <span className="min-w-0 flex-1">{t.lobby.noTableScreenBanner}</span>
          {role === 'player' && (
            <button
              type="button"
              data-lobby-connect-tv-btn="true"
              onClick={() => {
                play('tap');
                setTvSheetOpen(true);
              }}
              className="btn-tactile btn-tactile-gold hidden min-h-[48px] min-w-[48px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold sm:inline-flex sm:text-sm"
            >
              <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.ux.connectTv}</span>
            </button>
          )}
        </div>
      )}

      {/* Main Split: Game Library FIRST on Mobile (<lg), Left Sidebar + Right Library on Desktop/TV (lg+) */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Game Library OR Interactive Seat Map (order-1 on mobile so library is above the fold) */}
        <section className="order-1 flex min-w-0 flex-col gap-4 lg:order-2 lg:col-span-8">
          {showSeatMap ? (
            <>
              <AdaptiveTableCanvas
                room={room}
                currentPlayerId={currentPlayerId}
                canSelfSeat={role === 'player'}
                onClaimSeat={onClaimSeat}
                onRemovePlayer={onRemovePlayer}
              >
                <div className="mx-auto flex h-full max-w-md flex-col items-center justify-center gap-4 p-5 text-center">
                  <div className="rounded-2xl bg-black/35 px-4 py-3 backdrop-blur-[2px]">
                    <p className="font-display text-lg font-bold text-amber-100">
                      {t.library.seatingToggleShow}
                    </p>
                    <p className="mt-1 text-sm font-medium text-white sm:text-base">
                      {role === 'table'
                        ? t.ux.tableSeatMapHint
                        : currentPlayer && !currentPlayer.seat
                          ? t.lobby.spectatingNotice
                          : t.lobby.seatingHint}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      play('tap');
                      setShowSeatMap(false);
                    }}
                    className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[48px] items-center gap-2 rounded-2xl px-6 py-3 text-base font-extrabold"
                  >
                    <Gamepad2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>{t.library.seatingToggleHide}</span>
                  </button>
                </div>
              </AdaptiveTableCanvas>

              {/* Cooperative Seat Assignment Strip directly below Seat Map (works on both TV & phones!) */}
              {room.players.length > 0 && (
                <div className="zark-panel min-w-0 rounded-3xl border-2 p-4 backdrop-blur-md sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-extrabold text-[var(--zark-text)]">
                      <ArrowRightLeft
                        className="h-4 w-4 text-[var(--zark-accent)]"
                        aria-hidden="true"
                      />
                      <span>{t.ux.assignSeat}</span>
                    </span>
                    <span className="text-xs font-bold text-[var(--zark-text-muted)]">
                      {t.lobby.playersCount}: {seatedCount}/{MAX_SEATED_PLAYERS}
                    </span>
                  </div>

                  {/* Selectable Player Pills */}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {room.players.map((p) => {
                      const selected = seatMapSelectedPlayer?.id === p.id;
                      const accent = getSeatAccent(p.accentId);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            play('tap');
                            setAssigningPlayerId(p.id);
                          }}
                          className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl border-2 px-3 py-2 text-sm font-bold transition ${
                            selected
                              ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
                              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
                          }`}
                          style={selected ? undefined : { borderColor: accent.hex }}
                        >
                          <PlayerAvatarIcon avatarId={p.avatarId} className="h-6 w-6 shrink-0" />
                          <span className="max-w-[140px] truncate">{p.name}</span>
                          {p.seat && (
                            <span className="rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-1.5 py-0.5 text-xs font-extrabold">
                              {formatEdgeLabel(p.seat.edge)}
                            </span>
                          )}
                          {p.presence === 'away' && (
                            <span className="rounded-lg border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-1.5 py-0.5 text-xs font-extrabold text-[var(--zark-text)]">
                              {t.ux.awayBadge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {seatMapSelectedPlayer && (
                    <div className="mt-3 space-y-2 border-t border-[var(--zark-border)] pt-3">
                      {renderHostSeatEdgeGrid(seatMapSelectedPlayer)}
                      {seatMapSelectedPlayer.presence === 'away' && (
                        <button
                          type="button"
                          aria-label={`${t.ux.removeAwayPlayer}: ${seatMapSelectedPlayer.name}`}
                          onClick={() => {
                            play('tap');
                            removePlayer(seatMapSelectedPlayer.id);
                          }}
                          className="btn-tactile inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-4 py-2 text-sm font-extrabold text-[var(--zark-text)]"
                        >
                          <UserX className="h-4 w-4 shrink-0 text-[var(--zark-danger)]" aria-hidden="true" />
                          <span>{t.ux.removeAwayPlayer}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <GameLibrarySection
              role={role}
              categories={visibleCategories}
              selectedCategory={effectiveCategory}
              onSelectCategory={setSelectedCategory}
              filteredPacks={filteredPacks}
              customPacks={customPacks}
              seatedCount={seatedCount}
              onLaunchGame={onLaunchGame}
              play={play}
            />
          )}
        </section>

        {/* Sidebar: Center Screen 10-Foot QR + Join URL, Players Roster, Host Seat Controls & Collapsible Profile */}
        <section className="zark-panel order-2 flex min-w-0 flex-col gap-5 rounded-3xl border-2 p-4 backdrop-blur-md sm:p-5 lg:sticky lg:top-4 lg:order-1 lg:col-span-4 lg:self-start">
          {/* QR & Join URL Block (Always shown for Center Screen & Desktop; hidden on <lg mobile player to avoid duplicating top bar) */}
          <div className={role === 'player' ? 'hidden text-center lg:block' : 'block text-center'}>
            <div className="inline-flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
              <QrCode className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{t.lobby.roomCodeLabel}</span>
            </div>
            <div className="font-display mt-1.5 select-all break-words text-[clamp(1.5rem,3.6vw,2.75rem)] font-bold leading-tight tracking-[0.08em] text-[var(--zark-accent)]">
              {room.code}
            </div>
            <p className="mt-1 text-sm font-medium text-[var(--zark-text-muted)]">
              {t.lobby.scanToJoin}
            </p>

            {/* Large Clickable QR Button opening QrModal */}
            <button
              type="button"
              onClick={() => {
                play('tap');
                openQr();
              }}
              aria-label={t.ux.enlargeQr}
              className="group mx-auto mt-4 inline-flex min-h-[48px] min-w-[48px] flex-col items-center gap-2 rounded-3xl border-4 border-[var(--zark-accent)] bg-white p-3.5 shadow-xl transition hover:scale-[1.02]"
            >
              <QRCodeSVG
                value={joinUrl}
                size={role === 'table' ? 212 : 172}
                level="M"
                bgColor="#ffffff"
                fgColor="#1c140f"
                className={
                  role === 'table'
                    ? 'h-[180px] w-[180px] max-w-full xl:h-[212px] xl:w-[212px]'
                    : 'h-[164px] w-[164px] max-w-full'
                }
                role="img"
                aria-label={room.code}
              />
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#231912]">
                <Maximize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.ux.enlargeQr}</span>
              </span>
            </button>

            {/* Clearly Visible Join URL */}
            <div className="mt-4 text-left">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                {t.ux.joinUrlLabel}
              </p>
              <div className="mt-1 min-w-0 select-all break-all rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-2 font-mono text-xs font-semibold text-[var(--zark-text)] sm:text-sm">
                {joinUrl}
              </div>
            </div>

            {/* Share Invite + Copy Code / Copy Link Actions */}
            <div className="mt-3.5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => void handleShareInvite()}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-base font-extrabold"
              >
                <Share2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{t.ux.shareInvite}</span>
              </button>

              <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyCode()}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold leading-tight sm:text-sm"
                >
                  {copiedKind === 'code' ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy
                      className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 truncate">
                    {copiedKind === 'code' ? t.ux.codeCopied : t.ux.copyCode}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-extrabold leading-tight sm:text-sm"
                >
                  {copiedKind === 'link' ? (
                    <Check
                      className="h-4 w-4 shrink-0 text-[var(--zark-secondary)]"
                      aria-hidden="true"
                    />
                  ) : (
                    <Copy
                      className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="min-w-0 truncate">
                    {copiedKind === 'link' ? t.ux.linkCopied : t.lobby.copyLink}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Connected Players Roster + Host Seat Controls + Collapsible Profile Editor */}
          <LobbyRosterSection
            room={room}
            role={role}
            currentPlayer={currentPlayer}
            currentPlayerId={currentPlayerId}
            seatedCount={seatedCount}
            showSeatMap={showSeatMap}
            assigningPlayerId={assigningPlayerId}
            seatMapSelectedPlayer={seatMapSelectedPlayer}
            editingProfile={editingProfile}
            onToggleEditingProfile={() => setEditingProfile((v) => !v)}
            onSelectAssignPlayer={setAssigningPlayerId}
            onLeaveSeat={onLeaveSeat}
            onRemovePlayer={removePlayer}
            onUpdateAccent={onUpdateAccent}
            onUpdateAvatar={onUpdateAvatar}
            formatEdgeLabel={formatEdgeLabel}
            renderHostSeatEdgeGrid={renderHostSeatEdgeGrid}
            play={play}
          />
        </section>
      </div>

      {role === 'player' && (
        <PhoneTvDealerSheet
          open={tvSheetOpen}
          onClose={() => setTvSheetOpen(false)}
          context="lobby"
          room={room}
          currentPlayerId={currentPlayerId}
          onOpenPhoneQr={openQr}
        />
      )}
    </div>
  );
}
