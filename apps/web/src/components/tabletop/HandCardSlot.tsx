import type { KeyboardEvent, PointerEvent } from 'react';
import type { PrivateHandCard } from '@zark/shared';
import { PlayingCard } from '../PlayingCard';

export interface HandCardSlotProps {
  card: PrivateHandCard;
  index: number;
  totalCount: number;
  rowOverlapPx: number;
  enableFan: boolean;
  isDraggingThis: boolean;
  isSelected: boolean;
  isRecentlyDrawn: boolean;
  privacyShield: boolean;
  ariaLabel: string;
  maxFanAngleDeg: number;
  fanStepDeg: number;
  maxFanDrop: number;
  selectedLiftPx: number;
  scaledW: number;
  scaledH: number;
  handCardScale: number;
  fourColorSuits: boolean;
  hiddenPlayLabel: string;
  newBadgeLabel: string;
  cardSize: 'sm' | 'md' | 'lg';
  dragAccentId: string;
  onPointerDown: (e: PointerEvent<HTMLDivElement>, cardId: string) => void;
  onPointerMove: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerUp: (e: PointerEvent<HTMLDivElement>) => void;
  onPointerCancel: (e: PointerEvent<HTMLDivElement>) => void;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>, cardId: string) => void;
}

export function HandCardSlot({
  card,
  index,
  totalCount,
  rowOverlapPx,
  enableFan,
  isDraggingThis,
  isSelected,
  isRecentlyDrawn,
  privacyShield,
  ariaLabel,
  maxFanAngleDeg,
  fanStepDeg,
  maxFanDrop,
  selectedLiftPx,
  scaledW,
  scaledH,
  handCardScale,
  fourColorSuits,
  hiddenPlayLabel,
  newBadgeLabel,
  cardSize,
  dragAccentId,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onKeyDown,
}: HandCardSlotProps) {
  const centerIndex = (totalCount - 1) / 2;
  const fanAngle = enableFan
    ? Math.max(-maxFanAngleDeg, Math.min(maxFanAngleDeg, (index - centerIndex) * fanStepDeg))
    : 0;
  const fanDropY = enableFan ? Math.min(maxFanDrop, Math.abs(index - centerIndex) * 1.2) : 0;
  const ty = isSelected ? -selectedLiftPx : fanDropY;

  return (
    <div
      role="button"
      tabIndex={privacyShield ? -1 : 0}
      aria-pressed={isSelected}
      aria-label={ariaLabel}
      data-hand-card-id={card.id}
      data-selected={isSelected ? 'true' : 'false'}
      data-newly-drawn={isRecentlyDrawn ? 'true' : undefined}
      onPointerDown={(e) => onPointerDown(e, card.id)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onKeyDown={(e) => onKeyDown(e, card.id)}
      className={`relative flex shrink-0 touch-pan-x select-none items-end justify-center focus-visible:z-50 ${
        isDraggingThis
          ? 'opacity-30'
          : isSelected
            ? 'z-30 cursor-pointer'
            : 'cursor-pointer hover:z-40'
      }`}
      style={{
        width: `${Math.round(scaledW)}px`,
        height: `${Math.round(scaledH)}px`,
        marginLeft: index > 0 ? `${-rowOverlapPx}px` : undefined,
        transform: `translate3d(0, ${ty}px, 0) rotate(${fanAngle}deg)`,
        transformOrigin: 'bottom center',
        transition: isDraggingThis
          ? 'none'
          : 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1), opacity 140ms ease',
      }}
    >
      <div
        style={{
          transform: `scale(${handCardScale})`,
          transformOrigin: 'bottom center',
        }}
      >
        <PlayingCard
          face={card.face}
          faceUp={card.faceUp}
          backStyle={card.backStyle}
          fourColorSuits={fourColorSuits}
          ownerPeek={true}
          hiddenPlayLabel={hiddenPlayLabel}
          size={cardSize}
          selected={isSelected}
          newlyDrawn={isRecentlyDrawn}
          newBadgeLabel={newBadgeLabel}
          dragging={isDraggingThis}
          dragAccentId={dragAccentId}
        />
      </div>
    </div>
  );
}
