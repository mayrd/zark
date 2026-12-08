import { Award, CheckCircle2, Minus, Plus, Trophy, X } from 'lucide-react';
import { getSeatAccent, type RoomPlayer, type TabletopClientState } from '@zark/shared';
import { useI18n } from '../i18n';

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-800 bg-slate-950 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800/80 pb-3.5">
          <div className="flex items-center gap-2.5">
            <Trophy className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-semibold text-white">{t.assisted.scoreboard}</h2>
              <p className="text-[11px] text-slate-400">
                {t.assisted.round} {tabletop.roundNumber}
                {mode === 'wizard-bids' ? ` · ${t.assisted.wizardFormulaHint}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 hover:text-white"
            aria-label={t.assisted.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Player Rows */}
        <div className="mt-4 space-y-2.5">
          {displayPlayers.map((player) => {
            const accent = getSeatAccent(player.accentId);
            const score = tabletop.scores[player.id] ?? 0;
            const tricks = tabletop.tricks[player.id] ?? 0;
            const bid = tabletop.bids[player.id] ?? 0;
            const previewDelta = calcWizardPreview(player.id);

            return (
              <div
                key={player.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 px-3.5 py-3"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold text-slate-950"
                    style={{ backgroundColor: accent.hex }}
                  >
                    {player.initials}
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-white">{player.name}</div>
                    <div className="font-mono text-xs text-cyan-300">
                      {t.assisted.score}: <strong>{score}</strong>
                    </div>
                  </div>
                </div>

                {mode === 'wizard-bids' ? (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    {/* Bid stepper */}
                    <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950 px-2 py-1">
                      <span className="text-[10px] uppercase text-slate-400">{t.assisted.bid}</span>
                      <button
                        type="button"
                        onClick={() => onSetBid(player.id, Math.max(0, bid - 1))}
                        className="rounded bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-5 text-center font-mono font-bold text-white">{bid}</span>
                      <button
                        type="button"
                        onClick={() =>
                          onSetBid(player.id, Math.min(tabletop.roundNumber, bid + 1))
                        }
                        className="rounded bg-slate-800 p-1 text-slate-200 hover:bg-slate-700"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>

                    {/* Tricks won */}
                    <span className="rounded-xl border border-slate-800 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-violet-300">
                      {t.assisted.tricks}: <strong>{tricks}</strong>
                    </span>

                    {/* Predicted Wizard round delta */}
                    <span
                      className={`min-w-[46px] text-right font-mono text-xs font-bold ${
                        previewDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {previewDelta >= 0 ? `+${previewDelta}` : previewDelta}
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-1">
                    {[-50, -10, -1, 1, 10, 50].map((delta) => (
                      <button
                        key={delta}
                        type="button"
                        onClick={() => onAdjustScore(player.id, delta)}
                        className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                          delta > 0
                            ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                            : 'border-rose-400/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20'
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
            onClick={onCommitWizardRound}
            className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-400 to-cyan-400 px-4 py-3 text-sm font-bold text-slate-950 shadow-[0_0_24px_rgba(167,139,250,0.28)] transition hover:brightness-110"
          >
            <CheckCircle2 className="h-4 w-4" />
            {t.assisted.finishWizardRound}
          </button>
        )}

        {/* Round History */}
        {tabletop.scoreHistory.length > 0 && (
          <div className="mt-5 border-t border-slate-800/80 pt-4">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <Award className="h-3.5 w-3.5 text-amber-400" />
              {t.assisted.history}
            </h3>
            <div className="mt-2.5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-1.5 pr-3">{t.assisted.round}</th>
                    {displayPlayers.map((p) => (
                      <th key={p.id} className="py-1.5 px-2 font-medium text-slate-300">
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tabletop.scoreHistory.map((entry) => (
                    <tr key={entry.round} className="border-b border-slate-800/50">
                      <td className="py-1.5 pr-3 font-mono text-slate-400">#{entry.round}</td>
                      {displayPlayers.map((p) => {
                        const d = entry.deltas[p.id] ?? 0;
                        const b = entry.bids?.[p.id];
                        const tr = entry.tricks?.[p.id];
                        return (
                          <td key={p.id} className="py-1.5 px-2 font-mono">
                            <span className={d >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                              {d >= 0 ? `+${d}` : d}
                            </span>
                            {b !== undefined && tr !== undefined && (
                              <span className="ml-1 text-[10px] text-slate-500">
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
