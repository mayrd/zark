import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertTriangle, Eye, EyeOff, Send, Shield, Sparkles, Trophy } from 'lucide-react';
import type {
  WordAgentsCardRole,
  WordAgentsPlayerRole,
  WordAgentsState,
  WordAgentsTeam,
} from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { roleBadgeSymbol } from './WordAgentsBoardSurface';

function keycardTileClass(role: WordAgentsCardRole | undefined, revealed: boolean): string {
  const opacity = revealed ? 'opacity-35 ring-1 ring-white/50' : '';
  switch (role) {
    case 'red':
      return `bg-[#be123c] text-white border-[#fecdd3] ${opacity}`;
    case 'blue':
      return `bg-[#0369a1] text-white border-[#bae6fd] ${opacity}`;
    case 'assassin':
      return `bg-[#18181b] text-amber-200 border-amber-400 ${opacity}`;
    case 'neutral':
    default:
      return `bg-[#d6d3d1] text-[#292524] border-[#a8a29e] ${opacity}`;
  }
}

interface WordAgentsPhoneControllerProps {
  wordAgents: WordAgentsState;
  currentPlayerId: string | null;
  onSetRole: (team?: WordAgentsTeam, role?: WordAgentsPlayerRole) => void;
  onGiveClue: (word: string, count: number) => void;
  onRevealCard: (cardId: string) => void;
  onEndTurn: () => void;
  onNewRound: () => void;
}

export function WordAgentsPhoneController({
  wordAgents,
  currentPlayerId,
  onSetRole,
  onGiveClue,
  onRevealCard,
  onEndTurn,
  onNewRound,
}: WordAgentsPhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const myTeam: WordAgentsTeam =
    (currentPlayerId && wordAgents.teams[currentPlayerId]) || 'red';
  const myRole: WordAgentsPlayerRole =
    (currentPlayerId && wordAgents.roles[currentPlayerId]) || 'operative';
  const isSpymaster = wordAgents.viewerIsSpymaster || myRole === 'spymaster';
  const isMyTeamTurn = myTeam === wordAgents.activeTeam && !wordAgents.winnerTeam;

  const [shieldActive, setShieldActive] = useState(false);
  const [clueWord, setClueWord] = useState('');
  const [clueCount, setClueCount] = useState(1);
  const [armedCardId, setArmedCardId] = useState<string | null>(null);
  const armTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
    };
  }, []);

  const handleClueSubmit = (e: FormEvent) => {
    e.preventDefault();
    const clean = clueWord.trim();
    if (!clean) return;
    play('card');
    onGiveClue(clean, clueCount);
    setClueWord('');
  };

  const handleOperativeTap = (cardId: string) => {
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
      data-word-agents-phone="true"
      className="zark-panel flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto rounded-3xl border-2 p-3 backdrop-blur-md"
    >
      {/* Winner Banner */}
      {wordAgents.winnerTeam && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 px-3.5 py-2.5 text-white ${
            wordAgents.winnerTeam === 'red'
              ? 'border-[#fecdd3] bg-[#be123c]'
              : 'border-[#bae6fd] bg-[#0369a1]'
          }`}
        >
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <span className="font-display text-base font-bold">
              {wordAgents.winnerTeam === 'red' ? t.wordAgents.redWins : t.wordAgents.blueWins}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onNewRound();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{t.assisted.newRound}</span>
          </button>
        </div>
      )}

      {/* Team & Role Selector */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        <button
          type="button"
          data-wa-team-btn="red"
          aria-pressed={myTeam === 'red'}
          onClick={() => {
            play('tap');
            onSetRole('red', undefined);
          }}
          className={`btn-tactile min-h-[48px] rounded-2xl border-2 px-2 text-xs font-extrabold ${
            myTeam === 'red'
              ? 'border-amber-300 bg-[#be123c] text-white'
              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
          }`}
        >
          ★ {t.wordAgents.redTeam} ({wordAgents.redRemaining})
        </button>
        <button
          type="button"
          data-wa-team-btn="blue"
          aria-pressed={myTeam === 'blue'}
          onClick={() => {
            play('tap');
            onSetRole('blue', undefined);
          }}
          className={`btn-tactile min-h-[48px] rounded-2xl border-2 px-2 text-xs font-extrabold ${
            myTeam === 'blue'
              ? 'border-amber-300 bg-[#0369a1] text-white'
              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
          }`}
        >
          ◆ {t.wordAgents.blueTeam} ({wordAgents.blueRemaining})
        </button>
        <button
          type="button"
          data-wa-role-btn="spymaster"
          aria-pressed={myRole === 'spymaster'}
          onClick={() => {
            play('tap');
            onSetRole(undefined, 'spymaster');
          }}
          className={`btn-tactile min-h-[48px] rounded-2xl border-2 px-2 text-xs font-extrabold ${
            myRole === 'spymaster'
              ? 'btn-tactile-gold'
              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
          }`}
        >
          {t.wordAgents.spymaster}
        </button>
        <button
          type="button"
          data-wa-role-btn="operative"
          aria-pressed={myRole === 'operative'}
          onClick={() => {
            play('tap');
            onSetRole(undefined, 'operative');
          }}
          className={`btn-tactile min-h-[48px] rounded-2xl border-2 px-2 text-xs font-extrabold ${
            myRole === 'operative'
              ? 'btn-tactile-gold'
              : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)]'
          }`}
        >
          {t.wordAgents.operative}
        </button>
      </div>

      {/* Live Clue Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-2 text-xs font-extrabold">
        <span className="text-[var(--zark-text)]">
          {t.wordAgents.teamTurn}:{' '}
          <strong className={wordAgents.activeTeam === 'red' ? 'text-rose-400' : 'text-sky-400'}>
            {wordAgents.activeTeam === 'red' ? t.wordAgents.redTeam : t.wordAgents.blueTeam}
          </strong>
        </span>
        {wordAgents.currentClue ? (
          <span className="rounded-xl bg-[var(--zark-accent-soft)] px-2.5 py-1 font-mono text-[var(--zark-text)]">
            {wordAgents.currentClue.word} · {wordAgents.currentClue.count}
          </span>
        ) : (
          <span className="text-[var(--zark-text-muted)]">{t.wordAgents.waitingClue}</span>
        )}
      </div>

      {/* Spymaster View: Privacy Shield + Secret Keycard + Clue Form */}
      {isSpymaster ? (
        <div className="space-y-3" data-wa-spymaster-panel="true">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--zark-text)]">
              <Shield className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
              <span>{t.wordAgents.keycardTitle}</span>
            </span>
            <button
              type="button"
              data-wa-privacy-toggle="true"
              aria-pressed={shieldActive}
              onClick={() => {
                play('tap');
                setShieldActive((v) => !v);
              }}
              className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold ${
                shieldActive ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              {shieldActive ? (
                <Eye className="h-4 w-4" aria-hidden="true" />
              ) : (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{shieldActive ? t.wordAgents.privacyReveal : t.wordAgents.privacyHide}</span>
            </button>
          </div>

          <div
            data-wa-keycard="true"
            className={`grid grid-cols-5 gap-1 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] p-2 transition ${
              shieldActive ? 'blur-lg select-none' : ''
            }`}
          >
            {wordAgents.cards.map((card) => (
              <div
                key={card.id}
                data-wa-keycard-role={card.role ?? ''}
                className={`flex min-h-[44px] flex-col items-center justify-center rounded-xl border px-1 py-1 text-center ${keycardTileClass(
                  card.role,
                  card.revealed,
                )}`}
              >
                <span className="text-[10px] leading-none" aria-hidden="true">
                  {roleBadgeSymbol(card.role)}
                </span>
                <span className="mt-0.5 w-full truncate text-[9px] font-black leading-tight sm:text-[10px]">
                  {card.word}
                </span>
              </div>
            ))}
          </div>

          <p className="text-center text-xs font-semibold text-[var(--zark-text-muted)]">
            {t.wordAgents.spymasterHint}
          </p>

          {/* Give Clue Form (always unlocked with gentle turn hint) */}
          {!isMyTeamTurn && (
            <p className="text-center text-xs font-bold text-amber-500">
              {t.wordAgents.outOfTurnClueHint}
            </p>
          )}
          <form onSubmit={handleClueSubmit} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              data-wa-clue-word="true"
              value={clueWord}
              onChange={(e) => setClueWord(e.target.value)}
              placeholder={t.wordAgents.clueWordPlaceholder}
              maxLength={24}
              className="min-h-[48px] min-w-[140px] flex-1 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3.5 text-sm font-extrabold uppercase text-[var(--zark-text)] placeholder:font-normal placeholder:normal-case"
            />
            <select
              data-wa-clue-count="true"
              aria-label={t.wordAgents.clueCountLabel}
              value={clueCount}
              onChange={(e) => setClueCount(Number(e.target.value))}
              className="min-h-[48px] min-w-[68px] rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-2.5 font-mono text-base font-extrabold text-[var(--zark-text)]"
            >
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
            <button
              type="submit"
              data-wa-clue-submit="true"
              disabled={!clueWord.trim()}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 text-sm font-extrabold disabled:opacity-45"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{t.wordAgents.giveClue}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onEndTurn();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-extrabold"
          >
            {t.wordAgents.endTurn}
          </button>
        </div>
      ) : (
        /* Operative View: Tap-to-Reveal/Hide 5x5 grid with 2-tap confirm + End Turn */
        <div className="space-y-3" data-wa-operative-panel="true">
          <div className="grid grid-cols-5 gap-1">
            {wordAgents.cards.map((card) => {
              const isArmed = armedCardId === card.id;
              const revealedStyle = card.revealed
                ? keycardTileClass(card.role, false)
                : 'bg-[#fdf6e7] text-[#1c140f] border-[#c7b69d]';
              return (
                <button
                  key={card.id}
                  type="button"
                  data-wa-op-card={card.id}
                  data-wa-role={card.role ?? ''}
                  onClick={() => handleOperativeTap(card.id)}
                  className={`btn-tactile flex min-h-[48px] flex-col items-center justify-center rounded-xl border-2 px-0.5 py-1 text-center ${revealedStyle} ${
                    isArmed ? 'ring-2 ring-[var(--zark-accent)]' : ''
                  }`}
                >
                  {isArmed ? (
                    <AlertTriangle className="h-4 w-4 text-amber-500" aria-hidden="true" />
                  ) : (
                    <>
                      {card.revealed && card.role && (
                        <span className="text-[10px] leading-none" aria-hidden="true">
                          {roleBadgeSymbol(card.role)}
                        </span>
                      )}
                      <span className="w-full break-words px-0.5 text-[9px] font-black leading-tight sm:text-[11px]">
                        {card.word}
                      </span>
                    </>
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onEndTurn();
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center rounded-2xl px-4 text-sm font-extrabold"
          >
            {t.wordAgents.endTurn}
          </button>
        </div>
      )}
    </div>
  );
}
