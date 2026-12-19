import type { ReactNode } from 'react';
import { ArrowRightLeft, Eye, Pencil, UserX } from 'lucide-react';
import {
  MAX_SEATED_PLAYERS,
  PLAYER_AVATARS,
  SEAT_ACCENTS,
  getSeatAccent,
  type DeviceRole,
  type PlayerAvatarId,
  type RoomPlayer,
  type RoomState,
  type TableEdge,
} from '@zark/shared';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';

export interface LobbyRosterSectionProps {
  room: RoomState;
  role: DeviceRole;
  currentPlayer: RoomPlayer | null;
  currentPlayerId: string | null;
  seatedCount: number;
  showSeatMap: boolean;
  assigningPlayerId: string | null;
  seatMapSelectedPlayer: RoomPlayer | null;
  editingProfile: boolean;
  onToggleEditingProfile: () => void;
  onSelectAssignPlayer: (playerId: string | null | ((prev: string | null) => string | null)) => void;
  onLeaveSeat: () => void;
  onRemovePlayer: (playerId: string) => void;
  onUpdateAccent: (accentId: string) => void;
  onUpdateAvatar: (avatarId: PlayerAvatarId) => void;
  formatEdgeLabel: (edge: TableEdge) => string;
  renderHostSeatEdgeGrid: (player: RoomPlayer) => ReactNode;
  play: (effect: SoundEffectName) => void;
}

export function LobbyRosterSection({
  room,
  role,
  currentPlayer,
  currentPlayerId,
  seatedCount,
  showSeatMap,
  assigningPlayerId,
  seatMapSelectedPlayer,
  editingProfile,
  onToggleEditingProfile,
  onSelectAssignPlayer,
  onLeaveSeat,
  onRemovePlayer,
  onUpdateAccent,
  onUpdateAvatar,
  formatEdgeLabel,
  renderHostSeatEdgeGrid,
  play,
}: LobbyRosterSectionProps) {
  const { t } = useI18n();

  return (
    <div
      className={
        role === 'player'
          ? 'lg:border-t-2 lg:border-[var(--zark-border)] lg:pt-4'
          : 'border-t-2 border-[var(--zark-border)] pt-4'
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-[var(--zark-text-muted)]">
        <span>
          {t.lobby.playersCount} ({seatedCount}/{MAX_SEATED_PLAYERS})
        </span>
        {role === 'player' && currentPlayer?.seat && (
          <button
            type="button"
            onClick={() => {
              play('tap');
              onLeaveSeat();
            }}
            className="inline-flex min-h-[48px] min-w-[48px] items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-bold text-[var(--zark-accent)] hover:underline"
          >
            <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.lobby.moveToSpectator}</span>
          </button>
        )}
      </div>

      {room.players.length === 0 ? (
        <p className="mt-2.5 text-sm text-[var(--zark-text-muted)]">
          {t.lobby.waitingForPlayers}
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2.5">
          {room.players.map((p) => {
            const accent = getSeatAccent(p.accentId);
            const isAway = p.presence === 'away';
            const isYou = p.id === currentPlayerId;
            const isAssignOpen = !showSeatMap && assigningPlayerId === p.id;
            const isSeatMapFocused = showSeatMap && seatMapSelectedPlayer?.id === p.id;
            const canRemoveAway = isAway && (role === 'table' || !isYou);

            return (
              <div
                key={p.id}
                className="rounded-2xl border-2 bg-[var(--zark-panel-alt)] p-2.5"
                style={{ borderColor: accent.hex }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-[min(100%,11rem)] flex-1 items-center gap-2.5">
                    <div className="relative shrink-0">
                      <PlayerAvatarIcon avatarId={p.avatarId} className="h-8 w-8" />
                      <span
                        className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[var(--zark-panel-alt)] ${
                          isAway ? 'bg-[var(--zark-danger)]' : 'bg-[var(--zark-secondary)]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-bold text-[var(--zark-text)]">
                          {p.name}
                        </span>
                        {isYou && (
                          <span className="rounded-md border border-[var(--zark-accent)]/60 bg-[var(--zark-accent-soft)] px-1.5 py-0.5 text-[11px] font-extrabold text-[var(--zark-text)]">
                            {t.lobby.youBadge}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {p.seat ? (
                          <span className="inline-flex items-center rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2 py-0.5 text-xs font-extrabold text-[var(--zark-text)]">
                            {formatEdgeLabel(p.seat.edge)}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--zark-border)] bg-[var(--zark-panel-solid)] px-2 py-0.5 text-xs font-bold text-[var(--zark-text-muted)]">
                            <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{t.lobby.spectatorsCount}</span>
                          </span>
                        )}

                        {isAway && (
                          <span className="inline-flex items-center rounded-lg border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-2 py-0.5 text-xs font-extrabold text-[var(--zark-text)]">
                            {t.ux.awayBadge}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`${t.ux.assignSeat}: ${p.name}`}
                      aria-expanded={!showSeatMap ? isAssignOpen : undefined}
                      aria-pressed={showSeatMap ? isSeatMapFocused : undefined}
                      onClick={() => {
                        play('tap');
                        if (showSeatMap) {
                          onSelectAssignPlayer(p.id);
                        } else {
                          onSelectAssignPlayer((prev) => (prev === p.id ? null : p.id));
                        }
                      }}
                      className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] max-w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold leading-tight ${
                        isAssignOpen || isSeatMapFocused
                          ? 'btn-tactile-gold'
                          : 'btn-tactile-surface'
                      }`}
                    >
                      <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 break-words">{t.ux.assignSeat}</span>
                    </button>

                    {canRemoveAway && (
                      <button
                        type="button"
                        aria-label={`${t.ux.removeAwayPlayer}: ${p.name}`}
                        title={t.ux.removeAwayPlayer}
                        onClick={() => {
                          play('tap');
                          onRemovePlayer(p.id);
                        }}
                        className="btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border-2 border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-2.5 text-[var(--zark-danger)] hover:brightness-105"
                      >
                        <UserX className="h-5 w-5 shrink-0" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expandable Host Seat Reassignment Tray */}
                {isAssignOpen && (
                  <div className="mt-2.5 border-t border-[var(--zark-border)] pt-2.5">
                    {renderHostSeatEdgeGrid(p)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Collapsible Quick Profile Editor for Joined Player */}
      {role === 'player' && currentPlayer && (
        <div className="mt-4 border-t border-[var(--zark-border)] pt-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-[min(100%,10rem)] flex-1 items-center gap-2.5">
              <PlayerAvatarIcon
                avatarId={currentPlayer.avatarId}
                className="h-9 w-9 shrink-0"
              />
              <span className="min-w-0 truncate text-sm font-bold text-[var(--zark-text)]">
                {currentPlayer.name}
              </span>
              <span
                className="h-4 w-4 shrink-0 rounded-full border-2 border-[var(--zark-panel-solid)] ring-1 ring-[var(--zark-border-strong)]"
                style={{ backgroundColor: getSeatAccent(currentPlayer.accentId).hex }}
                aria-hidden="true"
              />
            </div>

            <button
              type="button"
              aria-expanded={editingProfile}
              onClick={() => {
                play('tap');
                onToggleEditingProfile();
              }}
              className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-extrabold sm:text-sm ${
                editingProfile ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{editingProfile ? t.ux.hideProfile : t.ux.editProfile}</span>
            </button>
          </div>

          {editingProfile && (
            <div className="mt-3.5 space-y-3.5">
              <div>
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                  {t.avatars.pickerLabel}
                </p>
                <div className="grid grid-cols-[repeat(auto-fit,minmax(48px,1fr))] gap-1.5 sm:gap-2">
                  {PLAYER_AVATARS.map((av) => {
                    const selected = (currentPlayer.avatarId ?? 'fox') === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        aria-label={t.avatars[av.id]}
                        aria-pressed={selected}
                        title={t.avatars[av.id]}
                        onClick={() => {
                          play('tap');
                          onUpdateAvatar(av.id);
                        }}
                        className={`btn-tactile flex min-h-[48px] min-w-[48px] w-full items-center justify-center rounded-xl border-2 p-1.5 transition ${
                          selected
                            ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] ring-2 ring-[var(--zark-accent)]/40'
                            : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] hover:border-[var(--zark-accent)]/60'
                        }`}
                      >
                        <PlayerAvatarIcon avatarId={av.id} className="h-8 w-8 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {SEAT_ACCENTS.map((accent) => {
                  const selected = currentPlayer.accentId === accent.id;
                  const accentName = t.accents[accent.id] ?? accent.label;
                  return (
                    <button
                      key={accent.id}
                      type="button"
                      aria-label={accentName}
                      aria-pressed={selected}
                      title={accentName}
                      onClick={() => {
                        play('tap');
                        onUpdateAccent(accent.id);
                      }}
                      className={`btn-tactile flex min-h-[48px] min-w-[48px] items-center justify-center rounded-2xl border-2 transition ${
                        selected
                          ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] ring-2 ring-[var(--zark-accent)]/40'
                          : 'border-[var(--zark-border)] bg-[var(--zark-panel-solid)] hover:border-[var(--zark-accent)]/60'
                      }`}
                    >
                      <span
                        className="h-7 w-7 rounded-full border-2 border-[var(--zark-panel-solid)] ring-1 ring-[var(--zark-border-strong)] shadow"
                        style={{ backgroundColor: accent.hex }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
