import { EyeOff } from 'lucide-react';
import { getSeatAccent, type CardBackStyle, type CardFace, type CardSuit } from '@zark/shared';

interface PlayingCardProps {
  face?: CardFace;
  faceUp: boolean;
  backStyle?: CardBackStyle;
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

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; cornerRank: string; cornerSuit: string; centerSuit: string }> = {
  sm: {
    box: 'h-[78px] w-[56px] rounded-lg',
    cornerRank: 'text-[11px] leading-none',
    cornerSuit: 'text-[10px] leading-none',
    centerSuit: 'text-2xl',
  },
  md: {
    box: 'h-[104px] w-[74px] rounded-xl',
    cornerRank: 'text-xs leading-none',
    cornerSuit: 'text-[11px] leading-none',
    centerSuit: 'text-3xl',
  },
  lg: {
    box: 'h-[124px] w-[88px] rounded-xl',
    cornerRank: 'text-sm leading-none',
    cornerSuit: 'text-xs leading-none',
    centerSuit: 'text-4xl',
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

export function PlayingCard({
  face,
  faceUp,
  backStyle = 'obsidian',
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
  const isRed = face?.suit === 'hearts' || face?.suit === 'diamonds';
  const showFront = Boolean(face && (faceUp || ownerPeek));
  const isHiddenPlayInHand = ownerPeek && !faceUp;
  const accent = dragAccentId ? getSeatAccent(dragAccentId) : null;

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
        <div
          className={`card-side overflow-hidden rounded-[inherit] border border-slate-300/90 bg-gradient-to-br from-white via-slate-50 to-slate-100 ${
            isRed ? 'text-rose-600' : 'text-slate-900'
          }`}
        >
          {face ? (
            <>
              {/* Top-left index */}
              <div className="absolute left-1.5 top-1.5 flex flex-col items-center font-bold">
                <span className={dims.cornerRank}>{face.rank}</span>
                <span className={dims.cornerSuit}>{SUIT_GLYPH[face.suit]}</span>
              </div>

              {/* Center emblem */}
              <div className="flex h-full w-full items-center justify-center">
                <span className={`${dims.centerSuit} drop-shadow-xs`}>{SUIT_GLYPH[face.suit]}</span>
              </div>

              {/* Bottom-right index (inverted) */}
              <div className="absolute bottom-1.5 right-1.5 flex rotate-180 flex-col items-center font-bold">
                <span className={dims.cornerRank}>{face.rank}</span>
                <span className={dims.cornerSuit}>{SUIT_GLYPH[face.suit]}</span>
              </div>

              {/* Owner Peek Overlay when card is marked for Face-Down play */}
              {isHiddenPlayInHand && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 backdrop-blur-[1px]">
                  <span className="inline-flex items-center gap-1 rounded-full border border-violet-300/60 bg-slate-950/90 px-1.5 py-0.5 text-[9px] font-semibold text-violet-200 shadow">
                    <EyeOff className="h-2.5 w-2.5" />
                    {hiddenPlayLabel ?? 'Hidden'}
                  </span>
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* BACK FACE (Modern Dark Studio Geometric Pattern) */}
        <div
          className={`card-side card-side-back overflow-hidden rounded-[inherit] border ${backTheme.border} bg-gradient-to-br ${backTheme.bg} p-1`}
        >
          <div className="relative flex h-full w-full items-center justify-center rounded-[calc(inherit-3px)] border border-white/10">
            <svg
              viewBox="0 0 60 84"
              className="h-full w-full opacity-55"
              aria-hidden="true"
            >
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

      {/* Optional Stack Count Pill (shown on draw pile) */}
      {typeof stackBadge === 'number' && stackBadge > 1 && (
        <span className="pointer-events-none absolute -right-2 -top-2 z-20 rounded-full border border-cyan-300/60 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200 shadow-lg">
          {stackBadge}
        </span>
      )}
    </div>
  );
}
