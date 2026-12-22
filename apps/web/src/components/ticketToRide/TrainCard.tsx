import type { TrainCardColor } from '@zark/shared';
import { useI18n } from '../../i18n';
import { TRAIN_CARD_THEMES } from './trainColors';

function TrainWagonSvg({
  color,
  fill,
  stroke,
  className,
}: {
  color: TrainCardColor;
  fill: string;
  stroke: string;
  className?: string;
}) {
  if (color === 'joker') {
    // Classic Steam Locomotive silhouette for rainbow Joker
    return (
      <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
        {/* Steam puffs */}
        <circle cx="17" cy="7" r="3.5" fill="#fffdf7" fillOpacity="0.92" />
        <circle cx="23" cy="5" r="2.8" fill="#fffdf7" fillOpacity="0.72" />
        {/* Funnel */}
        <path d="M13 18 L15 10 L21 10 L23 18 Z" fill={fill} stroke={stroke} strokeWidth="2.2" />
        {/* Cab */}
        <rect x="37" y="10" width="18" height="19" rx="2.5" fill={fill} stroke={stroke} strokeWidth="2.2" />
        <rect x="41" y="14" width="10" height="7" rx="1.5" fill="#fef08a" fillOpacity="0.9" />
        {/* Boiler */}
        <rect x="11" y="17" width="28" height="12" rx="4" fill={fill} stroke={stroke} strokeWidth="2.2" />
        {/* Stripes on boiler */}
        <line x1="20" y1="18" x2="20" y2="28" stroke="#f59e0b" strokeWidth="2.2" />
        <line x1="29" y1="18" x2="29" y2="28" stroke="#38bdf8" strokeWidth="2.2" />
        {/* Cowcatcher */}
        <path d="M11 23 L4 30 L12 30 Z" fill="#fde047" stroke={stroke} strokeWidth="1.8" strokeLinejoin="round" />
        {/* Wheels */}
        <circle cx="18" cy="31" r="4.5" fill="#fde047" stroke={stroke} strokeWidth="2" />
        <circle cx="30" cy="31" r="4.5" fill="#fde047" stroke={stroke} strokeWidth="2" />
        <circle cx="46" cy="31" r="5.5" fill="#fde047" stroke={stroke} strokeWidth="2" />
        <circle cx="18" cy="31" r="1.5" fill={stroke} />
        <circle cx="30" cy="31" r="1.5" fill={stroke} />
        <circle cx="46" cy="31" r="1.8" fill={stroke} />
      </svg>
    );
  }

  // Distinct wagon body silhouettes per color for quick recognition
  const renderBody = () => {
    switch (color) {
      case 'blue':
        // Passenger Coach with windows
        return (
          <>
            <rect x="7" y="10" width="50" height="18" rx="3.5" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <rect x="5" y="9" width="54" height="3.5" rx="1.5" fill={stroke} />
            {[12, 23, 34, 45].map((wx) => (
              <rect key={wx} x={wx} y="15" width="7" height="7" rx="1.5" fill="#93c5fd" stroke={stroke} strokeWidth="1.5" />
            ))}
          </>
        );
      case 'red':
        // Classic Caboose with cupola
        return (
          <>
            <rect x="22" y="6" width="20" height="8" rx="2" fill={fill} stroke={stroke} strokeWidth="2.2" />
            <rect x="20" y="5" width="24" height="3" rx="1.2" fill={stroke} />
            <rect x="8" y="13" width="48" height="15" rx="3" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <rect x="14" y="17" width="8" height="6" rx="1" fill="#fecdd3" stroke={stroke} strokeWidth="1.4" />
            <rect x="42" y="17" width="8" height="6" rx="1" fill="#fecdd3" stroke={stroke} strokeWidth="1.4" />
            <rect x="28" y="16" width="8" height="12" rx="1" fill={stroke} fillOpacity="0.3" />
          </>
        );
      case 'yellow':
        // Tanker wagon
        return (
          <>
            <rect x="10" y="11" width="44" height="16" rx="8" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <rect x="27" y="7" width="10" height="5" rx="1.5" fill={fill} stroke={stroke} strokeWidth="2" />
            <line x1="20" y1="11.5" x2="20" y2="26.5" stroke={stroke} strokeWidth="2" />
            <line x1="44" y1="11.5" x2="44" y2="26.5" stroke={stroke} strokeWidth="2" />
          </>
        );
      case 'black':
        // Hopper coal wagon
        return (
          <>
            <ellipse cx="32" cy="11" rx="20" ry="5" fill="#0f172a" stroke={stroke} strokeWidth="2" />
            <path d="M7 12 L57 12 L50 28 L14 28 Z" fill={fill} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            <line x1="22" y1="12" x2="24" y2="28" stroke={stroke} strokeWidth="1.8" />
            <line x1="42" y1="12" x2="40" y2="28" stroke={stroke} strokeWidth="1.8" />
          </>
        );
      case 'green':
        // Timber / Flatbed Boxcar
        return (
          <>
            <rect x="8" y="11" width="48" height="17" rx="2.5" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <line x1="16" y1="11" x2="16" y2="28" stroke={stroke} strokeWidth="1.6" />
            <line x1="26" y1="11" x2="26" y2="28" stroke={stroke} strokeWidth="1.6" />
            <line x1="38" y1="11" x2="38" y2="28" stroke={stroke} strokeWidth="1.6" />
            <line x1="48" y1="11" x2="48" y2="28" stroke={stroke} strokeWidth="1.6" />
            <rect x="26" y="15" width="12" height="12" rx="1" fill="#a7f3d0" fillOpacity="0.65" stroke={stroke} strokeWidth="1.5" />
          </>
        );
      case 'violet':
        // Luxury Dining Coach with arched roof
        return (
          <>
            <path d="M7 14 Q32 5 57 14 L57 28 L7 28 Z" fill={fill} stroke={stroke} strokeWidth="2.4" strokeLinejoin="round" />
            {[14, 26, 38].map((wx) => (
              <rect key={wx} x={wx} y="16" width="9" height="6.5" rx="3" fill="#e9d5ff" stroke={stroke} strokeWidth="1.4" />
            ))}
          </>
        );
      case 'white':
        // Reefer / Refrigerated Express Car
        return (
          <>
            <rect x="8" y="10" width="48" height="18" rx="3" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <line x1="8" y1="19" x2="56" y2="19" stroke={stroke} strokeWidth="1.8" strokeDasharray="4 3" />
            <rect x="25" y="11" width="14" height="16" rx="1.5" fill="#cbd5e1" fillOpacity="0.6" stroke={stroke} strokeWidth="1.5" />
          </>
        );
      case 'orange':
      default:
        // Classic Freight Boxcar
        return (
          <>
            <rect x="8" y="10" width="48" height="18" rx="3" fill={fill} stroke={stroke} strokeWidth="2.4" />
            <path d="M11 13 L23 25 M23 13 L11 25 M41 13 L53 25 M53 13 L41 25" stroke={stroke} strokeWidth="1.6" strokeOpacity="0.55" />
            <rect x="26" y="11" width="12" height="16" rx="1" fill="#fed7aa" fillOpacity="0.6" stroke={stroke} strokeWidth="1.5" />
          </>
        );
    }
  };

  return (
    <svg viewBox="0 0 64 40" className={className} aria-hidden="true">
      {/* Couplers */}
      <line x1="2" y1="25" x2="8" y2="25" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
      <line x1="56" y1="25" x2="62" y2="25" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
      {renderBody()}
      {/* Rails & Wheels */}
      <rect x="6" y="27" width="52" height="3" rx="1" fill={stroke} />
      <circle cx="17" cy="32" r="4.4" fill="#cbd5e1" stroke={stroke} strokeWidth="2" />
      <circle cx="47" cy="32" r="4.4" fill="#cbd5e1" stroke={stroke} strokeWidth="2" />
      <circle cx="17" cy="32" r="1.4" fill={stroke} />
      <circle cx="47" cy="32" r="1.4" fill={stroke} />
    </svg>
  );
}

const SIZE_CLASSES: Record<
  'xs' | 'sm' | 'md' | 'lg',
  { box: string; wagon: string; label: string; symbol: string }
> = {
  xs: {
    box: 'h-[72px] w-[48px] min-[390px]:w-[52px] rounded-xl border-2 px-1 py-1',
    wagon: 'h-7 w-full',
    label: 'text-[8.5px] leading-none',
    symbol: 'text-[10px] leading-none',
  },
  sm: {
    box: 'h-[86px] w-[62px] rounded-xl border-2 px-1.5 py-1.5',
    wagon: 'h-9 w-full',
    label: 'text-[9.5px] leading-none',
    symbol: 'text-[11px] leading-none',
  },
  md: {
    box: 'h-[106px] w-[76px] rounded-2xl border-[2.5px] px-1.5 py-2',
    wagon: 'h-11 w-full',
    label: 'text-[10.5px] leading-tight',
    symbol: 'text-[12px] leading-none',
  },
  lg: {
    box: 'h-[126px] w-[90px] rounded-2xl border-[3px] px-2 py-2.5',
    wagon: 'h-13 w-full',
    label: 'text-[11.5px] leading-tight',
    symbol: 'text-[13px] leading-none',
  },
};

export interface TrainCardProps {
  color: TrainCardColor;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  newlyDrawn?: boolean;
}

export function TrainCard({
  color,
  size = 'md',
  selected = false,
  newlyDrawn = false,
}: TrainCardProps) {
  const { t } = useI18n();
  const theme = TRAIN_CARD_THEMES[color];
  const dims = SIZE_CLASSES[size];
  const label = t.ticketToRide.cardColors[color];

  return (
    <div
      className={`relative flex shrink-0 select-none flex-col items-center justify-between overflow-hidden shadow-md transition-transform ${dims.box} ${
        selected ? '-translate-y-1.5 ring-4 ring-amber-400' : ''
      } ${newlyDrawn && !selected ? 'ring-3 ring-emerald-400' : ''}`}
      style={{
        background: theme.bg,
        borderColor: theme.border,
        color: theme.ink,
      }}
    >
      {/* Inner ticket rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[3px] rounded-[inherit] border border-white/30"
      />

      {/* Corner colorblind-friendly symbol + top notch */}
      <div className="relative z-10 flex w-full items-center justify-between px-0.5">
        <span
          className={`font-black drop-shadow-xs ${dims.symbol}`}
          style={{ color: theme.ink }}
          aria-hidden="true"
        >
          {theme.symbol}
        </span>
        <span
          className={`font-black drop-shadow-xs ${dims.symbol}`}
          style={{ color: theme.ink }}
          aria-hidden="true"
        >
          {theme.symbol}
        </span>
      </div>

      {/* Bespoke Train Wagon SVG */}
      <div className="relative z-10 flex w-full flex-1 items-center justify-center px-0.5">
        <TrainWagonSvg
          color={color}
          fill={theme.wagonFill}
          stroke={theme.wagonStroke}
          className={`${dims.wagon} drop-shadow-sm`}
        />
      </div>

      {/* Localized color name strip */}
      <span
        className={`relative z-10 w-full truncate rounded-md px-1 py-0.5 text-center font-display font-extrabold uppercase tracking-tight ${dims.label}`}
        style={{
          backgroundColor: theme.badgeBg,
          color: theme.ink,
        }}
      >
        {label}
      </span>
    </div>
  );
}

export interface TrainCardBackProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  stackBadge?: number;
}

export function TrainCardBack({ size = 'md', stackBadge }: TrainCardBackProps) {
  const dims = SIZE_CLASSES[size];
  const layers =
    typeof stackBadge === 'number' && stackBadge > 1 ? Math.min(3, Math.ceil(stackBadge / 20)) : 0;

  return (
    <div className="relative inline-flex shrink-0 select-none">
      {layers >= 2 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[4px] border border-[#b49a6c] bg-[#e5d5b7] ${dims.box}`}
        />
      )}
      {layers >= 1 && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 translate-x-[2px] translate-y-[2px] border border-[#cbb48c] bg-[#f4ead5] ${dims.box}`}
        />
      )}
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden shadow-lg ${dims.box}`}
        style={{
          background: 'linear-gradient(155deg, #451a03 0%, #78350f 52%, #1c1917 100%)',
          borderColor: '#fcd34d',
        }}
      >
        <div
          aria-hidden="true"
          className="flex h-full w-full items-center justify-center rounded-lg border-2 border-amber-300/60 bg-amber-950/50"
        >
          {/* Vintage railway compass / spoked wheel */}
          <svg viewBox="0 0 48 48" className="h-[72%] w-[72%]" aria-hidden="true">
            <circle cx="24" cy="24" r="18" fill="none" stroke="#fbbf24" strokeWidth="2.8" />
            <circle cx="24" cy="24" r="12" fill="none" stroke="#fde68a" strokeWidth="1.4" strokeDasharray="3 3" />
            <line x1="24" y1="6" x2="24" y2="42" stroke="#fbbf24" strokeWidth="1.8" />
            <line x1="6" y1="24" x2="42" y2="24" stroke="#fbbf24" strokeWidth="1.8" />
            <line x1="11" y1="11" x2="37" y2="37" stroke="#fde68a" strokeWidth="1.4" />
            <line x1="37" y1="11" x2="11" y2="37" stroke="#fde68a" strokeWidth="1.4" />
            <circle cx="24" cy="24" r="5" fill="#fbbf24" stroke="#451a03" strokeWidth="1.8" />
          </svg>
        </div>
      </div>

      {typeof stackBadge === 'number' && (
        <span
          data-ttr-draw-count="true"
          className="font-display pointer-events-none absolute -right-2 -top-2 z-20 flex min-h-[26px] min-w-[26px] items-center justify-center rounded-full border-2 border-[#fffdf7] bg-[#92400e] px-1.5 font-mono text-xs font-black leading-none text-white shadow-lg tabular-nums"
        >
          {stackBadge}
        </span>
      )}
    </div>
  );
}
