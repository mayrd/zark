import { Award, CheckCircle2, Minus, Plus, Trophy, X } from 'lucide-react';
import { getSeatAccent, type RoomPlayer, type TabletopClientState } from '@zark/shared';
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
}: ScoreboardDrawerProps) {
  const { t } = useI18n();
  const { play } = useSound();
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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="zark-panel max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl border-2 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[var(--zark-border)] pb-4">
          <div className="flex items-center gap-3">
            <Trophy className="h-7 w-7 text-[var(--zark-accent)]" />
            <div>
              <h2 className="font-display text-xl font-bold text-[var(--zark-text)]">
                {t.assisted.scoreboard}
              </h2>
              <p className="text-sm font-medium text-[var(--zark-text-muted)]">
                {t.assisted.round} {tabletop.roundNumber}
                {mode === 'wizard-bids' ? ` · ${t.assisted.wizardFormulaHint}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            aria-label={t.assisted.close}
          >
            <X className="h-6 w-6" />
          </button>
        </div>

        {/* Player Rows */}
        <div className="mt-4 space-y-3">
          {displayPlayers.map((player) => {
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
                    className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-white/80 shadow"
                    style={{ backgroundColor: accent.hex }}
                  >
                    <PlayerAvatarIcon avatarId={player.avatarId} className="h-8 w-8" />
                  </div>
                  <div>
                    <div className="font-display text-base font-bold text-[var(--zark-text)]">
                      {player.name}
                    </div>
                    <div className="font-mono text-sm font-bold text-[var(--zark-accent)]">
                      {t.assisted.score}: <strong>{score}</strong>
                    </div>
                  </div>
                </div>

                {mode === 'wizard-bids' ? (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {/* Big Bid Stepper */}
                    <div className="flex items-center gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2.5 py-1.5">
                      <span className="text-xs font-extrabold uppercase text-[var(--zark-text-muted)]">
                        {t.assisted.bid}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          play('tap');
                          onSetBid(player.id, Math.max(0, bid - 1));
                        }}
                        className="btn-tactile btn-tactile-surface flex h-10 w-10 items-center justify-center rounded-xl"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-7 text-center font-mono text-base font-extrabold text-[var(--zark-text)]">
                        {bid}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          play('tap');
                          onSetBid(player.id, Math.min(tabletop.roundNumber, bid + 1));
                        }}
                        className="btn-tactile btn-tactile-surface flex h-10 w-10 items-center justify-center rounded-xl"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <span className="rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-3 py-2 font-mono text-sm font-bold text-[var(--zark-secondary)]">
                      {t.assisted.tricks}: <strong>{tricks}</strong>
                    </span>

                    <span
                      className={`min-w-[56px] text-right font-mono text-base font-extrabold ${
                        previewDelta >= 0 ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {previewDelta >= 0 ? `+${previewDelta}` : previewDelta}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[-50, -10, -1, 1, 10, 50].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => {
                          play('tap');
                          onAdjustScore(player.id, delta);
                        }}
                        className={`btn-tactile min-h-[44px] min-w-[48px] rounded-xl px-2.5 py-1.5 font-mono text-sm font-extrabold ${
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
          })}
        </div>

        {/* Wizard Commit Round Action */}
        {mode === 'wizard-bids' && displayPlayers.length > 0 && (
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
                            <span className={d >= 0 ? 'text-emerald-500' : 'text-rose-500'}>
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
