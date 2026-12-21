import { useId } from 'react';
import { EyeOff } from 'lucide-react';
import {
  getSeatAccent,
  type CardBackStyle,
  type CardFace,
  type CardRank,
  type CardSuit,
  type ColorCardColor,
  type ColorCardValue,
} from '@zark/shared';
import { useI18n } from '../i18n';

export interface PlayingCardProps {
  face?: CardFace;
  faceUp: boolean;
  backStyle?: CardBackStyle;
  /** Optional per-device 4-Color Suit readability toggle (spades charcoal, hearts red, diamonds blue, clubs emerald) */
  fourColorSuits?: boolean;
  /** True when rendering inside a player's own hand: owner always sees face with a subtle badge if flipped face-down */
  ownerPeek?: boolean;
  hiddenPlayLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  newlyDrawn?: boolean;
  newBadgeLabel?: string;
  dragging?: boolean;
  dragAccentId?: string;
  stackBadge?: number;
  ownerBadge?: { name: string; accentId: string };
}

function getSuitHex(suit: CardSuit, fourColor: boolean): string {
  if (fourColor) {
    switch (suit) {
      case 'hearts':
        return '#dc2626';
      case 'diamonds':
        return '#0284c7';
      case 'clubs':
        return '#059669';
      case 'spades':
      default:
        return '#1e293b';
    }
  }
  return suit === 'hearts' || suit === 'diamonds' ? '#dc2626' : '#1e293b';
}

function SuitSvg({
  suit,
  color,
  className,
}: {
  suit: CardSuit;
  color: string;
  className?: string;
}) {
  switch (suit) {
    case 'hearts':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
        </svg>
      );
    case 'diamonds':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-hidden="true">
          <path d="M12 2 L21 12 L12 22 L3 12 Z" />
        </svg>
      );
    case 'clubs':
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-hidden="true">
          <circle cx="12" cy="7.5" r="4.5" />
          <circle cx="7.2" cy="13.5" r="4.4" />
          <circle cx="16.8" cy="13.5" r="4.4" />
          <path d="M12 12 L15 21.5 L9 21.5 Z" />
        </svg>
      );
    case 'spades':
    default:
      return (
        <svg viewBox="0 0 24 24" className={className} fill={color} aria-hidden="true">
          <path d="M12 2 C7 8 3 10.8 3 14.5 C3 17.3 5.2 19 7.8 19 C9.5 19 10.9 18 11.5 16.8 L9.5 22 L14.5 22 L12.5 16.8 C13.1 18 14.5 19 16.2 19 C18.8 19 21 17.3 21 14.5 C21 10.8 17 8 12 2 Z" />
        </svg>
      );
  }
}

/** Authentic playing-card pip positions (x, y in 0..100, inverted flag for bottom half) */
const PIP_LAYOUTS: Partial<Record<CardRank, readonly [number, number, boolean][]>> = {
  '2': [
    [50, 22, false],
    [50, 78, true],
  ],
  '3': [
    [50, 20, false],
    [50, 50, false],
    [50, 80, true],
  ],
  '4': [
    [32, 22, false],
    [68, 22, false],
    [32, 78, true],
    [68, 78, true],
  ],
  '5': [
    [32, 22, false],
    [68, 22, false],
    [50, 50, false],
    [32, 78, true],
    [68, 78, true],
  ],
  '6': [
    [32, 20, false],
    [68, 20, false],
    [32, 50, false],
    [68, 50, false],
    [32, 80, true],
    [68, 80, true],
  ],
  '7': [
    [32, 20, false],
    [68, 20, false],
    [50, 35, false],
    [32, 50, false],
    [68, 50, false],
    [32, 80, true],
    [68, 80, true],
  ],
  '8': [
    [32, 20, false],
    [68, 20, false],
    [50, 35, false],
    [32, 50, false],
    [68, 50, false],
    [50, 65, true],
    [32, 80, true],
    [68, 80, true],
  ],
  '9': [
    [32, 18, false],
    [68, 18, false],
    [32, 39, false],
    [68, 39, false],
    [50, 50, false],
    [32, 61, true],
    [68, 61, true],
    [32, 82, true],
    [68, 82, true],
  ],
  '10': [
    [32, 18, false],
    [68, 18, false],
    [50, 30, false],
    [32, 40, false],
    [68, 40, false],
    [32, 60, true],
    [68, 60, true],
    [50, 70, true],
    [32, 82, true],
    [68, 82, true],
  ],
};

function CourtEmblem({ rank, suit, color }: { rank: CardRank; suit: CardSuit; color: string }) {
  if (rank === 'A') {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        <div
          className="flex h-[58%] w-[64%] items-center justify-center rounded-2xl border-2"
          style={{ borderColor: `${color}33`, backgroundColor: `${color}0a` }}
        >
          <SuitSvg suit={suit} color={color} className="h-[68%] w-[68%] drop-shadow-xs" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col items-center justify-center px-[10px] py-[14px]">
      <div
        className="flex h-[68%] w-[74%] flex-col items-center justify-center gap-0.5 rounded-xl border-2"
        style={{
          borderColor: `${color}55`,
          background: `linear-gradient(160deg, ${color}14 0%, #fef3c755 100%)`,
        }}
      >
        {/* Royal Crown / Shield Illustration */}
        {rank === 'K' && (
          <svg viewBox="0 0 48 34" className="h-[34%] w-[66%]" aria-hidden="true">
            <path
              d="M4 28 L8 8 L17 18 L24 4 L31 18 L40 8 L44 28 Z"
              fill="#f59e0b"
              stroke={color}
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <rect x="6" y="27" width="36" height="5" rx="2" fill="#d97706" />
          </svg>
        )}
        {rank === 'Q' && (
          <svg viewBox="0 0 48 34" className="h-[34%] w-[66%]" aria-hidden="true">
            <path
              d="M6 27 L11 10 L20 18 L24 6 L28 18 L37 10 L42 27 Z"
              fill="#fbbf24"
              stroke={color}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <circle cx="24" cy="5" r="3" fill="#fb7185" />
            <circle cx="11" cy="9" r="2.5" fill="#fb7185" />
            <circle cx="37" cy="9" r="2.5" fill="#fb7185" />
          </svg>
        )}
        {rank === 'J' && (
          <svg viewBox="0 0 44 40" className="h-[34%] w-[60%]" aria-hidden="true">
            <path
              d="M22 4 L38 10 L35 26 C33 32 27 36 22 38 C17 36 11 32 9 26 L6 10 Z"
              fill="#fde68a"
              stroke={color}
              strokeWidth="2.6"
              strokeLinejoin="round"
            />
            <path d="M22 8 L22 34 M10 18 L34 18" stroke={color} strokeOpacity="0.45" strokeWidth="2" />
          </svg>
        )}
        <SuitSvg suit={suit} color={color} className="h-[34%] w-[44%]" />
      </div>
    </div>
  );
}

const COLOR_CARD_STYLE: Record<
  ColorCardColor,
  { bg: string; rim: string; glow: string }
> = {
  red: {
    bg: 'from-[#f43f5e] via-[#dc2626] to-[#991b1b]',
    rim: 'border-rose-200',
    glow: '#fb7185',
  },
  blue: {
    bg: 'from-[#38bdf8] via-[#0284c7] to-[#1e40af]',
    rim: 'border-sky-200',
    glow: '#38bdf8',
  },
  green: {
    bg: 'from-[#34d399] via-[#059669] to-[#065f46]',
    rim: 'border-emerald-200',
    glow: '#34d399',
  },
  yellow: {
    bg: 'from-[#f59e0b] via-[#eab308] to-[#b45309]',
    rim: 'border-amber-100',
    glow: '#fbbf24',
  },
  wild: {
    bg: 'from-[#334155] via-[#1e293b] to-[#0f172a]',
    rim: 'border-amber-200',
    glow: '#fbbf24',
  },
};

const COLOR_VALUE_SYMBOL: Record<ColorCardValue, string> = {
  '0': '0',
  '1': '1',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  skip: '⊘',
  reverse: '⇄',
  '+2': '+2',
  wild: '✦',
  '+4': '+4',
};

const SIZE_CLASSES: Record<
  'sm' | 'md' | 'lg',
  {
    box: string;
    cornerRank: string;
    cornerSuit: string;
    pipSize: string;
    colorCenter: string;
    specialLabel: string;
  }
> = {
  sm: {
    box: 'h-[92px] w-[66px] rounded-xl',
    cornerRank: 'text-[13px] leading-none',
    cornerSuit: 'h-[10px] w-[10px]',
    pipSize: 'h-[10px] w-[10px]',
    colorCenter: 'text-[22px] leading-none',
    specialLabel: 'text-[8px] tracking-tight',
  },
  md: {
    box: 'h-[120px] w-[86px] rounded-2xl',
    cornerRank: 'text-[16px] leading-none',
    cornerSuit: 'h-[14px] w-[14px]',
    pipSize: 'h-[14px] w-[14px]',
    colorCenter: 'text-[28px] leading-none',
    specialLabel: 'text-[9.5px] tracking-wide',
  },
  lg: {
    box: 'h-[144px] w-[104px] rounded-2xl',
    cornerRank: 'text-[19px] leading-none',
    cornerSuit: 'h-[16px] w-[16px]',
    pipSize: 'h-[16px] w-[16px]',
    colorCenter: 'text-[36px] leading-none',
    specialLabel: 'text-[11px] tracking-wider',
  },
};

const OWNER_PEEK_STYLES: Record<
  'sm' | 'md' | 'lg',
  { overlay: string; badge: string; icon: string }
> = {
  sm: {
    overlay: 'px-[3px]',
    badge: 'gap-[2px] rounded-[10px] border-[1.5px] px-[4px] py-[4px] text-[8.5px]',
    icon: 'h-[11px] w-[11px]',
  },
  md: {
    overlay: 'px-[3px]',
    badge: 'gap-[2.5px] rounded-[12px] border-[1.5px] px-[5px] py-[4px] text-[9.5px]',
    icon: 'h-[12px] w-[12px]',
  },
  lg: {
    overlay: 'px-[5px]',
    badge: 'gap-[3px] rounded-[12px] border-2 px-[7px] py-[5px] text-[10.5px]',
    icon: 'h-[13px] w-[13px]',
  },
};

const BACK_THEMES: Record<
  CardBackStyle,
  { bg: string; border: string; ornament: string; innerBg: string }
> = {
  obsidian: {
    bg: 'from-[#164e3b] via-[#0f3a2c] to-[#08241b]',
    border: 'border-amber-300/80',
    ornament: '#fbbf24',
    innerBg: '#0b2f23',
  },
  crimson: {
    bg: 'from-[#9f1239] via-[#7f1d1d] to-[#450a0a]',
    border: 'border-amber-200/85',
    ornament: '#fde68a',
    innerBg: '#5c1122',
  },
  cobalt: {
    bg: 'from-[#1e3a8a] via-[#1e295b] to-[#0f172a]',
    border: 'border-amber-300/80',
    ornament: '#fde68a',
    innerBg: '#162554',
  },
};

export function PlayingCard({
  face,
  faceUp,
  backStyle = 'obsidian',
  fourColorSuits = false,
  ownerPeek = false,
  hiddenPlayLabel,
  size = 'md',
  selected = false,
  newlyDrawn = false,
  newBadgeLabel,
  dragging = false,
  dragAccentId,
  stackBadge,
  ownerBadge,
}: PlayingCardProps) {
  const { t } = useI18n();
  const rawId = useId();
  const patternId = `zark-filigree-${backStyle}-${rawId.replace(/:/g, '')}`;
  const dims = SIZE_CLASSES[size];
  const ownerPeekStyle = OWNER_PEEK_STYLES[size];
  const backTheme = BACK_THEMES[backStyle];
  const showFront = Boolean(face && (faceUp || ownerPeek));
  const isHiddenPlayInHand = ownerPeek && !faceUp;
  const accent = dragAccentId ? getSeatAccent(dragAccentId) : null;
  const ownerAccent = ownerBadge ? getSeatAccent(ownerBadge.accentId) : null;
  const stackLayers = typeof stackBadge === 'number' && stackBadge > 1 ? Math.min(3, Math.ceil(stackBadge / 12)) : 0;

  const renderFrontContent = () => {
    if (!face) return null;

    // 1. Vibrant Glossy UNO-style Color Match Card
    if (face.kind === 'color') {
      const symbol = COLOR_VALUE_SYMBOL[face.value];
      const theme = COLOR_CARD_STYLE[face.color];
      const isWild = face.color === 'wild';
      return (
        <div
          className={`card-side overflow-hidden rounded-[inherit] border-[3px] bg-gradient-to-br text-white ${theme.bg} ${theme.rim}`}
        >
          {/* Inner glossy white rim */}
          <div className="pointer-events-none absolute inset-[3px] rounded-[inherit] border border-white/35" />

          {/* Jumbo Corner Indices */}
          <span
            className={`font-display absolute left-[7px] top-[5px] font-black drop-shadow-[0_2px_3px_rgba(0,0,0,0.68)] ${dims.cornerRank}`}
          >
            {symbol}
          </span>
          <span
            className={`font-display absolute bottom-[5px] right-[7px] rotate-180 font-black drop-shadow-[0_2px_3px_rgba(0,0,0,0.68)] ${dims.cornerRank}`}
          >
            {symbol}
          </span>

          {/* Classic tilted glossy emblem oval */}
          <div className="flex h-full w-full items-center justify-center p-[9px]">
            <div
              className={`flex h-[74%] w-[82%] -rotate-12 items-center justify-center rounded-full border-[3px] shadow-inner ${
                isWild
                  ? 'border-white bg-gradient-to-tr from-rose-500 via-amber-400 to-sky-500'
                  : 'border-white/80 bg-white/20 backdrop-blur-[1px]'
              }`}
            >
              <span
                className={`font-display rotate-12 font-black tracking-tight drop-shadow-[0_2px_3px_rgba(0,0,0,0.68)] ${dims.colorCenter}`}
              >
                {symbol}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // 2. Illustrated Special Cards: Wizard, Jester, Joker
    if (face.kind === 'wizard' || face.kind === 'jester' || face.kind === 'joker') {
      const spec = {
        wizard: {
          bg: 'from-[#312e81] via-[#5b21b6] to-[#1e1b4b] border-amber-300 text-amber-200',
          code: 'W',
          label: t.ux.wizardCard,
        },
        jester: {
          bg: 'from-[#0369a1] via-[#0f766e] to-[#134e4a] border-sky-200 text-amber-100',
          code: '0',
          label: t.ux.jesterCard,
        },
        joker: {
          bg: 'from-[#f59e0b] via-[#e11d48] to-[#7c3aed] border-amber-200 text-white',
          code: '★',
          label: t.ux.jokerCard,
        },
      }[face.kind];

      return (
        <div
          className={`card-side overflow-hidden rounded-[inherit] border-[3px] bg-gradient-to-br ${spec.bg}`}
        >
          <span
            className={`font-display absolute left-[7px] top-[5px] font-black drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] ${dims.cornerRank}`}
          >
            {spec.code}
          </span>
          <span
            className={`font-display absolute bottom-[5px] right-[7px] rotate-180 font-black drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)] ${dims.cornerRank}`}
          >
            {spec.code}
          </span>
          <div className="flex h-full w-full flex-col items-center justify-center gap-[2px] px-[3px] py-[6px]">
            {face.kind === 'wizard' && (
              <svg viewBox="0 0 64 64" className="h-[48%] w-[60%] shrink-0" aria-hidden="true">
                <path
                  d="M14 48 L32 8 L50 48 Z"
                  fill="#4338ca"
                  stroke="#fbbf24"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
                <ellipse cx="32" cy="49" rx="24" ry="7" fill="#3730a3" stroke="#fbbf24" strokeWidth="3" />
                <circle cx="32" cy="27" r="4" fill="#fde68a" />
              </svg>
            )}
            {face.kind === 'jester' && (
              <svg viewBox="0 0 64 64" className="h-[48%] w-[60%] shrink-0" aria-hidden="true">
                <path
                  d="M10 30 Q20 12 32 32 Q44 12 54 30 L46 48 L18 48 Z"
                  fill="#fbbf24"
                  stroke="#0f172a"
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                />
                <circle cx="10" cy="30" r="5" fill="#fb7185" />
                <circle cx="54" cy="30" r="5" fill="#38bdf8" />
                <circle cx="32" cy="18" r="5" fill="#34d399" />
              </svg>
            )}
            {face.kind === 'joker' && (
              <svg viewBox="0 0 64 64" className="h-[48%] w-[60%] shrink-0" aria-hidden="true">
                <path
                  d="M32 6 L39 22 L56 24 L43 36 L47 54 L32 45 L17 54 L21 36 L8 24 L25 22 Z"
                  fill="#fde047"
                  stroke="#78350f"
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <span
              className={`font-display max-w-full truncate text-center font-bold uppercase leading-tight opacity-95 drop-shadow-[0_1px_2px_rgba(0,0,0,0.55)] ${dims.specialLabel}`}
            >
              {spec.label}
            </span>
          </div>
        </div>
      );
    }

    // 3. Handcrafted Warm Ivory Standard Playing Card (Jumbo Indices + Authentic Pip Patterns + Royal Medallions)
    if (face.kind !== 'standard') return null;
    const suitHex = getSuitHex(face.suit, fourColorSuits);
    const pips = PIP_LAYOUTS[face.rank];

    return (
      <div
        className="card-side overflow-hidden rounded-[inherit] border-2 border-[#bfa882] bg-gradient-to-br from-[#fffefb] via-[#fffaf0] to-[#f4ead7]"
        style={{ color: suitHex }}
      >
        {/* Subtle Warm Linen Inner Frame */}
        <div className="pointer-events-none absolute inset-[3px] rounded-[inherit] border border-[#e8dcc6]" />

        {/* Jumbo Top-Left Index */}
        <div className="absolute left-[6px] top-[6px] flex flex-col items-center gap-[2px] font-extrabold">
          <span className={`font-display tracking-tighter ${dims.cornerRank}`}>{face.rank}</span>
          <SuitSvg suit={face.suit} color={suitHex} className={dims.cornerSuit} />
        </div>

        {/* Center Art: Authentic Pip Grid OR Royal Court Medallion */}
        {pips ? (
          <div className="pointer-events-none absolute inset-x-[20%] inset-y-[16%]">
            {pips.map(([x, y, inverted], idx) => (
              <div
                key={idx}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  transform: inverted ? 'rotate(180deg)' : undefined,
                }}
              >
                <SuitSvg suit={face.suit} color={suitHex} className={dims.pipSize} />
              </div>
            ))}
          </div>
        ) : (
          <CourtEmblem rank={face.rank} suit={face.suit} color={suitHex} />
        )}

        {/* Jumbo Bottom-Right Mirrored Index */}
        <div className="absolute bottom-[6px] right-[6px] flex rotate-180 flex-col items-center gap-[2px] font-extrabold">
          <span className={`font-display tracking-tighter ${dims.cornerRank}`}>{face.rank}</span>
          <SuitSvg suit={face.suit} color={suitHex} className={dims.cornerSuit} />
        </div>
      </div>
    );
  };

  return (
    <div
      className={`card-scene relative select-none ${dims.box}`}
      style={{
        filter: dragging
          ? 'drop-shadow(0 18px 26px rgba(0,0,0,0.62))'
          : 'drop-shadow(0 6px 12px rgba(0,0,0,0.42))',
      }}
    >
      {/* Physical Layered Card Stack Thickness for Draw Piles */}
      {stackLayers >= 2 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 translate-x-[4px] translate-y-[4px] rounded-[inherit] border border-[#cdb998] bg-[#e9dcc4]"
        />
      )}
      {stackLayers >= 1 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 translate-x-[2px] translate-y-[2px] rounded-[inherit] border border-[#d8c7ab] bg-[#f7eedc]"
        />
      )}

      <div
        className={`card-inner ${showFront ? '' : 'is-flipped'} ${
          newlyDrawn && !dragging && !selected ? 'zark-card-drawn-glow' : ''
        }`}
        style={{
          boxShadow:
            dragging && accent
              ? `0 0 0 3px ${accent.hex}, 0 0 24px ${accent.glow}`
              : selected
                ? '0 0 0 3px #f59e0b, 0 0 22px rgba(245,158,11,0.5)'
                : newlyDrawn
                  ? '0 0 0 3px #10b981, 0 0 20px rgba(16,185,129,0.5)'
                  : undefined,
          borderRadius: 'inherit',
        }}
      >
        {/* FRONT FACE */}
        <div className="card-side overflow-hidden rounded-[inherit]">
          {renderFrontContent()}

          {/* Owner Peek Overlay when card is marked for Face-Down play */}
          {isHiddenPlayInHand && (
            <div
              className={`absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/65 backdrop-blur-[1px] ${ownerPeekStyle.overlay}`}
            >
              <span
                className={`inline-flex max-w-full flex-col items-center justify-center border-amber-300/80 bg-slate-950/90 text-center font-bold leading-[1.15] text-amber-200 shadow ${ownerPeekStyle.badge}`}
              >
                <EyeOff className={`${ownerPeekStyle.icon} shrink-0`} aria-hidden="true" />
                <span className="max-w-full break-words">
                  {hiddenPlayLabel ?? t.ux.hiddenCardLabel}
                </span>
              </span>
            </div>
          )}
        </div>

        {/* BACK FACE (Ornate Heritage Filigree Pattern) */}
        <div
          className={`card-side card-side-back overflow-hidden rounded-[inherit] border-2 bg-gradient-to-br p-[6px] ${backTheme.bg} ${backTheme.border}`}
        >
          <div
            className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-lg border-2"
            style={{
              borderColor: `${backTheme.ornament}88`,
              backgroundColor: backTheme.innerBg,
            }}
          >
            <svg viewBox="0 0 60 84" className="h-full w-full" aria-hidden="true">
              <defs>
                <pattern
                  id={patternId}
                  width="12"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M6 0 L12 6 L6 12 L0 6 Z"
                    fill="none"
                    stroke={backTheme.ornament}
                    strokeWidth="0.9"
                    strokeOpacity="0.45"
                  />
                  <circle cx="6" cy="6" r="1.1" fill={backTheme.ornament} fillOpacity="0.45" />
                </pattern>
              </defs>
              <rect width="60" height="84" fill={`url(#${patternId})`} />
              {/* Ornamental Center Medallion */}
              <ellipse
                cx="30"
                cy="42"
                rx="14"
                ry="19"
                fill={backTheme.innerBg}
                stroke={backTheme.ornament}
                strokeWidth="1.8"
              />
              <path
                d="M30 28 L37 42 L30 56 L23 42 Z"
                fill={backTheme.ornament}
                fillOpacity="0.3"
                stroke={backTheme.ornament}
                strokeWidth="1.5"
              />
              <circle cx="30" cy="42" r="3.5" fill={backTheme.ornament} />
            </svg>
          </div>
        </div>
      </div>

      {/* Newly-Drawn / Recalled Card Badge (non-interactive overlay) */}
      {newlyDrawn && !(typeof stackBadge === 'number' && stackBadge > 1) && (
        <span
          aria-hidden="true"
          className="font-display pointer-events-none absolute -right-[4px] -top-[6px] z-20 rounded-full border-2 border-white bg-[#059669] px-[6px] py-[2px] text-[10px] font-black leading-none tracking-wide text-white shadow-md"
        >
          {newBadgeLabel ?? t.ux.newCardBadge}
        </span>
      )}

      {/* Large High-Contrast Stack Count Pill */}
      {typeof stackBadge === 'number' && stackBadge > 1 && (
        <span className="font-display pointer-events-none absolute -right-[8px] -top-[8px] z-20 flex min-h-[28px] min-w-[28px] items-center justify-center rounded-full border-2 border-[#fffdf7] bg-[#92400e] px-[6px] font-mono text-[12px] font-black leading-none text-white shadow-lg">
          {stackBadge}
        </span>
      )}

      {/* Owner Name/Color Pill for Hold'em Showdown Cards */}
      {ownerBadge && ownerAccent && (
        <span
          data-card-owner-badge={ownerBadge.name}
          className="pointer-events-none absolute -bottom-[10px] left-1/2 z-20 inline-flex max-w-[92px] -translate-x-1/2 items-center gap-1 rounded-full border border-white/80 bg-[var(--zark-panel-solid)]/95 px-1.5 py-[2px] text-[10px] font-extrabold leading-none text-[var(--zark-text)] shadow-md"
          style={{ borderColor: ownerAccent.hex }}
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 shrink-0 rounded-full"
            style={{ backgroundColor: ownerAccent.hex }}
          />
          <span className="max-w-[78px] truncate">{ownerBadge.name}</span>
        </span>
      )}
    </div>
  );
}
