import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Sparkles, Trophy } from 'lucide-react';
import type { WordAgentsCardRole, WordAgentsState } from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';

function roleStyle(role: WordAgentsCardRole | undefined, revealed: boolean): string {
  if (!revealed) {
    return 'border-[#c7b69d] bg-[#fdf6e7] text-[#1c140f]';
  }
  switch (role) {
    case 'red':
      return 'border-[#fecdd3] bg-[#be123c] text-white';
    case 'blue':
      return 'border-[#bae6fd] bg-[#0369a1] text-white';
    case 'assassin':
      return 'border-amber-300 bg-[#18181b] text-amber-200';
    case 'neutral':
    default:
      return 'border-[#a8a29e] bg-[#d6d3d1] text-[#292524]';
  }
}

export function roleBadgeSymbol(role?: WordAgentsCardRole): string {
  switch (role) {
    case 'red':
      return '★';
    case 'blue':
      return '◆';
    case 'assassin':
      return '☠';
    case 'neutral':
      return '●';
    default:
      return '';
  }
}

interface WordAgentsBoardSurfaceProps {
  wordAgents: WordAgentsState;
  passiveTv?: boolean;
  onRevealCard: (cardId: string) => void;
  onEndTurn: () => void;
  onNewRound: () => void;
}

export function WordAgentsBoardSurface({
  wordAgents,
  passiveTv = false,
  onRevealCard,
  onEndTurn,
  onNewRound,
}: WordAgentsBoardSurfaceProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const [armedCardId, setArmedCardId] = useState<string | null>(null);
  const armTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
    };
  }, []);

  const handleCardClick = (cardId: string, revealed: boolean) => {
    if (passiveTv || wordAgents.winnerTeam || revealed) return;
    if (armedCardId !== cardId) {
      play('tap');
      setArmedCardId(cardId);
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
      armTimerRef.current = window.setTimeout(() => {
        armTimerRef.current = null;
        setArmedCardId(null);
      }, 4000);
      return;
    }
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    setArmedCardId(null);
    play('flip');
    onRevealCard(cardId);
  };

  return (
    <div
      data-word-agents-board="true"
      className="flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto overflow-x-hidden rounded-3xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/95 p-3 shadow-xl sm:p-5"
    >
      {/* Winner Banner */}
      {wordAgents.winnerTeam && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-white shadow-lg ${
            wordAgents.winnerTeam === 'red'
              ? 'border-[#fecdd3] bg-[#be123c]'
              : 'border-[#bae6fd] bg-[#0369a1]'
          }`}
        >
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 shrink-0 text-amber-300" aria-hidden="true" />
            <div>
              <p className="font-display text-xl font-bold">
                {wordAgents.winnerTeam === 'red' ? t.wordAgents.redWins : t.wordAgents.blueWins}
              </p>
              <p className="text-sm font-bold opacity-95">
                {wordAgents.endReason === 'assassin'
                  ? t.wordAgents.assassinReason
                  : t.wordAgents.allFoundReason}
              </p>
            </div>
          </div>
          {!passiveTv && (
            <button
              type="button"
              onClick={() => {
                play('shuffle');
                onNewRound();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-2 rounded-2xl px-5 text-sm font-extrabold"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{t.assisted.newRound}</span>
            </button>
          )}
        </div>
      )}

      {/* Top HUD: Red/Blue remaining + Live Clue */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-2 rounded-2xl border-2 px-3.5 py-1.5 font-mono text-base font-black ${
              wordAgents.activeTeam === 'red'
                ? 'border-amber-300 bg-[#be123c] text-white ring-2 ring-amber-300/60'
                : 'border-[#fecdd3]/60 bg-[#be123c]/85 text-white'
            }`}
          >
            <span aria-hidden="true">★</span>
            <span>{t.wordAgents.redTeam}</span>
            <span className="rounded-lg bg-black/25 px-2">{wordAgents.redRemaining}</span>
          </span>
          <span
            className={`inline-flex items-center gap-2 rounded-2xl border-2 px-3.5 py-1.5 font-mono text-base font-black ${
              wordAgents.activeTeam === 'blue'
                ? 'border-amber-300 bg-[#0369a1] text-white ring-2 ring-amber-300/60'
                : 'border-[#bae6fd]/60 bg-[#0369a1]/85 text-white'
            }`}
          >
            <span aria-hidden="true">◆</span>
            <span>{t.wordAgents.blueTeam}</span>
            <span className="rounded-lg bg-black/25 px-2">{wordAgents.blueRemaining}</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wordAgents.currentClue ? (
            <div
              data-wa-active-clue="true"
              className="inline-flex items-center gap-2.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-solid)] px-4 py-1.5 shadow"
            >
              <span className="font-display text-lg font-black tracking-wide text-[var(--zark-text)] sm:text-xl">
                {wordAgents.currentClue.word} · {wordAgents.currentClue.count}
              </span>
              <span className="rounded-lg bg-[var(--zark-accent-soft)] px-2 py-0.5 text-xs font-extrabold text-[var(--zark-text)]">
                {wordAgents.guessesRemaining === null
                  ? t.wordAgents.unlimitedGuesses
                  : `${t.wordAgents.guessesLeft}: ${wordAgents.guessesRemaining}`}
              </span>
            </div>
          ) : (
            <span className="text-sm font-bold text-[var(--zark-text-muted)]">
              {t.wordAgents.waitingClue}
            </span>
          )}

          {!passiveTv && !wordAgents.winnerTeam && (
            <button
              type="button"
              onClick={() => {
                play('tap');
                onEndTurn();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center rounded-2xl px-4 text-sm font-extrabold"
            >
              {t.wordAgents.endTurn}
            </button>
          )}
        </div>
      </div>

      {/* 5x5 Word Grid */}
      <div className="grid min-h-0 flex-1 grid-cols-5 gap-1.5 sm:gap-2.5">
        {wordAgents.cards.map((card) => {
          const isArmed = armedCardId === card.id;
          const showRole = card.revealed || Boolean(wordAgents.winnerTeam);
          const roleClass = roleStyle(card.role, showRole);
          const interactive = !passiveTv && !wordAgents.winnerTeam && !card.revealed;
          const cardClass = `relative flex min-h-[58px] flex-col items-center justify-center rounded-2xl border-2 border-b-4 px-1.5 py-2 text-center shadow-md transition sm:min-h-[76px] sm:px-2.5 ${roleClass} ${
            isArmed ? 'ring-4 ring-[var(--zark-accent)]' : ''
          }`;
          const cardInner = (
            <>
              {showRole && card.role && (
                <span className="absolute right-1.5 top-1 text-xs opacity-90 sm:text-sm" aria-hidden="true">
                  {roleBadgeSymbol(card.role)}
                </span>
              )}
              {isArmed ? (
                <span className="inline-flex flex-col items-center gap-0.5 text-[11px] font-black leading-tight text-[#be123c] sm:text-xs">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  <span>{t.wordAgents.tapConfirmReveal}</span>
                </span>
              ) : (
                <span className="w-full break-words hyphens-auto font-display text-[clamp(0.68rem,1.45vw,1.25rem)] font-bold leading-tight tracking-wide">
                  {card.word}
                </span>
              )}
            </>
          );

          if (passiveTv) {
            return (
              <div
                key={card.id}
                data-wa-card={card.id}
                data-wa-revealed={card.revealed ? 'true' : 'false'}
                data-wa-role={card.role ?? ''}
                className={cardClass}
              >
                {cardInner}
              </div>
            );
          }

          return (
            <button
              key={card.id}
              type="button"
              data-wa-card={card.id}
              data-wa-revealed={card.revealed ? 'true' : 'false'}
              data-wa-role={card.role ?? ''}
              disabled={!interactive}
              onClick={() => handleCardClick(card.id, card.revealed)}
              className={`btn-tactile ${cardClass} disabled:cursor-default`}
            >
              {cardInner}
            </button>
          );
        })}
      </div>
    </div>
  );
}
