import { useRef, useState, type PointerEvent } from 'react';
import { ArrowUp, ChevronRight, Dices, Sparkles, Swords, Trophy } from 'lucide-react';
import {
  LUDO_CORNER_META,
  getSeatAccent,
  type DiceState,
  type LudoBoardState,
  type LudoCorner,
  type RoomPlayer,
} from '@zark/shared';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { DieFace } from './DieFace';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface LudoPhoneControllerProps {
  ludo: LudoBoardState;
  dice: DiceState;
  currentPlayer: RoomPlayer | null;
  turnPlayerId: string | null;
  onRollDice: () => void;
  onMovePawn: (pawnId: string) => void;
  onAdvanceTurn: () => void;
}

const CORNER_HEX: Record<LudoCorner, string> = {
  0: '#e11d48',
  1: '#0284c7',
  2: '#059669',
  3: '#d97706',
};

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
  const { play } = useSound();
  const swipeStartYRef = useRef<number | null>(null);
  const [swipeDy, setSwipeDy] = useState(0);

  const myCornerMeta = currentPlayer
    ? LUDO_CORNER_META.find((m) => ludo.corners[m.corner] === currentPlayer.id) ?? null
    : null;
  const fallbackAccent = getSeatAccent(currentPlayer?.accentId ?? 'amber');
  const teamHex = myCornerMeta ? CORNER_HEX[myCornerMeta.corner] : fallbackAccent.hex;

  const myPawns = myCornerMeta
    ? ludo.pawns.filter((p) => p.corner === myCornerMeta.corner)
    : [];
  const validMoveMap = new Map(ludo.validMoves.map((m) => [m.pawnId, m]));

  const dieValue = dice.dice[0]?.value ?? 1;
  const activeRoll = dice.rollUsed ? null : dice.activeRollValue;
  const isMyTurn = Boolean(currentPlayer && turnPlayerId === currentPlayer.id);

  const triggerRoll = () => {
    play('dice');
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate?.(18);
    }
    onRollDice();
  };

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

    if (Math.abs(dy) < 12 || dy < -36) {
      triggerRoll();
    }
  };

  return (
    <section
      className="zark-panel relative overflow-hidden rounded-3xl border-[3px] p-5"
      style={{
        borderColor: isMyTurn ? teamHex : `${teamHex}88`,
        boxShadow: isMyTurn ? `0 0 32px ${teamHex}44` : undefined,
      }}
    >
      {/* Top Team Ribbon */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-2"
        style={{ backgroundColor: teamHex }}
      />

      {/* Header with Avatar & Big Next Turn Button */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-white/80 shadow-md"
            style={{ backgroundColor: teamHex }}
          >
            <PlayerAvatarIcon avatarId={currentPlayer?.avatarId} className="h-9 w-9" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-lg font-bold text-[var(--zark-text)]">
                {currentPlayer?.name ?? t.games.ludo.title}
              </h2>
              {isMyTurn && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold text-white shadow"
                  style={{ backgroundColor: teamHex }}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {t.assisted.turn}
                </span>
              )}
            </div>
            <p className="text-sm font-medium text-[var(--zark-text-muted)]">
              {myCornerMeta ? t.board.swipeUpToRoll : t.board.spectatingBoard}
            </p>
          </div>
        </div>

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
        className="mt-4 flex cursor-pointer touch-none select-none flex-col items-center justify-center gap-3.5 rounded-3xl border-[3px] border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] py-6 transition hover:border-[var(--zark-accent)]"
      >
        <div
          style={{
            transform: `translateY(${swipeDy * 0.55}px) scale(${swipeDy < -20 ? 1.08 : 1})`,
            transition: swipeDy === 0 ? 'transform 180ms ease-out' : 'none',
          }}
        >
          <DieFace value={dieValue} size="lg" accentHex={teamHex} rollKey={dice.rollNonce} />
        </div>

        <div className="flex flex-col items-center gap-1.5 text-center">
          <span className="font-display inline-flex items-center gap-2 text-base font-bold text-[var(--zark-text)]">
            <ArrowUp className="h-5 w-5 text-[var(--zark-accent)]" />
            {t.board.swipeUpToRoll}
          </span>
          {activeRoll === 6 && (
            <span className="rounded-full bg-emerald-500 px-3.5 py-1 text-sm font-extrabold text-white shadow">
              {t.board.bonusRoll}
            </span>
          )}
          {activeRoll !== null && ludo.validMoves.length === 0 && isMyTurn && (
            <span className="text-sm font-bold text-amber-500">{t.board.noValidMoves}</span>
          )}
        </div>
      </div>

      {/* 4 Giant Kid- & Elder-Friendly Pawn Action Cards */}
      {myPawns.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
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
                  play(move.willCapture ? 'capture' : 'pawn');
                  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate?.(16);
                  }
                  onMovePawn(pawn.id);
                }}
                className={`btn-tactile flex min-h-[64px] items-center justify-between gap-2.5 rounded-2xl border-2 border-b-4 px-4 py-3 text-left transition ${
                  move
                    ? 'cursor-pointer bg-[var(--zark-panel-solid)] hover:brightness-105'
                    : 'cursor-default border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/55 opacity-60'
                }`}
                style={
                  move
                    ? {
                        borderColor: teamHex,
                        boxShadow: `0 6px 18px ${teamHex}33`,
                      }
                    : undefined
                }
              >
                <div className="flex items-center gap-3">
                  <span
                    className="font-display flex h-10 w-10 items-center justify-center rounded-full border-2 border-white text-base font-black text-white shadow"
                    style={{ backgroundColor: teamHex }}
                  >
                    {pawn.pawnIndex + 1}
                  </span>
                  <div>
                    <div className="text-base font-extrabold text-[var(--zark-text)]">
                      {t.board.pawnLabel} {pawn.pawnIndex + 1}
                    </div>
                    <div className="text-sm font-medium text-[var(--zark-text-muted)]">
                      {statusText}
                    </div>
                  </div>
                </div>

                {move && actionLabel && (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-extrabold text-white shadow"
                    style={{ backgroundColor: move.willCapture ? '#e11d48' : teamHex }}
                  >
                    {move.willCapture ? (
                      <Swords className="h-4 w-4" />
                    ) : move.isEnterFinish ? (
                      <Trophy className="h-4 w-4" />
                    ) : (
                      <Dices className="h-4 w-4" />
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
