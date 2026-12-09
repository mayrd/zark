import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ChevronRight, Dices, RefreshCw, Sparkles, Trophy } from 'lucide-react';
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
import { ConfettiBurst } from './ConfettiBurst';
import { DieFace } from './DieFace';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface LudoBoardSurfaceProps {
  ludo: LudoBoardState;
  dice: DiceState;
  players: RoomPlayer[];
  turnPlayerId: string | null;
  compact?: boolean;
  onRollDice: () => void;
  onMovePawn: (pawnId: string) => void;
  onDragPawn: (pawnId: string, target: LudoPosition) => void;
  onAdvanceTurn: () => void;
  onNewRound: () => void;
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

/** Rich classic wooden board-game team colors with high contrast in all 3 themes */
const CORNER_STYLE: Record<
  LudoCorner,
  { fill: string; dark: string; light: string; glow: string; softBg: string }
> = {
  0: {
    fill: '#e11d48',
    dark: '#881337',
    light: '#fda4af',
    glow: 'rgba(225, 29, 72, 0.45)',
    softBg: 'rgba(225, 29, 72, 0.16)',
  },
  1: {
    fill: '#0284c7',
    dark: '#0c4a6e',
    light: '#7dd3fc',
    glow: 'rgba(2, 132, 199, 0.45)',
    softBg: 'rgba(2, 132, 199, 0.16)',
  },
  2: {
    fill: '#059669',
    dark: '#064e3b',
    light: '#6ee7b7',
    glow: 'rgba(5, 150, 105, 0.45)',
    softBg: 'rgba(5, 150, 105, 0.16)',
  },
  3: {
    fill: '#d97706',
    dark: '#78350f',
    light: '#fde68a',
    glow: 'rgba(217, 119, 6, 0.45)',
    softBg: 'rgba(217, 119, 6, 0.18)',
  },
};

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
  const prevWinnerRef = useRef<string | null>(ludo.winnerPlayerId);
  const [activeDrag, setActiveDrag] = useState<PawnDragState | null>(null);

  useEffect(() => {
    if (ludo.winnerPlayerId && ludo.winnerPlayerId !== prevWinnerRef.current) {
      play('win');
    }
    prevWinnerRef.current = ludo.winnerPlayerId;
  }, [ludo.winnerPlayerId, play]);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const validMoveByPawn = useMemo(
    () => new Map(ludo.validMoves.map((m) => [m.pawnId, m])),
    [ludo.validMoves],
  );

  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;
  const pawnScale = Math.max(0.85, Math.min(1.55, itemScale));

  const activeTurnPlayer = turnPlayerId ? playerMap.get(turnPlayerId) : null;
  const activeCornerMeta = LUDO_CORNER_META.find(
    (c) => ludo.corners[c.corner] === turnPlayerId,
  );
  const activeCornerColors = CORNER_STYLE[activeCornerMeta?.corner ?? 0];
  const winnerPlayer = ludo.winnerPlayerId ? playerMap.get(ludo.winnerPlayerId) : null;

  const handleRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(16);
    }
    onRollDice();
  };

  const handlePawnPointerDown = (e: PointerEvent<HTMLButtonElement>, pawn: LudoPawn) => {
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

  const handlePawnPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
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

  const finishPawnPointer = (e: PointerEvent<HTMLButtonElement>, cancelled: boolean) => {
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
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      <ConfettiBurst active={Boolean(ludo.winnerPlayerId)} />

      {/* Big All-Ages Ludo Control Toolbar */}
      <div className="zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 px-3.5 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleRoll}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[50px] items-center gap-2 rounded-2xl px-5 py-2 text-base font-extrabold"
          >
            <Dices className="h-5 w-5" />
            {t.board.rollDie}
          </button>

          {activeTurnPlayer && (
            <span
              className="inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-3.5 py-1.5 text-sm font-extrabold text-white shadow-md"
              style={{
                borderColor: activeCornerColors.light,
                backgroundColor: activeCornerColors.fill,
              }}
            >
              <PlayerAvatarIcon avatarId={activeTurnPlayer.avatarId} className="h-7 w-7 shrink-0" />
              <span>
                {t.assisted.turn}: {activeTurnPlayer.name}
              </span>
            </span>
          )}

          {activeRoll !== null && ludo.validMoves.length === 0 && !ludo.winnerPlayerId && (
            <span className="rounded-2xl border-2 border-amber-400 bg-amber-500/20 px-3.5 py-2 text-sm font-bold text-[var(--zark-text)]">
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
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold"
          >
            {t.assisted.nextTurn}
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onNewRound();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold"
          >
            <RefreshCw className="h-4 w-4 text-[var(--zark-accent)]" />
            {t.assisted.newRound}
          </button>

          <QuickItemScaleButtons />
        </div>
      </div>

      {/* Winner Celebration Banner */}
      {ludo.winnerPlayerId && (
        <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 border-amber-400 bg-gradient-to-r from-amber-400 via-yellow-300 to-emerald-300 px-5 py-3 text-[#1e150b] shadow-lg">
          <div className="flex items-center gap-3 font-display text-lg font-bold">
            <Trophy className="h-7 w-7 text-amber-800" />
            {winnerPlayer && <PlayerAvatarIcon avatarId={winnerPlayer.avatarId} className="h-9 w-9" />}
            <span>
              {winnerPlayer?.name ?? ludo.winnerPlayerId} — {t.board.winnerBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={onNewRound}
            className="btn-tactile btn-tactile-emerald min-h-[48px] rounded-2xl px-5 py-2 text-base font-extrabold"
          >
            {t.assisted.newRound}
          </button>
        </div>
      )}

      {/* Centered Carved Wooden 11x11 Ludo Board (Guaranteed 1:1 Square via Container Queries) */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-3">
        <div
          className={
            compact
              ? 'flex w-full items-center justify-center'
              : 'flex h-full w-full items-center justify-center'
          }
          style={!compact ? { containerType: 'size' } : undefined}
        >
          <div
            ref={boardRef}
            className={`relative aspect-square touch-none select-none rounded-[1.75rem] border-4 border-[var(--zark-wood-border)] shadow-[0_18px_48px_rgba(0,0,0,0.48),inset_0_2px_4px_rgba(255,255,255,0.4)] ${
              compact ? 'w-full max-w-[380px]' : ''
            }`}
            style={{
              background: 'var(--zark-board-bg)',
              width: !compact ? 'min(100cqw, 100cqh)' : undefined,
              height: !compact ? 'min(100cqw, 100cqh)' : undefined,
            }}
          >
            {/* Decorative Inner Wooden Groove Frame */}
            <div className="pointer-events-none absolute inset-1.5 rounded-[1.35rem] border-2 border-[var(--zark-board-well-border)]/45" />

            {/* Corner Home Yard Plates with Player Avatar + Nameplate */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = CORNER_STYLE[meta.corner];
              const ownerId = ludo.corners[meta.corner];
              const owner = ownerId ? playerMap.get(ownerId) : null;
              const isCornerTurn = Boolean(ownerId && ownerId === turnPlayerId);

              const boxPos = {
                0: 'left-[2.2%] top-[2.2%]',
                1: 'right-[2.2%] top-[2.2%]',
                2: 'right-[2.2%] bottom-[2.2%]',
                3: 'left-[2.2%] bottom-[2.2%]',
              }[meta.corner];

              return (
                <div
                  key={meta.corner}
                  className={`pointer-events-none absolute h-[20.5%] w-[20.5%] rounded-2xl border-[3px] transition-all ${boxPos}`}
                  style={{
                    borderColor: isCornerTurn ? cStyle.fill : `${cStyle.fill}88`,
                    backgroundColor: cStyle.softBg,
                    boxShadow: isCornerTurn ? `0 0 28px ${cStyle.glow}` : undefined,
                  }}
                >
                  {owner && (
                    <div
                      className="absolute -bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border-2 border-white px-2 py-0.5 text-[11px] font-extrabold text-white shadow-md"
                      style={{ backgroundColor: cStyle.fill }}
                    >
                      <PlayerAvatarIcon avatarId={owner.avatarId} className="h-3.5 w-3.5 shrink-0" />
                      <span className="max-w-[74px] truncate">{owner.name}</span>
                    </div>
                  )}
                </div>
              );
            })}

            {/* 40 Outer Track Recessed Wells */}
            {LUDO_TRACK_COORDS.map((coord, index) => {
              const { x, y } = cellCenterPct(coord.col, coord.row);
              const startMeta = LUDO_CORNER_META.find((m) => m.startTrackIndex === index);
              const startColors = startMeta ? CORNER_STYLE[startMeta.corner] : null;
              const targetPos: LudoPosition = { kind: 'track', index };
              const isValidTarget = ludo.validMoves.some((m) =>
                ludoPositionsEqual(m.target, targetPos),
              );
              const isDragTarget = Boolean(
                activeDrag?.nearestSlot && ludoPositionsEqual(activeDrag.nearestSlot, targetPos),
              );

              return (
                <button
                  key={`track_${index}`}
                  type="button"
                  onClick={() => handleTargetSlotTap(targetPos)}
                  className={`absolute flex h-[6.8%] w-[6.8%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-all ${
                    isValidTarget ? 'cursor-pointer animate-pulse' : 'cursor-default'
                  }`}
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    borderColor:
                      isDragTarget || isValidTarget
                        ? activeCornerColors.fill
                        : startColors
                          ? startColors.fill
                          : 'var(--zark-board-well-border)',
                    backgroundColor:
                      isDragTarget || isValidTarget
                        ? `${activeCornerColors.fill}44`
                        : startColors
                          ? startColors.fill
                          : 'var(--zark-board-well)',
                    boxShadow:
                      isDragTarget || isValidTarget
                        ? `0 0 18px ${activeCornerColors.glow}, inset 0 1px 3px rgba(255,255,255,0.5)`
                        : 'inset 0 2px 4px rgba(0,0,0,0.16)',
                  }}
                >
                  {startMeta && (
                    <span
                      className="text-[11px] font-black leading-none text-white drop-shadow"
                      style={{
                        transform: `rotate(${START_ARROW_ROTATION[startMeta.corner]}deg)`,
                      }}
                    >
                      ➜
                    </span>
                  )}
                </button>
              );
            })}

            {/* Home Yard Wells (4 per corner) */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = CORNER_STYLE[meta.corner];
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
                    className="pointer-events-none absolute h-[6.5%] w-[6.5%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-inner"
                    style={{
                      left: `${x}%`,
                      top: `${y}%`,
                      borderColor: isDragTarget ? '#ffffff' : cStyle.fill,
                      backgroundColor: 'var(--zark-board-well)',
                    }}
                  />
                );
              });
            })}

            {/* Colored Numbered Finish Lanes */}
            {LUDO_CORNER_META.map((meta) => {
              const cStyle = CORNER_STYLE[meta.corner];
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

                return (
                  <button
                    key={`finish_${meta.corner}_${slot}`}
                    type="button"
                    onClick={() => handleTargetSlotTap(targetPos, meta.corner)}
                    className={`absolute flex h-[6.5%] w-[6.5%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 font-display text-[11px] font-black transition-all ${
                      isValidTarget ? 'cursor-pointer animate-pulse' : 'cursor-default'
                    }`}
                    style={{
                      left: `${x}%`,
                      top: `${y}%`,
                      borderColor: isDragTarget || isValidTarget ? '#ffffff' : cStyle.dark,
                      backgroundColor:
                        isDragTarget || isValidTarget ? cStyle.fill : `${cStyle.fill}cc`,
                      color: '#ffffff',
                      boxShadow: isValidTarget ? `0 0 18px ${cStyle.glow}` : undefined,
                    }}
                  >
                    {slot + 1}
                  </button>
                );
              });
            })}

            {/* Center Synced Interactive Ivory Die Hub (Proportionally sized to fit inside center cell) */}
            <div
              className="absolute left-1/2 top-1/2 z-20 flex h-[10.5%] w-[10.5%] items-center justify-center"
              style={{ transform: 'translate(-50%, -50%)' }}
            >
              <div style={{ transform: 'scale(0.68)' }}>
                <DieFace
                  value={dieValue}
                  size="sm"
                  accentHex={activeCornerColors.fill}
                  rollKey={dice.rollNonce}
                  onClick={handleRoll}
                />
              </div>
            </div>

            {/* 3D Sculpted Wooden-Toy Ludo Pawns */}
            {ludo.pawns.map((pawn) => {
              const cStyle = CORNER_STYLE[pawn.corner];
              const isDraggingThis = activeDrag?.pawn.id === pawn.id && activeDrag.moved;
              const validMove = validMoveByPawn.get(pawn.id);

              const coord = getLudoCoord(pawn.corner, pawn.pos);
              const posPct = isDraggingThis
                ? { x: activeDrag.currentXNorm * 100, y: activeDrag.currentYNorm * 100 }
                : cellCenterPct(coord.col, coord.row);

              return (
                <button
                  key={pawn.id}
                  type="button"
                  onPointerDown={(e) => handlePawnPointerDown(e, pawn)}
                  onPointerMove={handlePawnPointerMove}
                  onPointerUp={(e) => finishPawnPointer(e, false)}
                  onPointerCancel={(e) => finishPawnPointer(e, true)}
                  className={`absolute flex h-[7.6%] w-[7.6%] touch-none items-center justify-center rounded-full border-2 font-display text-xs font-black text-white ${
                    isDraggingThis
                      ? 'z-50 cursor-grabbing'
                      : validMove
                        ? 'pawn-ready z-30 cursor-pointer'
                        : 'z-20 cursor-grab'
                  }`}
                  style={{
                    left: `${posPct.x}%`,
                    top: `${posPct.y}%`,
                    background: `radial-gradient(circle at 32% 28%, ${cStyle.light} 0%, ${cStyle.fill} 48%, ${cStyle.dark} 100%)`,
                    borderColor: validMove || isDraggingThis ? '#fffbeb' : '#1c140f',
                    boxShadow:
                      validMove || isDraggingThis
                        ? `0 6px 14px rgba(0,0,0,0.45), 0 0 0 3px ${cStyle.light}, 0 0 20px ${cStyle.glow}`
                        : '0 5px 9px rgba(0,0,0,0.45), inset 0 2px 3px rgba(255,255,255,0.45)',
                    transform: `translate(-50%, -50%) scale(${
                      (isDraggingThis ? 1.28 : validMove ? 1.14 : 1) * pawnScale
                    })`,
                    transition: isDraggingThis
                      ? 'none'
                      : 'left 240ms cubic-bezier(0.22, 1, 0.36, 1), top 240ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease-out',
                  }}
                >
                  <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.75)]">
                    {pawn.pawnIndex + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clear Elder-Friendly Hint Footer */}
      {!compact && (
        <div className="zark-panel flex shrink-0 items-center justify-center gap-2 border-t-2 px-4 py-2 text-sm font-semibold text-[var(--zark-text-muted)]">
          <Sparkles className="h-4 w-4 text-[var(--zark-accent)]" />
          <span>{t.board.dragHint}</span>
        </div>
      )}
    </div>
  );
}
