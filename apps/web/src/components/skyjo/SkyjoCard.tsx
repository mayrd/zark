interface SkyjoCardProps {
  value: number | null;
  faceUp: boolean;
  cleared?: boolean;
  size?: 'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'fill' | 'fill-board' | 'fill-board-mini';
  highlighted?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  dataSlotIndex?: number;
  dataTestId?: string;
  onClick?: () => void;
}

function getValuePalette(value: number): {
  bg: string;
  border: string;
  text: string;
  badge: string;
} {
  if (value <= -2) {
    return {
      bg: 'linear-gradient(160deg, #4f46e5 0%, #3730a3 100%)',
      border: '#312e81',
      text: '#ffffff',
      badge: 'rgba(255,255,255,0.22)',
    };
  }
  if (value === -1) {
    return {
      bg: 'linear-gradient(160deg, #2563eb 0%, #1d4ed8 100%)',
      border: '#1e3a8a',
      text: '#ffffff',
      badge: 'rgba(255,255,255,0.2)',
    };
  }
  if (value === 0) {
    return {
      bg: 'linear-gradient(160deg, #06b6d4 0%, #0e7490 100%)',
      border: '#155e75',
      text: '#ffffff',
      badge: 'rgba(255,255,255,0.22)',
    };
  }
  if (value <= 4) {
    return {
      bg: 'linear-gradient(160deg, #10b981 0%, #047857 100%)',
      border: '#065f46',
      text: '#ffffff',
      badge: 'rgba(255,255,255,0.2)',
    };
  }
  if (value <= 8) {
    return {
      bg: 'linear-gradient(160deg, #f59e0b 0%, #d97706 100%)',
      border: '#92400e',
      text: '#1c1917',
      badge: 'rgba(255,255,255,0.34)',
    };
  }
  return {
    bg: 'linear-gradient(160deg, #f43f5e 0%, #be123c 100%)',
    border: '#881337',
    text: '#ffffff',
    badge: 'rgba(255,255,255,0.2)',
  };
}

const SIZE_CLASSES: Readonly<
  Record<NonNullable<SkyjoCardProps['size']>, { box: string; main: string; corner: string }>
> = {
  xxs: {
    box: 'h-8 w-7 sm:h-11 sm:w-9 rounded-md sm:rounded-lg border border-b-2',
    main: 'text-sm sm:text-base leading-none',
    corner: 'hidden',
  },
  xs: {
    box: 'h-11 w-9 rounded-lg border border-b-2',
    main: 'text-base leading-none',
    corner: 'hidden',
  },
  sm: {
    box: 'aspect-[4/5] w-full min-h-[54px] min-w-[44px] px-1 py-1 rounded-xl border-2 border-b-[3px]',
    main: 'text-xl leading-none',
    corner: 'text-[10px] leading-none',
  },
  md: {
    box: 'aspect-[4/5] w-full min-h-[76px] min-w-[56px] px-1.5 py-1.5 rounded-2xl border-2 border-b-4',
    main: 'text-3xl leading-none',
    corner: 'text-[11px] leading-none',
  },
  lg: {
    box: 'aspect-[4/5] w-full min-h-[92px] min-w-[68px] px-2 py-2 rounded-2xl border-2 border-b-4',
    main: 'text-4xl leading-none',
    corner: 'text-xs leading-none',
  },
  fill: {
    box: 'skyjo-card-fill h-full w-full min-h-[48px] min-w-[48px] px-1 py-1 rounded-xl sm:rounded-2xl border-2 border-b-[3px] sm:border-b-4',
    main: 'skyjo-card-fill-main',
    corner: 'skyjo-card-fill-corner',
  },
  'fill-board': {
    box: 'skyjo-card-fill h-full w-full min-h-0 min-w-0 px-0.5 py-0.5 rounded-lg sm:rounded-xl border border-b-2 sm:border-2 sm:border-b-[3px]',
    main: 'skyjo-card-fill-main',
    corner: 'skyjo-card-fill-corner',
  },
  'fill-board-mini': {
    box: 'skyjo-card-fill h-full w-full min-h-0 min-w-0 p-0 rounded-[4px] sm:rounded-md border border-b-[1.5px]',
    main: 'skyjo-card-fill-mini-main',
    corner: 'hidden',
  },
};

export function SkyjoCard({
  value,
  faceUp,
  cleared = false,
  size = 'md',
  highlighted = false,
  disabled = false,
  ariaLabel,
  dataSlotIndex,
  dataTestId,
  onClick,
}: SkyjoCardProps) {
  const dims = SIZE_CLASSES[size];
  const isBoardFill = size === 'fill-board' || size === 'fill-board-mini';

  if (cleared) {
    return (
      <div
        data-skyjo-slot={dataSlotIndex}
        data-skyjo-cleared="true"
        aria-label={ariaLabel ?? '—'}
        className={`flex items-center justify-center border-2 border-dashed border-[var(--zark-border)]/70 bg-black/15 text-[var(--zark-text-muted)]/60 ${dims.box}`}
      >
        <span className={isBoardFill ? 'skyjo-card-back-star font-mono font-bold' : 'font-mono text-xs font-bold'}>
          —
        </span>
      </div>
    );
  }

  const showFace = faceUp && value !== null;
  const palette = showFace ? getValuePalette(value) : null;

  const baseClasses = `relative inline-flex select-none flex-col items-center justify-center overflow-hidden font-mono font-black shadow-md transition ${
    dims.box
  } ${
    highlighted
      ? 'ring-2 ring-[var(--zark-accent)] ring-offset-1 ring-offset-transparent'
      : ''
  }`;

  const inlineStyle = showFace
    ? {
        background: palette!.bg,
        borderColor: palette!.border,
        color: palette!.text,
      }
    : {
        background: 'linear-gradient(155deg, #1e293b 0%, #0f172a 100%)',
        borderColor: '#475569',
        color: '#fbbf24',
      };

  const inner = showFace ? (
    <>
      <span
        aria-hidden="true"
        className={`absolute left-1.5 top-1 font-extrabold opacity-85 tabular-nums ${dims.corner}`}
      >
        {value}
      </span>
      <span className={`tabular-nums drop-shadow-sm ${dims.main}`}>{value}</span>
      <span
        aria-hidden="true"
        className={`absolute bottom-1 right-1.5 font-extrabold opacity-85 tabular-nums ${dims.corner}`}
      >
        {value}
      </span>
    </>
  ) : (
    <span
      aria-hidden="true"
      className={
        isBoardFill
          ? 'skyjo-card-back-star flex h-[74%] w-[74%] items-center justify-center rounded-[3px] border border-amber-300/40 bg-amber-400/10 font-black text-amber-300'
          : 'flex h-[74%] w-[74%] items-center justify-center rounded-lg border border-amber-300/45 bg-amber-400/10 text-sm font-black text-amber-300'
      }
    >
      ✦
    </span>
  );

  const label = ariaLabel ?? (showFace ? String(value) : '?');

  if (!onClick) {
    return (
      <div
        data-skyjo-slot={dataSlotIndex}
        data-skyjo-face-up={showFace ? 'true' : 'false'}
        data-skyjo-card={dataTestId}
        style={inlineStyle}
        className={baseClasses}
        aria-label={label}
      >
        {inner}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-skyjo-slot={dataSlotIndex}
      data-skyjo-face-up={showFace ? 'true' : 'false'}
      data-skyjo-card={dataTestId}
      style={inlineStyle}
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className={`btn-tactile ${baseClasses} disabled:cursor-default disabled:opacity-75`}
    >
      {inner}
    </button>
  );
}
