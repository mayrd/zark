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
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const SIZE_MAP = {
  sm: 'h-12 w-12 rounded-2xl',
  md: 'h-16 w-16 rounded-2xl',
  lg: 'h-24 w-24 rounded-3xl',
};

/**
 * Chunky tactile 3D-shaded ivory/wooden family die with recessed concave pips
 * and ruby-red 1 & 6 faces for classic tabletop charm.
 */
export function DieFace({
  value,
  locked = false,
  size = 'md',
  accentHex = '#f59e0b',
  rollKey,
  lockedLabel,
  onClick,
}: DieFaceProps) {
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIPS[safeVal] ?? PIPS[1]!;
  const isRedFace = safeVal === 1 || safeVal === 6;

  return (
    <button
      key={`${rollKey ?? 0}-${locked ? 'locked' : 'free'}`}
      type="button"
      onClick={onClick}
      className={`btn-tactile relative flex shrink-0 items-center justify-center border-[3px] border-b-[6px] bg-gradient-to-br from-[#fffefb] via-[#fdf6e7] to-[#e7d6b8] transition ${
        SIZE_MAP[size]
      } ${!locked && rollKey ? 'die-tumble' : ''} ${onClick ? 'cursor-pointer' : 'cursor-default'}`}
      style={{
        borderColor: locked ? '#f59e0b' : '#d6be96',
        borderBottomColor: locked ? '#b45309' : '#a88c60',
        boxShadow: locked
          ? '0 8px 20px rgba(245, 158, 11, 0.45), inset 0 2px 3px rgba(255,255,255,0.9)'
          : `0 8px 20px rgba(0, 0, 0, 0.36), 0 0 0 3px ${accentHex}44, inset 0 2px 3px rgba(255,255,255,0.9)`,
      }}
    >
      <svg viewBox="0 0 100 100" className="h-[84%] w-[84%]" aria-label={`Die ${safeVal}`}>
        {pips.map(([cx, cy], idx) => (
          <g key={idx}>
            {/* Subtle highlight rim under concave pip */}
            <circle cx={cx} cy={cy + 1.8} r={safeVal === 1 ? 14 : 10} fill="rgba(255,255,255,0.75)" />
            <circle
              cx={cx}
              cy={cy}
              r={safeVal === 1 ? 14 : 10}
              fill={isRedFace ? '#dc2626' : '#1e293b'}
            />
            <circle
              cx={cx - 2.2}
              cy={cy - 2.2}
              r={safeVal === 1 ? 3.5 : 2.3}
              fill="rgba(255,255,255,0.22)"
            />
          </g>
        ))}
      </svg>

      {locked && (
        <span
          title={lockedLabel}
          className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-[#f59e0b] text-[#1f1408] shadow-md"
        >
          <Lock className="h-3.5 w-3.5" />
        </span>
      )}
    </button>
  );
}
