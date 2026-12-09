interface PokerChipSvgProps {
  label: string;
  color: 'sky' | 'emerald' | 'violet' | 'amber' | 'rose';
  size?: number;
}

const CHIP_PALETTE = {
  sky: { base: '#0284c7', rim: '#7dd3fc', center: '#f0f9ff', text: '#0c4a6e' },
  emerald: { base: '#059669', rim: '#6ee7b7', center: '#ecfdf5', text: '#064e3b' },
  violet: { base: '#7c3aed', rim: '#c4b5fd', center: '#f5f3ff', text: '#4c1d95' },
  amber: { base: '#d97706', rim: '#fde68a', center: '#fffbeb', text: '#78350f' },
  rose: { base: '#e11d48', rim: '#fda4af', center: '#fff1f2', text: '#881337' },
} as const;

export function PokerChipSvg({ label, color, size = 56 }: PokerChipSvgProps) {
  const pal = CHIP_PALETTE[color];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="drop-shadow-[0_4px_6px_rgba(0,0,0,0.4)]"
      aria-hidden="true"
    >
      {/* Outer clay body */}
      <circle cx="32" cy="32" r="30" fill={pal.base} stroke="#1c1917" strokeWidth="2.5" />
      {/* 8 white/light edge stripes */}
      <circle
        cx="32"
        cy="32"
        r="25"
        fill="none"
        stroke={pal.rim}
        strokeWidth="6"
        strokeDasharray="7.5 12.13"
      />
      {/* Inner recessed ring */}
      <circle cx="32" cy="32" r="19" fill={pal.center} stroke={pal.base} strokeWidth="2.5" />
      <circle
        cx="32"
        cy="32"
        r="16"
        fill="none"
        stroke={pal.base}
        strokeOpacity="0.35"
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fill={pal.text}
        fontSize={label.length > 3 ? '11' : '14'}
        fontWeight="900"
        fontFamily="Fredoka, Nunito, sans-serif"
      >
        {label}
      </text>
    </svg>
  );
}
