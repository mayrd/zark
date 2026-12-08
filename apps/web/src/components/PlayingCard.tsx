import { EyeOff, Sparkles } from 'lucide-react';
import {
  getSeatAccent,
  type CardBackStyle,
  type CardFace,
  type CardSuit,
  type ColorCardColor,
  type ColorCardValue,
} from '@zark/shared';

interface PlayingCardProps {
  face?: CardFace;
  faceUp: boolean;
  backStyle?: CardBackStyle;
  /** Optional per-device 4-Color Suit readability toggle (spades dark, hearts red, diamonds blue, clubs green) */
  fourColorSuits?: boolean;
  /** True when rendering inside a player's own hand: owner always sees face with a subtle badge if flipped face-down */
  ownerPeek?: boolean;
  hiddenPlayLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  selected?: boolean;
  dragging?: boolean;
  dragAccentId?: string;
  stackBadge?: number;
}

const SUIT_GLYPH: Record<CardSuit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};

const COLOR_CARD_BG: Record<ColorCardColor, string> = {
  red: 'from-rose-500 via-red-600 to-rose-700 border-rose-300/80',
  blue: 'from-sky-500 via-blue-600 to-indigo-700 border-sky-300/80',
  green: 'from-emerald-500 via-green-600 to-teal-700 border-emerald-300/80',
  yellow: 'from-amber-400 via-yellow-500 to-amber-600 border-amber-200/90',
  wild: 'from-slate-800 via-slate-900 to-black border-cyan-300/70',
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
  { box: string; cornerRank: string; cornerSuit: string; centerSuit: string; colorCenter: string }
> = {
  sm: {
    box: 'h-[78px] w-[56px] rounded-lg',
    cornerRank: 'text-[11px] leading-none',
    cornerSuit: 'text-[10px] leading-none',
    centerSuit: 'text-2xl',
    colorCenter: 'text-xl',
  },
  md: {
    box: 'h-[104px] w-[74px] rounded-xl',
    cornerRank: 'text-xs leading-none',
    cornerSuit: 'text-[11px] leading-none',
    centerSuit: 'text-3xl',
    colorCenter: 'text-2xl',
  },
  lg: {
    box: 'h-[124px] w-[88px] rounded-xl',
    cornerRank: 'text-sm leading-none',
    cornerSuit: 'text-xs leading-none',
    centerSuit: 'text-4xl',
    colorCenter: 'text-3xl',
  },
};

const BACK_THEMES: Record<CardBackStyle, { bg: string; border: string; diamond: string }> = {
  obsidian: {
    bg: 'from-[#141c2f] via-[#0e1526] to-[#090d18]',
    border: 'border-cyan-400/45',
    diamond: '#22d3ee',
  },
  crimson: {
    bg: 'from-[#2a121f] via-[#1c0d17] to-[#11080f]',
    border: 'border-rose-400/45',
    diamond: '#fb7185',
  },
  cobalt: {
    bg: 'from-[#161c3a] via-[#10152d] to-[#0a0d1d]',
    border: 'border-violet-400/45',
    diamond: '#a78bfa',
  },
};

function getStandardSuitColorClass(suit: CardSuit, fourColor: boolean): string {
  if (fourColor) {
    switch (suit) {
      case 'hearts':
        return 'text-rose-600';
      case 'diamonds':
        return 'text-blue-600';
      case 'clubs':
        return 'text-emerald-600';
      case 'spades':
      default:
        return 'text-slate-900';
    }
  }
  return suit === 'hearts' || suit === 'diamonds' ? 'text-rose-600' : 'text-slate-900';
}

export function PlayingCard({
  face,
  faceUp,
  backStyle = 'obsidian',
  fourColorSuits = false,
  ownerPeek = false,
  hiddenPlayLabel,
  size = 'md',
  selected = false,
  dragging = false,
  dragAccentId,
  stackBadge,
}: PlayingCardProps) {
  const dims = SIZE_CLASSES[size];
  const backTheme = BACK_THEMES[backStyle];
  const showFront = Boolean(face && (faceUp || ownerPeek));
  const isHiddenPlayInHand = ownerPeek && !faceUp;
  const accent = dragAccentId ? getSeatAccent(dragAccentId) : null;

  const renderFrontContent = () => {
    if (!face) return null;

    // 1. Vibrant UNO-style Color Match Card
    if (face.kind === 'color') {
      const symbol = COLOR_VALUE_SYMBOL[face.value];
      const bgClass = COLOR_CARD_BG[face.color];
      const isWild = face.color === 'wild';
      return (
        <div
          className={`card-side overflow-hidden rounded-[inherit] border-2 bg-gradient-to-br text-white ${bgClass}`}
        >
          {/* Corner indices */}
          <span className={`absolute left-1.5 top-1.5 font-extrabold drop-shadow ${dims.cornerRank}`}>
            {symbol}
          </span>
          <span
            className={`absolute bottom-1.5 right-1.5 rotate-180 font-extrabold drop-shadow ${dims.cornerRank}`}
          >
            {symbol}
          </span>

          {/* Diagonal white/glass oval */}
          <div className="flex h-full w-full items-center justify-center p-2">
            <div
              className={`flex h-[72%] w-[82%] -rotate-12 items-center justify-center rounded-full border-2 ${
                isWild
                  ? 'border-white/50 bg-gradient-to-tr from-rose-500/80 via-amber-400/80 to-sky-500/80'
                  : 'border-white/55 bg-white/20 backdrop-blur-[1px]'
              }`}
            >
              <span className={`rotate-12 font-black tracking-tight drop-shadow ${dims.colorCenter}`}>
                {symbol}
              </span>
            </div>
          </div>
        </div>
      );
    }

    // 2. Special Cards: Wizard, Jester, Joker
    if (face.kind === 'wizard' || face.kind === 'jester' || face.kind === 'joker') {
      const styleMap = {
        wizard: {
          bg: 'from-violet-600 via-indigo-700 to-slate-950 border-violet-300/80 text-amber-200',
          code: 'W',
          center: '✦',
          label: 'WIZ',
        },
        jester: {
          bg: 'from-cyan-700 via-slate-800 to-slate-950 border-cyan-300/75 text-cyan-100',
          code: '0',
          center: '☾',
          label: 'JST',
        },
        joker: {
          bg: 'from-fuchsia-600 via-rose-600 to-amber-500 border-amber-200/90 text-white',
          code: '★',
          center: '★',
          label: 'JKR',
        },
      }[face.kind];

      return (
        <div
          className={`card-side overflow-hidden rounded-[inherit] border-2 bg-gradient-to-br ${styleMap.bg}`}
        >
          <span className={`absolute left-1.5 top-1.5 font-black ${dims.cornerRank}`}>
            {styleMap.code}
          </span>
          <span className={`absolute bottom-1.5 right-1.5 rotate-180 font-black ${dims.cornerRank}`}>
            {styleMap.code}
          </span>
          <div className="flex h-full w-full flex-col items-center justify-center gap-0.5">
            <Sparkles className="h-3.5 w-3.5 opacity-80" />
            <span className={`font-black leading-none drop-shadow ${dims.centerSuit}`}>
              {styleMap.center}
            </span>
            <span className="text-[8px] font-bold tracking-widest opacity-85">
              {styleMap.label}
            </span>
          </div>
        </div>
      );
    }

    // 3. Standard French Suit Card (with optional 4-Color readability toggle)
    if (face.kind !== 'standard') return null;
    const suitColorClass = getStandardSuitColorClass(face.suit, fourColorSuits);
    return (
      <div
        className={`card-side overflow-hidden rounded-[inherit] border border-slate-300/90 bg-gradient-to-br from-white via-slate-50 to-slate-100 ${suitColorClass}`}
      >
        <div className="absolute left-1.5 top-1.5 flex flex-col items-center font-bold">
          <span className={dims.cornerRank}>{face.rank}</span>
          <span className={dims.cornerSuit}>{SUIT_GLYPH[face.suit]}</span>
        </div>

        <div className="flex h-full w-full items-center justify-center">
          <span className={`${dims.centerSuit} drop-shadow-xs`}>{SUIT_GLYPH[face.suit]}</span>
        </div>

        <div className="absolute bottom-1.5 right-1.5 flex rotate-180 flex-col items-center font-bold">
          <span className={dims.cornerRank}>{face.rank}</span>
          <span className={dims.cornerSuit}>{SUIT_GLYPH[face.suit]}</span>
        </div>
      </div>
    );
  };

  return (
    <div
      className={`card-scene relative select-none ${dims.box}`}
      style={{
        filter: dragging
          ? `drop-shadow(0 14px 24px rgba(0,0,0,0.65))`
          : 'drop-shadow(0 6px 12px rgba(0,0,0,0.45))',
      }}
    >
      <div
        className={`card-inner ${showFront ? '' : 'is-flipped'}`}
        style={{
          boxShadow:
            dragging && accent
              ? `0 0 0 2px ${accent.hex}, 0 0 22px ${accent.glow}`
              : selected
                ? '0 0 0 2px #22d3ee, 0 0 20px rgba(34,211,238,0.4)'
                : undefined,
          borderRadius: 'inherit',
        }}
      >
        {/* FRONT FACE */}
        <div className="card-side overflow-hidden rounded-[inherit]">
          {renderFrontContent()}

          {/* Owner Peek Overlay when card is marked for Face-Down play */}
          {isHiddenPlayInHand && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-[1px]">
              <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/60 bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200 shadow">
                <EyeOff className="h-2.5 w-2.5" />
                {hiddenPlayLabel ?? 'Hidden'}
              </span>
            </div>
          )}
        </div>

        {/* BACK FACE (Modern Dark Studio Geometric Pattern) */}
        <div
          className={`card-side card-side-back overflow-hidden rounded-[inherit] border ${backTheme.border} bg-gradient-to-br ${backTheme.bg} p-1`}
        >
          <div className="relative flex h-full w-full items-center justify-center rounded-[calc(inherit-3px)] border border-white/10">
            <svg viewBox="0 0 60 84" className="h-full w-full opacity-55" aria-hidden="true">
              <defs>
                <pattern
                  id={`zark-pat-${backStyle}`}
                  width="12"
                  height="12"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M6 0L12 6L6 12L0 6Z"
                    fill="none"
                    stroke={backTheme.diamond}
                    strokeWidth="0.7"
                    strokeOpacity="0.45"
                  />
                </pattern>
              </defs>
              <rect width="60" height="84" rx="5" fill={`url(#zark-pat-${backStyle})`} />
              <path
                d="M30 28L41 42L30 56L19 42Z"
                fill={backTheme.diamond}
                fillOpacity="0.18"
                stroke={backTheme.diamond}
                strokeWidth="1.2"
              />
              <circle cx="30" cy="42" r="3.2" fill={backTheme.diamond} />
            </svg>
          </div>
        </div>
      </div>

      {/* Optional Stack Count Pill */}
      {typeof stackBadge === 'number' && stackBadge > 1 && (
        <span className="pointer-events-none absolute -right-2 -top-2 z-20 rounded-full border border-cyan-300/60 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200 shadow-lg">
          {stackBadge}
        </span>
      )}
    </div>
  );
}
