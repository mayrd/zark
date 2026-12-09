import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { ChevronRight, Dices, RefreshCw, Sparkles, Trophy } from 'lucide-react';
import {
  LUDO_CORNER_META,
  LUDO_FINISH_COORDS,
  LUDO_HOME_COORDS,
  LUDO_TRACK_COORDS,
  getLudoCoord,
  getSeatAccent,
  ludoPositionsEqual,
  type DiceState,
  type LudoBoardState,
  type LudoCorner,
  type LudoPawn,
  type LudoPosition,
  type RoomPlayer,
} from '@zark/shared';
import { QuickItemScaleButtons, useDisplayScale } from '../hooks/useDisplayScale';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';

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

const GRID_SIZE = 11;

function cellCenterPct(col: number, row: number): { x: number; y: number } {
  return {
    x: ((col + 0.5) / GRID_SIZE) * 100,
    y: ((row + 0.5) / GRID_SIZE) * 100,
  };
}

function findNearestBoardSlot(
  normX: number,
  normY: number,
  pawnCorner: LudoCorner,
): LudoPosition | null {
  const col = normX * GRID_SIZE - 0.5;
  const row = normY * GRID_SIZE - 0.5;

  let bestPos: LudoPosition | null = null;
  let bestDist = 1.15;

  // Check outer 40 track slots
  LUDO_TRACK_COORDS.forEach((coord, index) => {
    const dist = Math.hypot(coord.col - col, coord.row - row);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = { kind: 'track', index };
    }
  });

  // Check this pawn's own Home slots
  LUDO_HOME_COORDS[pawnCorner].forEach((coord, slot) => {
    const dist = Math.hypot(coord.col - col, coord.row - row);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = { kind: 'home', slot };
    }
  });

  // Check this pawn's own Finish lane slots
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
  0: 0, // right
  1: 90, // down
  2: 180, // left
  3: 270, // up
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
  const boardRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<PawnDragState | null>(null);
  const [activeDrag, setActiveDrag] = useState<PawnDragState | null>(null);

  const playerMap = useMemo(() => new Map(players.map((p) => [p.id, p])), [players]);
  const validMoveByPawn = useMemo(
    () => new Map(ludo.validMoves.map((m) => [m.pawnId, m])),
    [ludo.validMoves],
  );

  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;
  const pawnScale = Math.max(0.8, Math.min(1.55, itemScale));

  const activeTurnPlayer = turnPlayerId ? playerMap.get(turnPlayerId) : null;
  const activeCornerMeta = LUDO_CORNER_META.find(
    (c) => ludo.corners[c.corner] === turnPlayerId,
  );
  const activeAccent = getSeatAccent(activeCornerMeta?.accentId ?? 'cyan');

  const winnerPlayer = ludo.winnerPlayerId ? playerMap.get(ludo.winnerPlayerId) : null;

  const handleRoll = () => {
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

    // 1. Tap on a valid pawn -> Assisted 1-tap hop!
    if (!drag.moved) {
      if (validMoveByPawn.has(drag.pawn.id)) {
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(14);
        }
        onMovePawn(drag.pawn.id);
      }
      return;
    }

    // 2. Dragged and dropped -> Freeform house-rules snap to nearest slot!
    if (drag.nearestSlot) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(14);
      }
      onDragPawn(drag.pawn.id, drag.nearestSlot);
    }
  };

  // Tapping a glowing valid target square moves the pawn that targets it
  const handleTargetSlotTap = (targetPos: LudoPosition, corner?: LudoCorner) => {
    const matching = ludo.validMoves.find((m) => {
      if (!ludoPositionsEqual(m.target, targetPos)) return false;
      if (corner !== undefined) {
        return ludo.pawns.find((p) => p.id === m.pawnId)?.corner === corner;
      }
      return true;
    });
    if (matching) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(14);
      }
      onMovePawn(matching.pawnId);
    }
  };

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Democratic Ludo Control Toolbar */}
      <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800/70 bg-slate-950/75 px-3 py-2 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRoll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-violet-400 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.28)] transition hover:brightness-110 active:scale-95"
          >
            <Dices className="h-3.5 w-3.5" />
            {t.board.rollDie}
          </button>

          {activeTurnPlayer && (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold text-white"
              style={{
                borderColor: activeAccent.hex,
                backgroundColor: `${activeAccent.hex}20`,
              }}
            >
              <span
                className="h-2 w-2 animate-pulse rounded-full"
                style={{ backgroundColor: activeAccent.hex }}
              />
              {t.assisted.turn}: {activeTurnPlayer.name}
            </span>
          )}

          {activeRoll !== null && ludo.validMoves.length === 0 && !ludo.winnerPlayerId && (
            <span className="rounded-full border border-amber-400/35 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              {t.board.noValidMoves}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onAdvanceTurn}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-200 transition hover:bg-emerald-500/20"
          >
            {t.assisted.nextTurn}
            <ChevronRight className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={onNewRound}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:border-cyan-400/40"
          >
            <RefreshCw className="h-3 w-3 text-cyan-400" />
            {t.assisted.newRound}
          </button>

          <QuickItemScaleButtons />
        </div>
      </div>

      {/* Winner Celebration Banner */}
      {ludo.winnerPlayerId && (
        <div className="relative z-30 flex shrink-0 items-center justify-between gap-3 border-b border-amber-400/40 bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-cyan-500/20 px-4 py-2.5">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-200">
            <Trophy className="h-5 w-5 text-amber-300" />
            <span>
              {winnerPlayer?.name ?? ludo.winnerPlayerId} — {t.board.winnerBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={onNewRound}
            className="rounded-xl bg-amber-400 px-3 py-1 text-xs font-bold text-slate-950 hover:brightness-110"
          >
            {t.assisted.newRound}
          </button>
        </div>
      )}

      {/* Centered Responsive Square 11x11 Ludo Board */}
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-2 sm:p-4">
        <div
          ref={boardRef}
          className={`relative aspect-square touch-none select-none rounded-3xl border border-slate-800/90 bg-[#0d1322] shadow-[0_0_50px_rgba(0,0,0,0.6),inset_0_0_50px_rgba(34,211,238,0.06)] ${
            compact ? 'w-full max-w-[360px]' : 'h-full max-h-full max-w-full'
          }`}
          style={!compact ? { width: 'min(100%, 72vh)' } : undefined}
        >
          {/* Corner Base Plates & Player Name Badges */}
          {LUDO_CORNER_META.map((meta) => {
            const accent = getSeatAccent(meta.accentId);
            const ownerId = ludo.corners[meta.corner];
            const owner = ownerId ? playerMap.get(ownerId) : null;
            const isCornerTurn = Boolean(ownerId && ownerId === turnPlayerId);

            const boxPos = {
              0: 'left-[1.5%] top-[1.5%]',
              1: 'right-[1.5%] top-[1.5%]',
              2: 'right-[1.5%] bottom-[1.5%]',
              3: 'left-[1.5%] bottom-[1.5%]',
            }[meta.corner];

            return (
              <div
                key={meta.corner}
                className={`pointer-events-none absolute h-[24%] w-[24%] rounded-2xl border transition-all ${boxPos}`}
                style={{
                  borderColor: isCornerTurn ? accent.hex : `${accent.hex}44`,
                  backgroundColor: `${accent.hex}10`,
                  boxShadow: isCornerTurn ? `0 0 24px ${accent.glow}` : undefined,
                }}
              >
                {owner && (
                  <span
                    className="absolute -bottom-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border bg-slate-950 px-2 py-0.5 text-[9px] font-bold text-white shadow"
                    style={{ borderColor: accent.hex }}
                  >
                    {owner.name}
                  </span>
                )}
              </div>
            );
          })}

          {/* 40 Outer Track Spaces */}
          {LUDO_TRACK_COORDS.map((coord, index) => {
            const { x, y } = cellCenterPct(coord.col, coord.row);
            const startMeta = LUDO_CORNER_META.find((m) => m.startTrackIndex === index);
            const startAccent = startMeta ? getSeatAccent(startMeta.accentId) : null;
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
                className={`absolute flex h-[7.2%] w-[7.2%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border transition-all ${
                  isValidTarget ? 'cursor-pointer animate-pulse' : 'cursor-default'
                }`}
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  borderColor:
                    isDragTarget || isValidTarget
                      ? activeAccent.hex
                      : startAccent
                        ? startAccent.hex
                        : 'rgba(148,163,184,0.35)',
                  backgroundColor:
                    isDragTarget || isValidTarget
                      ? `${activeAccent.hex}35`
                      : startAccent
                        ? `${startAccent.hex}25`
                        : 'rgba(15,23,42,0.85)',
                  boxShadow:
                    isDragTarget || isValidTarget ? `0 0 16px ${activeAccent.hex}` : undefined,
                }}
              >
                {startMeta && (
                  <span
                    className="text-[10px] font-black leading-none"
                    style={{
                      color: startAccent!.hex,
                      transform: `rotate(${START_ARROW_ROTATION[startMeta.corner]}deg)`,
                    }}
                  >
                    ➜
                  </span>
                )}
              </button>
            );
          })}

          {/* Home Base Slots (4 per corner) */}
          {LUDO_CORNER_META.map((meta) => {
            const accent = getSeatAccent(meta.accentId);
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
                  className="pointer-events-none absolute h-[6.8%] w-[6.8%] -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    borderColor: isDragTarget ? '#ffffff' : `${accent.hex}66`,
                    backgroundColor: `${accent.hex}18`,
                  }}
                />
              );
            });
          })}

          {/* Colored Finish Lanes (4 slots per corner) */}
          {LUDO_CORNER_META.map((meta) => {
            const accent = getSeatAccent(meta.accentId);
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
                  className={`absolute flex h-[6.8%] w-[6.8%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 transition-all ${
                    isValidTarget ? 'cursor-pointer animate-pulse' : 'cursor-default'
                  }`}
                  style={{
                    left: `${x}%`,
                    top: `${y}%`,
                    borderColor: isDragTarget || isValidTarget ? '#ffffff' : accent.hex,
                    backgroundColor:
                      isDragTarget || isValidTarget ? `${accent.hex}66` : `${accent.hex}22`,
                    boxShadow: isValidTarget ? `0 0 18px ${accent.hex}` : undefined,
                  }}
                >
                  <span className="font-mono text-[8px] font-bold text-white/60">{slot + 1}</span>
                </button>
              );
            });
          })}

          {/* Center Synced Interactive Die Hub */}
          <div
            className="absolute left-1/2 top-1/2 z-20 flex flex-col items-center justify-center"
            style={{ transform: `translate(-50%, -50%) scale(${Math.min(1.25, itemScale)})` }}
          >
            <DieFace
              value={dieValue}
              size={compact ? 'sm' : 'md'}
              accentHex={activeAccent.hex}
              rollKey={dice.rollNonce}
              onClick={handleRoll}
            />
          </div>

          {/* Interactive Draggable & Tappable Ludo Pawns */}
          {ludo.pawns.map((pawn) => {
            const meta = LUDO_CORNER_META[pawn.corner]!;
            const accent = getSeatAccent(meta.accentId);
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
                className={`absolute flex h-[7.6%] w-[7.6%] touch-none items-center justify-center rounded-full border-2 font-mono text-[10px] font-black text-slate-950 shadow-lg ${
                  isDraggingThis
                    ? 'z-50 cursor-grabbing'
                    : validMove
                      ? 'z-30 cursor-pointer'
                      : 'z-20 cursor-grab'
                }`}
                style={{
                  left: `${posPct.x}%`,
                  top: `${posPct.y}%`,
                  backgroundColor: accent.hex,
                  borderColor: validMove || isDraggingThis ? '#ffffff' : '#080b12',
                  boxShadow:
                    validMove || isDraggingThis
                      ? `0 0 22px ${accent.hex}, 0 0 0 3px ${accent.hex}66`
                      : `0 4px 10px rgba(0,0,0,0.6)`,
                  transform: `translate(-50%, -50%) scale(${
                    (isDraggingThis ? 1.28 : validMove ? 1.14 : 1) * pawnScale
                  })`,
                  transition: isDraggingThis
                    ? 'none'
                    : 'left 220ms cubic-bezier(0.22, 1, 0.36, 1), top 220ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms ease-out',
                }}
              >
                {pawn.pawnIndex + 1}
              </button>
            );
          })}
        </div>
      </div>

      {/* Subtle House-Rules Hint Footer */}
      {!compact && (
        <div className="flex shrink-0 items-center justify-center gap-1.5 border-t border-slate-800/70 bg-slate-950/60 px-3 py-1.5 text-[11px] text-slate-400">
          <Sparkles className="h-3 w-3 text-cyan-400" />
          <span>{t.board.dragHint}</span>
        </div>
      )}
    </div>
  );
}
