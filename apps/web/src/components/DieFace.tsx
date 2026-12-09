import { Lock } from 'lucide-react';

interface DieFaceProps {
  value: number;
  locked?: boolean;
  size?: 'sm' | 'md' | 'lg';
  accentHex?: string;
  rollKey?: number;
  lockedLabel?: string;
  onClick?: () => void;
}

const PIPS: Readonly<Record<number, readonly [number, number][]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

const SIZE_MAP = {
  sm: 'h-10 w-10 rounded-xl',
  md: 'h-14 w-14 rounded-2xl',
  lg: 'h-20 w-20 rounded-2xl',
};

export function DieFace({
  value,
  locked = false,
  size = 'md',
  accentHex = '#22d3ee',
  rollKey,
  lockedLabel,
  onClick,
}: DieFaceProps) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIPS[safeVal] ?? PIPS[1]!;

  return (
    <button
      key={`${rollKey ?? 0}-${locked ? 'locked' : 'free'}`}
      type="button"
      onClick={onClick}
      className={`relative flex shrink-0 items-center justify-center border-2 bg-gradient-to-br from-slate-100 via-white to-slate-200 shadow-lg transition active:scale-95 ${
        SIZE_MAP[size]
      } ${!locked && rollKey ? 'die-tumble' : ''} ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        borderColor: locked ? '#fbbf24' : accentHex,
        boxShadow: locked
          ? '0 0 18px rgba(251, 191, 36, 0.45)'
          : `0 0 20px ${accentHex}44`,
      }}
    >
      <svg viewBox="0 0 100 100" className="h-[82%] w-[82%]" aria-label={`Die ${safeVal}`}>
        {pips.map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={safeVal === 1 ? 13 : 9.5}
            fill={safeVal === 6 ? '#e11d48' : '#0f172a'}
          />
        ))}
      </svg>

      {locked && (
        <span
          title={lockedLabel}
          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-amber-300 bg-slate-950 text-amber-300 shadow"
        >
          <Lock className="h-2.5 w-2.5" />
        </span>
      )}
    </button>
  );
}
