import { ArrowDown, Layers, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import type { RoomPlayer, SkyjoState } from '@zark/shared';
import { useSound } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { SkyjoCard } from './SkyjoCard';

interface SkyjoPhoneControllerProps {
  skyjo: SkyjoState;
  currentPlayerId: string | null;
  players: RoomPlayer[];
  compact?: boolean;
  onFlipCard: (slotIndex: number) => void;
  onDrawPile: () => void;
  onTakeDiscard: () => void;
  onSwapSlot: (slotIndex: number) => void;
  onDiscardHeld: () => void;
  onCancelHeld: () => void;
  onNextRound: () => void;
}

export function SkyjoPhoneController({
  skyjo,
  currentPlayerId,
  players,
  compact = false,
  onFlipCard,
  onDrawPile,
  onTakeDiscard,
  onSwapSlot,
  onDiscardHeld,
  onCancelHeld,
  onNextRound,
}: SkyjoPhoneControllerProps) {
  const { t } = useI18n();
  const { play } = useSound();

  const isSolo = skyjo.playerOrder.length === 1 && skyjo.playerOrder[0] === 'solo';
  const myPid = isSolo
    ? 'solo'
    : currentPlayerId && skyjo.grids[currentPlayerId]
      ? currentPlayerId
      : null;

  const myGrid = myPid ? (skyjo.grids[myPid] ?? []) : [];
  const myTotal = myPid ? (skyjo.totalScores[myPid] ?? 0) : 0;
  const myFaceUpCount = myGrid.filter((s) => s !== null && s.faceUp).length;
  const heldByMe = Boolean(myPid && skyjo.heldByPlayerId === myPid && skyjo.heldCard);
  const mustFlipByMe = Boolean(myPid && skyjo.mustFlipPlayerId === myPid);
  const isMyTurn =
    (skyjo.phase === 'playing' || skyjo.phase === 'final-turns') &&
    Boolean(myPid && skyjo.turnPlayerId === myPid);
  const isRoundOver = skyjo.phase === 'round-over' || skyjo.phase === 'match-over';

  const playerMap = new Map(players.map((p) => [p.id, p]));
  const getPlayerLabel = (pid: string | null) => {
    if (!pid) return '';
    return pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);
  };

  const canStartAction =
    (skyjo.phase === 'playing' || skyjo.phase === 'final-turns') &&
    Boolean(myPid) &&
    skyjo.heldCard === null &&
    skyjo.mustFlipPlayerId === null;

  const statusPill = (() => {
    if (skyjo.phase === 'setup') {
      return myFaceUpCount < 2
        ? `${t.skyjo.setupProgress} ${myFaceUpCount}/2`
        : t.skyjo.waitingOthersSetup;
    }
    if (skyjo.phase === 'round-over') return t.skyjo.phaseRoundOver;
    if (skyjo.phase === 'match-over') return t.skyjo.phaseMatchOver;
    if (skyjo.phase === 'final-turns' && isMyTurn) return t.skyjo.phaseFinalTurns;
    if (isMyTurn) return t.ux.yourTurn;
    return `${t.ux.playerTurn}: ${getPlayerLabel(skyjo.turnPlayerId)}`;
  })();

  const opponents = skyjo.playerOrder.filter((pid) => pid !== myPid);
  const sortedStandings = [...skyjo.playerOrder].sort(
    (a, b) => (skyjo.totalScores[a] ?? 0) - (skyjo.totalScores[b] ?? 0),
  );

  return (
    <div
      data-skyjo-phone="true"
      className={`zark-panel flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden rounded-3xl border-2 backdrop-blur-md ${
        compact ? 'p-2' : 'p-2.5'
      }`}
    >
      {/* Zone 1: Top Status Strip */}
      <div className="flex shrink-0 flex-nowrap items-center justify-between gap-1.5">
        <span
          className={`min-w-0 truncate rounded-xl px-2.5 py-1.5 text-xs font-extrabold ${
            isMyTurn || mustFlipByMe || heldByMe || (skyjo.phase === 'setup' && myFaceUpCount < 2)
              ? 'bg-[var(--zark-secondary-soft)] text-[var(--zark-text)] ring-1 ring-[var(--zark-secondary)]'
              : 'bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
          }`}
        >
          {statusPill}
        </span>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2.5 py-1.5 font-mono text-xs font-black text-[var(--zark-text)] tabular-nums">
          <span>
            {myTotal} {t.ux.scoreShortLabel}
          </span>
          <span className="text-[var(--zark-text-muted)]">·</span>
          <span className="text-[var(--zark-accent)]">#{skyjo.roundNumber}</span>
        </span>
      </div>

      {/* Zone 2: Draw / Discard / Held Focus Area */}
      {isRoundOver ? (
        <div className="flex shrink-0 flex-col gap-2 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] p-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-[var(--zark-text)]">
                {skyjo.phase === 'match-over' ? t.skyjo.matchWinnerBanner : t.skyjo.phaseRoundOver}
              </p>
              {skyjo.phase === 'match-over' && skyjo.winnerPlayerIds.length > 0 && (
                <p className="truncate text-xs font-extrabold text-[var(--zark-text)]">
                  {skyjo.winnerPlayerIds.map(getPlayerLabel).join(' & ')}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-1">
            {sortedStandings.map((pid) => {
              const roundDelta = skyjo.lastRoundSummary?.roundScores[pid];
              const isDoubled = skyjo.lastRoundSummary?.doubledPlayerId === pid;
              return (
                <div
                  key={pid}
                  className="flex items-center justify-between rounded-xl bg-[var(--zark-panel-solid)]/90 px-3 py-1.5 text-xs font-extrabold text-[var(--zark-text)]"
                >
                  <span className="truncate pr-2">{getPlayerLabel(pid)}</span>
                  <span className="shrink-0 font-mono tabular-nums">
                    {roundDelta !== undefined && (
                      <span className="mr-1.5 text-[var(--zark-text-muted)]">
                        {roundDelta >= 0 ? `+${roundDelta}` : roundDelta}
                        {isDoubled ? ` ${t.skyjo.doubledBadge}` : ''}
                      </span>
                    )}
                    <span className="text-[var(--zark-accent)]">
                      {skyjo.totalScores[pid] ?? 0} {t.ux.scoreShortLabel}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            data-skyjo-next-round="true"
            onClick={() => {
              play('shuffle');
              onNextRound();
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-extrabold"
          >
            <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{skyjo.phase === 'match-over' ? t.skyjo.newMatch : t.skyjo.nextRound}</span>
          </button>
        </div>
      ) : heldByMe && skyjo.heldCard ? (
        <div className="flex shrink-0 items-center gap-2.5 rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] p-2.5">
          <div className="w-16 shrink-0">
            <SkyjoCard
              value={skyjo.heldCard.value}
              faceUp={skyjo.heldCard.value !== null}
              size="md"
              dataTestId="held"
            />
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="text-xs font-extrabold leading-snug text-[var(--zark-text)]">
              {t.skyjo.swapPrompt}
            </p>
            {skyjo.heldCard.source === 'draw' ? (
              <button
                type="button"
                data-skyjo-discard-held="true"
                onClick={() => {
                  play('card');
                  onDiscardHeld();
                }}
                className="btn-tactile btn-tactile-sky inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
              >
                <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.skyjo.discardAndFlip}</span>
              </button>
            ) : (
              <button
                type="button"
                data-skyjo-cancel-held="true"
                onClick={() => {
                  play('undo');
                  onCancelHeld();
                }}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span className="truncate">{t.skyjo.putBack}</span>
              </button>
            )}
          </div>
        </div>
      ) : mustFlipByMe ? (
        <div className="flex shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--zark-secondary)] bg-[var(--zark-secondary-soft)] px-3 py-2.5 text-center text-xs font-extrabold text-[var(--zark-text)]">
          {t.skyjo.flipAfterDiscardPrompt}
        </div>
      ) : skyjo.phase === 'setup' ? (
        <div className="flex shrink-0 items-center justify-center rounded-2xl border border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)] px-3 py-2.5 text-center text-xs font-bold text-[var(--zark-text)]">
          {myFaceUpCount < 2 ? t.skyjo.setupFlipHint : t.skyjo.waitingOthersSetup}
        </div>
      ) : (
        <div className="grid shrink-0 grid-cols-2 gap-2">
          <button
            type="button"
            data-skyjo-draw="true"
            disabled={!canStartAction || (skyjo.drawCount === 0 && skyjo.discardCount <= 1)}
            onClick={() => {
              play('card');
              onDrawPile();
            }}
            className="btn-tactile btn-tactile-surface flex min-h-[76px] min-w-0 items-center justify-center gap-2 rounded-2xl px-2.5 py-2 disabled:opacity-45"
          >
            <SkyjoCard value={null} faceUp={false} size="xs" />
            <div className="flex min-w-0 flex-col items-start text-left leading-tight">
              <span className="truncate text-xs font-extrabold text-[var(--zark-text)]">
                {t.skyjo.drawPile}
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-sm font-black text-[var(--zark-accent)] tabular-nums">
                <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {skyjo.drawCount}
              </span>
            </div>
          </button>

          <button
            type="button"
            data-skyjo-take-discard="true"
            disabled={!canStartAction || !skyjo.discardTop}
            onClick={() => {
              play('card');
              onTakeDiscard();
            }}
            className="btn-tactile btn-tactile-surface flex min-h-[76px] min-w-0 items-center justify-center gap-2 rounded-2xl px-2.5 py-2 disabled:opacity-45"
          >
            {skyjo.discardTop ? (
              <SkyjoCard value={skyjo.discardTop.value} faceUp={true} size="xs" />
            ) : (
              <SkyjoCard value={null} faceUp={false} cleared={true} size="xs" />
            )}
            <div className="flex min-w-0 flex-col items-start text-left leading-tight">
              <span className="truncate text-xs font-extrabold text-[var(--zark-text)]">
                {t.skyjo.discardPile}
              </span>
              <span className="font-mono text-sm font-black text-[var(--zark-text)] tabular-nums">
                {skyjo.discardTop ? t.skyjo.takeCard : '—'}
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Zone 3: My 4×3 Skyjo Grid */}
      <div className="flex shrink-0 flex-col gap-1.5 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)]/85 p-2">
        <div
          data-skyjo-my-grid="true"
          className="grid grid-cols-4 gap-2"
        >
          {myGrid.map((slot, idx) => {
            if (!slot) {
              return (
                <SkyjoCard
                  key={`cleared_${idx}`}
                  value={null}
                  faceUp={false}
                  cleared={true}
                  size={compact ? 'sm' : 'md'}
                  dataSlotIndex={idx}
                />
              );
            }

            const canFlipThis =
              !slot.faceUp &&
              ((skyjo.phase === 'setup' && myFaceUpCount < 2) ||
                ((skyjo.phase === 'playing' || skyjo.phase === 'final-turns') &&
                  skyjo.heldCard === null &&
                  (skyjo.mustFlipPlayerId === null || mustFlipByMe)));
            const canSwapThis = heldByMe;
            const interactive = canSwapThis || canFlipThis;

            return (
              <SkyjoCard
                key={slot.id}
                value={slot.value}
                faceUp={slot.faceUp}
                size={compact ? 'sm' : 'md'}
                dataSlotIndex={idx}
                highlighted={canSwapThis || (mustFlipByMe && canFlipThis)}
                disabled={!interactive}
                onClick={
                  interactive
                    ? () => {
                        if (canSwapThis) {
                          play('card');
                          onSwapSlot(idx);
                        } else if (canFlipThis) {
                          play('flip');
                          onFlipCard(idx);
                        }
                      }
                    : undefined
                }
              />
            );
          })}
        </div>
      </div>

      {/* Zone 4: Compact Opponents Strip */}
      {opponents.length > 0 && (
        <div className="mt-auto flex w-full shrink-0 justify-start overflow-x-auto overflow-y-hidden pb-0.5">
          <div className="flex w-max flex-nowrap gap-1.5">
            {opponents.map((pid) => {
              const grid = skyjo.grids[pid] ?? [];
              const hiddenCount = grid.filter((s) => s !== null && !s.faceUp).length;
              const isActive =
                (skyjo.phase === 'playing' || skyjo.phase === 'final-turns') &&
                skyjo.turnPlayerId === pid;
              return (
                <div
                  key={pid}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold ${
                    isActive
                      ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
                      : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text-muted)]'
                  }`}
                >
                  <span className="max-w-[90px] truncate">{getPlayerLabel(pid)}</span>
                  <span className="font-mono text-[var(--zark-text)] tabular-nums">
                    {skyjo.totalScores[pid] ?? 0}
                  </span>
                  <span className="rounded-md bg-black/15 px-1 py-0.5 font-mono text-[10px] tabular-nums">
                    {hiddenCount}✦
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
