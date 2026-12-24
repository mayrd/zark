import { useEffect, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  Check,
  Coins,
  Eye,
  Plus,
  Sparkles,
  Trophy,
  UserX,
} from 'lucide-react';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  getSeatAccent,
  type RoomPlayer,
  type RoomState,
  type TableEdge,
  type TeamId,
} from '@zark/shared';
import { useDisplayScale } from '../hooks/useDisplayScale';
import { useShortViewport } from '../hooks/useShortViewport';
import { useI18n } from '../i18n';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';
import { HandCardCountBadge } from './tabletop/HandCardCountBadge';
import { TEAM_BADGE_STYLES } from './tabletop/teamStyles';

export interface AdaptiveTableCanvasProps {
  room: RoomState;
  currentPlayerId: string | null;
  canSelfSeat: boolean;
  compact?: boolean;
  fullHeight?: boolean;
  handCounts?: Record<string, number>;
  turnPlayerId?: string | null;
  chipsByPlayer?: Record<string, number>;
  tricksByPlayer?: Record<string, number>;
  scoresByPlayer?: Record<string, number>;
  bidsByPlayer?: Record<string, number | null>;
  betsByPlayer?: Record<string, number>;
  foldedPlayerIds?: readonly string[];
  checkedPlayerIds?: readonly string[];
  teamsByPlayer?: Record<string, TeamId | null>;
  collapseEmptyRails?: boolean;
  mobileStripMode?: boolean;
  highlightedPlayerId?: string | null;
  onClaimSeat: (edge: TableEdge) => void;
  onRemovePlayer: (playerId: string) => void;
  children?: ReactNode;
}

type PlayerPillVariant = 'horizontal' | 'vertical' | 'strip' | 'compass';

const MOBILE_BREAKPOINT_QUERY = '(max-width: 767px)';
const CLOCKWISE_EDGES: readonly TableEdge[] = ['north', 'east', 'south', 'west'] as const;

const EDGE_DIRECTION_ICON: Record<TableEdge, typeof ArrowUp> = {
  north: ArrowUp,
  south: ArrowDown,
  west: ArrowLeft,
  east: ArrowRight,
};

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(MOBILE_BREAKPOINT_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(MOBILE_BREAKPOINT_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsMobile(event.matches);
    };
    setIsMobile(mql.matches);
    mql.addEventListener('change', handleChange);
    return () => {
      mql.removeEventListener('change', handleChange);
    };
  }, []);

  return isMobile;
}

export function AdaptiveTableCanvas({
  room,
  currentPlayerId,
  canSelfSeat,
  compact = false,
  fullHeight = false,
  handCounts,
  turnPlayerId = null,
  chipsByPlayer,
  tricksByPlayer,
  scoresByPlayer,
  bidsByPlayer,
  betsByPlayer,
  foldedPlayerIds,
  checkedPlayerIds,
  teamsByPlayer,
  collapseEmptyRails,
  mobileStripMode,
  highlightedPlayerId = null,
  onClaimSeat,
  onRemovePlayer,
  children,
}: AdaptiveTableCanvasProps) {
  const { t } = useI18n();
  const { textScale, itemScale } = useDisplayScale();
  const isMobileViewport = useIsMobileViewport();
  const isShortViewport = useShortViewport();

  const seatedPlayers = room.players.filter((p) => p.seat !== null);
  const spectators = room.players.filter((p) => p.seat === null);
  const currentPlayer = room.players.find((p) => p.id === currentPlayerId) ?? null;

  const getEdgePlayers = (edge: TableEdge): RoomPlayer[] =>
    seatedPlayers
      .filter((p) => p.seat?.edge === edge)
      .sort((a, b) => a.seat!.slot - b.seat!.slot);

  const canClaimEdge = (edge: TableEdge): boolean => {
    if (!canSelfSeat || !currentPlayer) return false;
    if (currentPlayer.seat?.edge === edge) return false;
    if (currentPlayer.seat === null && seatedPlayers.length >= MAX_SEATED_PLAYERS) return false;
    return getEdgePlayers(edge).length < EDGE_CAPACITY[edge];
  };

  const effectiveMobileMode = mobileStripMode ?? (compact || isMobileViewport);
  const isStripMode =
    effectiveMobileMode && !canSelfSeat && (mobileStripMode === true || room.phase === 'tabletop');
  const isMobileCompassMode = effectiveMobileMode && !isStripMode;
  const shouldCollapseEmptyRails =
    !canSelfSeat && (collapseEmptyRails ?? (room.phase === 'tabletop' && fullHeight));
  const compactCenterRails =
    fullHeight && !effectiveMobileMode && (isShortViewport || textScale > 1.0 || itemScale > 1.15);

  const highestBet = betsByPlayer
    ? Math.max(0, ...seatedPlayers.map((p) => betsByPlayer[p.id] ?? 0))
    : 0;

  const renderPlayerPill = (player: RoomPlayer, variant: PlayerPillVariant) => {
    const accent = getSeatAccent(player.accentId);
    const isMe = player.id === currentPlayerId;
    const isAway = player.presence === 'away';
    const isDropTarget = highlightedPlayerId === player.id;
    const isTurn = turnPlayerId === player.id;
    const cardCount = handCounts?.[player.id] ?? 0;
    const playerChips = chipsByPlayer?.[player.id];
    const playerBet = betsByPlayer?.[player.id];
    const playerBetValue = playerBet ?? 0;
    const isFolded = Boolean(foldedPlayerIds?.includes(player.id));
    const isChecked = Boolean(!isFolded && checkedPlayerIds?.includes(player.id));
    const playerToCall =
      !isFolded && highestBet > 0 ? Math.max(0, highestBet - playerBetValue) : 0;
    const playerTricks = tricksByPlayer?.[player.id];
    const hasBids = bidsByPlayer !== undefined;
    const playerBid = bidsByPlayer?.[player.id];
    const hasScores = scoresByPlayer !== undefined;
    const playerScore = scoresByPlayer?.[player.id] ?? 0;
    const playerTeam = teamsByPlayer?.[player.id] ?? null;
    const teamStyle = playerTeam ? TEAM_BADGE_STYLES[playerTeam] : null;
    const isStrip = variant === 'strip';
    const isCompactHorizontalCenter = compactCenterRails && variant === 'horizontal';
    const isCompactVerticalCenter = compactCenterRails && variant === 'vertical';
    const isVerticalRail = variant === 'vertical';
    const showHandCountBadge = handCounts !== undefined;
    const handCountBadgeSize = isStrip
      ? 'strip'
      : isCompactHorizontalCenter || isCompactVerticalCenter || variant === 'compass'
        ? 'compact'
        : 'rail';
    const handCountAriaLabel = `${player.name}: ${cardCount} ${t.ux.handCardsAria}`;
    const hasMetrics =
      isAway ||
      isFolded ||
      isChecked ||
      (showHandCountBadge && isVerticalRail) ||
      playerChips !== undefined ||
      (betsByPlayer !== undefined && (playerBetValue > 0 || highestBet > 0)) ||
      hasBids ||
      playerTricks !== undefined ||
      hasScores;

    const containerLayoutClasses =
      isStrip
        ? 'shrink-0 min-h-[34px] rounded-xl border-2 px-2 py-1'
        : variant === 'compass'
          ? 'w-full min-w-0 min-h-[48px] justify-between rounded-xl border-2 px-2 py-1.5'
          : isCompactHorizontalCenter
            ? 'min-w-0 min-h-[40px] rounded-[12px] border-2 px-[10px] py-[3px]'
            : isCompactVerticalCenter
              ? 'w-full min-w-0 min-h-[48px] justify-between rounded-[14px] border-2 px-[8px] py-[6px]'
              : variant === 'vertical'
                ? 'w-full min-w-0 min-h-[56px] justify-between rounded-2xl border-2 px-3 py-2'
                : 'min-w-0 min-h-[54px] rounded-2xl border-2 px-3 py-2';

    const nameClasses =
      isStrip
        ? 'max-w-[6.5rem] truncate text-xs'
        : isCompactHorizontalCenter
          ? 'max-w-[120px] truncate text-[16px] leading-tight'
          : isCompactVerticalCenter
            ? 'min-w-0 flex-1 truncate text-[15px] leading-tight'
            : variant === 'compass' || variant === 'vertical'
              ? 'min-w-0 flex-1 truncate text-sm'
              : 'max-w-[11rem] truncate text-sm';

    const isCompactAvatar = variant === 'compass';
    const isCenterCompactAvatar = isCompactHorizontalCenter || isCompactVerticalCenter;

    return (
      <div
        key={player.id}
        data-seat-player-id={player.id}
        data-player-folded={isFolded ? 'true' : undefined}
        className={`group relative flex items-center transition-all ${
          isCenterCompactAvatar || isStrip ? 'gap-[6px]' : 'gap-2'
        } ${containerLayoutClasses} ${
          isDropTarget
            ? 'scale-105 bg-[var(--zark-panel-solid)] ring-2'
            : isFolded
              ? 'bg-[var(--zark-panel-solid)]/65 opacity-65'
              : isAway
                ? 'bg-[var(--zark-panel-solid)]/70 opacity-80'
                : 'bg-[var(--zark-panel-solid)]/95'
        }`}
        style={{
          borderColor:
            isDropTarget || isTurn ? accent.hex : isAway ? 'var(--zark-border)' : `${accent.hex}aa`,
          boxShadow: isDropTarget
            ? `0 0 28px ${accent.hex}, inset 0 0 14px ${accent.glow}`
            : isTurn
              ? `0 0 26px ${accent.hex}, inset 0 0 10px ${accent.glow}`
              : '0 4px 12px rgba(0,0,0,0.28)',
        }}
      >
        <div
          className={`flex min-w-0 flex-1 items-center ${
            isCenterCompactAvatar || isStrip ? 'gap-[6px]' : 'gap-2'
          }`}
        >
          <div
            className={`relative flex shrink-0 items-center justify-center border-2 border-white/80 shadow ${
              isStrip
                ? 'h-6 w-6 rounded-lg'
                : isCompactHorizontalCenter
                  ? 'h-[30px] w-[30px] rounded-xl'
                  : isCompactVerticalCenter
                    ? 'h-[32px] w-[32px] rounded-xl'
                    : isCompactAvatar
                      ? 'h-9 w-9 rounded-xl'
                      : 'h-10 w-10 rounded-xl'
            }`}
            style={{ backgroundColor: accent.hex }}
          >
            <PlayerAvatarIcon
              avatarId={player.avatarId}
              className={
                isStrip
                  ? 'h-4 w-4'
                  : isCompactHorizontalCenter
                    ? 'h-[20px] w-[20px]'
                    : isCompactVerticalCenter
                      ? 'h-[22px] w-[22px]'
                      : isCompactAvatar
                        ? 'h-6 w-6'
                        : 'h-7 w-7'
              }
            />
            <span
              aria-hidden="true"
              className={`absolute -bottom-1 -right-1 rounded-full border-2 border-[var(--zark-panel-solid)] ${
                isStrip || isCenterCompactAvatar ? 'h-[10px] w-[10px]' : 'h-3 w-3'
              } ${
                isAway ? 'animate-pulse bg-[var(--zark-accent)]' : 'bg-[var(--zark-secondary)]'
              }`}
            />
          </div>
          <div
            className={`min-w-0 flex-1 text-left ${
              isCompactHorizontalCenter || isStrip ? 'flex items-center gap-[6px]' : ''
            }`}
          >
            <div className="flex min-w-0 items-center gap-1">
              <span className={`font-extrabold text-[var(--zark-text)] ${nameClasses}`}>
                {player.name}
              </span>
              {playerTeam && teamStyle && (
                <span
                  data-player-team-badge={playerTeam}
                  aria-label={`${t.assisted.teamLabel} ${playerTeam}`}
                  className="shrink-0 rounded-md px-1 py-0.5 text-[10px] font-black leading-none"
                  style={{
                    backgroundColor: teamStyle.bg,
                    color: teamStyle.text,
                  }}
                >
                  {playerTeam}
                </span>
              )}
              {isTurn && (
                <Sparkles
                  aria-label={t.ux.playerTurn}
                  className={`${
                    isCenterCompactAvatar || isStrip ? 'h-[14px] w-[14px]' : 'h-4 w-4'
                  } shrink-0 animate-pulse text-[var(--zark-accent)]`}
                />
              )}
              {isMe && (
                <span className="shrink-0 rounded-md bg-[var(--zark-accent)] px-1 py-0.5 text-[10px] font-extrabold uppercase leading-none text-[var(--zark-accent-text)]">
                  {t.lobby.youBadge}
                </span>
              )}
            </div>

            {hasMetrics && (
              <div
                className={
                  isStrip
                    ? 'flex shrink-0 items-center gap-[5px] text-xs leading-none'
                    : isCompactHorizontalCenter
                      ? 'flex shrink-0 items-center gap-[6px] text-[13px] leading-none'
                      : isCompactVerticalCenter
                        ? 'mt-[2px] flex flex-wrap items-center gap-x-[6px] gap-y-[2px] text-[13px] leading-tight'
                        : 'mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1'
                }
              >
                {isAway && (
                  <span className="inline-flex items-center rounded-md border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-1.5 py-0.5 text-[11px] font-extrabold leading-none text-[var(--zark-text)]">
                    {t.ux.awayBadge}
                  </span>
                )}

                {showHandCountBadge && isVerticalRail && (
                  <span className="ml-[3px] mt-[2px] inline-flex shrink-0 items-center">
                    <HandCardCountBadge
                      count={cardCount}
                      accentHex={accent.hex}
                      size={handCountBadgeSize}
                      ariaLabel={handCountAriaLabel}
                    />
                  </span>
                )}

                {playerChips !== undefined && (
                  <span
                    className={`inline-flex items-center gap-1 font-mono font-extrabold tabular-nums text-[var(--zark-text)] ${
                      isCenterCompactAvatar ? 'text-[13px] leading-none' : 'text-xs'
                    }`}
                  >
                    <Coins
                      className={`${isCenterCompactAvatar ? 'h-[14px] w-[14px]' : 'h-3.5 w-3.5'} shrink-0 text-[var(--zark-accent)]`}
                      aria-hidden="true"
                    />
                    {playerChips}
                  </span>
                )}

                {betsByPlayer !== undefined && isFolded && (
                  <span className="inline-flex items-center rounded-md border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--zark-text-muted)]">
                    {t.assisted.foldedBadge}
                  </span>
                )}

                {betsByPlayer !== undefined && !isFolded && highestBet === 0 && isChecked && (
                  <span
                    data-player-checked="true"
                    className="inline-flex items-center gap-0.5 rounded-md border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--zark-text)]"
                  >
                    <Check
                      className="h-3 w-3 shrink-0 text-[var(--zark-secondary)]"
                      aria-hidden="true"
                    />
                    {t.assisted.checkedBadge}
                  </span>
                )}

                {betsByPlayer !== undefined && !isFolded && (playerBetValue > 0 || highestBet > 0) && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[11px] font-extrabold tabular-nums text-[var(--zark-text)] ${
                      highestBet > 0 && playerToCall === 0
                        ? 'border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)]'
                        : 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)]'
                    }`}
                  >
                    <span>{t.ux.liveBetLabel}</span>
                    <span className="font-black text-[var(--zark-text)]">{playerBetValue}</span>
                    {highestBet > 0 && playerToCall === 0 && (
                      <Check
                        className="h-3 w-3 shrink-0 text-[var(--zark-secondary)]"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )}

                {betsByPlayer !== undefined && !isFolded && highestBet > 0 && playerToCall > 0 && (
                  (playerChips ?? 0) === 0 && playerBetValue > 0 ? (
                    <span className="inline-flex items-center rounded-md border border-rose-400 bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] font-extrabold text-[var(--zark-text)]">
                      {t.assisted.allIn}
                    </span>
                  ) : (
                    <span
                      data-player-to-call={playerToCall}
                      className="inline-flex items-center rounded-md border border-amber-400 bg-amber-400/25 px-1.5 py-0.5 font-mono text-[11px] font-extrabold tabular-nums text-[var(--zark-text)]"
                    >
                      {t.assisted.toCallShort} +{playerToCall}
                    </span>
                  )
                )}

                {hasBids ? (
                  <span
                    className={`inline-flex items-center gap-1 font-mono font-extrabold tabular-nums ${
                      isCenterCompactAvatar ? 'text-[13px] leading-none' : 'text-xs'
                    } ${
                      playerBid !== null && playerBid !== undefined
                        ? (playerTricks ?? 0) === playerBid
                          ? 'rounded-md border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-1.5 py-0.5 text-[var(--zark-text)]'
                          : (playerTricks ?? 0) > playerBid
                            ? 'text-[var(--zark-danger)]'
                            : 'text-[var(--zark-text)]'
                        : 'text-[var(--zark-text-muted)]'
                    }`}
                    title={`${t.assisted.tricks} / ${t.ux.bidProgressLabel}`}
                  >
                    <Trophy
                      className={`${isCenterCompactAvatar ? 'h-[14px] w-[14px]' : 'h-3.5 w-3.5'} shrink-0 ${
                        playerBid !== null &&
                        playerBid !== undefined &&
                        (playerTricks ?? 0) === playerBid
                          ? 'text-[var(--zark-secondary)]'
                          : ''
                      }`}
                      aria-hidden="true"
                    />
                    <span>
                      {t.ux.bidProgressLabel} {playerTricks ?? 0}/
                      {playerBid !== null && playerBid !== undefined ? playerBid : '–'}
                    </span>
                  </span>
                ) : (
                  playerTricks !== undefined && (
                    <span
                      title={t.assisted.tricks}
                      className={`inline-flex items-center gap-1 rounded-md border border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] font-mono font-extrabold tabular-nums text-[var(--zark-text)] ${
                        isCenterCompactAvatar ? 'px-[5px] py-[2px] text-[13px] leading-none' : 'px-1.5 py-0.5 text-xs'
                      }`}
                    >
                      <Trophy
                        className={`${isCenterCompactAvatar ? 'h-[14px] w-[14px]' : 'h-3.5 w-3.5'} shrink-0 text-[var(--zark-secondary)]`}
                        aria-hidden="true"
                      />
                      {playerTricks}
                    </span>
                  )
                )}

                {hasScores && (
                  <span
                    title={t.assisted.score}
                    className={`inline-flex items-center gap-1 rounded-md border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] font-mono font-extrabold tabular-nums ${
                      isCenterCompactAvatar ? 'px-[5px] py-[2px] text-[12px] leading-none' : 'px-1.5 py-0.5 text-[11px]'
                    } ${
                      playerScore < 0 ? 'text-[var(--zark-danger)]' : 'text-[var(--zark-text)]'
                    }`}
                  >
                    <Award
                      className={`${isCenterCompactAvatar ? 'h-[12px] w-[12px]' : 'h-3 w-3'} shrink-0 text-[var(--zark-accent)]`}
                      aria-hidden="true"
                    />
                    <span>
                      {playerScore} {t.ux.scoreShortLabel}
                    </span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {showHandCountBadge && !isVerticalRail && (
          <HandCardCountBadge
            count={cardCount}
            accentHex={accent.hex}
            size={handCountBadgeSize}
            ariaLabel={handCountAriaLabel}
          />
        )}

        {isAway && (
          <button
            type="button"
            onClick={() => onRemovePlayer(player.id)}
            title={t.ux.removeAwayPlayer}
            aria-label={`${t.ux.removeAwayPlayer}: ${player.name}`}
            className="ml-1 flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] text-[var(--zark-danger)] transition hover:brightness-110"
          >
            <UserX className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
      </div>
    );
  };

  const renderEdgeDock = (edge: TableEdge, orientation: 'horizontal' | 'vertical') => {
    const playersOnEdge = getEdgePlayers(edge);
    const claimable = canClaimEdge(edge);
    const capacity = EDGE_CAPACITY[edge];
    const EdgeIcon = EDGE_DIRECTION_ICON[edge];

    return (
      <div
        className={`flex w-full min-w-0 items-center justify-center ${
          compactCenterRails
            ? orientation === 'vertical'
              ? 'flex-col gap-[6px] py-[2px]'
              : 'flex-wrap gap-[8px] px-[4px]'
            : orientation === 'vertical'
              ? 'flex-col gap-2 py-1.5'
              : 'flex-wrap gap-2 px-2'
        }`}
      >
        {playersOnEdge.map((p) => renderPlayerPill(p, orientation))}

        {claimable && (
          <button
            type="button"
            onClick={() => onClaimSeat(edge)}
            aria-label={`${t.lobby.sitHere} — ${t.edges[edge]}`}
            className={`btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-center text-sm font-extrabold leading-tight ${
              orientation === 'vertical' ? 'w-full' : ''
            }`}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.lobby.sitHere}</span>
          </button>
        )}

        {playersOnEdge.length === 0 && !claimable && (
          <span className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
            <EdgeIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span>
              {t.edges[edge]} (0/{capacity})
            </span>
          </span>
        )}
      </div>
    );
  };

  const renderCompassEdgeCard = (edge: TableEdge) => {
    const playersOnEdge = getEdgePlayers(edge);
    const claimable = canClaimEdge(edge);
    const capacity = EDGE_CAPACITY[edge];
    const EdgeIcon = EDGE_DIRECTION_ICON[edge];

    return (
      <div className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel)]/85 p-2">
        <div className="flex min-w-0 items-center justify-between gap-1 px-0.5">
          <span className="inline-flex min-w-0 items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
            <EdgeIcon className="h-3.5 w-3.5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <span className="truncate">{t.edges[edge]}</span>
          </span>
          <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[var(--zark-text-muted)]">
            ({playersOnEdge.length}/{capacity})
          </span>
        </div>

        {playersOnEdge.map((p) => renderPlayerPill(p, 'compass'))}

        {claimable && (
          <button
            type="button"
            onClick={() => onClaimSeat(edge)}
            aria-label={`${t.lobby.sitHere} — ${t.edges[edge]}`}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] w-full items-center justify-center gap-1.5 whitespace-normal rounded-xl px-2.5 py-2 text-center text-xs font-extrabold leading-tight sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.lobby.sitHere}</span>
          </button>
        )}
      </div>
    );
  };

  // Single felt mat node mounted in exactly ONE layout branch per render
  const feltMatNode = (
    <div
      className={`zark-felt-mat relative flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-visible border-2 border-[var(--zark-felt-ring)] ${
        compactCenterRails ? 'rounded-[18px]' : 'rounded-3xl'
      }`}
    >
      <div
        className={`pointer-events-none absolute border-2 border-dashed border-[var(--zark-felt-ring)] ${
          compactCenterRails || effectiveMobileMode
            ? 'inset-[5px] rounded-[12px]'
            : 'inset-2 rounded-2xl'
        }`}
      />
      <div className="relative z-10 flex h-full min-h-0 w-full flex-1 flex-col">{children}</div>
    </div>
  );

  const orderedSeatedPlayers = CLOCKWISE_EDGES.flatMap((edge) => getEdgePlayers(edge));

  // Mode 3 rail visibility & dynamic CSS grid track computation (Empty-Rail Collapse)
  const northPlayers = getEdgePlayers('north');
  const southPlayers = getEdgePlayers('south');
  const westPlayers = getEdgePlayers('west');
  const eastPlayers = getEdgePlayers('east');

  const showNorth = !shouldCollapseEmptyRails || northPlayers.length > 0 || canClaimEdge('north');
  const showSouth = !shouldCollapseEmptyRails || southPlayers.length > 0 || canClaimEdge('south');
  const showWest = !shouldCollapseEmptyRails || westPlayers.length > 0 || canClaimEdge('west');
  const showEast = !shouldCollapseEmptyRails || eastPlayers.length > 0 || canClaimEdge('east');

  const sideRailTrack = compactCenterRails
    ? 'min(18vw, clamp(138px, 14.5vw, 200px))'
    : 'min(20vw, clamp(144px, 15vw, 210px))';
  const gridCols: string[] = [];
  if (showWest) gridCols.push(sideRailTrack);
  gridCols.push('minmax(0, 1fr)');
  if (showEast) gridCols.push(sideRailTrack);

  const gridRows: string[] = [];
  if (showNorth) gridRows.push('auto');
  gridRows.push('minmax(0, 1fr)');
  if (showSouth) gridRows.push('auto');

  const colSpan = gridCols.length;

  return (
    <div
      className={
        fullHeight
          ? `flex min-h-0 w-full min-w-0 flex-1 flex-col ${compactCenterRails ? 'gap-[6px]' : 'gap-2'}`
          : 'flex w-full min-w-0 flex-col gap-2.5 sm:gap-3'
      }
    >
      {isStripMode ? (
        <>
          {/* Mode 1: Compact Horizontal Scrollable Clockwise Seat Strip (Mobile In-Game) */}
          {orderedSeatedPlayers.length > 0 && (
            <div
              data-seat-strip="true"
              className="zark-panel zark-landscape-tight flex max-w-full min-w-0 shrink-0 items-center gap-1.5 overflow-x-auto overscroll-x-contain rounded-xl border-2 px-2 py-1"
            >
              {orderedSeatedPlayers.map((p) => renderPlayerPill(p, 'strip'))}
            </div>
          )}

          {/* Full-Width Carved Wooden Frame + Felt Mat */}
          <div
            className={`zark-wood-frame relative flex w-full min-w-0 flex-col rounded-2xl border-[2px] p-1 sm:rounded-[1.5rem] sm:p-1.5 ${
              fullHeight ? 'min-h-0 flex-1' : 'min-h-[200px] sm:min-h-[240px]'
            }`}
          >
            {feltMatNode}
          </div>
        </>
      ) : isMobileCompassMode ? (
        /* Mode 2: Zero-Overflow Mobile Compass Seat-Picker (North -> [West|East] -> Felt -> South) */
        <div
          data-mobile-compass="true"
          className={`zark-wood-frame relative flex w-full min-w-0 flex-col gap-2 rounded-2xl border-[3px] p-2 ${
            fullHeight ? 'min-h-0 flex-1' : ''
          }`}
        >
          {renderCompassEdgeCard('north')}
          <div className="grid min-w-0 grid-cols-2 gap-2">
            {renderCompassEdgeCard('west')}
            {renderCompassEdgeCard('east')}
          </div>
          <div className={`flex min-w-0 flex-col ${fullHeight ? 'min-h-[180px] flex-1' : 'min-h-[200px]'}`}>
            {feltMatNode}
          </div>
          {renderCompassEdgeCard('south')}
        </div>
      ) : (
        /* Mode 3: Desktop / Living-Room TV 4-Rail Carved Wooden Table with Empty-Rail Collapse */
        <div
          className={`zark-wood-frame relative grid w-full min-w-0 border-[3px] ${
            compactCenterRails
              ? 'gap-[4px] rounded-[18px] p-1'
              : 'gap-2 rounded-[1.5rem] p-1.5 sm:p-2'
          } ${
            fullHeight
              ? 'min-h-0 flex-1'
              : compact
                ? 'min-h-[340px]'
                : 'min-h-[480px] sm:min-h-[580px]'
          }`}
          style={{
            gridTemplateColumns: gridCols.join(' '),
            gridTemplateRows: gridRows.join(' '),
          }}
        >
          {showNorth && (
            <div
              style={{ gridColumn: `1 / span ${colSpan}` }}
              className={`flex min-w-0 items-center justify-center border border-[var(--zark-border)] bg-[var(--zark-panel)]/75 ${
                compactCenterRails
                  ? 'min-h-[42px] rounded-[12px] px-[8px] py-[3px]'
                  : 'min-h-[56px] rounded-2xl px-2.5 py-1.5'
              }`}
            >
              {renderEdgeDock('north', 'horizontal')}
            </div>
          )}

          {showWest && (
            <div
              className={`flex min-w-0 flex-col items-center justify-center border border-[var(--zark-border)] bg-[var(--zark-panel)]/75 ${
                compactCenterRails ? 'rounded-[14px] px-[6px] py-[6px]' : 'rounded-2xl px-2 py-2'
              } ${fullHeight ? 'min-h-0' : 'min-h-[170px]'}`}
            >
              {renderEdgeDock('west', 'vertical')}
            </div>
          )}

          {/* Center Classic Woven Baize Felt Mat */}
          {feltMatNode}

          {showEast && (
            <div
              className={`flex min-w-0 flex-col items-center justify-center border border-[var(--zark-border)] bg-[var(--zark-panel)]/75 ${
                compactCenterRails ? 'rounded-[14px] px-[6px] py-[6px]' : 'rounded-2xl px-2 py-2'
              } ${fullHeight ? 'min-h-0' : 'min-h-[170px]'}`}
            >
              {renderEdgeDock('east', 'vertical')}
            </div>
          )}

          {showSouth && (
            <div
              style={{ gridColumn: `1 / span ${colSpan}` }}
              className={`flex min-w-0 items-center justify-center border border-[var(--zark-border)] bg-[var(--zark-panel)]/75 ${
                compactCenterRails
                  ? 'min-h-[42px] rounded-[12px] px-[8px] py-[3px]'
                  : 'min-h-[56px] rounded-2xl px-2.5 py-1.5'
              }`}
            >
              {renderEdgeDock('south', 'horizontal')}
            </div>
          )}
        </div>
      )}

      {/* Spectators Strip */}
      {spectators.length > 0 && (
        <div className="zark-panel flex max-w-full min-w-0 shrink-0 flex-wrap items-center gap-2 rounded-2xl border-2 px-3 py-2 text-sm sm:px-4 sm:py-2.5">
          <span className="inline-flex items-center gap-1.5 font-bold text-[var(--zark-text-muted)]">
            <Eye className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            {t.lobby.spectatorsCount} ({spectators.length}):
          </span>
          {spectators.map((spec) => {
            const accent = getSeatAccent(spec.accentId);
            const isAway = spec.presence === 'away';
            return (
              <span
                key={spec.id}
                className="inline-flex min-w-0 max-w-full items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-alt)] px-3 py-1 text-sm font-bold text-[var(--zark-text)]"
                style={{ borderColor: accent.hex }}
              >
                <PlayerAvatarIcon avatarId={spec.avatarId} className="h-5 w-5 shrink-0" />
                <span className="max-w-[10rem] truncate">{spec.name}</span>
                {spec.id === currentPlayerId && (
                  <span className="shrink-0 rounded-md bg-[var(--zark-accent)] px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-[var(--zark-accent-text)]">
                    {t.lobby.youBadge}
                  </span>
                )}
                {isAway && (
                  <button
                    type="button"
                    onClick={() => onRemovePlayer(spec.id)}
                    title={t.ux.removeAwayPlayer}
                    aria-label={`${t.ux.removeAwayPlayer}: ${spec.name}`}
                    className="ml-1 inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] text-[var(--zark-danger)] transition hover:brightness-110"
                  >
                    <UserX className="h-4 w-4" aria-hidden="true" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
