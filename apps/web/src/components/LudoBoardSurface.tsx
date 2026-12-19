import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ChevronRight, Dices, RefreshCw, Sparkles, Swords, Trophy } from 'lucide-react';
import {
  LUDO_CORNER_META,
  LUDO_FINISH_COORDS,
  LUDO_HOME_COORDS,
  LUDO_TRACK_COORDS,
  getLudoCoord,
  ludoPositionsEqual,
  type DiceState,
  type LudoBoardState,
  type LudoCorner,
  type LudoPawn,
  type LudoPosition,
  type RoomPlayer,
} from '@zark/shared';
import { QuickItemScaleButtons, useDisplayScale } from '../hooks/useDisplayScale';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import type { TranslationDict } from '../i18n/types';
import { ConfettiBurst } from './ConfettiBurst';
import { DieFace } from './DieFace';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

export interface LudoBoardSurfaceProps {
  ludo: LudoBoardState;
  dice: DiceState;
  players: RoomPlayer[];
  turnPlayerId: string | null;
  compact?: boolean;
  /** Hide top Roll/Next/NewRound toolbar, callouts & hint footer when paired with LudoPhoneController */
  hideControls?: boolean;
  /** Hide top toolbar & hint footer cleanly on Center Screen when Clean/Zen Mode is active */
  zenMode?: boolean;
  /** Render non-interactive 10-foot TV turn & winner HUD when passive TV mode is active */
  passiveTv?: boolean;
  /** Optional minimum square board size in px for scrollable portrait split containers */
  minBoardSize?: number;
  onRollDice: () => void;
  onMovePawn: (pawnId: string) => void;
  onDragPawn: (pawnId: string, target: LudoPosition) => void;
  onAdvanceTurn: () => void;
  onNewRound: () => void;
}

export interface LudoCornerVisualStyle {
  /** Vibrant board/glow accent */
  fill: string;
  /** WCAG AA+ background for pills, start cells, finish slots, pawn badges */
  pillBg: string;
  /** Guaranteed >= 5.38:1 foreground on pillBg across walnut/sunlit/midnight */
  pillText: string;
  /** High-contrast border against sunlit cream & dark walnut/midnight */
  border: string;
  dark: string;
  light: string;
  glow: string;
  softBg: string;
  /** Pawn radial gradient & numeral text color */
  pawnGradient: string;
  pawnText: string;
}

/** Rich classic wooden board-game team colors with WCAG AA+ contrast across all 3 themes */
export const LUDO_CORNER_STYLE: Record<LudoCorner, LudoCornerVisualStyle> = {
  0: {
    fill: '#e11d48',
    pillBg: '#be123c',
    pillText: '#ffffff',
    border: '#9f1239',
    dark: '#881337',
    light: '#fda4af',
    glow: 'rgba(225, 29, 72, 0.45)',
    softBg: 'rgba(225, 29, 72, 0.16)',
    pawnGradient: 'radial-gradient(circle at 32% 28%, #fda4af 0%, #e11d48 48%, #881337 100%)',
    pawnText: '#ffffff',
  },
  1: {
    fill: '#0284c7',
    pillBg: '#0369a1',
    pillText: '#ffffff',
    border: '#075985',
    dark: '#0c4a6e',
    light: '#7dd3fc',
    glow: 'rgba(2, 132, 199, 0.45)',
    softBg: 'rgba(2, 132, 199, 0.16)',
    pawnGradient: 'radial-gradient(circle at 32% 28%, #7dd3fc 0%, #0284c7 48%, #0c4a6e 100%)',
    pawnText: '#ffffff',
  },
  2: {
    fill: '#059669',
    pillBg: '#047857',
    pillText: '#ffffff',
    border: '#065f46',
    dark: '#064e3b',
    light: '#6ee7b7',
    glow: 'rgba(5, 150, 105, 0.45)',
    softBg: 'rgba(5, 150, 105, 0.16)',
    pawnGradient: 'radial-gradient(circle at 32% 28%, #6ee7b7 0%, #059669 48%, #064e3b 100%)',
    pawnText: '#ffffff',
  },
  3: {
    fill: '#d97706',
    pillBg: '#f59e0b',
    pillText: '#1c130b',
    border: '#92400e',
    dark: '#78350f',
    light: '#fde68a',
    glow: 'rgba(217, 119, 6, 0.45)',
    softBg: 'rgba(217, 119, 6, 0.20)',
    pawnGradient: 'radial-gradient(circle at 32% 28%, #fef08a 0%, #f59e0b 52%, #b45309 100%)',
    pawnText: '#1c130b',
  },
};

export function getLudoCornerLabel(corner: LudoCorner, t: TranslationDict): string {
  switch (corner) {
    case 0:
      return t.ux.cornerRed;
    case 1:
      return t.ux.cornerBlue;
    case 2:
      return t.ux.cornerGreen;
    case 3:
      return t.ux.cornerYellow;
  }
}

export function resolveLudoWinnerCorner(ludo: LudoBoardState): LudoCorner | null {
  if (
    ludo.winnerCorner === 0 ||
    ludo.winnerCorner === 1 ||
    ludo.winnerCorner === 2 ||
    ludo.winnerCorner === 3
  ) {
    return ludo.winnerCorner;
  }
  if (!ludo.winnerPlayerId) return null;
  const owned = LUDO_CORNER_META.find((c) => ludo.corners[c.corner] === ludo.winnerPlayerId);
  if (owned) return owned.corner;
  const match = /^corner-([0-3])$/.exec(ludo.winnerPlayerId);
  return match ? (Number(match[1]) as LudoCorner) : null;
}

interface PawnDragState {
  pointerId: number;
  pawn: LudoPawn;
  startClientX: number;
  startClientY: number;
  currentXNorm: number;
  currentYNorm: number;
  moved: boolean;
  nearestSlot: LudoPosition | null;
}

const GRID_SIZE = 11;
const BOARD_PAD_PCT = 3.5;
const BOARD_SPAN_PCT = 100 - BOARD_PAD_PCT * 2;

function cellCenterPct(col: number, row: number): { x: number; y: number } {
  return {
    x: BOARD_PAD_PCT + ((col + 0.5) / GRID_SIZE) * BOARD_SPAN_PCT,
    y: BOARD_PAD_PCT + ((row + 0.5) / GRID_SIZE) * BOARD_SPAN_PCT,
  };
}

function findNearestBoardSlot(
  normX: number,
  normY: number,
  pawnCorner: LudoCorner,
): LudoPosition | null {
  const col = ((normX * 100 - BOARD_PAD_PCT) / BOARD_SPAN_PCT) * GRID_SIZE - 0.5;
  const row = ((normY * 100 - BOARD_PAD_PCT) / BOARD_SPAN_PCT) * GRID_SIZE - 0.5;

  let bestPos: LudoPosition | null = null;
  let bestDist = 1.15;

  LUDO_TRACK_COORDS.forEach((coord, index) => {
    const dist = Math.hypot(coord.col - col, coord.row - row);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = { kind: 'track', index };
    }
  });

  LUDO_HOME_COORDS[pawnCorner].forEach((coord, slot) => {
    const dist = Math.hypot(coord.col - col, coord.row - row);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = { kind: 'home', slot };
    }
  });

  LUDO_FINISH_COORDS[pawnCorner].forEach((coord, slot) => {
    const dist = Math.hypot(coord.col - col, coord.row - row);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = { kind: 'finish', slot };
    }
  });

  return bestPos;
}

const START_ARROW_ROTATION: Record<LudoCorner, number> = {
  0: 0,
  1: 90,
  2: 180,
  3: 270,
};

export function LudoBoardSurface({
  ludo,
  dice,
  players,
  turnPlayerId,
  compact = false,
  hideControls = false,
  zenMode = false,
  passiveTv = false,
  minBoardSize,
  onRollDice,
  onMovePawn,
  onDragPawn,
  onAdvanceTurn,
  onNewRound,
}: LudoBoardSurfaceProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const { play } = useSound();
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<PawnDragState | null>(null);
  const [activeDrag, setActiveDrag] = useState<PawnDragState | null>(null);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const validMoveByPawn = useMemo(
    () => new Map(ludo.validMoves.map((m) => [m.pawnId, m])),
    [ludo.validMoves],
  );

  // Active corner & turn resolution (works identically for 0-player Center-Screen & seated matches)
  const resolvedActiveCorner: LudoCorner =
    ludo.activeCorner ??
    (turnPlayerId
      ? (LUDO_CORNER_META.find((c) => ludo.corners[c.corner] === turnPlayerId)?.corner ?? 0)
      : 0);
  const activeCornerColors = LUDO_CORNER_STYLE[resolvedActiveCorner];
  const activeCornerOwnerId = ludo.corners[resolvedActiveCorner];
  const activeTurnPlayer =
    (turnPlayerId ? playerMap.get(turnPlayerId) : null) ??
    (activeCornerOwnerId ? playerMap.get(activeCornerOwnerId) : null) ??
    null;
  const activeCornerLabel = getLudoCornerLabel(resolvedActiveCorner, t);
  const activeTurnLabel = activeTurnPlayer?.name ?? activeCornerLabel;

  // Winner resolution (never leaks raw 'corner-0'..'corner-3')
  const resolvedWinnerCorner = resolveLudoWinnerCorner(ludo);
  const hasWinner = resolvedWinnerCorner !== null || Boolean(ludo.winnerPlayerId);
  const winnerOwnerId =
    resolvedWinnerCorner !== null ? ludo.corners[resolvedWinnerCorner] : ludo.winnerPlayerId;
  const winnerPlayer = winnerOwnerId ? (playerMap.get(winnerOwnerId) ?? null) : null;
  const winnerCornerColors =
    resolvedWinnerCorner !== null ? LUDO_CORNER_STYLE[resolvedWinnerCorner] : null;
  const winnerDisplayName =
    winnerPlayer?.name ??
    (resolvedWinnerCorner !== null
      ? getLudoCornerLabel(resolvedWinnerCorner, t)
      : t.board.winnerBanner);

  // Play win fanfare once per win transition (both 0-player & seated modes)
  const winnerKey =
    resolvedWinnerCorner !== null ? `corner:${resolvedWinnerCorner}` : ludo.winnerPlayerId;
  const prevWinnerKeyRef = useRef<string | null>(winnerKey);

  useEffect(() => {
    if (winnerKey && winnerKey !== prevWinnerKeyRef.current) {
      play('win');
    }
    prevWinnerKeyRef.current = winnerKey;
  }, [winnerKey, play]);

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

  // Monotonic pawn & proportional center-die scaling across full 75%..200% range
  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;
  const clampedItemScale = Math.max(0.75, Math.min(2.0, itemScale));
  const pawnScale = Number((0.35 + 0.65 * clampedItemScale).toFixed(3));
  const centerDieCqw = Number(
    Math.max(7.2, Math.min(9.6, 6.9 + 1.35 * clampedItemScale)).toFixed(2),
  );
  const centerDieSize = `clamp(28px, ${centerDieCqw}cqw, 112px)`;

  const handleRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(16);
    }
    onRollDice();
  };

  const handlePawnPointerDown = (e: PointerEvent<HTMLElement>, pawn: LudoPawn) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();
    const board = boardRef.current;
    if (!board) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const coord = getLudoCoord(pawn.corner, pawn.pos);
    const state: PawnDragState = {
      pointerId: e.pointerId,
      pawn,
      startClientX: e.clientX,
      startClientY: e.clientY,
      currentXNorm: (coord.col + 0.5) / GRID_SIZE,
      currentYNorm: (coord.row + 0.5) / GRID_SIZE,
      moved: false,
      nearestSlot: null,
    };
    dragRef.current = state;
    setActiveDrag(state);
  };

  const handlePawnPointerMove = (e: PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    const board = boardRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !board) return;

    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const moved = drag.moved || Math.hypot(dx, dy) > 8;
    if (!moved) return;

    const rect = board.getBoundingClientRect();
    const normX = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(rect.width, 1)));
    const normY = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(rect.height, 1)));
    const nearestSlot = findNearestBoardSlot(normX, normY, drag.pawn.corner);

    const updated: PawnDragState = {
      ...drag,
      moved: true,
      currentXNorm: normX,
      currentYNorm: normY,
      nearestSlot,
    };
    dragRef.current = updated;
    setActiveDrag(updated);
  };

  const finishPawnPointer = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setActiveDrag(null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (cancelled) return;

    if (!drag.moved) {
      const move = validMoveByPawn.get(drag.pawn.id);
      if (move) {
        play(move.willCapture ? 'capture' : 'pawn');
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(16);
        }
        onMovePawn(drag.pawn.id);
      }
      return;
    }

    if (drag.nearestSlot) {
      play('pawn');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(14);
      }
      onDragPawn(drag.pawn.id, drag.nearestSlot);
    }
  };

  const handleTargetSlotTap = (targetPos: LudoPosition, corner?: LudoCorner) => {
    const matching = ludo.validMoves.find((m) => {
      if (!ludoPositionsEqual(m.target, targetPos)) return false;
      if (corner !== undefined) {
        return ludo.pawns.find((p) => p.id === m.pawnId)?.corner === corner;
      }
      return true;
    });
    if (matching) {
      play(matching.willCapture ? 'capture' : 'pawn');
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(16);
      }
      onMovePawn(matching.pawnId);
    }
  };

  return (
    <div
      className={
        minBoardSize
          ? 'flex w-full flex-1 flex-col'
          : 'flex h-full min-h-0 w-full flex-1 flex-col'
      }
    >
      <ConfettiBurst active={hasWinner} />

      {/* Big All-Ages Ludo Control Toolbar (hidden when paired with LudoPhoneController or in Zen Mode) */}
      {!hideControls && !zenMode && (
        <div
          data-ludo-toolbar="true"
          className="zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 px-3 py-2 backdrop-blur-md sm:px-3.5 sm:py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRoll}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-[56px] items-center gap-2 rounded-2xl px-5 py-2 text-[clamp(0.95rem,1.4vw,1.15rem)] font-extrabold"
            >
              <Dices className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span>{t.board.rollDie}</span>
            </button>

            {!hasWinner && (
              <span
                data-ludo-active-corner={resolvedActiveCorner}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-3.5 py-1.5 text-[clamp(0.875rem,1.2vw,1.05rem)] font-extrabold shadow-md"
                style={{
                  borderColor: activeCornerColors.border,
                  backgroundColor: activeCornerColors.pillBg,
                  color: activeCornerColors.pillText,
                }}
              >
                {activeTurnPlayer ? (
                  <PlayerAvatarIcon
                    avatarId={activeTurnPlayer.avatarId}
                    className="h-7 w-7 shrink-0"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 rounded-full border-2 border-current/70"
                    style={{ backgroundColor: activeCornerColors.light }}
                  />
                )}
                <span>
                  {t.assisted.turn}: {activeTurnLabel}
                </span>
              </span>
            )}

            {activeRoll !== null && ludo.validMoves.length === 0 && !hasWinner && (
              <span className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-3.5 py-2 text-sm font-bold text-[var(--zark-text)]">
                {t.board.noValidMoves}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                play('tap');
                onAdvanceTurn();
              }}
              className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <span>{t.assisted.nextTurn}</span>
              <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                play('shuffle');
                onNewRound();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold"
            >
              <RefreshCw
                className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <span>{t.assisted.newRound}</span>
            </button>

            {!compact && (
              <div className="hidden md:inline-flex">
                <QuickItemScaleButtons />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Passive TV Non-Interactive Turn Strip (zero dead buttons, 10-foot living-room clarity) */}
      {!hideControls && zenMode && passiveTv && !hasWinner && (
        <div
          data-ludo-passive-hud="true"
          className="pointer-events-none relative z-30 flex shrink-0 items-center justify-center gap-3 px-4 py-1.5"
        >
          <span
            data-ludo-active-corner={resolvedActiveCorner}
            className="inline-flex items-center gap-2 rounded-full border-2 px-4 py-1.5 text-[clamp(0.95rem,1.4vw,1.2rem)] font-extrabold shadow-lg"
            style={{
              borderColor: activeCornerColors.border,
              backgroundColor: activeCornerColors.pillBg,
              color: activeCornerColors.pillText,
            }}
          >
            {activeTurnPlayer ? (
              <PlayerAvatarIcon
                avatarId={activeTurnPlayer.avatarId}
                className="h-7 w-7 shrink-0"
              />
            ) : (
              <span
                aria-hidden="true"
                className="h-4 w-4 shrink-0 rounded-full border-2 border-current/70"
                style={{ backgroundColor: activeCornerColors.light }}
              />
            )}
            <span>
              {t.assisted.turn}: {activeTurnLabel}
            </span>
          </span>

          {activeRoll !== null && ludo.validMoves.length === 0 && (
            <span className="rounded-full border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-3.5 py-1.5 text-sm font-bold text-[var(--zark-text)] shadow-md">
              {t.board.noValidMoves}
            </span>
          )}
        </div>
      )}

      {/* Winner Celebration Banner (always visible when a corner or player wins) */}
      {hasWinner && (
        <div
          role="status"
          aria-live="polite"
          data-ludo-winner-banner="true"
          className={`relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 border-amber-500 bg-gradient-to-r from-amber-300 via-yellow-200 to-emerald-200 text-[#1e150b] shadow-lg ${
            compact ? 'px-3 py-2' : 'px-5 py-3'
          }`}
        >
          <div
            className={`font-display flex min-w-0 items-center gap-2.5 font-bold ${
              compact ? 'text-sm' : 'text-[clamp(1rem,1.6vw,1.35rem)]'
            }`}
          >
            <Trophy className="h-6 w-6 shrink-0 text-amber-800" aria-hidden="true" />
            {winnerPlayer ? (
              <PlayerAvatarIcon avatarId={winnerPlayer.avatarId} className="h-8 w-8 shrink-0" />
            ) : winnerCornerColors ? (
              <span
                aria-hidden="true"
                className="h-6 w-6 shrink-0 rounded-full border-2"
                style={{
                  backgroundColor: winnerCornerColors.pillBg,
                  borderColor: winnerCornerColors.border,
                }}
              />
            ) : null}
            <span className="truncate">
              {winnerDisplayName} — {t.board.winnerBanner}
            </span>
          </div>
          {passiveTv ? (
            <span className="rounded-2xl border-2 border-amber-700/35 bg-white/75 px-4 py-2 text-sm font-extrabold text-[#1e150b]">
              {t.ux.tvNewRoundFromPhoneHint}
            </span>
          ) : (
            <button
              type="button"
              onClick={() => {
                play('shuffle');
                onNewRound();
              }}
              className={`btn-tactile btn-tactile-emerald shrink-0 rounded-2xl px-4 py-2 font-extrabold ${
                compact ? 'min-h-[48px] text-sm' : 'min-h-[56px] px-5 text-base'
              }`}
            >
              {t.assisted.newRound}
            </button>
          )}
        </div>
      )}

      {/* Centered Carved Wooden 11x11 Ludo Board (Guaranteed 1:1 Square via Container Queries) */}
      <div
        className={
          compact
            ? `relative flex ${minBoardSize ? '' : 'min-h-0 '}flex-1 flex-col items-center justify-center p-[6px]`
            : 'relative flex min-h-0 flex-1 flex-col items-center justify-center p-2 sm:p-3'
        }
      >
        {/* Non-Blocking Expressive Callouts (Captured! / Rolled 6! Bonus Roll!) */}
        {!hideControls && (showCapturedBanner || showBonusRoll) && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute left-1/2 top-2 z-40 flex -translate-x-1/2 flex-wrap items-center justify-center gap-2"
          >
            {showCapturedBanner && (
              <span
                data-ludo-callout="captured"
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#fda4af] bg-[#be123c] px-4 py-1.5 text-[clamp(0.8rem,1.3vw,1rem)] font-extrabold text-white shadow-xl"
              >
                <Swords className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.capturedBanner}</span>
              </span>
            )}
            {showBonusRoll && (
              <span
                data-ludo-callout="bonus"
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#6ee7b7] bg-[#047857] px-4 py-1.5 text-[clamp(0.8rem,1.3vw,1rem)] font-extrabold text-white shadow-xl"
              >
                <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.bonusRollBanner}</span>
              </span>
            )}
          </div>
        )}

        <div
          className={`flex w-full flex-1 items-center justify-center ${
            minBoardSize ? '' : compact ? 'min-h-0' : 'min-h-[180px]'
          }`}
          style={{
            containerType: 'size',
            ...(minBoardSize ? { minHeight: `${minBoardSize}px` } : {}),
          }}
        >
          <div
            ref={boardRef}
            data-ludo-board="true"
            className={`relative aspect-square touch-none select-none border-[var(--zark-wood-border)] shadow-[0_18px_48px_rgba(0,0,0,0.48),inset_0_2px_4px_rgba(255,255,255,0.4)] ${
              compact ? 'rounded-[1.25rem] border-[3px]' : 'rounded-[1.75rem] border-4'
            }`}
            style={{
              background: 'var(--zark-board-bg)',
              width: 'min(100cqw, 100cqh)',
              height: 'min(100cqw, 100cqh)',
              containerType: 'inline-size',
            }}
          >
            {/* Decorative Inner Wooden Groove Frame */}
            <div className="pointer-events-none absolute inset-1.5 rounded-[1.35rem] border-2 border-[var(--zark-board-well-border)]/45" />

            {/* Corner Home Yard Plates with Inset Player Avatar + Nameplate */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = LUDO_CORNER_STYLE[meta.corner];
              const ownerId = ludo.corners[meta.corner];
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const isCornerTurn = !hasWinner && resolvedActiveCorner === meta.corner;
              const cornerHasPawns = ludo.pawns.some((p) => p.corner === meta.corner);
              const nameplateText =
                owner?.name ?? (cornerHasPawns ? getLudoCornerLabel(meta.corner, t) : null);

              const boxPos = {
                0: 'left-[2.2%] top-[2.2%]',
                1: 'right-[2.2%] top-[2.2%]',
                2: 'right-[2.2%] bottom-[2.2%]',
                3: 'left-[2.2%] bottom-[2.2%]',
              }[meta.corner];

              const nameplatePos = {
                0: 'top-[calc(100%+3px)] left-0',
                1: 'top-[calc(100%+3px)] right-0',
                2: 'bottom-[calc(100%+3px)] right-0',
                3: 'bottom-[calc(100%+3px)] left-0',
              }[meta.corner];

              return (
                <div
                  key={meta.corner}
                  data-ludo-corner-yard={meta.corner}
                  data-active-corner={isCornerTurn ? 'true' : 'false'}
                  className={`pointer-events-none absolute h-[20.5%] w-[20.5%] rounded-2xl border-[3px] transition-all ${boxPos}`}
                  style={{
                    borderColor: isCornerTurn ? cStyle.fill : `${cStyle.fill}88`,
                    backgroundColor: cStyle.softBg,
                    boxShadow: isCornerTurn ? `0 0 28px ${cStyle.glow}` : undefined,
                  }}
                >
                  {nameplateText && (
                    <div
                      data-ludo-nameplate={meta.corner}
                      className={`absolute flex max-w-[145%] items-center gap-[3px] whitespace-nowrap rounded-full border-2 px-[6px] py-[2px] font-extrabold shadow-md ${nameplatePos}`}
                      style={{
                        backgroundColor: cStyle.pillBg,
                        color: cStyle.pillText,
                        borderColor: isCornerTurn ? '#ffffff' : cStyle.border,
                        fontSize: 'clamp(9.5px, 2.15cqw, 15px)',
                        lineHeight: 1.15,
                      }}
                    >
                      {owner ? (
                        <span
                          className="inline-flex shrink-0 items-center justify-center"
                          style={{
                            width: 'clamp(13px, 2.9cqw, 22px)',
                            height: 'clamp(13px, 2.9cqw, 22px)',
                          }}
                        >
                          <PlayerAvatarIcon avatarId={owner.avatarId} className="h-full w-full" />
                        </span>
                      ) : (
                        <span
                          aria-hidden="true"
                          className="shrink-0 rounded-full border border-current/60"
                          style={{
                            width: 'clamp(8px, 1.8cqw, 13px)',
                            height: 'clamp(8px, 1.8cqw, 13px)',
                            backgroundColor: cStyle.light,
                          }}
                        />
                      )}
                      <span className="truncate">{nameplateText}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* 40 Outer Track Recessed Wells */}
            {LUDO_TRACK_COORDS.map((coord, index) => {
              const { x, y } = cellCenterPct(coord.col, coord.row);
              const startMeta = LUDO_CORNER_META.find((m) => m.startTrackIndex === index);
              const startColors = startMeta ? LUDO_CORNER_STYLE[startMeta.corner] : null;
              const targetPos: LudoPosition = { kind: 'track', index };
              const isValidTarget = ludo.validMoves.some((m) =>
                ludoPositionsEqual(m.target, targetPos),
              );
              const isDragTarget = Boolean(
                activeDrag?.nearestSlot && ludoPositionsEqual(activeDrag.nearestSlot, targetPos),
              );

              const wellStyle = {
                left: `${x}%`,
                top: `${y}%`,
                borderColor:
                  isDragTarget || isValidTarget
                    ? activeCornerColors.fill
                    : startColors
                      ? startColors.border
                      : 'var(--zark-board-well-border)',
                backgroundColor:
                  isDragTarget || isValidTarget
                    ? `${activeCornerColors.fill}44`
                    : startColors
                      ? startColors.pillBg
                      : 'var(--zark-board-well)',
                boxShadow:
                  isDragTarget || isValidTarget
                    ? `0 0 18px ${activeCornerColors.glow}, inset 0 1px 3px rgba(255,255,255,0.5)`
                    : 'inset 0 2px 4px rgba(0,0,0,0.16)',
              };

              const arrowContent = startMeta ? (
                <span
                  aria-hidden="true"
                  className="font-black leading-none"
                  style={{
                    color: startColors?.pillText ?? '#ffffff',
                    fontSize: 'clamp(9px, 2.1cqw, 16px)',
                    transform: `rotate(${START_ARROW_ROTATION[startMeta.corner]}deg)`,
                  }}
                >
                  ➜
                </span>
              ) : null;

              if (isValidTarget && !hideControls) {
                return (
                  <button
                    key={`track_${index}`}
                    type="button"
                    aria-label={`${t.board.statusTrack} #${index + 1}`}
                    onClick={() => handleTargetSlotTap(targetPos)}
                    className="absolute flex h-[6.8%] w-[6.8%] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 animate-pulse transition-all"
                    style={wellStyle}
                  >
                    {arrowContent}
                  </button>
                );
              }

              return (
                <div
                  key={`track_${index}`}
                  aria-hidden="true"
                  className={`pointer-events-none absolute flex h-[6.8%] w-[6.8%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-all ${
                    isValidTarget ? 'animate-pulse' : ''
                  }`}
                  style={wellStyle}
                >
                  {arrowContent}
                </div>
              );
            })}

            {/* Home Yard Wells (4 per corner) */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = LUDO_CORNER_STYLE[meta.corner];
              return LUDO_HOME_COORDS[meta.corner].map((coord, slot) => {
                const { x, y } = cellCenterPct(coord.col, coord.row);
                const pos: LudoPosition = { kind: 'home', slot };
                const isDragTarget = Boolean(
                  activeDrag?.pawn.corner === meta.corner &&
                    activeDrag.nearestSlot &&
                    ludoPositionsEqual(activeDrag.nearestSlot, pos),
                );
                return (
                  <div
                    key={`home_${meta.corner}_${slot}`}
                    aria-hidden="true"
                    className="pointer-events-none absolute h-[6.5%] w-[6.5%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-inner"
                    style={{
                      left: `${x}%`,
                      top: `${y}%`,
                      borderColor: isDragTarget ? '#ffffff' : cStyle.border,
                      backgroundColor: 'var(--zark-board-well)',
                    }}
                  />
                );
              });
            })}

            {/* Colored Numbered Finish Lanes */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = LUDO_CORNER_STYLE[meta.corner];
              return LUDO_FINISH_COORDS[meta.corner].map((coord, slot) => {
                const { x, y } = cellCenterPct(coord.col, coord.row);
                const targetPos: LudoPosition = { kind: 'finish', slot };
                const isValidTarget = ludo.validMoves.some(
                  (m) =>
                    ludoPositionsEqual(m.target, targetPos) &&
                    ludo.pawns.find((p) => p.id === m.pawnId)?.corner === meta.corner,
                );
                const isDragTarget = Boolean(
                  activeDrag?.pawn.corner === meta.corner &&
                    activeDrag.nearestSlot &&
                    ludoPositionsEqual(activeDrag.nearestSlot, targetPos),
                );

                const finishStyle = {
                  left: `${x}%`,
                  top: `${y}%`,
                  borderColor: isDragTarget || isValidTarget ? '#ffffff' : cStyle.border,
                  backgroundColor: cStyle.pillBg,
                  color: cStyle.pillText,
                  fontSize: 'clamp(9px, 2.1cqw, 16px)',
                  boxShadow: isValidTarget ? `0 0 18px ${cStyle.glow}` : undefined,
                };

                if (isValidTarget && !hideControls) {
                  return (
                    <button
                      key={`finish_${meta.corner}_${slot}`}
                      type="button"
                      aria-label={`${getLudoCornerLabel(meta.corner, t)} ${t.board.statusFinish} #${slot + 1}`}
                      onClick={() => handleTargetSlotTap(targetPos, meta.corner)}
                      className="font-display absolute flex h-[6.5%] w-[6.5%] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 font-black animate-pulse transition-all"
                      style={finishStyle}
                    >
                      {slot + 1}
                    </button>
                  );
                }

                return (
                  <div
                    key={`finish_${meta.corner}_${slot}`}
                    aria-hidden="true"
                    className={`font-display pointer-events-none absolute flex h-[6.5%] w-[6.5%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-black transition-all ${
                      isValidTarget ? 'animate-pulse' : ''
                    }`}
                    style={finishStyle}
                  >
                    {slot + 1}
                  </div>
                );
              });
            })}

            {/* Center Synced Interactive Ivory Die Hub (Proportionally sized with cqw + itemScale) */}
            <div
              data-ludo-center-die="true"
              className="absolute left-1/2 top-1/2 z-20 flex items-center justify-center"
              style={{ transform: 'translate(-50%, -50%)' }}
            >
              <DieFace
                value={dieValue}
                size="sm"
                customSize={centerDieSize}
                accentHex={activeCornerColors.fill}
                rollKey={dice.rollNonce}
                onClick={compact ? undefined : handleRoll}
              />
            </div>

            {/* 3D Sculpted Wooden-Toy Ludo Pawns */}
            {ludo.pawns.map((pawn) => {
              const cStyle = LUDO_CORNER_STYLE[pawn.corner];
              const isDraggingThis = activeDrag?.pawn.id === pawn.id && activeDrag.moved;
              const validMove = validMoveByPawn.get(pawn.id);

              const coord = getLudoCoord(pawn.corner, pawn.pos);
              const posPct = isDraggingThis
                ? { x: activeDrag.currentXNorm * 100, y: activeDrag.currentYNorm * 100 }
                : cellCenterPct(coord.col, coord.row);

              const pawnClassName = `font-display absolute flex h-[7.6%] w-[7.6%] touch-none items-center justify-center rounded-full border-2 font-black ${
                isDraggingThis
                  ? 'z-50 cursor-grabbing'
                  : validMove
                    ? 'pawn-ready z-30 cursor-pointer'
                    : 'z-20 cursor-grab'
              }`;
              const pawnStyle = {
                left: `${posPct.x}%`,
                top: `${posPct.y}%`,
                background: cStyle.pawnGradient,
                color: cStyle.pawnText,
                fontSize: `clamp(10px, ${(2.25 * pawnScale).toFixed(2)}cqw, 24px)`,
                borderColor: validMove || isDraggingThis ? '#fffbeb' : '#1c140f',
                boxShadow:
                  validMove || isDraggingThis
                    ? `0 6px 14px rgba(0,0,0,0.45), 0 0 0 3px ${cStyle.light}, 0 0 20px ${cStyle.glow}`
                    : '0 5px 9px rgba(0,0,0,0.45), inset 0 2px 3px rgba(255,255,255,0.45)',
                transform: `translate(-50%, -50%) scale(${
                  (isDraggingThis ? 1.18 : validMove ? 1.1 : 1) * pawnScale
                })`,
                transition: isDraggingThis
                  ? 'none'
                  : 'left 240ms cubic-bezier(0.22, 1, 0.36, 1), top 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease-out',
              };
              const pawnLabelContent = (
                <span
                  className={
                    cStyle.pawnText === '#1c130b'
                      ? 'drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]'
                      : 'drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]'
                  }
                >
                  {pawn.pawnIndex + 1}
                </span>
              );

              if (hideControls) {
                return (
                  <div
                    key={pawn.id}
                    data-pawn-id={pawn.id}
                    data-pawn-scale={pawnScale}
                    aria-hidden="true"
                    onPointerDown={(e) => handlePawnPointerDown(e, pawn)}
                    onPointerMove={handlePawnPointerMove}
                    onPointerUp={(e) => finishPawnPointer(e, false)}
                    onPointerCancel={(e) => finishPawnPointer(e, true)}
                    className={pawnClassName}
                    style={pawnStyle}
                  >
                    {pawnLabelContent}
                  </div>
                );
              }

              return (
                <button
                  key={pawn.id}
                  type="button"
                  data-pawn-id={pawn.id}
                  data-pawn-scale={pawnScale}
                  aria-label={`${getLudoCornerLabel(pawn.corner, t)} ${t.board.pawnLabel} ${pawn.pawnIndex + 1}`}
                  onPointerDown={(e) => handlePawnPointerDown(e, pawn)}
                  onPointerMove={handlePawnPointerMove}
                  onPointerUp={(e) => finishPawnPointer(e, false)}
                  onPointerCancel={(e) => finishPawnPointer(e, true)}
                  onKeyDown={(e: KeyboardEvent<HTMLButtonElement>) => {
                    if ((e.key === 'Enter' || e.key === ' ') && validMove) {
                      e.preventDefault();
                      play(validMove.willCapture ? 'capture' : 'pawn');
                      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                        navigator.vibrate?.(16);
                      }
                      onMovePawn(pawn.id);
                    }
                  }}
                  className={pawnClassName}
                  style={pawnStyle}
                >
                  {pawnLabelContent}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clear Elder-Friendly Hint Footer */}
      {!compact && !hideControls && !zenMode && (
        <div className="zark-panel flex shrink-0 items-center justify-center gap-2 border-t-2 px-4 py-2 text-sm font-semibold text-[var(--zark-text-muted)]">
          <Sparkles
            className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
            aria-hidden="true"
          />
          <span>{t.board.dragHint}</span>
        </div>
      )}
    </div>
  );
}
