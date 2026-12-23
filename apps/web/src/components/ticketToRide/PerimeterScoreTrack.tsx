import type { ReactNode } from 'react';
import {
  TICKET_TO_RIDE_TRACK_LENGTH,
  extractInitials,
  type RoomPlayer,
  type TrainPlayerColor,
} from '@zark/shared';
import { useI18n } from '../../i18n';
import { TRAIN_PLAYER_COLOR_THEMES } from './trainColors';

interface PerimeterScoreTrackProps {
  playerOrder: readonly string[];
  players: readonly RoomPlayer[];
  playerColors: Readonly<Record<string, TrainPlayerColor>>;
  scores: Readonly<Record<string, number>>;
  compact?: boolean;
  children: ReactNode;
}

const TOP_CELLS = Array.from({ length: 30 }, (_, i) => i); // 0..29
const RIGHT_CELLS = Array.from({ length: 20 }, (_, i) => 30 + i); // 30..49
const BOTTOM_CELLS = Array.from({ length: 30 }, (_, i) => 79 - i); // 79..50 (reversed so clockwise!)
const LEFT_CELLS = Array.from({ length: 20 }, (_, i) => 99 - i); // 99..80 (reversed so clockwise!)

const COMPACT_TICKS = [0, 20, 40, 60, 80, 100] as const;

export function PerimeterScoreTrack({
  playerOrder,
  players,
  playerColors,
  scores,
  compact = false,
  children,
}: PerimeterScoreTrackProps) {
  const { t } = useI18n();
  const playerMap = new Map(players.map((p) => [p.id, p]));

  const getInitials = (pid: string): string => {
    if (pid === 'solo') return 'S';
    const player = playerMap.get(pid);
    return player ? extractInitials(player.name) : pid.slice(0, 1).toUpperCase();
  };

  const getName = (pid: string): string =>
    pid === 'solo' ? t.ux.soloDemo : (playerMap.get(pid)?.name ?? pid);

  // Group players sharing the same track cell (score mod 100)
  const markersByCell = new Map<
    number,
    Array<{ pid: string; color: TrainPlayerColor; score: number; laps: number; initials: string; name: string }>
  >();

  for (const pid of playerOrder) {
    const score = scores[pid] ?? 0;
    const clamped = Math.max(0, score);
    const cell = clamped % TICKET_TO_RIDE_TRACK_LENGTH;
    const laps = Math.floor(clamped / TICKET_TO_RIDE_TRACK_LENGTH);
    const color = playerColors[pid] ?? 'blue';
    const list = markersByCell.get(cell) ?? [];
    list.push({
      pid,
      color,
      score,
      laps,
      initials: getInitials(pid),
      name: getName(pid),
    });
    markersByCell.set(cell, list);
  }

  // Compact mobile horizontal 0–100 rail (zero horizontal overflow at 360px)
  if (compact) {
    return (
      <div className="flex min-h-0 flex-1 flex-col gap-1">
        <div
          data-ttr-perimeter-track="compact"
          aria-label={t.ticketToRide.perimeterTrackLabel}
          className="relative shrink-0 rounded-2xl border-2 border-amber-500/45 bg-[#1b140d]/90 px-2.5 pb-1.5 pt-2.5 shadow-inner"
        >
          <div className="relative h-6 w-full">
            {/* Horizontal track line */}
            <div
              aria-hidden="true"
              className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-amber-200/25"
            />
            {COMPACT_TICKS.map((tick) => (
              <div
                key={tick}
                aria-hidden="true"
                className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                style={{ left: `${tick}%` }}
              >
                <span className="h-3 w-0.5 bg-amber-300/60" />
                <span className="mt-3.5 font-mono text-[9px] font-bold leading-none text-amber-200/80 tabular-nums">
                  {tick}
                </span>
              </div>
            ))}

            {/* Player colored train tokens */}
            {playerOrder.map((pid, idx) => {
              const score = scores[pid] ?? 0;
              const clamped = Math.max(0, score);
              const pct = (clamped % TICKET_TO_RIDE_TRACK_LENGTH) / TICKET_TO_RIDE_TRACK_LENGTH * 100;
              const laps = Math.floor(clamped / TICKET_TO_RIDE_TRACK_LENGTH);
              const color = playerColors[pid] ?? 'blue';
              const theme = TRAIN_PLAYER_COLOR_THEMES[color];
              const offsetY = (idx % 2 === 0 ? -1 : 1) * 4;
              return (
                <div
                  key={pid}
                  data-ttr-track-marker={pid}
                  title={`${getName(pid)}: ${score}`}
                  className="absolute top-1/2 flex h-5 min-w-[20px] -translate-x-1/2 items-center justify-center rounded-full border-2 px-1 font-mono text-[9px] font-black leading-none shadow-md transition-[left] duration-300"
                  style={{
                    left: `${Math.min(98, Math.max(2, pct))}%`,
                    transform: `translate(-50%, calc(-50% + ${offsetY}px))`,
                    backgroundColor: theme.hex,
                    borderColor: theme.ring,
                    color: theme.text,
                  }}
                >
                  {laps > 0 ? `+` : ''}
                  {score % 100}
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[9px] font-extrabold uppercase tracking-wider text-amber-200/75">
            <span>{t.ticketToRide.perimeterTrackLabel}</span>
            <span>0 → 99</span>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
    );
  }

  const renderCell = (cell: number, orientation: 'h' | 'v') => {
    const isMilestone = cell % 5 === 0;
    const isTen = cell % 10 === 0;
    const occupants = markersByCell.get(cell) ?? [];

    return (
      <div
        key={cell}
        data-ttr-track-cell={cell}
        className={`relative flex items-center justify-center border border-amber-200/20 ${
          isMilestone
            ? isTen
              ? 'bg-amber-400/30 text-amber-100'
              : 'bg-amber-300/18 text-amber-100/95'
            : 'bg-black/25 text-amber-100/45'
        } ${orientation === 'h' ? 'h-7 min-w-0 flex-1 sm:h-8' : 'w-7 min-h-0 flex-1 sm:w-8'}`}
      >
        <span
          className={`font-mono leading-none tabular-nums ${
            isMilestone ? 'text-[9px] font-black sm:text-[10px]' : 'text-[8px] font-semibold'
          }`}
        >
          {isMilestone || occupants.length === 0 ? (isMilestone ? cell : '·') : ''}
        </span>

        {occupants.length > 0 && (
          <div className="pointer-events-none absolute inset-0 z-20 flex flex-wrap items-center justify-center gap-px">
            {occupants.map((occ) => {
              const theme = TRAIN_PLAYER_COLOR_THEMES[occ.color];
              return (
                <span
                  key={occ.pid}
                  data-ttr-track-marker={occ.pid}
                  title={`${occ.name}: ${occ.score}`}
                  className="relative flex h-5 w-5 items-center justify-center rounded-full border-2 font-mono text-[8px] font-black leading-none shadow-lg transition-all duration-300 sm:h-6 sm:w-6 sm:text-[9px]"
                  style={{
                    backgroundColor: theme.hex,
                    borderColor: theme.ring,
                    color: theme.text,
                    boxShadow: `0 0 10px ${theme.glow}`,
                  }}
                >
                  {occ.initials.slice(0, 1)}
                  {occ.laps > 0 && (
                    <span className="absolute -right-1.5 -top-1.5 rounded-full bg-amber-300 px-0.5 text-[7px] font-black leading-tight text-[#1f1408] shadow">
                      {occ.laps}
                    </span>
                  )}
                </span>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      data-ttr-perimeter-track="full"
      aria-label={t.ticketToRide.perimeterTrackLabel}
      className="zark-wood-frame relative flex h-full min-h-0 w-full flex-1 flex-col overflow-hidden rounded-2xl border-[3px] p-1 shadow-2xl sm:rounded-3xl sm:p-1.5"
    >
      {/* Top Rail: 0..29 left → right */}
      <div className="flex w-full shrink-0 gap-px overflow-hidden rounded-t-xl border-x border-t border-amber-400/50 bg-[#23190f] p-0.5">
        {TOP_CELLS.map((cell) => renderCell(cell, 'h'))}
      </div>

      {/* Middle Row: Left Rail (99..80) | Felt Table | Right Rail (30..49) */}
      <div className="flex min-h-0 flex-1 items-stretch">
        <div className="flex shrink-0 flex-col gap-px border-l border-amber-400/50 bg-[#23190f] p-0.5">
          {LEFT_CELLS.map((cell) => renderCell(cell, 'v'))}
        </div>

        <div className="zark-felt-mat relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden border-2 border-[var(--zark-felt-ring)] p-2 sm:p-3">
          {children}
        </div>

        <div className="flex shrink-0 flex-col gap-px border-r border-amber-400/50 bg-[#23190f] p-0.5">
          {RIGHT_CELLS.map((cell) => renderCell(cell, 'v'))}
        </div>
      </div>

      {/* Bottom Rail: 79..50 left → right (so clockwise goes right→left along bottom) */}
      <div className="flex w-full shrink-0 gap-px overflow-hidden rounded-b-xl border-x border-b border-amber-400/50 bg-[#23190f] p-0.5">
        {BOTTOM_CELLS.map((cell) => renderCell(cell, 'h'))}
      </div>
    </div>
  );
}
