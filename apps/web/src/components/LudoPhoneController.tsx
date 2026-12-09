import { useRef, useState, type PointerEvent } from 'react';
import { ArrowUp, ChevronRight, Dices, Sparkles, Swords, Trophy } from 'lucide-react';
import {
  LUDO_CORNER_META,
  getSeatAccent,
  type DiceState,
  type LudoBoardState,
  type RoomPlayer,
} from '@zark/shared';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';

interface LudoPhoneControllerProps {
  ludo: LudoBoardState;
  dice: DiceState;
  currentPlayer: RoomPlayer | null;
  turnPlayerId: string | null;
  onRollDice: () => void;
  onMovePawn: (pawnId: string) => void;
  onAdvanceTurn: () => void;
}

export function LudoPhoneController({
  ludo,
  dice,
  currentPlayer,
  turnPlayerId,
  onRollDice,
  onMovePawn,
  onAdvanceTurn,
}: LudoPhoneControllerProps) {
  const { t } = useI18n();
  const swipeStartYRef = useRef<number | null>(null);
  const [swipeDy, setSwipeDy] = useState(0);

  const myCornerMeta = currentPlayer
    ? LUDO_CORNER_META.find((m) => ludo.corners[m.corner] === currentPlayer.id) ?? null
    : null;
  const accent = getSeatAccent(myCornerMeta?.accentId ?? currentPlayer?.accentId ?? 'cyan');

  const myPawns = myCornerMeta
    ? ludo.pawns.filter((p) => p.corner === myCornerMeta.corner)
    : [];
  const validMoveMap = new Map(ludo.validMoves.map((m) => [m.pawnId, m]));

  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;
  const isMyTurn = Boolean(currentPlayer && turnPlayerId === currentPlayer.id);

  const triggerRoll = () => {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(18);
    }
    onRollDice();
  };

  // Swipe up OR tap on the giant Die Pad to toss the die onto the shared board!
  const handleDiePadPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    swipeStartYRef.current = e.clientY;
    setSwipeDy(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handleDiePadPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = Math.min(0, Math.max(-70, e.clientY - swipeStartYRef.current));
    setSwipeDy(dy);
  };

  const handleDiePadPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    swipeStartYRef.current = null;
    setSwipeDy(0);

    // Either a clean tap (|dy| < 12) or an upward swipe (dy < -36) rolls the die!
    if (Math.abs(dy) < 12 || dy < -36) {
      triggerRoll();
    }
  };

  return (
    <section
      className="relative overflow-hidden rounded-3xl border bg-slate-950/95 p-4 shadow-2xl"
      style={{
        borderColor: isMyTurn ? accent.hex : `${accent.hex}55`,
        boxShadow: isMyTurn ? `0 0 36px ${accent.glow}` : undefined,
      }}
    >
      {/* Top Team Glow Bar */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-1"
        style={{ background: `linear-gradient(90deg, transparent, ${accent.hex}, transparent)` }}
      />

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-slate-950"
            style={{ backgroundColor: accent.hex }}
          >
            {currentPlayer?.initials ?? '??'}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm font-semibold text-white">
                {currentPlayer?.name ?? t.games.ludo.title}
              </h2>
              {isMyTurn && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-slate-950"
                  style={{ backgroundColor: accent.hex }}
                >
                  <Sparkles className="h-2.5 w-2.5" />
                  {t.assisted.turn}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {myCornerMeta ? t.board.swipeUpToRoll : t.board.spectatingBoard}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onAdvanceTurn}
          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/40"
        >
          {t.assisted.nextTurn}
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Giant Tactile Die Pad (Tap or Swipe Up to Roll!) */}
      <div
        onPointerDown={handleDiePadPointerDown}
        onPointerMove={handleDiePadPointerMove}
        onPointerUp={handleDiePadPointerUp}
        onPointerCancel={() => {
          swipeStartYRef.current = null;
          setSwipeDy(0);
        }}
        className="mt-4 flex cursor-pointer touch-none select-none flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-700/80 bg-slate-900/55 py-5 transition hover:border-cyan-400/50"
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
            accentHex={accent.hex}
            rollKey={dice.rollNonce}
          />
        </div>

        <div className="flex flex-col items-center gap-1 text-center">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
            <ArrowUp className="h-3.5 w-3.5 text-cyan-400" />
            {t.board.swipeUpToRoll}
          </span>
          {activeRoll === 6 && (
            <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
              {t.board.bonusRoll}
            </span>
          )}
          {activeRoll !== null && ludo.validMoves.length === 0 && isMyTurn && (
            <span className="text-[11px] text-amber-300">{t.board.noValidMoves}</span>
          )}
        </div>
      </div>

      {/* 4 Pawn Quick-Action Cards */}
      {myPawns.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {myPawns.map((pawn) => {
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
                disabled={!move}
                onClick={() => {
                  if (!move) return;
                  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate?.(16);
                  }
                  onMovePawn(pawn.id);
                }}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                  move
                    ? 'cursor-pointer bg-slate-900 hover:brightness-110 active:scale-[0.98]'
                    : 'cursor-default border-slate-800/80 bg-slate-900/40 opacity-55'
                }`}
                style={
                  move
                    ? {
                        borderColor: accent.hex,
                        boxShadow: `0 0 18px ${accent.glow}`,
                      }
                    : undefined
                }
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full font-mono text-xs font-black text-slate-950"
                    style={{ backgroundColor: accent.hex }}
                  >
                    {pawn.pawnIndex + 1}
                  </span>
                  <div>
                    <div className="text-xs font-semibold text-white">
                      {t.board.pawnLabel} {pawn.pawnIndex + 1}
                    </div>
                    <div className="text-[10px] text-slate-400">{statusText}</div>
                  </div>
                </div>

                {move && actionLabel && (
                  <span
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold text-slate-950"
                    style={{ backgroundColor: move.willCapture ? '#fb7185' : accent.hex }}
                  >
                    {move.willCapture ? (
                      <Swords className="h-3 w-3" />
                    ) : move.isEnterFinish ? (
                      <Trophy className="h-3 w-3" />
                    ) : (
                      <Dices className="h-3 w-3" />
                    )}
                    {actionLabel}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
