import { useId, useRef } from 'react';
import { Award, CheckCircle2, History, Minus, Plus, Trophy, Users, X } from 'lucide-react';
import { getSeatAccent, type RoomPlayer, type TabletopClientState } from '@zark/shared';
import { useOptionalAppActions } from '../hooks/useAppActions';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

interface ScoreboardDrawerProps {
  open: boolean;
  mode: 'standard' | 'wizard-bids';
  players: RoomPlayer[];
  tabletop: TabletopClientState;
  onClose: () => void;
  onSetBid: (playerId: string, bid: number | null) => void;
  onAdjustScore: (playerId: string, delta: number) => void;
  onCommitWizardRound: () => void;
  readOnlyTv?: boolean;
}

export function ScoreboardDrawer({
  open,
  mode,
  players,
  tabletop,
  onClose,
  onSetBid,
  onAdjustScore,
  onCommitWizardRound,
  readOnlyTv = false,
}: ScoreboardDrawerProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const appActions = useOptionalAppActions();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  if (!open) return null;

  const seated = players.filter((p) => p.seat !== null);
  const displayPlayers = seated.length > 0 ? seated : players;

  const calcWizardPreview = (playerId: string): number => {
    const bid = tabletop.bids[playerId] ?? 0;
    const tricks = tabletop.tricks[playerId] ?? 0;
    return bid === tricks ? 20 + 10 * tricks : -10 * Math.abs(bid - tricks);
  };

  return (
    <div
      data-tv-overlay={readOnlyTv ? 'scoreboard' : undefined}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={readOnlyTv ? undefined : onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`zark-panel max-h-[90dvh] w-full overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 outline-none sm:p-6 ${
          readOnlyTv ? 'max-w-3xl' : 'max-w-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--zark-border)] pb-4">
          <div className="flex min-w-0 items-center gap-3">
            <Trophy className="h-7 w-7 shrink-0 text-[var(--zark-accent)]" />
            <div className="min-w-0">
              <h2
                id={titleId}
                className={`font-display font-bold text-[var(--zark-text)] ${
                  readOnlyTv ? 'text-2xl' : 'text-xl'
                }`}
              >
                {t.assisted.scoreboard}
              </h2>
              <p className="text-sm font-medium text-[var(--zark-text-muted)]">
                {t.assisted.round} {tabletop.roundNumber}
                {mode === 'wizard-bids' ? ` · ${t.assisted.wizardFormulaHint}` : ''}
              </p>
            </div>
          </div>
          {!readOnlyTv && (
            <div className="flex shrink-0 items-center gap-2">
              {appActions && (
                <button
                  type="button"
                  data-open-history-btn="scoreboard"
                  aria-label={t.ux.historyButton}
                  title={t.ux.historyButton}
                  onClick={() => {
                    play('tap');
                    onClose();
                    appActions.openHistory();
                  }}
                  className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-extrabold"
                >
                  <History className="h-5 w-5 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.ux.historyButton}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
                aria-label={t.assisted.close}
              >
                <X className="h-6 w-6" />
              </button>
            </div>
          )}
        </div>

        {/* Player Rows or 0-Player Empty State */}
        <div className="mt-4 space-y-3">
          {displayPlayers.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/70 px-5 py-8 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
                <Users className="h-7 w-7" />
              </span>
              <p className="max-w-md text-sm font-semibold leading-relaxed text-[var(--zark-text-muted)]">
                {t.ux.emptyScoreboardHint}
              </p>
            </div>
          ) : (
            displayPlayers.map((player) => {
              const accent = getSeatAccent(player.accentId);
              const score = tabletop.scores[player.id] ?? 0;
              const tricks = tabletop.tricks[player.id] ?? 0;
              const bid = tabletop.bids[player.id] ?? 0;
              const previewDelta = calcWizardPreview(player.id);

              return (
                <div
                  key={player.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-4 py-3.5"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-white/80 shadow"
                      style={{ backgroundColor: accent.hex }}
                    >
                      <PlayerAvatarIcon avatarId={player.avatarId} className="h-8 w-8" />
                    </div>
                    <div>
                      <div
                        className={`font-display font-bold text-[var(--zark-text)] ${
                          readOnlyTv ? 'text-xl' : 'text-base'
                        }`}
                      >
                        {player.name}
                      </div>
                      <div
                        className={`font-mono font-bold text-[var(--zark-accent)] ${
                          readOnlyTv ? 'text-base' : 'text-sm'
                        }`}
                      >
                        {t.assisted.score}: <strong>{score}</strong>
                      </div>
                    </div>
                  </div>

                  {readOnlyTv ? (
                    <div className="flex flex-wrap items-center gap-3">
                      {mode === 'wizard-bids' && (
                        <>
                          <span className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3.5 py-2 font-mono text-base font-extrabold text-[var(--zark-text)]">
                            {t.assisted.bid}: <strong>{bid}</strong>
                          </span>
                          <span className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3.5 py-2 font-mono text-base font-extrabold text-[var(--zark-secondary)]">
                            {t.assisted.tricks}: <strong>{tricks}</strong>
                          </span>
                          <span
                            className={`min-w-[64px] text-right font-mono text-lg font-extrabold ${
                              previewDelta >= 0
                                ? 'text-[var(--zark-secondary)]'
                                : 'text-[var(--zark-danger)]'
                            }`}
                          >
                            {previewDelta >= 0 ? `+${previewDelta}` : previewDelta}
                          </span>
                        </>
                      )}
                      <span className="font-display rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] px-4 py-1.5 font-mono text-2xl font-black tabular-nums text-[var(--zark-text)]">
                        {score}
                      </span>
                    </div>
                  ) : mode === 'wizard-bids' ? (
                    <div className="flex flex-wrap items-center gap-2.5 text-sm">
                      {/* Big Bid Stepper */}
                      <div className="flex items-center gap-1.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2.5 py-1.5">
                        <span className="text-xs font-extrabold uppercase text-[var(--zark-text-muted)]">
                          {t.assisted.bid}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            play('tap');
                            onSetBid(player.id, Math.max(0, bid - 1));
                          }}
                          aria-label={`${player.name}: ${t.assisted.bid} -1`}
                          className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
                        >
                          <Minus className="h-4 w-4" />
                        </button>
                        <span className="min-w-[28px] text-center font-mono text-base font-extrabold text-[var(--zark-text)]">
                          {bid}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            play('tap');
                            onSetBid(player.id, Math.min(tabletop.roundNumber, bid + 1));
                          }}
                          aria-label={`${player.name}: ${t.assisted.bid} +1`}
                          className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl"
                        >
                          <Plus className="h-4 w-4" />
                        </button>
                      </div>

                      <span className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-2 font-mono text-sm font-bold text-[var(--zark-secondary)]">
                        {t.assisted.tricks}: <strong>{tricks}</strong>
                      </span>

                      <span
                        className={`min-w-[56px] text-right font-mono text-base font-extrabold ${
                          previewDelta >= 0
                            ? 'text-[var(--zark-secondary)]'
                            : 'text-[var(--zark-danger)]'
                        }`}
                      >
                        {previewDelta >= 0 ? `+${previewDelta}` : previewDelta}
                      </span>
                    </div>
                  ) : (
                    <div className="grid w-full grid-cols-3 gap-1.5 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
                      {[-50, -10, -1, 1, 10, 50].map((delta) => (
                        <button
                          key={delta}
                          type="button"
                          onClick={() => {
                            play('tap');
                            onAdjustScore(player.id, delta);
                          }}
                          aria-label={`${player.name}: ${t.assisted.score} ${delta > 0 ? `+${delta}` : delta}`}
                          className={`btn-tactile min-h-[48px] min-w-[52px] rounded-xl px-2.5 py-1.5 font-mono text-sm font-extrabold ${
                            delta > 0 ? 'btn-tactile-emerald' : 'btn-tactile-rose'
                          }`}
                        >
                          {delta > 0 ? `+${delta}` : delta}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Wizard Commit Round Action */}
        {!readOnlyTv && mode === 'wizard-bids' && displayPlayers.length > 0 && (
          <button
            type="button"
            onClick={() => {
              play('win');
              onCommitWizardRound();
            }}
            className="btn-tactile btn-tactile-gold mt-5 inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-5 py-3 text-base font-extrabold"
          >
            <CheckCircle2 className="h-5 w-5" />
            {t.assisted.finishWizardRound}
          </button>
        )}

        {readOnlyTv && (
          <p className="mt-4 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 px-4 py-2.5 text-center text-sm font-bold text-[var(--zark-text-muted)]">
            {t.ux.tvCloseFromPhoneHint}
          </p>
        )}

        {/* Round History */}
        {tabletop.scoreHistory.length > 0 && (
          <div className="mt-5 border-t-2 border-[var(--zark-border)] pt-4">
            <h3 className="font-display flex items-center gap-2 text-base font-bold text-[var(--zark-text)]">
              <Award className="h-5 w-5 text-[var(--zark-accent)]" />
              {t.assisted.history}
            </h3>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-[var(--zark-border)] text-[var(--zark-text-muted)]">
                    <th className="py-2 pr-3">{t.assisted.round}</th>
                    {displayPlayers.map((p) => (
                      <th key={p.id} className="px-2 py-2 font-bold text-[var(--zark-text)]">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tabletop.scoreHistory.map((entry) => (
                    <tr key={entry.round} className="border-b border-[var(--zark-border)]/60">
                      <td className="py-2 pr-3 font-mono font-bold text-[var(--zark-text-muted)]">
                        #{entry.round}
                      </td>
                      {displayPlayers.map((p) => {
                        const d = entry.deltas[p.id] ?? 0;
                        const b = entry.bids?.[p.id];
                        const tr = entry.tricks?.[p.id];
                        return (
                          <td key={p.id} className="px-2 py-2 font-mono font-bold">
                            <span
                              className={
                                d >= 0
                                  ? 'text-[var(--zark-secondary)]'
                                  : 'text-[var(--zark-danger)]'
                              }
                            >
                              {d >= 0 ? `+${d}` : d}
                            </span>
                            {b !== undefined && tr !== undefined && (
                              <span className="ml-1 text-xs text-[var(--zark-text-muted)]">
                                ({tr}/{b})
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
