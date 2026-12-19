import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookmarkPlus,
  Clock,
  Play,
  Save,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  getSeatAccent,
  type CustomGamePackDef,
  type RoomState,
} from '@zark/shared';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { getGameMeta } from '../i18n/gameMeta';

type HistoryTab = 'saves' | 'leaderboard';

interface GameNightHistoryModalProps {
  open: boolean;
  onClose: () => void;
  room: RoomState | null;
  customPacks: readonly CustomGamePackDef[];
  canSaveTable: boolean;
  onSaveGame: (label: string) => Promise<boolean>;
  onLoadSavedGame: (saveId: string) => Promise<boolean>;
  onDeleteSavedGame: (saveId: string) => Promise<boolean>;
  onRecordHistory: () => Promise<boolean>;
}

interface LeaderboardRow {
  key: string;
  name: string;
  accentId: string;
  wins: number;
  points: number;
  matches: number;
}

export function GameNightHistoryModal({
  open,
  onClose,
  room,
  customPacks,
  canSaveTable,
  onSaveGame,
  onLoadSavedGame,
  onDeleteSavedGame,
  onRecordHistory,
}: GameNightHistoryModalProps) {
  const { t, locale } = useI18n();
  const { play } = useSound();
  const titleId = useId();
  const labelInputId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<HistoryTab>('saves');
  const [labelInput, setLabelInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const deleteTimerRef = useRef<number | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) {
      setArmedDeleteId(null);
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
        deleteTimerRef.current = null;
      }
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
      }
    };
  }, []);

  const savedGames = useMemo(() => room?.savedGames ?? [], [room?.savedGames]);
  const historyEntries = useMemo(() => room?.gameNightHistory ?? [], [room?.gameNightHistory]);

  const leaderboard = useMemo<LeaderboardRow[]>(() => {
    const map = new Map<string, LeaderboardRow>();
    for (const entry of historyEntries) {
      const winnerNorm = entry.winnerName?.trim().toLowerCase() ?? null;
      const seenInEntry = new Set<string>();
      for (const s of entry.standings) {
        const cleanName = s.name.trim();
        if (!cleanName) continue;
        const key = cleanName.toLowerCase();
        seenInEntry.add(key);
        const existing = map.get(key) ?? {
          key,
          name: cleanName,
          accentId: s.accentId ?? 'amber',
          wins: 0,
          points: 0,
          matches: 0,
        };
        existing.points += s.score;
        existing.matches += 1;
        if (winnerNorm && key === winnerNorm) {
          existing.wins += 1;
        }
        map.set(key, existing);
      }
      if (winnerNorm && !seenInEntry.has(winnerNorm) && entry.winnerName) {
        const existing = map.get(winnerNorm) ?? {
          key: winnerNorm,
          name: entry.winnerName.trim(),
          accentId: 'amber',
          wins: 0,
          points: 0,
          matches: 0,
        };
        existing.wins += 1;
        existing.matches += 1;
        map.set(winnerNorm, existing);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.points !== a.points) return b.points - a.points;
      return a.name.localeCompare(b.name);
    });
  }, [historyEntries]);

  if (!open || !room || typeof document === 'undefined') return null;

  const formatTimestamp = (ts: number): string => {
    try {
      return new Intl.DateTimeFormat(locale, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(ts));
    } catch {
      return new Date(ts).toLocaleString();
    }
  };

  const handleSaveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    play('tap');
    setBusy(true);
    const ok = await onSaveGame(labelInput.trim());
    setBusy(false);
    if (ok) {
      setLabelInput('');
      play('card');
    }
  };

  const handleLoadSave = async (saveId: string) => {
    if (busy) return;
    play('tap');
    setBusy(true);
    const ok = await onLoadSavedGame(saveId);
    setBusy(false);
    if (ok) {
      play('win');
      onClose();
    }
  };

  const handleDeleteTap = async (saveId: string) => {
    if (busy) return;
    if (armedDeleteId !== saveId) {
      play('tap');
      setArmedDeleteId(saveId);
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
      }
      deleteTimerRef.current = window.setTimeout(() => {
        deleteTimerRef.current = null;
        setArmedDeleteId(null);
      }, 4000);
      return;
    }

    if (deleteTimerRef.current !== null) {
      window.clearTimeout(deleteTimerRef.current);
      deleteTimerRef.current = null;
    }
    setArmedDeleteId(null);
    play('tap');
    setBusy(true);
    await onDeleteSavedGame(saveId);
    setBusy(false);
  };

  const handleLogCurrentScores = async () => {
    if (busy) return;
    play('tap');
    setBusy(true);
    const ok = await onRecordHistory();
    setBusy(false);
    if (ok) {
      play('win');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-history-modal="true"
        className="zark-panel max-h-[90dvh] w-full max-w-2xl overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 shadow-2xl outline-none sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--zark-border)] pb-3.5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
              <Trophy className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2
              id={titleId}
              className="font-display min-w-0 break-words text-xl font-bold leading-tight text-[var(--zark-text)]"
            >
              {t.ux.historyModalTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onClose();
            }}
            aria-label={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Tab Switcher */}
        <div
          role="tablist"
          className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'saves'}
            data-history-tab="saves"
            onClick={() => {
              play('tap');
              setTab('saves');
            }}
            className={`btn-tactile inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-extrabold leading-tight ${
              tab === 'saves' ? 'btn-tactile-gold' : 'bg-transparent text-[var(--zark-text)]'
            }`}
          >
            <Save className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.ux.historyTabSaves}</span>
            <span className="rounded-lg bg-black/15 px-1.5 py-0.5 font-mono text-xs tabular-nums">
              {savedGames.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === 'leaderboard'}
            data-history-tab="leaderboard"
            onClick={() => {
              play('tap');
              setTab('leaderboard');
            }}
            className={`btn-tactile inline-flex min-h-[48px] min-w-0 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-extrabold leading-tight ${
              tab === 'leaderboard'
                ? 'btn-tactile-gold'
                : 'bg-transparent text-[var(--zark-text)]'
            }`}
          >
            <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{t.ux.historyTabLeaderboard}</span>
            <span className="rounded-lg bg-black/15 px-1.5 py-0.5 font-mono text-xs tabular-nums">
              {historyEntries.length}
            </span>
          </button>
        </div>

        {/* Tab 1: Saved Games */}
        {tab === 'saves' && (
          <div className="mt-4 space-y-4">
            <form
              onSubmit={(e) => void handleSaveSubmit(e)}
              className="flex flex-col gap-2 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3 sm:flex-row sm:items-center"
            >
              <label htmlFor={labelInputId} className="sr-only">
                {t.ux.saveGameLabelPlaceholder}
              </label>
              <input
                id={labelInputId}
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder={t.ux.saveGameLabelPlaceholder}
                maxLength={60}
                className="min-h-[48px] min-w-0 flex-1 rounded-xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-3.5 py-2 text-sm font-bold text-[var(--zark-text)] placeholder:font-normal placeholder:text-[var(--zark-text-muted)] focus:border-[var(--zark-accent)]"
              />
              <button
                type="submit"
                disabled={busy}
                data-save-game-submit="true"
                className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold disabled:opacity-50"
              >
                <BookmarkPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.saveGameAction}</span>
              </button>
            </form>

            {savedGames.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/60 px-4 py-8 text-center text-sm font-semibold text-[var(--zark-text-muted)]">
                {t.ux.noSavedGames}
              </div>
            ) : (
              <div className="space-y-2.5">
                {savedGames.map((save) => {
                  const meta = getGameMeta(t, locale, save.gameId, customPacks);
                  const isArmed = armedDeleteId === save.id;
                  return (
                    <div
                      key={save.id}
                      data-saved-game-item={save.id}
                      className="flex flex-col gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display text-base font-bold text-[var(--zark-text)]">
                            {save.label}
                          </span>
                          <span className="rounded-lg border border-[var(--zark-accent)]/50 bg-[var(--zark-accent-soft)] px-2 py-0.5 text-xs font-extrabold text-[var(--zark-text)]">
                            {meta.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-[var(--zark-text-muted)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatTimestamp(save.createdAt)}
                          </span>
                          {save.playerNames.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <Users className="h-3.5 w-3.5" aria-hidden="true" />
                              {t.ux.savedPlayersLabel}: {save.playerNames.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          data-load-save-id={save.id}
                          onClick={() => void handleLoadSave(save.id)}
                          className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-sm font-extrabold disabled:opacity-50"
                        >
                          <Play className="h-4 w-4 shrink-0 fill-current" aria-hidden="true" />
                          <span>{t.ux.loadSaveAction}</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          data-delete-save-id={save.id}
                          aria-live="polite"
                          onClick={() => void handleDeleteTap(save.id)}
                          className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-extrabold disabled:opacity-50 ${
                            isArmed ? 'btn-tactile-rose' : 'btn-tactile-surface'
                          }`}
                        >
                          {isArmed ? (
                            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Trash2
                              className="h-4 w-4 shrink-0 text-[var(--zark-danger)]"
                              aria-hidden="true"
                            />
                          )}
                          <span>{isArmed ? t.ux.tapAgainConfirm : t.ux.deleteSaveAction}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Game-Night Leaderboard & Match Log */}
        {tab === 'leaderboard' && (
          <div className="mt-4 space-y-5">
            {canSaveTable && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busy}
                  data-log-history-btn="true"
                  onClick={() => void handleLogCurrentScores()}
                  className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-extrabold disabled:opacity-50"
                >
                  <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.ux.logCurrentScores}</span>
                </button>
              </div>
            )}

            {historyEntries.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-[var(--zark-border-strong)] bg-[var(--zark-panel-alt)]/60 px-4 py-8 text-center text-sm font-semibold text-[var(--zark-text-muted)]">
                {t.ux.noHistoryYet}
              </div>
            ) : (
              <>
                <section className="space-y-2.5">
                  <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                    {t.ux.leaderboardTitle}
                  </h3>
                  <div className="space-y-2">
                    {leaderboard.map((row, idx) => {
                      const accent = getSeatAccent(row.accentId);
                      return (
                        <div
                          key={row.key}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3.5 py-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-black text-white shadow"
                              style={{ backgroundColor: accent.hex }}
                            >
                              #{idx + 1}
                            </span>
                            <span className="truncate font-display text-base font-bold text-[var(--zark-text)]">
                              {row.name}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2 font-mono text-sm font-extrabold">
                            <span className="rounded-xl border border-[var(--zark-accent)]/60 bg-[var(--zark-accent-soft)] px-2.5 py-1 text-[var(--zark-text)]">
                              {row.wins} {t.ux.leaderboardWins}
                            </span>
                            <span className="rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2.5 py-1 text-[var(--zark-text-muted)]">
                              {row.points} {t.ux.leaderboardPoints}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-2.5 border-t border-[var(--zark-border)] pt-4">
                  <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                    {t.ux.matchLogTitle}
                  </h3>
                  <div className="space-y-2">
                    {historyEntries.map((entry) => {
                      const meta = getGameMeta(t, locale, entry.gameId, customPacks);
                      return (
                        <div
                          key={entry.id}
                          className="rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] p-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-display text-sm font-bold text-[var(--zark-text)]">
                              {meta.title}
                            </span>
                            <span className="text-xs font-semibold text-[var(--zark-text-muted)]">
                              {formatTimestamp(entry.playedAt)}
                            </span>
                          </div>
                          {entry.winnerName && (
                            <p className="mt-1 text-xs font-extrabold text-[var(--zark-secondary)]">
                              {t.ux.winnerLabel}: {entry.winnerName}
                            </p>
                          )}
                          {entry.standings.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {entry.standings.map((s, i) => (
                                <span
                                  key={`${entry.id}-${i}`}
                                  className="rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-2 py-0.5 font-mono text-xs font-bold text-[var(--zark-text)]"
                                >
                                  {s.name}: {s.score}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
