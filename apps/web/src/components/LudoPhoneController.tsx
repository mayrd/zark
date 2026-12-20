import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Dices,
  Eye,
  RefreshCw,
  Sparkles,
  Swords,
  Trophy,
  Users,
  UserX,
  X,
} from 'lucide-react';
import {
  LUDO_CORNER_META,
  type DiceState,
  type LudoBoardState,
  type LudoCorner,
  type RoomPlayer,
  type TableEdge,
} from '@zark/shared';
import { useOptionalAppActions } from '../hooks/useAppActions';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';
import {
  LUDO_CORNER_STYLE,
  getLudoCornerLabel,
  resolveLudoWinnerCorner,
} from './LudoBoardSurface';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

export interface LudoPhoneControllerProps {
  ludo: LudoBoardState;
  dice: DiceState;
  currentPlayer: RoomPlayer | null;
  players?: RoomPlayer[];
  turnPlayerId: string | null;
  /** Compact docked layout when paired with LudoBoardSurface on phones (Split / Landscape) */
  docked?: boolean;
  turnPulseActive?: boolean;
  onClaimSeat?: (edge: TableEdge) => void;
  onLeaveSeat?: () => void;
  onRemovePlayer?: (playerId: string) => void;
  onNewRound?: () => void;
  onRollDice: () => void;
  onMovePawn: (pawnId: string) => void;
  onAdvanceTurn: () => void;
}

const SEAT_EDGES: readonly { edge: TableEdge; Icon: typeof ArrowUp }[] = [
  { edge: 'north', Icon: ArrowUp },
  { edge: 'east', Icon: ArrowRight },
  { edge: 'south', Icon: ArrowDown },
  { edge: 'west', Icon: ArrowLeft },
] as const;

export function LudoPhoneController({
  ludo,
  dice,
  currentPlayer,
  players,
  turnPlayerId,
  docked = false,
  turnPulseActive = false,
  onClaimSeat,
  onLeaveSeat,
  onRemovePlayer,
  onNewRound,
  onRollDice,
  onMovePawn,
  onAdvanceTurn,
}: LudoPhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const appActions = useOptionalAppActions();
  const seatDialogTitleId = useId();

  const swipeStartYRef = useRef<number | null>(null);
  const swipeCapturedRef = useRef(false);
  const lastSwipeRollAtRef = useRef<number>(0);
  const [swipeDy, setSwipeDy] = useState(0);
  const [seatSheetOpen, setSeatSheetOpen] = useState(false);

  const effectiveClaimSeat = onClaimSeat ?? appActions?.claimSeat;
  const effectiveLeaveSeat = onLeaveSeat ?? appActions?.leaveSeat;
  const effectiveRemovePlayer = onRemovePlayer ?? appActions?.removePlayer;

  const roster = useMemo(
    () => players ?? (currentPlayer ? [currentPlayer] : []),
    [players, currentPlayer],
  );
  const playerMap = useMemo(() => new Map(roster.map((p) => [p.id, p])), [roster]);
  const awayPlayers = useMemo(() => roster.filter((p) => p.presence === 'away'), [roster]);

  const hasAnySeatedOwner = LUDO_CORNER_META.some((m) => ludo.corners[m.corner] !== null);
  const resolvedActiveCorner: LudoCorner =
    ludo.activeCorner ??
    (turnPlayerId
      ? (LUDO_CORNER_META.find((m) => ludo.corners[m.corner] === turnPlayerId)?.corner ?? 0)
      : 0);

  const myCornerMeta = currentPlayer
    ? (LUDO_CORNER_META.find((m) => ludo.corners[m.corner] === currentPlayer.id) ?? null)
    : null;

  // Controlled corner: own corner when seated, active corner in 0-player local demo, null when spectating seated match
  const controlledCorner: LudoCorner | null = myCornerMeta
    ? myCornerMeta.corner
    : !hasAnySeatedOwner
      ? resolvedActiveCorner
      : null;

  const controlledPawns = useMemo(
    () =>
      controlledCorner !== null
        ? ludo.pawns.filter((p) => p.corner === controlledCorner)
        : [],
    [controlledCorner, ludo.pawns],
  );
  const validMoveMap = useMemo(
    () => new Map(ludo.validMoves.map((m) => [m.pawnId, m])),
    [ludo.validMoves],
  );

  // Winner resolution (never leaks raw 'corner-0'..'corner-3')
  const resolvedWinnerCorner = resolveLudoWinnerCorner(ludo);
  const hasWinner = resolvedWinnerCorner !== null || Boolean(ludo.winnerPlayerId);
  const winnerOwnerId =
    resolvedWinnerCorner !== null ? ludo.corners[resolvedWinnerCorner] : ludo.winnerPlayerId;
  const winnerPlayer = winnerOwnerId ? (playerMap.get(winnerOwnerId) ?? null) : null;
  const winnerDisplayName =
    winnerPlayer?.name ??
    (resolvedWinnerCorner !== null
      ? getLudoCornerLabel(resolvedWinnerCorner, t)
      : t.board.winnerBanner);

  // Turn display & colors
  const isMyTurn = Boolean(currentPlayer && turnPlayerId === currentPlayer.id);
  const activeOwnerId = ludo.corners[resolvedActiveCorner];
  const activeTurnPlayer =
    (turnPlayerId ? playerMap.get(turnPlayerId) : null) ??
    (activeOwnerId ? playerMap.get(activeOwnerId) : null) ??
    null;
  const activeTurnName = activeTurnPlayer?.name ?? getLudoCornerLabel(resolvedActiveCorner, t);

  const displayCorner: LudoCorner = controlledCorner ?? resolvedActiveCorner;
  const displayColors = LUDO_CORNER_STYLE[displayCorner];
  const activeColors = LUDO_CORNER_STYLE[resolvedActiveCorner];

  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;

  // Bonus Roll callout (suppresses false positives on auto-skipped 0-move rolls)
  const prevRollNonceRef = useRef<number>(dice.rollNonce);
  const [autoSkippedRollNonce, setAutoSkippedRollNonce] = useState<number | null>(null);

  useEffect(() => {
    if (dice.rollNonce !== prevRollNonceRef.current) {
      prevRollNonceRef.current = dice.rollNonce;
      setAutoSkippedRollNonce(dice.rollUsed ? dice.rollNonce : null);
    }
  }, [dice.rollNonce, dice.rollUsed]);

  const isNewAutoSkippedRoll = dice.rollNonce !== prevRollNonceRef.current && dice.rollUsed;
  const showBonusRoll =
    !hasWinner &&
    dice.activeRollValue === 6 &&
    !isNewAutoSkippedRoll &&
    autoSkippedRollNonce !== dice.rollNonce &&
    (dice.rollUsed || ludo.validMoves.length > 0);

  // Captured! callout (strictly compares server timestamp; immune to clock skew & mount replays)
  const lastSeenCaptureAtRef = useRef<number | null>(ludo.lastCapture?.at ?? null);
  const captureTimerRef = useRef<number | null>(null);
  const [showCapturedBanner, setShowCapturedBanner] = useState(false);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const captureAt = ludo.lastCapture?.at ?? null;
    if (captureAt === null) {
      lastSeenCaptureAtRef.current = null;
      setShowCapturedBanner(false);
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
        captureTimerRef.current = null;
      }
      return;
    }
    if (captureAt !== lastSeenCaptureAtRef.current) {
      lastSeenCaptureAtRef.current = captureAt;
      setShowCapturedBanner(true);
      if (captureTimerRef.current !== null) {
        window.clearTimeout(captureTimerRef.current);
      }
      captureTimerRef.current = window.setTimeout(() => {
        captureTimerRef.current = null;
        setShowCapturedBanner(false);
      }, 3500);
    }
  }, [ludo.lastCapture?.at]);

  // Escape dismissal for Seat / Away / Spectate Dialog (capture phase matching M2/M4 pattern)
  useEffect(() => {
    if (!seatSheetOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setSeatSheetOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [seatSheetOpen]);

  const triggerRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(18);
    }
    onRollDice();
  };

  const triggerRollFromClick = () => {
    if (performance.now() - lastSwipeRollAtRef.current <= 250) return;
    triggerRoll();
  };

  const handleDiePadPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipeStartYRef.current = e.clientY;
    swipeCapturedRef.current = false;
    setSwipeDy(0);
  };

  const handleDiePadPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const rawDy = e.clientY - swipeStartYRef.current;
    if (rawDy < -12 && !swipeCapturedRef.current) {
      swipeCapturedRef.current = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
    if (swipeCapturedRef.current) {
      const clampedDy = Math.min(0, Math.max(-70, rawDy));
      setSwipeDy(clampedDy);
    }
  };

  const handleDiePadPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    const hadCapture = swipeCapturedRef.current;
    swipeStartYRef.current = null;
    swipeCapturedRef.current = false;
    setSwipeDy(0);

    if (hadCapture) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }

    // Trigger roll on genuine upward swipe only; clicks/keyboard are handled natively by DieFace & Roll button
    if (dy <= -36) {
      lastSwipeRollAtRef.current = performance.now();
      triggerRoll();
    }
  };

  const handleDiePadPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    const hadCapture = swipeCapturedRef.current;
    swipeStartYRef.current = null;
    swipeCapturedRef.current = false;
    setSwipeDy(0);
    if (hadCapture) {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
    }
  };

  const hasSeatControls = Boolean(
    effectiveClaimSeat || effectiveLeaveSeat || (awayPlayers.length > 0 && effectiveRemovePlayer),
  );

  const turnStatusLabel = hasWinner
    ? `${winnerDisplayName} — ${t.board.winnerBanner}`
    : isMyTurn
      ? t.ux.yourTurn
      : `${activeTurnName} · ${t.ux.playerTurn}`;

  const seatDialog =
    seatSheetOpen && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-sm"
            onClick={() => setSeatSheetOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={seatDialogTitleId}
              data-ludo-seat-dialog="true"
              onClick={(e) => e.stopPropagation()}
              className="zark-panel max-h-[85dvh] w-[min(24rem,calc(100vw-24px))] overflow-y-auto rounded-3xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-[var(--zark-border)] pb-3">
                <h3
                  id={seatDialogTitleId}
                  className="font-display text-lg font-bold text-[var(--zark-text)]"
                >
                  {t.ux.seatControls}
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    setSeatSheetOpen(false);
                  }}
                  aria-label={t.ux.closeDialog}
                  className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <p className="mt-3 text-sm font-semibold text-[var(--zark-text-muted)]">
                {currentPlayer?.seat
                  ? `${t.tabletop.seatedAt}: ${t.edges[currentPlayer.seat.edge]}`
                  : t.ux.spectateLabel}
              </p>

              {effectiveClaimSeat && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {SEAT_EDGES.map(({ edge, Icon }) => {
                    const isCurrentEdge = currentPlayer?.seat?.edge === edge;
                    return (
                      <button
                        key={edge}
                        type="button"
                        aria-pressed={isCurrentEdge}
                        onClick={() => {
                          play('tap');
                          effectiveClaimSeat(edge);
                          setSeatSheetOpen(false);
                        }}
                        className={`btn-tactile inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-2xl px-3 py-2 text-sm font-extrabold ${
                          isCurrentEdge ? 'btn-tactile-gold' : 'btn-tactile-surface'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{t.edges[edge]}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {currentPlayer?.seat && effectiveLeaveSeat && (
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    effectiveLeaveSeat();
                    setSeatSheetOpen(false);
                  }}
                  className="btn-tactile btn-tactile-surface mt-3 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                >
                  <Eye className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                  <span>{t.ux.spectateLabel}</span>
                </button>
              )}

              {awayPlayers.length > 0 && effectiveRemovePlayer && (
                <div className="mt-4 border-t border-[var(--zark-border)] pt-3">
                  <div className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--zark-text-muted)]">
                    {t.ux.awayBadge}
                  </div>
                  <div className="space-y-2">
                    {awayPlayers.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <PlayerAvatarIcon avatarId={p.avatarId} className="h-7 w-7 shrink-0" />
                          <span className="truncate text-sm font-bold text-[var(--zark-text)]">
                            {p.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            play('tap');
                            effectiveRemovePlayer(p.id);
                          }}
                          aria-label={`${t.ux.removeAwayPlayer}: ${p.name}`}
                          className="btn-tactile flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl border-2 border-b-4 border-[#881337] bg-[#be123c] text-white shadow-[0_6px_18px_rgba(159,18,57,0.34)] hover:brightness-105"
                          style={{
                            background: 'linear-gradient(180deg, #be123c 0%, #9f1239 100%)',
                          }}
                        >
                          <UserX className="h-5 w-5" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  // --- COMPACT DOCKED MODE (Phones-Only Split & Compact Landscape) ---
  if (docked) {
    return (
      <>
        <section
          data-ludo-controller="docked"
          className="zark-panel relative shrink-0 overflow-hidden rounded-2xl border-2 p-2.5"
          style={{
            borderColor: isMyTurn ? displayColors.fill : 'var(--zark-border-strong)',
            boxShadow: isMyTurn ? `0 0 24px ${displayColors.glow}` : undefined,
          }}
        >
          {/* Top Team Ribbon */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-1.5"
            style={{ backgroundColor: displayColors.pillBg }}
          />

          {/* Row 1: Turn Status + Callouts + Seat Button */}
          <div className="mt-1 flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 shadow-sm"
                style={{
                  backgroundColor: activeColors.pillBg,
                  borderColor: activeColors.border,
                }}
              >
                {activeTurnPlayer ? (
                  <PlayerAvatarIcon avatarId={activeTurnPlayer.avatarId} className="h-7 w-7" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border-2 border-white/80"
                    style={{ backgroundColor: activeColors.light }}
                  />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    data-ludo-turn-banner="true"
                    data-turn-pulse={turnPulseActive && isMyTurn && !hasWinner ? 'true' : undefined}
                    className={`inline-flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-extrabold shadow-sm ${
                      turnPulseActive && isMyTurn && !hasWinner ? 'zark-turn-pulse' : ''
                    }`}
                    style={
                      hasWinner
                        ? { backgroundColor: '#f59e0b', color: '#1c130b' }
                        : {
                            backgroundColor: activeColors.pillBg,
                            color: activeColors.pillText,
                          }
                    }
                  >
                    {hasWinner ? (
                      <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                    )}
                    <span className="truncate">{turnStatusLabel}</span>
                  </span>

                  <span className="truncate text-xs font-bold text-[var(--zark-text-muted)]">
                    {getLudoCornerLabel(displayCorner, t)}
                  </span>
                </div>

                {(showCapturedBanner ||
                  showBonusRoll ||
                  (activeRoll !== null && ludo.validMoves.length === 0 && !hasWinner)) && (
                  <div role="status" aria-live="polite" className="mt-1 flex flex-wrap gap-1">
                    {showCapturedBanner ? (
                      <span
                        data-ludo-callout="captured"
                        className="inline-flex items-center gap-1 rounded-full bg-[#be123c] px-2.5 py-0.5 text-[11px] font-extrabold text-white"
                      >
                        <Swords className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{t.ux.capturedBanner}</span>
                      </span>
                    ) : showBonusRoll ? (
                      <span
                        data-ludo-callout="bonus"
                        className="inline-flex items-center gap-1 rounded-full bg-[#047857] px-2.5 py-0.5 text-[11px] font-extrabold text-white"
                      >
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{t.ux.bonusRollBanner}</span>
                      </span>
                    ) : (
                      <span className="rounded-xl border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-2 py-0.5 text-xs font-bold text-[var(--zark-text)]">
                        {t.board.noValidMoves}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {hasSeatControls && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setSeatSheetOpen(true);
                }}
                aria-label={t.ux.seatControls}
                className="btn-tactile btn-tactile-surface relative inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1 rounded-xl px-2.5 text-xs font-extrabold"
              >
                <Users className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span>{t.ux.shortSeat}</span>
                {awayPlayers.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#be123c] px-1 text-[10px] font-black text-white"
                  >
                    {awayPlayers.length}
                  </span>
                )}
              </button>
            )}
          </div>

          {/* Row 2: Swipe-Up Die + Primary Roll CTA + Next Turn / New Round */}
          <div
            onPointerDown={handleDiePadPointerDown}
            onPointerMove={handleDiePadPointerMove}
            onPointerUp={handleDiePadPointerUp}
            onPointerCancel={handleDiePadPointerCancel}
            className="mt-2 flex flex-wrap touch-pan-x items-center gap-2"
          >
            <div
              className="shrink-0"
              style={{
                transform: `translateY(${swipeDy * 0.45}px) scale(${swipeDy < -20 ? 1.08 : 1})`,
                transition: swipeDy === 0 ? 'transform 160ms ease-out' : 'none',
              }}
            >
              <DieFace
                value={dieValue}
                size="sm"
                customSize="56px"
                accentHex={displayColors.fill}
                rollKey={dice.rollNonce}
                onClick={triggerRollFromClick}
              />
            </div>

            <button
              type="button"
              onClick={triggerRollFromClick}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] flex-[1_1_112px] max-w-full items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal sm:text-base"
            >
              <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.board.rollDie}</span>
            </button>

            {hasWinner && onNewRound ? (
              <button
                type="button"
                onClick={() => {
                  play('shuffle');
                  onNewRound();
                }}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[56px] min-w-[48px] max-w-full shrink-0 items-center justify-center gap-1 rounded-2xl px-3 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal"
              >
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.assisted.newRound}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onAdvanceTurn();
                }}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[56px] min-w-[48px] max-w-full shrink-0 items-center justify-center gap-1 rounded-2xl px-3 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal"
              >
                <span>{t.assisted.nextTurn}</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Row 3: Compact 2x2 Pawn Action Chips OR Spectator Callout */}
          {controlledPawns.length > 0 ? (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {controlledPawns.map((pawn) => {
                const pawnColors = LUDO_CORNER_STYLE[pawn.corner];
                const move = validMoveMap.get(pawn.id);
                const statusText =
                  pawn.pos.kind === 'home'
                    ? t.board.statusHome
                    : pawn.pos.kind === 'finish'
                      ? `${t.board.statusFinish} #${pawn.pos.slot + 1}`
                      : `#${pawn.pos.index + 1}`;

                const actionLabel = move
                  ? move.willCapture
                    ? t.board.actionCapture
                    : move.isExitHome
                      ? t.board.actionExitHome
                      : move.isEnterFinish
                        ? t.board.actionFinish
                        : `+${activeRoll ?? dieValue}`
                  : null;

                return (
                  <button
                    key={pawn.id}
                    type="button"
                    onClick={() => {
                      play(move?.willCapture ? 'capture' : 'pawn');
                      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                        navigator.vibrate?.(16);
                      }
                      onMovePawn(pawn.id);
                    }}
                    className={`btn-tactile flex min-h-[48px] min-w-0 items-center justify-between gap-1.5 rounded-xl border-2 px-2 py-1.5 text-left transition ${
                      move
                        ? 'cursor-pointer bg-[var(--zark-panel-solid)] hover:brightness-105'
                        : 'cursor-pointer border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/75 hover:brightness-105'
                    }`}
                    style={
                      move
                        ? {
                            borderColor: pawnColors.fill,
                            boxShadow: `0 4px 12px ${pawnColors.glow}`,
                          }
                        : undefined
                    }
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="font-display flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-current/40 text-xs font-black shadow-sm"
                        style={{
                          backgroundColor: pawnColors.pillBg,
                          color: pawnColors.pillText,
                        }}
                      >
                        {pawn.pawnIndex + 1}
                      </span>
                      <span className="truncate text-xs font-bold text-[var(--zark-text)]">
                        {move ? `${t.board.pawnLabel} ${pawn.pawnIndex + 1}` : statusText}
                      </span>
                    </div>

                    {move && actionLabel ? (
                      <span
                        className="inline-flex max-w-[55%] shrink-0 items-center gap-1 truncate rounded-lg px-2 py-0.5 text-[11px] font-extrabold shadow-sm"
                        style={{
                          backgroundColor: move.willCapture ? '#be123c' : pawnColors.pillBg,
                          color: move.willCapture ? '#ffffff' : pawnColors.pillText,
                        }}
                      >
                        {move.willCapture ? (
                          <Swords className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : move.isEnterFinish ? (
                          <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />
                        ) : null}
                        <span className="truncate">{actionLabel}</span>
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--zark-text-muted)]">
                        {t.board.freeStepBadge}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-1.5">
              <span className="min-w-0 truncate text-xs font-semibold text-[var(--zark-text-muted)]">
                {t.board.spectatingBoard}
              </span>
              {hasSeatControls && (
                <button
                  type="button"
                  onClick={() => {
                    play('tap');
                    setSeatSheetOpen(true);
                  }}
                  className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] shrink-0 items-center justify-center rounded-xl px-3.5 text-xs font-extrabold"
                >
                  {t.lobby.takeSeat}
                </button>
              )}
            </div>
          )}
        </section>
        {seatDialog}
      </>
    );
  }

  // --- UNDOCKED FULL CONTROLLER MODE (Paired with Center Screen TV) ---
  return (
    <>
      <section
        data-ludo-controller="full"
        className="zark-panel relative shrink-0 overflow-hidden rounded-3xl border-[3px] p-3 sm:p-4"
        style={{
          borderColor: isMyTurn ? displayColors.fill : 'var(--zark-border-strong)',
          boxShadow: isMyTurn ? `0 0 32px ${displayColors.glow}` : undefined,
        }}
      >
        {/* Top Team Ribbon */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-2"
          style={{ backgroundColor: displayColors.pillBg }}
        />

        {/* Header with Avatar, Turn Pill, Seats & Next Turn */}
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 shadow-md"
              style={{
                backgroundColor: displayColors.pillBg,
                borderColor: displayColors.border,
              }}
            >
              {currentPlayer ? (
                <PlayerAvatarIcon avatarId={currentPlayer.avatarId} className="h-9 w-9" />
              ) : (
                <span
                  aria-hidden="true"
                  className="h-5 w-5 rounded-full border-2 border-white/80"
                  style={{ backgroundColor: displayColors.light }}
                />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display truncate text-lg font-bold text-[var(--zark-text)]">
                  {currentPlayer?.name ?? getLudoCornerLabel(displayCorner, t)}
                </h2>
                <span
                  data-ludo-turn-banner="true"
                  data-turn-pulse={turnPulseActive && isMyTurn && !hasWinner ? 'true' : undefined}
                  className={`inline-flex max-w-full items-center gap-1 rounded-full px-3 py-0.5 text-xs font-extrabold shadow ${
                    turnPulseActive && isMyTurn && !hasWinner ? 'zark-turn-pulse' : ''
                  }`}
                  style={
                    hasWinner
                      ? { backgroundColor: '#f59e0b', color: '#1c130b' }
                      : {
                          backgroundColor: activeColors.pillBg,
                          color: activeColors.pillText,
                        }
                  }
                >
                  {hasWinner ? (
                    <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span className="truncate">{turnStatusLabel}</span>
                </span>
              </div>
              <p className="text-sm font-medium text-[var(--zark-text-muted)]">
                {controlledCorner !== null
                  ? `${getLudoCornerLabel(controlledCorner, t)} · ${t.board.swipeUpToRoll}`
                  : t.board.spectatingBoard}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasSeatControls && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setSeatSheetOpen(true);
                }}
                aria-label={t.ux.seatControls}
                className="btn-tactile btn-tactile-surface relative inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold"
              >
                <Users className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span>{t.ux.shortSeat}</span>
                {awayPlayers.length > 0 && (
                  <span
                    aria-hidden="true"
                    className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#be123c] px-1 text-[11px] font-black text-white"
                  >
                    {awayPlayers.length}
                  </span>
                )}
              </button>
            )}

            {hasWinner && onNewRound ? (
              <button
                type="button"
                onClick={() => {
                  play('shuffle');
                  onNewRound();
                }}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] max-w-full items-center gap-1.5 rounded-2xl px-4 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal"
              >
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.assisted.newRound}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onAdvanceTurn();
                }}
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] max-w-full items-center gap-1.5 rounded-2xl px-4 py-2 text-center text-sm font-extrabold leading-tight whitespace-normal"
              >
                <span>{t.assisted.nextTurn}</span>
                <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Giant Tactile Die Pad (Click, Keyboard Enter/Space, or Swipe Up to Roll!) */}
        <div
          onPointerDown={handleDiePadPointerDown}
          onPointerMove={handleDiePadPointerMove}
          onPointerUp={handleDiePadPointerUp}
          onPointerCancel={handleDiePadPointerCancel}
          className="mt-4 flex touch-pan-x select-none flex-col items-center justify-center gap-3.5 rounded-3xl border-[3px] border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-4 py-5 transition hover:border-[var(--zark-accent)]"
        >
          <div
            style={{
              transform: `translateY(${swipeDy * 0.55}px) scale(${swipeDy < -20 ? 1.08 : 1})`,
              transition: swipeDy === 0 ? 'transform 180ms ease-out' : 'none',
            }}
          >
            <DieFace
              value={dieValue}
              size="lg"
              accentHex={displayColors.fill}
              rollKey={dice.rollNonce}
              onClick={triggerRollFromClick}
            />
          </div>

          <button
            type="button"
            onClick={triggerRollFromClick}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] max-w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-center text-base font-extrabold leading-tight whitespace-normal sm:px-6"
          >
            <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span>{t.board.rollDie}</span>
          </button>

          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center gap-1.5 text-center"
          >
            <span className="font-display inline-flex items-center gap-1.5 text-sm font-bold text-[var(--zark-text-muted)]">
              <ArrowUp className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{t.board.swipeUpToRoll}</span>
            </span>
            {showCapturedBanner && (
              <span
                data-ludo-callout="captured"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#be123c] px-3.5 py-1 text-sm font-extrabold text-white shadow"
              >
                <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.capturedBanner}</span>
              </span>
            )}
            {showBonusRoll && (
              <span
                data-ludo-callout="bonus"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#047857] px-3.5 py-1 text-sm font-extrabold text-white shadow"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.bonusRollBanner}</span>
              </span>
            )}
            {activeRoll !== null && ludo.validMoves.length === 0 && !hasWinner && (
              <span className="rounded-xl border border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3 py-1 text-sm font-bold text-[var(--zark-text)]">
                {t.board.noValidMoves}
              </span>
            )}
          </div>
        </div>

        {/* 4 Giant Kid- & Elder-Friendly Pawn Action Cards OR Spectator Prompt */}
        {controlledPawns.length > 0 ? (
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {controlledPawns.map((pawn) => {
              const pawnColors = LUDO_CORNER_STYLE[pawn.corner];
              const move = validMoveMap.get(pawn.id);
              const statusText =
                pawn.pos.kind === 'home'
                  ? t.board.statusHome
                  : pawn.pos.kind === 'finish'
                    ? `${t.board.statusFinish} #${pawn.pos.slot + 1}`
                    : `${t.board.statusTrack} #${pawn.pos.index + 1}`;

              const actionLabel = move
                ? move.willCapture
                  ? t.board.actionCapture
                  : move.isExitHome
                    ? t.board.actionExitHome
                    : move.isEnterFinish
                      ? t.board.actionFinish
                      : `${t.board.actionMove} +${activeRoll ?? dieValue}`
                : null;

              return (
                <button
                  key={pawn.id}
                  type="button"
                  onClick={() => {
                    play(move?.willCapture ? 'capture' : 'pawn');
                    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                      navigator.vibrate?.(16);
                    }
                    onMovePawn(pawn.id);
                  }}
                  className={`btn-tactile flex min-h-[64px] min-w-0 items-center justify-between gap-2.5 rounded-2xl border-2 border-b-4 px-4 py-3 text-left transition ${
                    move
                      ? 'cursor-pointer bg-[var(--zark-panel-solid)] hover:brightness-105'
                      : 'cursor-pointer border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/75 hover:brightness-105'
                  }`}
                  style={
                    move
                      ? {
                          borderColor: pawnColors.fill,
                          boxShadow: `0 6px 18px ${pawnColors.glow}`,
                        }
                      : undefined
                  }
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="font-display flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-current/40 text-base font-black shadow"
                      style={{
                        backgroundColor: pawnColors.pillBg,
                        color: pawnColors.pillText,
                      }}
                    >
                      {pawn.pawnIndex + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-base font-extrabold text-[var(--zark-text)]">
                        {t.board.pawnLabel} {pawn.pawnIndex + 1}
                      </div>
                      <div className="truncate text-sm font-medium text-[var(--zark-text-muted)]">
                        {statusText}
                      </div>
                    </div>
                  </div>

                  {move && actionLabel ? (
                    <span
                      className="inline-flex max-w-[55%] shrink-0 items-center gap-1.5 truncate rounded-xl px-3 py-1.5 text-sm font-extrabold shadow"
                      style={{
                        backgroundColor: move.willCapture ? '#be123c' : pawnColors.pillBg,
                        color: move.willCapture ? '#ffffff' : pawnColors.pillText,
                      }}
                    >
                      {move.willCapture ? (
                        <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : move.isEnterFinish ? (
                        <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <Dices className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{actionLabel}</span>
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2.5 py-1 text-xs font-bold text-[var(--zark-text-muted)]">
                      {t.board.freeStepBadge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/75 px-4 py-3">
            <span className="text-sm font-semibold text-[var(--zark-text-muted)]">
              {t.board.spectatingBoard}
            </span>
            {hasSeatControls && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  setSeatSheetOpen(true);
                }}
                className="btn-tactile btn-tactile-gold min-h-[56px] rounded-2xl px-5 py-2 text-sm font-extrabold"
              >
                {t.lobby.takeSeat}
              </button>
            )}
          </div>
        )}
      </section>
      {seatDialog}
    </>
  );
}
