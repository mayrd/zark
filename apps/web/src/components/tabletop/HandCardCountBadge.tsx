export interface HandCardCountBadgeProps {
  count: number;
  accentHex: string;
  size: 'rail' | 'compact' | 'strip';
  ariaLabel: string;
}

const SIZE_CONFIG = {
  rail: {
    svgW: 38,
    svgH: 28,
    pillCls: 'min-w-[28px] px-2 py-0.5 text-[15px] leading-none',
    gapCls: 'gap-1.5',
  },
  compact: {
    svgW: 30,
    svgH: 22,
    pillCls: 'min-w-[24px] px-[6px] py-[2px] text-[13px] leading-none',
    gapCls: 'gap-1',
  },
  strip: {
    svgW: 24,
    svgH: 18,
    pillCls: 'min-w-[22px] px-[5px] py-[2px] text-[12px] leading-none',
    gapCls: 'gap-1',
  },
} as const;

export function HandCardCountBadge({
  count,
  accentHex,
  size,
  ariaLabel,
}: HandCardCountBadgeProps) {
  const cfg = SIZE_CONFIG[size];
  const visibleCards = Math.min(Math.max(0, count), 5);
  const isOneLeft = count === 1;
  const isEmpty = count <= 0;

  const spreadDeg = visibleCards <= 1 ? 0 : Math.min(44, (visibleCards - 1) * 11);
  const centerIdx = (visibleCards - 1) / 2;

  return (
    <div
      data-seat-hand-count={count}
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex shrink-0 items-center ${cfg.gapCls}`}
    >
      <svg
        width={cfg.svgW}
        height={cfg.svgH}
        viewBox="0 0 38 28"
        className="shrink-0 overflow-visible"
        aria-hidden="true"
      >
        {isEmpty ? (
          <rect
            x="13"
            y="4"
            width="12"
            height="19"
            rx="2.4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="2.5 2"
            className="text-[var(--zark-text-muted)] opacity-45"
          />
        ) : (
          Array.from({ length: visibleCards }).map((_, idx) => {
            const angle =
              visibleCards === 1
                ? 0
                : ((idx - centerIdx) / Math.max(1, visibleCards - 1)) * spreadDeg;
            const offsetX =
              visibleCards === 1 ? 0 : (idx - centerIdx) * (visibleCards >= 4 ? 3.2 : 4);
            return (
              <g
                key={idx}
                transform={`translate(${19 + offsetX} 24) rotate(${angle}) translate(-6.5 -20)`}
              >
                <rect
                  x="0"
                  y="0"
                  width="13"
                  height="20"
                  rx="2.4"
                  fill="#fffdf7"
                  stroke="rgba(15,23,42,0.45)"
                  strokeWidth="0.9"
                />
                <rect
                  x="1.6"
                  y="1.6"
                  width="9.8"
                  height="16.8"
                  rx="1.5"
                  fill="#1e293b"
                />
                <rect
                  x="2.6"
                  y="2.6"
                  width="7.8"
                  height="14.8"
                  rx="1"
                  fill="none"
                  stroke={accentHex}
                  strokeOpacity="0.85"
                  strokeWidth="0.9"
                />
                <path
                  d="M6.5 5.8 L9 10 L6.5 14.2 L4 10 Z"
                  fill="#fbbf24"
                  fillOpacity="0.72"
                />
              </g>
            );
          })
        )}
      </svg>

      <span
        className={`inline-flex items-center justify-center rounded-full border font-mono font-black tabular-nums ${cfg.pillCls} ${
          isOneLeft
            ? 'animate-pulse border-[var(--zark-danger)] bg-[var(--zark-danger)] text-white shadow-sm'
            : isEmpty
              ? 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/70 text-[var(--zark-text-muted)]'
              : 'bg-[var(--zark-panel-alt)] text-[var(--zark-text)] shadow-xs'
        }`}
        style={
          !isOneLeft && !isEmpty
            ? { borderColor: accentHex, boxShadow: `0 0 0 1px ${accentHex}44` }
            : undefined
        }
      >
        {count}
      </span>
    </div>
  );
}
