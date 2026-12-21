import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  Coins,
  Layers,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Settings2,
  Shuffle,
  X,
} from 'lucide-react';
import type { DeckPreset, GamePackDef, TabletopClientState } from '@zark/shared';
import { QuickItemScaleButtons } from '../../hooks/useDisplayScale';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import type { DestructiveActionId } from './communityGeometry';

interface ConfirmedActionArgs {
  id: DestructiveActionId;
  label: string;
  icon: typeof RefreshCw;
  toneClass: string;
  primaryHeight?: boolean;
  onConfirm: () => void;
}

export interface TableControlsSheetProps {
  open: boolean;
  titleId: string;
  dialogRef: RefObject<HTMLDivElement | null>;
  activePack: GamePackDef;
  tabletop: TabletopClientState | null;
  hasSeatedPlayers: boolean;
  communityCardCount: number;
  localFlatRotate: boolean;
  handleOpenQr: (() => void) | undefined;
  closeControlsSheet: () => void;
  handleToggleFlatTableRotate: () => void;
  handleNotify: (message: string) => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onNewRound: () => void;
  onRecallAll: () => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onResetChips: () => void;
  play: (effect: SoundEffectName) => void;
  renderConfirmedActionButton: (args: ConfirmedActionArgs) => ReactNode;
}

export function TableControlsSheet({
  open,
  titleId,
  dialogRef,
  activePack,
  tabletop,
  hasSeatedPlayers,
  communityCardCount,
  localFlatRotate,
  handleOpenQr,
  closeControlsSheet,
  handleToggleFlatTableRotate,
  handleNotify,
  onDealCards,
  onShuffleDeck,
  onNewRound,
  onRecallAll,
  onSpawnDeck,
  onResetChips,
  play,
  renderConfirmedActionButton,
}: TableControlsSheetProps) {
  const { t } = useI18n();

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={closeControlsSheet}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="zark-panel max-h-[90dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 shadow-2xl sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--zark-border)] pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <Settings2
              className="h-5 w-5 shrink-0 text-[var(--zark-accent)]"
              aria-hidden="true"
            />
            <h2
              id={titleId}
              className="font-display truncate text-lg font-bold text-[var(--zark-text)]"
            >
              {t.ux.tableControls}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              play('tap');
              closeControlsSheet();
            }}
            aria-label={t.ux.closeDialog}
            title={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {/* Group 1: Deal & Shuffle (+ 0-Player QR CTA) */}
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            {!activePack.modules.disablePlayerDraw && (
              <div className="inline-flex max-w-full min-h-[48px] flex-wrap items-center overflow-hidden rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]">
                <span className="px-2.5 text-sm font-bold text-[var(--zark-text-muted)]">
                  {t.tabletop.dealLabel}
                </span>
                {[1, 5].map((count) => (
                  <button
                    key={count}
                    type="button"
                    disabled={!hasSeatedPlayers || communityCardCount === 0}
                    onClick={() => {
                      play('card');
                      onDealCards(count);
                    }}
                    aria-label={`${t.tabletop.dealLabel} +${count}`}
                    className="flex min-h-[48px] min-w-[48px] items-center justify-center border-l border-[var(--zark-border)] px-3 font-mono text-sm font-extrabold text-[var(--zark-text)] transition hover:bg-[var(--zark-accent-soft)] disabled:opacity-35"
                  >
                    +{count}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={communityCardCount === 0}
              onClick={() => {
                play('shuffle');
                onShuffleDeck();
                handleNotify(t.tabletop.shuffle);
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] max-w-full items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-35"
            >
              <Shuffle
                className="h-4 w-4 shrink-0 text-[var(--zark-accent)]"
                aria-hidden="true"
              />
              <span>{t.tabletop.shuffle}</span>
            </button>

            {!hasSeatedPlayers && handleOpenQr && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  closeControlsSheet();
                  handleOpenQr();
                }}
                className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] min-w-[48px] max-w-full items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
              >
                <QrCode className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.ux.scanQrToDeal}</span>
              </button>
            )}
          </div>

          {/* Group 2: Display & Surface (Flat Table Rotate + Quick Item Scale) */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-3">
            <button
              type="button"
              aria-pressed={localFlatRotate}
              onClick={handleToggleFlatTableRotate}
              className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] max-w-full items-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                localFlatRotate ? 'btn-tactile-emerald' : 'btn-tactile-surface'
              }`}
            >
              <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{t.tabletop.flatTableMode}</span>
            </button>

            <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
              <span className="min-w-0 text-xs font-bold text-[var(--zark-text-muted)]">
                {t.displayScale.itemSize}
              </span>
              <QuickItemScaleButtons />
            </div>
          </div>

          {/* Group 3: 2-Tap Confirmed Actions */}
          <div className="grid min-w-0 grid-cols-1 gap-2.5 border-t border-[var(--zark-border)] pt-3 sm:grid-cols-2">
            {activePack.id !== 'sandbox' &&
              renderConfirmedActionButton({
                id: 'new_round',
                label: t.assisted.newRound,
                icon: RefreshCw,
                toneClass: 'btn-tactile-gold',
                primaryHeight: true,
                onConfirm: () => {
                  play('shuffle');
                  onNewRound();
                  handleNotify(t.assisted.newRound);
                },
              })}

            {renderConfirmedActionButton({
              id: 'recall_all',
              label: t.tabletop.recallAll,
              icon: RotateCcw,
              toneClass: 'btn-tactile-surface',
              onConfirm: () => {
                play('shuffle');
                onRecallAll();
                handleNotify(t.tabletop.recallAll);
              },
            })}

            {(activePack.id === 'sandbox' || activePack.id === 'mau-mau') && (
              <>
                {renderConfirmedActionButton({
                  id: 'deck_52',
                  label: t.tabletop.deck52,
                  icon: Layers,
                  toneClass:
                    tabletop?.deckPreset === 'standard-52'
                      ? 'btn-tactile-gold'
                      : 'btn-tactile-surface',
                  onConfirm: () => {
                    play('shuffle');
                    onSpawnDeck('standard-52');
                    handleNotify(t.tabletop.deck52);
                  },
                })}

                {renderConfirmedActionButton({
                  id: 'deck_32',
                  label: t.tabletop.deck32,
                  icon: Layers,
                  toneClass:
                    tabletop?.deckPreset === 'skat-32'
                      ? 'btn-tactile-gold'
                      : 'btn-tactile-surface',
                  onConfirm: () => {
                    play('shuffle');
                    onSpawnDeck('skat-32');
                    handleNotify(t.tabletop.deck32);
                  },
                })}
              </>
            )}

            {activePack.modules.chipsPot &&
              renderConfirmedActionButton({
                id: 'reset_chips',
                label: t.assisted.resetChips,
                icon: Coins,
                toneClass: 'btn-tactile-surface',
                onConfirm: () => {
                  play('tap');
                  onResetChips();
                  handleNotify(t.assisted.resetChips);
                },
              })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
