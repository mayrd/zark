import { useEffect, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { useI18n } from '../i18n';

export interface DieFaceProps {
  value: number;
  locked?: boolean;
  size?: 'sm' | 'md' | 'lg';
  /** Optional responsive CSS size (e.g. clamp(48px, ...)) overriding preset width/height */
  customSize?: string;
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
  sm: 'h-[48px] w-[48px] rounded-2xl',
  md: 'h-[64px] w-[64px] rounded-2xl',
  lg: 'h-[96px] w-[96px] rounded-3xl',
} as const;

/**
 * Chunky tactile 3D-shaded ivory/wooden family die with recessed concave pips
 * and ruby-red 1 & 6 faces for classic tabletop charm.
 */
export function DieFace({
  value,
  locked = false,
  size = 'md',
  customSize,
  accentHex = '#f59e0b',
  rollKey,
  lockedLabel,
  onClick,
}: DieFaceProps) {
  const { t } = useI18n();
  const safeVal = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIPS[safeVal] ?? PIPS[1]!;
  const isRedFace = safeVal === 1 || safeVal === 6;

  const resolvedLockedLabel = lockedLabel ?? t.board.locked;
  const dieAriaLabel = locked
    ? `${t.ux.dieAriaLabel} ${safeVal} (${resolvedLockedLabel})`
    : `${t.ux.dieAriaLabel} ${safeVal}`;
  const isLockToggle = Boolean(onClick && lockedLabel !== undefined);

  const prevRollKeyRef = useRef(rollKey);
  const [tumbleSeq, setTumbleSeq] = useState(0);
  const [isTumbling, setIsTumbling] = useState(false);

  useEffect(() => {
    if (locked) {
      setIsTumbling(false);
    }
    if (rollKey !== undefined && rollKey !== prevRollKeyRef.current) {
      prevRollKeyRef.current = rollKey;
      if (!locked) {
        setTumbleSeq((n) => n + 1);
        setIsTumbling(true);
      }
    }
  }, [rollKey, locked]);

  const sizeClasses = customSize
    ? size === 'lg'
      ? 'rounded-3xl'
      : 'rounded-2xl'
    : SIZE_MAP[size];

  const content = (
    <>
      <span
        key={tumbleSeq}
        onAnimationEnd={() => setIsTumbling(false)}
        className={`flex h-full w-full items-center justify-center rounded-[inherit] border-[3px] border-b-[6px] bg-gradient-to-br from-[#fffefb] via-[#fdf6e7] to-[#e7d6b8] ${
          isTumbling && !locked ? 'die-tumble' : ''
        }`}
        style={{
          borderColor: locked ? '#f59e0b' : '#bfa275',
          borderBottomColor: locked ? '#b45309' : '#8f7349',
          boxShadow: locked
            ? '0 8px 20px rgba(245, 158, 11, 0.45), inset 0 2px 3px rgba(255,255,255,0.9)'
            : `0 8px 20px rgba(0, 0, 0, 0.36), 0 0 0 3px ${accentHex}44, inset 0 2px 3px rgba(255,255,255,0.9)`,
        }}
      >
        <svg viewBox="0 0 100 100" className="h-[84%] w-[84%]" aria-hidden="true">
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
      </span>

      {locked && (
        <span
          title={resolvedLockedLabel}
          aria-hidden="true"
          className="absolute -right-2 -top-2 flex h-[24px] w-[24px] items-center justify-center rounded-full border-2 border-white bg-[#f59e0b] text-[#1f1408] shadow-md"
        >
          <Lock className="h-[13px] w-[13px]" aria-hidden="true" />
        </span>
      )}
    </>
  );

  if (!onClick) {
    return (
      <div
        role="img"
        aria-label={dieAriaLabel}
        className={`relative flex shrink-0 items-center justify-center ${sizeClasses}`}
        style={customSize ? { width: customSize, height: customSize } : undefined}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dieAriaLabel}
      aria-pressed={isLockToggle ? locked : undefined}
      className={`btn-tactile relative flex shrink-0 cursor-pointer items-center justify-center transition ${sizeClasses}`}
      style={customSize ? { width: customSize, height: customSize } : undefined}
    >
      {content}
    </button>
  );
}
