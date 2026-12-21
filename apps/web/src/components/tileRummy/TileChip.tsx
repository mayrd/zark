import type { TileColor, TileItem } from '@zark/shared';

export const TILE_INK: Readonly<Record<TileColor | 'joker', string>> = {
  red: '#be123c',
  blue: '#0369a1',
  amber: '#b45309',
  black: '#18181b',
  joker: '#7e22ce',
};

export const TILE_SYMBOL: Readonly<Record<TileColor | 'joker', string>> = {
  red: '●',
  blue: '◆',
  amber: '▲',
  black: '■',
  joker: '★',
};

interface TileChipProps {
  tile: TileItem;
  selected?: boolean;
  returnable?: boolean;
  size?: 'sm' | 'md' | 'lg';
  disabled?: boolean;
  ariaLabel?: string;
  dataTileId?: string;
  onClick?: () => void;
}

export function TileChip({
  tile,
  selected = false,
  returnable = false,
  size = 'md',
  disabled = false,
  ariaLabel,
  dataTileId,
  onClick,
}: TileChipProps) {
  const ink = TILE_INK[tile.color] ?? TILE_INK.black;
  const symbol = TILE_SYMBOL[tile.color] ?? TILE_SYMBOL.black;
  const displayValue = tile.isJoker ? '★' : String(tile.value);

  const sizeClass =
    size === 'sm'
      ? 'min-h-[48px] min-w-[44px] px-1.5 py-1 rounded-xl text-base'
      : size === 'lg'
        ? 'min-h-[60px] min-w-[50px] px-2 py-1.5 rounded-2xl text-2xl'
        : 'min-h-[54px] min-w-[48px] px-1.5 py-1 rounded-xl text-xl';

  const baseClasses = `relative inline-flex shrink-0 flex-col items-center justify-center border-2 border-b-4 bg-[#fffaf0] font-mono font-black leading-none shadow-md transition ${sizeClass} ${
    selected
      ? '-translate-y-1.5 border-[var(--zark-accent)] ring-2 ring-[var(--zark-accent)]/70 shadow-xl'
      : returnable
        ? 'border-amber-500 ring-1 ring-amber-400/60'
        : 'border-[#c7b69d]'
  }`;

  const content = (
    <>
      <span style={{ color: ink }} className="tabular-nums">
        {displayValue}
      </span>
      <span
        aria-hidden="true"
        style={{ color: ink }}
        className={size === 'sm' ? 'mt-0.5 text-[10px]' : 'mt-0.5 text-xs'}
      >
        {symbol}
      </span>
      {tile.isJoker && (
        <span
          aria-hidden="true"
          className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-purple-600 ring-2 ring-[#fffaf0]"
        />
      )}
    </>
  );

  if (!onClick) {
    return (
      <div
        data-tile-chip={dataTileId ?? tile.id}
        data-tile-color={tile.color}
        data-tile-value={tile.value}
        className={baseClasses}
        aria-label={ariaLabel ?? (tile.isJoker ? '★' : `${tile.color} ${tile.value}`)}
      >
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      data-tile-chip={dataTileId ?? tile.id}
      data-tile-color={tile.color}
      data-tile-value={tile.value}
      aria-pressed={selected}
      aria-label={ariaLabel ?? (tile.isJoker ? '★' : `${tile.color} ${tile.value}`)}
      disabled={disabled}
      onClick={onClick}
      className={`btn-tactile ${baseClasses} disabled:cursor-default disabled:opacity-75`}
    >
      {content}
    </button>
  );
}
