import {
  ArrowDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  GalleryHorizontalEnd,
  LayoutGrid,
  Send,
  X,
} from 'lucide-react';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';

export interface HandActionBarProps {
  selectedCount: number;
  privacyShield: boolean;
  singleSelectedIndex: number;
  handLength: number;
  allSelectedFaceDown: boolean;
  hasSeat: boolean;
  drawPileCount: number;
  canTakeDiscardPile?: boolean;
  discardPileCount?: number;
  onPullDiscardPile?: () => void;
  effectiveLayout: 'strip' | 'rows';
  onMoveSelectedCard: (delta: -1 | 1) => void;
  onToggleSelectedFaceDown: () => void;
  onSendSelected: () => void;
  onClearSelection: () => void;
  onDraw: () => void;
  onToggleHandLayout: () => void;
  onSortHand: () => void;
  onTogglePrivacyShield: () => void;
  play: (effect: SoundEffectName) => void;
}

export function HandActionBar({
  selectedCount,
  privacyShield,
  singleSelectedIndex,
  handLength,
  allSelectedFaceDown,
  hasSeat,
  drawPileCount,
  canTakeDiscardPile = false,
  discardPileCount = 0,
  onPullDiscardPile,
  effectiveLayout,
  onMoveSelectedCard,
  onToggleSelectedFaceDown,
  onSendSelected,
  onClearSelection,
  onDraw,
  onToggleHandLayout,
  onSortHand,
  onTogglePrivacyShield,
  play,
}: HandActionBarProps) {
  const { t } = useI18n();

  return (
    <div
      data-hand-thumb-bar="true"
      className="flex shrink-0 flex-nowrap items-stretch gap-[4px] rounded-b-[13px] border-t-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/85 px-[6px] py-[6px] sm:gap-1.5 sm:rounded-b-[21px] sm:px-3 sm:py-2 zark-landscape-tight"
    >
      {selectedCount > 0 && !privacyShield ? (
        <>
          {singleSelectedIndex !== -1 && handLength > 1 && (
            <>
              <button
                type="button"
                onClick={() => onMoveSelectedCard(-1)}
                disabled={singleSelectedIndex <= 0}
                aria-label={t.ux.moveCardLeft}
                title={t.ux.moveCardLeft}
                className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center rounded-[14px] px-[4px] disabled:opacity-35"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onMoveSelectedCard(1)}
                disabled={singleSelectedIndex >= handLength - 1}
                aria-label={t.ux.moveCardRight}
                title={t.ux.moveCardRight}
                className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center rounded-[14px] px-[4px] disabled:opacity-35"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
            </>
          )}

          <button
            type="button"
            data-hand-flip-toggle="true"
            aria-pressed={allSelectedFaceDown}
            aria-label={allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
            title={allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
            onClick={onToggleSelectedFaceDown}
            className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[4px] py-[4px] text-[10px] font-extrabold leading-none ${
              allSelectedFaceDown ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            {allSelectedFaceDown ? (
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <EyeOff
                className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
            )}
            <span className="whitespace-nowrap">
              {allSelectedFaceDown ? t.ux.playFaceUp : t.ux.playFaceDown}
            </span>
          </button>

          <button
            type="button"
            onClick={onSendSelected}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-[4px] rounded-[14px] px-[6px] py-[6px] text-center text-[11px] min-[390px]:text-[12px] font-extrabold leading-tight sm:text-sm"
          >
            <Send className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="line-clamp-2 break-words">
              {t.tabletop.sendSelected} ({selectedCount})
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onClearSelection();
            }}
            aria-label={t.tabletop.clearSelection}
            title={t.tabletop.clearSelection}
            className="btn-tactile btn-tactile-surface flex min-h-[56px] min-w-[48px] shrink-0 items-center justify-center gap-[4px] rounded-[14px] px-[6px] text-[12px] font-extrabold leading-tight"
          >
            <X className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">{t.tabletop.clearSelection}</span>
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={onDraw}
            disabled={!hasSeat || drawPileCount <= 0}
            title={!hasSeat ? t.ux.seatRequiredError : t.tabletop.drawCard}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[56px] min-w-0 flex-1 items-center justify-center gap-[4px] rounded-[14px] px-[6px] py-[6px] text-center text-[11px] min-[390px]:text-[12px] font-extrabold leading-tight disabled:opacity-40 sm:text-sm"
          >
            <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="line-clamp-2 break-words">
              {t.tabletop.drawCard} ({drawPileCount})
            </span>
          </button>

          {canTakeDiscardPile && onPullDiscardPile && (
            <button
              type="button"
              data-hand-take-discard="true"
              onClick={() => {
                play('card');
                onPullDiscardPile();
              }}
              disabled={!hasSeat || discardPileCount <= 0}
              aria-label={`${t.tabletop.takeDiscardPile} (${discardPileCount})`}
              title={!hasSeat ? t.ux.seatRequiredError : t.tabletop.takeDiscardPile}
              className="btn-tactile btn-tactile-emerald inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none disabled:opacity-40"
            >
              <span className="font-mono text-xs font-black tabular-nums">+{discardPileCount}</span>
              <span className="whitespace-nowrap">{t.tabletop.takeDiscardShort}</span>
            </button>
          )}

          {handLength >= 7 && (
            <button
              type="button"
              data-hand-layout-toggle="true"
              aria-pressed={effectiveLayout === 'rows'}
              aria-label={
                effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows
              }
              title={effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows}
              onClick={onToggleHandLayout}
              className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none ${
                effectiveLayout === 'rows' ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              {effectiveLayout === 'rows' ? (
                <GalleryHorizontalEnd className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <LayoutGrid
                  className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                  aria-hidden="true"
                />
              )}
              <span className="whitespace-nowrap">
                {effectiveLayout === 'rows' ? t.ux.handLayoutStrip : t.ux.handLayoutRows}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onSortHand();
            }}
            disabled={handLength < 2 || privacyShield}
            aria-label={t.tabletop.sortHand}
            title={t.tabletop.sortHand}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none disabled:opacity-40"
          >
            <ArrowUpDown
              className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">{t.tabletop.sortHand}</span>
          </button>

          <button
            type="button"
            data-privacy-shield-toggle="true"
            aria-pressed={privacyShield}
            aria-label={privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
            title={privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
            onClick={onTogglePrivacyShield}
            className={`btn-tactile inline-flex min-h-[56px] min-w-[48px] shrink-0 flex-col items-center justify-center gap-[2px] rounded-[14px] px-[5px] py-[4px] text-[10px] font-extrabold leading-none ${
              privacyShield ? 'btn-tactile-gold' : 'btn-tactile-surface'
            }`}
          >
            {privacyShield ? (
              <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">
              {privacyShield ? t.tabletop.privacyShieldOn : t.tabletop.privacyShield}
            </span>
          </button>
        </>
      )}
    </div>
  );
}
