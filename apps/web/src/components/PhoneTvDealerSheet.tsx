import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRightLeft,
  ChevronRight,
  Coins,
  Dices,
  Eye,
  EyeOff,
  Globe,
  Hand,
  Layers,
  Loader2,
  Minus,
  MoonStar,
  Palette,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Sun,
  Trees,
  Trophy,
  Tv,
  UserMinus,
  UserX,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  SUPPORTED_LOCALE_CODES,
  TABLE_EDGES,
  getGamePack,
  getSeatAccent,
  type DeckPreset,
  type RoomState,
  type SupportedLocale,
  type TableEdge,
  type TabletopClientState,
  type TvDisplayUpdatePayload,
  type TvThemeId,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import {
  ITEM_SCALE_STEP,
  MAX_ITEM_SCALE,
  MAX_TEXT_SCALE,
  MIN_ITEM_SCALE,
  MIN_TEXT_SCALE,
  TEXT_SCALE_STEP,
} from '../hooks/useDisplayScale';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { ZARK_THEMES } from '../hooks/useTheme';
import { getLocalizedError, useI18n } from '../i18n';
import { DiceTrayWidget } from './DiceTrayWidget';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';

type SheetTab = 'dealer' | 'tv';
type DestructiveActionId = 'new_round' | 'recall_all' | 'deck_52' | 'deck_32' | 'reset_chips';
type WinnerPickerKind = 'none' | 'award_pot' | 'claim_trick';

const EDGE_ARROWS: Readonly<Record<TableEdge, string>> = {
  north: '↑',
  south: '↓',
  east: '→',
  west: '←',
};

const CONFIRM_TIMEOUT_MS = 4000;

function clampRound(value: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

export interface PhoneTvDealerSheetProps {
  open: boolean;
  onClose: () => void;
  context: 'lobby' | 'tabletop';
  initialTab?: SheetTab;
  room: RoomState;
  tabletop?: TabletopClientState | null;
  currentPlayerId?: string | null;
  onSwitchToTableView?: () => void;
  onOpenPhoneQr?: () => void;
  onDealCards?: (countPerPlayer: number) => void;
  onShuffleDeck?: () => void;
  onNewRound?: () => void;
  onRecallAll?: () => void;
  onSpawnDeck?: (preset: DeckPreset) => void;
  onDealHoldemStage?: () => void;
  onAwardPot?: (winnerPlayerId: string) => void;
  onResetChips?: () => void;
  onClaimTrick?: (winnerPlayerId: string) => void;
  onAdvanceTurn?: () => void;
  onRollDice?: () => void;
  onToggleDieLock?: (dieId: string) => void;
  onSetDiceCount?: (count: number) => void;
}

export function PhoneTvDealerSheet({
  open,
  onClose,
  context,
  initialTab,
  room,
  tabletop = null,
  currentPlayerId = null,
  onSwitchToTableView,
  onOpenPhoneQr,
  onDealCards,
  onShuffleDeck,
  onNewRound,
  onRecallAll,
  onSpawnDeck,
  onDealHoldemStage,
  onAwardPot,
  onResetChips,
  onClaimTrick,
  onAdvanceTurn,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
}: PhoneTvDealerSheetProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const { notify, updateTvDisplay, claimTv, claimSeat, leaveSeat, removePlayer } = useAppActions();

  const titleId = useId();
  const tvCodeInputId = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<SheetTab>(() =>
    context === 'lobby' ? 'tv' : (initialTab ?? 'dealer'),
  );
  const [pendingConfirm, setPendingConfirm] = useState<DestructiveActionId | null>(null);
  const confirmTimerRef = useRef<number | null>(null);
  const [pickerMode, setPickerMode] = useState<WinnerPickerKind>('none');
  const [diceExpanded, setDiceExpanded] = useState(false);
  const [seatsExpanded, setSeatsExpanded] = useState(false);
  const [assigningPlayerId, setAssigningPlayerId] = useState<string | null>(null);

  const [pairCodeInput, setPairCodeInput] = useState('');
  const [linkingTv, setLinkingTv] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);

  useModalFocusAndEscape(open, dialogRef, onClose);

  useEffect(() => {
    if (!open) {
      setPendingConfirm(null);
      setPickerMode('none');
      setLinkError(null);
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      return;
    }
    setTab(context === 'lobby' ? 'tv' : (initialTab ?? 'dealer'));
  }, [context, initialTab, open]);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
      }
    };
  }, []);

  if (!open || typeof document === 'undefined') return null;

  const hasTv = room.tableScreenCount > 0;
  const tvDisplay = room.tvDisplay;
  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox');
  const isLudoMode = activePack.modules.mode === 'ludo' && Boolean(tabletop?.ludo);
  const seatedPlayers = room.players.filter((p) => p.seat !== null);
  const hasSeatedPlayers = seatedPlayers.length > 0;
  const communityCount = tabletop?.communityCards.length ?? 0;

  const holdemStageLabel =
    tabletop?.holdemStage === 'preflop'
      ? t.assisted.dealFlop
      : tabletop?.holdemStage === 'flop'
        ? t.assisted.dealTurn
        : tabletop?.holdemStage === 'turn'
          ? t.assisted.dealRiver
          : t.assisted.boardComplete;

  const armOrConfirm = (id: DestructiveActionId, action: () => void) => {
    if (pendingConfirm === id) {
      if (confirmTimerRef.current !== null) {
        window.clearTimeout(confirmTimerRef.current);
        confirmTimerRef.current = null;
      }
      setPendingConfirm(null);
      action();
      return;
    }
    play('tap');
    setPendingConfirm(id);
    if (confirmTimerRef.current !== null) {
      window.clearTimeout(confirmTimerRef.current);
    }
    confirmTimerRef.current = window.setTimeout(() => {
      confirmTimerRef.current = null;
      setPendingConfirm(null);
    }, CONFIRM_TIMEOUT_MS);
  };

  const renderConfirmedBtn = (opts: {
    id: DestructiveActionId;
    label: string;
    icon: typeof RefreshCw;
    toneClass: string;
    dataAttr?: string;
    onConfirm: () => void;
  }) => {
    const isArmed = pendingConfirm === opts.id;
    const IconComp = isArmed ? AlertTriangle : opts.icon;
    return (
      <button
        type="button"
        aria-live="polite"
        data-dealer-action={opts.dataAttr ?? opts.id}
        onClick={() => armOrConfirm(opts.id, opts.onConfirm)}
        className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
          isArmed ? 'btn-tactile-rose' : opts.toneClass
        }`}
      >
        <IconComp className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="text-center leading-tight">
          {isArmed ? `${t.ux.tapAgainConfirm} · ${opts.label}` : opts.label}
        </span>
      </button>
    );
  };

  const applyTvPatch = (patch: TvDisplayUpdatePayload) => {
    play('tap');
    updateTvDisplay(patch);
  };

  const handleLinkTvSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pairCodeInput.replace(/\D/g, '');
    if (cleaned.length < 4 || linkingTv) return;
    play('tap');
    setLinkingTv(true);
    setLinkError(null);
    const res = await claimTv(cleaned);
    setLinkingTv(false);
    if (res.ok) {
      setPairCodeInput('');
      setLinkError(null);
      notify(t.ux.tvLinkedSuccess, 'success');
    } else {
      setLinkError(getLocalizedError(t, res.error));
    }
  };

  const getEdgeOccupancy = (edge: TableEdge): number =>
    room.players.filter((p) => p.seat?.edge === edge).length;

  const renderThemeIcon = (themeId: TvThemeId) => {
    if (themeId === 'walnut') return <Trees className="h-4 w-4 shrink-0" aria-hidden="true" />;
    if (themeId === 'sunlit') return <Sun className="h-4 w-4 shrink-0" aria-hidden="true" />;
    return <MoonStar className="h-4 w-4 shrink-0" aria-hidden="true" />;
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center zark-safe-all"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-phone-tv-dealer-sheet="true"
        className="zark-panel max-h-[90dvh] w-full max-w-xl overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 shadow-2xl outline-none sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Sheet Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--zark-border)] pb-3">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-accent-soft)] text-[var(--zark-accent)]">
              <Tv className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2
              id={titleId}
              className="font-display min-w-0 break-words text-[18px] font-bold leading-tight text-[var(--zark-text)] sm:text-xl"
            >
              {context === 'lobby'
                ? hasTv
                  ? t.ux.tvRemoteTab
                  : t.ux.connectTv
                : t.ux.tvAndDealerTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => {
              play('tap');
              onClose();
            }}
            aria-label={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* 2-Tab Switcher during Active Tabletop */}
        {context === 'tabletop' && (
          <div
            role="tablist"
            className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'dealer'}
              data-sheet-tab="dealer"
              onClick={() => {
                play('tap');
                setTab('dealer');
              }}
              className={`btn-tactile inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[14px] font-extrabold leading-tight sm:text-sm ${
                tab === 'dealer' ? 'btn-tactile-gold' : 'bg-transparent text-[var(--zark-text)]'
              }`}
            >
              <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words text-center">{t.ux.dealerTab}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'tv'}
              data-sheet-tab="tv"
              onClick={() => {
                play('tap');
                setTab('tv');
              }}
              className={`btn-tactile inline-flex min-h-[48px] min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[14px] font-extrabold leading-tight sm:text-sm ${
                tab === 'tv' ? 'btn-tactile-gold' : 'bg-transparent text-[var(--zark-text)]'
              }`}
            >
              <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="min-w-0 break-words text-center">
                {hasTv ? t.ux.tvRemoteTab : t.ux.connectTv}
              </span>
              {hasTv && (
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--zark-secondary)]"
                />
              )}
            </button>
          </div>
        )}

        {/* TAB 1: DEALER & TABLE ACTIONS */}
        {context === 'tabletop' && tab === 'dealer' && (
          <div className="mt-4 flex flex-col gap-4">
            {/* Context-first Game Actions */}
            <div className="flex flex-wrap items-center gap-2">
              {activePack.modules.holdemBoard && onDealHoldemStage && (
                <button
                  type="button"
                  data-dealer-action="deal_holdem_stage"
                  disabled={tabletop?.holdemStage === 'river'}
                  onClick={() => {
                    play('card');
                    onDealHoldemStage();
                  }}
                  className="btn-tactile btn-tactile-emerald inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40"
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{holdemStageLabel}</span>
                </button>
              )}

              {activePack.modules.chipsPot && onAwardPot && (
                <button
                  type="button"
                  data-dealer-action="award_pot"
                  disabled={!hasSeatedPlayers}
                  onClick={() => {
                    play('tap');
                    setPickerMode((m) => (m === 'award_pot' ? 'none' : 'award_pot'));
                  }}
                  className={`btn-tactile inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40 ${
                    pickerMode === 'award_pot' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                  }`}
                >
                  <Coins className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.assisted.awardPot}</span>
                </button>
              )}

              {activePack.modules.trickSweeper && onClaimTrick && (
                <button
                  type="button"
                  data-dealer-action="claim_trick"
                  disabled={!hasSeatedPlayers}
                  onClick={() => {
                    play('tap');
                    setPickerMode((m) => (m === 'claim_trick' ? 'none' : 'claim_trick'));
                  }}
                  className={`btn-tactile inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40 ${
                    pickerMode === 'claim_trick' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                  }`}
                >
                  <Trophy className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.assisted.claimTrick}</span>
                </button>
              )}

              {isLudoMode && onRollDice && (
                <button
                  type="button"
                  data-dealer-action="roll_dice"
                  onClick={() => {
                    play('dice');
                    onRollDice();
                  }}
                  className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                >
                  <Dices className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.board.rollDie}</span>
                </button>
              )}

              {isLudoMode && onAdvanceTurn && (
                <button
                  type="button"
                  data-dealer-action="advance_turn"
                  onClick={() => {
                    play('tap');
                    onAdvanceTurn();
                  }}
                  className="btn-tactile btn-tactile-emerald inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                >
                  <span>{t.assisted.nextTurn}</span>
                  <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              )}

              {!isLudoMode && activePack.modules.diceTray && onRollDice && (
                <button
                  type="button"
                  data-dealer-action="dice_tray"
                  aria-expanded={diceExpanded}
                  onClick={() => {
                    play('tap');
                    setDiceExpanded((v) => !v);
                  }}
                  className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                    diceExpanded ? 'btn-tactile-gold' : 'btn-tactile-surface'
                  }`}
                >
                  <Dices className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.board.diceTray}</span>
                </button>
              )}
            </div>

            {/* Inline Award Pot / Claim Trick Player Picker */}
            {pickerMode !== 'none' && (
              <div className="rounded-2xl border-2 border-[var(--zark-accent)] bg-[var(--zark-panel-alt)] p-3">
                <p className="mb-2 text-xs font-extrabold uppercase tracking-wide text-[var(--zark-text-muted)]">
                  {pickerMode === 'award_pot' ? t.assisted.awardPotTo : t.assisted.claimTrickFor}
                </p>
                <div className="flex flex-wrap gap-2">
                  {seatedPlayers.map((p) => {
                    const accent = getSeatAccent(p.accentId);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-picker-player-id={p.id}
                        onClick={() => {
                          play('win');
                          if (pickerMode === 'award_pot') onAwardPot?.(p.id);
                          if (pickerMode === 'claim_trick') onClaimTrick?.(p.id);
                          setPickerMode('none');
                        }}
                        className="btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-solid)] px-3.5 py-2 text-sm font-extrabold text-[var(--zark-text)]"
                        style={{ borderColor: accent.hex }}
                      >
                        <PlayerAvatarIcon avatarId={p.avatarId} className="h-6 w-6 shrink-0" />
                        <span>{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Embedded Dice Tray for Sandbox / Dice Games */}
            {!isLudoMode &&
              diceExpanded &&
              activePack.modules.diceTray &&
              tabletop &&
              onRollDice &&
              onToggleDieLock &&
              onSetDiceCount && (
                <div className="overflow-hidden rounded-2xl border-2 border-[var(--zark-border)]">
                  <DiceTrayWidget
                    diceState={tabletop.dice}
                    compact={true}
                    onRoll={onRollDice}
                    onToggleLock={onToggleDieLock}
                    onSetCount={onSetDiceCount}
                    onClose={() => setDiceExpanded(false)}
                  />
                </div>
              )}

            {/* Card Deck Actions (Deal +1/+5, Shuffle) */}
            {!isLudoMode && (
              <div className="flex flex-wrap items-center gap-2">
                {onDealCards && (
                  <div className="inline-flex min-h-[48px] items-center overflow-hidden rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]">
                    <span className="px-3 text-sm font-bold text-[var(--zark-text-muted)]">
                      {t.tabletop.dealLabel}
                    </span>
                    {[1, 5].map((count) => (
                      <button
                        key={count}
                        type="button"
                        disabled={!hasSeatedPlayers || communityCount === 0}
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

                {onShuffleDeck && (
                  <button
                    type="button"
                    disabled={communityCount === 0}
                    onClick={() => {
                      play('shuffle');
                      onShuffleDeck();
                      notify(t.tabletop.shuffle, 'info');
                    }}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] min-w-[48px] items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-35"
                  >
                    <Shuffle className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                    <span>{t.tabletop.shuffle}</span>
                  </button>
                )}
              </div>
            )}

            {/* 2-Tap Confirmed Round & Reset Actions */}
            <div className="grid grid-cols-1 gap-2 border-t border-[var(--zark-border)] pt-3 sm:grid-cols-2">
              {activePack.id !== 'sandbox' &&
                onNewRound &&
                renderConfirmedBtn({
                  id: 'new_round',
                  label: t.assisted.newRound,
                  icon: RefreshCw,
                  toneClass: 'btn-tactile-gold',
                  onConfirm: () => {
                    play('shuffle');
                    onNewRound();
                    notify(t.assisted.newRound, 'info');
                  },
                })}

              {!isLudoMode &&
                onRecallAll &&
                renderConfirmedBtn({
                  id: 'recall_all',
                  label: t.tabletop.recallAll,
                  icon: RotateCcw,
                  toneClass: 'btn-tactile-surface',
                  onConfirm: () => {
                    play('shuffle');
                    onRecallAll();
                    notify(t.tabletop.recallAll, 'info');
                  },
                })}

              {!isLudoMode &&
                onSpawnDeck &&
                (activePack.id === 'sandbox' || activePack.id === 'mau-mau') && (
                  <>
                    {renderConfirmedBtn({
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
                        notify(t.tabletop.deck52, 'info');
                      },
                    })}
                    {renderConfirmedBtn({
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
                        notify(t.tabletop.deck32, 'info');
                      },
                    })}
                  </>
                )}

              {activePack.modules.chipsPot &&
                onResetChips &&
                renderConfirmedBtn({
                  id: 'reset_chips',
                  label: t.assisted.resetChips,
                  icon: Coins,
                  toneClass: 'btn-tactile-surface',
                  onConfirm: () => {
                    play('tap');
                    onResetChips();
                    notify(t.assisted.resetChips, 'info');
                  },
                })}
            </div>

            {/* Direct Live Table Control & Manage Seats */}
            <div className="flex flex-col gap-2 border-t border-[var(--zark-border)] pt-3">
              {!isLudoMode && hasTv && onSwitchToTableView && (
                <button
                  type="button"
                  data-dealer-action="switch_table_live"
                  onClick={() => {
                    play('tap');
                    onClose();
                    onSwitchToTableView();
                  }}
                  className="btn-tactile btn-tactile-sky inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
                >
                  <Hand className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{t.ux.controlTableLive}</span>
                </button>
              )}

              {room.players.length > 0 && (
                <div className="rounded-2xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-2.5">
                  <button
                    type="button"
                    aria-expanded={seatsExpanded}
                    onClick={() => {
                      play('tap');
                      setSeatsExpanded((v) => !v);
                    }}
                    className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-sm font-extrabold"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Users className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
                      <span>{t.ux.manageSeats}</span>
                    </span>
                    <span className="font-mono text-xs text-[var(--zark-text-muted)]">
                      {seatedPlayers.length}/{MAX_SEATED_PLAYERS}
                    </span>
                  </button>

                  {seatsExpanded && (
                    <div className="mt-2.5 space-y-2">
                      {room.players.map((p) => {
                        const accent = getSeatAccent(p.accentId);
                        const isOpen = assigningPlayerId === p.id;
                        const isAway = p.presence === 'away';
                        return (
                          <div
                            key={p.id}
                            className="rounded-xl border-2 bg-[var(--zark-panel-solid)] p-2"
                            style={{ borderColor: accent.hex }}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex min-w-0 flex-1 items-center gap-2">
                                <PlayerAvatarIcon avatarId={p.avatarId} className="h-7 w-7 shrink-0" />
                                <span className="truncate text-sm font-bold text-[var(--zark-text)]">
                                  {p.name}
                                </span>
                                {p.seat && (
                                  <span className="rounded-md border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-1.5 py-0.5 text-xs font-extrabold">
                                    {EDGE_ARROWS[p.seat.edge]} {t.edges[p.seat.edge]}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  onClick={() => {
                                    play('tap');
                                    setAssigningPlayerId((prev) => (prev === p.id ? null : p.id));
                                  }}
                                  className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold ${
                                    isOpen ? 'btn-tactile-gold' : 'btn-tactile-surface'
                                  }`}
                                >
                                  <ArrowRightLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                                  <span>{t.ux.assignSeat}</span>
                                </button>
                                {isAway && p.id !== currentPlayerId && (
                                  <button
                                    type="button"
                                    aria-label={`${t.ux.removeAwayPlayer}: ${p.name}`}
                                    onClick={() => {
                                      play('tap');
                                      removePlayer(p.id);
                                    }}
                                    className="btn-tactile flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border-2 border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] text-[var(--zark-danger)]"
                                  >
                                    <UserX className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {isOpen && (
                              <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-[var(--zark-border)] pt-2">
                                {TABLE_EDGES.map((edge) => {
                                  const count = getEdgeOccupancy(edge);
                                  const isCurr = p.seat?.edge === edge;
                                  const disabled =
                                    (!isCurr && count >= EDGE_CAPACITY[edge]) ||
                                    (p.seat === null && seatedPlayers.length >= MAX_SEATED_PLAYERS);
                                  return (
                                    <button
                                      key={edge}
                                      type="button"
                                      disabled={disabled}
                                      onClick={() => {
                                        play('tap');
                                        claimSeat(edge, p.id);
                                      }}
                                      className={`btn-tactile inline-flex min-h-[48px] items-center justify-between rounded-xl px-2.5 text-xs font-extrabold disabled:opacity-40 ${
                                        isCurr ? 'btn-tactile-gold' : 'btn-tactile-surface'
                                      }`}
                                    >
                                      <span>
                                        {EDGE_ARROWS[edge]} {t.edges[edge]}
                                      </span>
                                      <span className="tabular-nums opacity-75">
                                        {count}/{EDGE_CAPACITY[edge]}
                                      </span>
                                    </button>
                                  );
                                })}
                                {p.seat !== null && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      play('tap');
                                      leaveSeat(p.id);
                                    }}
                                    className="btn-tactile btn-tactile-surface col-span-2 inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold"
                                  >
                                    <UserMinus className="h-4 w-4 text-[var(--zark-accent)]" aria-hidden="true" />
                                    <span>{t.ux.unseatPlayer}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: TV REMOTE (when TV connected) OR CONNECT TV (when Phones-Only) */}
        {(context === 'lobby' || tab === 'tv') && (
          <div className="mt-4 flex flex-col gap-4">
            {hasTv ? (
              <>
                {/* 1. Remote 10-Foot TV Overlays (QR & Scoreboard) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-tv-remote-qr="true"
                    aria-pressed={tvDisplay.activeOverlay === 'qr'}
                    onClick={() =>
                      applyTvPatch({
                        activeOverlay: tvDisplay.activeOverlay === 'qr' ? 'none' : 'qr',
                      })
                    }
                    className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                      tvDisplay.activeOverlay === 'qr'
                        ? 'btn-tactile-gold'
                        : 'btn-tactile-surface'
                    }`}
                  >
                    <QrCode className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span>
                      {tvDisplay.activeOverlay === 'qr' ? t.ux.hideQrOnTv : t.ux.showQrOnTv}
                    </span>
                  </button>

                  {context === 'tabletop' && activePack.modules.scoreSheet && (
                    <button
                      type="button"
                      data-tv-remote-scoreboard="true"
                      aria-pressed={tvDisplay.activeOverlay === 'scoreboard'}
                      onClick={() =>
                        applyTvPatch({
                          activeOverlay:
                            tvDisplay.activeOverlay === 'scoreboard' ? 'none' : 'scoreboard',
                        })
                      }
                      className={`btn-tactile inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                        tvDisplay.activeOverlay === 'scoreboard'
                          ? 'btn-tactile-gold'
                          : 'btn-tactile-surface'
                      }`}
                    >
                      <Trophy className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <span>
                        {tvDisplay.activeOverlay === 'scoreboard'
                          ? t.ux.hideScoreboardOnTv
                          : t.ux.showScoreboardOnTv}
                      </span>
                    </button>
                  )}
                </div>

                {/* 2. TV Display Toggles (Clean Mode, Sound, 4-Color, Orientation) */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    data-tv-remote-clean-mode="true"
                    aria-pressed={tvDisplay.cleanMode}
                    onClick={() => applyTvPatch({ cleanMode: !tvDisplay.cleanMode })}
                    className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                      tvDisplay.cleanMode ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                    }`}
                  >
                    {tvDisplay.cleanMode ? (
                      <EyeOff className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{t.ux.cleanTvMode}</span>
                  </button>

                  <button
                    type="button"
                    data-tv-remote-mute="true"
                    aria-pressed={!tvDisplay.muted}
                    onClick={() => applyTvPatch({ muted: !tvDisplay.muted })}
                    className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                      !tvDisplay.muted ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                    }`}
                  >
                    {!tvDisplay.muted ? (
                      <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {t.ux.tvSound} · {!tvDisplay.muted ? t.options.soundOn : t.options.soundOff}
                    </span>
                  </button>

                  {!isLudoMode && (
                    <button
                      type="button"
                      data-tv-remote-four-color="true"
                      aria-pressed={tvDisplay.fourColorSuits}
                      onClick={() => applyTvPatch({ fourColorSuits: !tvDisplay.fourColorSuits })}
                      className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                        tvDisplay.fourColorSuits ? 'btn-tactile-sky' : 'btn-tactile-surface'
                      }`}
                    >
                      <Palette className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t.assisted.fourColorSuits}</span>
                    </button>
                  )}

                  {!isLudoMode && context === 'tabletop' && (
                    <button
                      type="button"
                      data-tv-remote-rotate="true"
                      aria-pressed={tvDisplay.flatTableRotate}
                      onClick={() => applyTvPatch({ flatTableRotate: !tvDisplay.flatTableRotate })}
                      className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                        tvDisplay.flatTableRotate ? 'btn-tactile-emerald' : 'btn-tactile-surface'
                      }`}
                    >
                      <RotateCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        {tvDisplay.flatTableRotate
                          ? t.ux.tvCardRotationSeats
                          : t.ux.tvCardRotationUpright}
                      </span>
                    </button>
                  )}
                </div>

                {/* 3. TV Card/Board Zoom & Text Size */}
                <div className="space-y-2.5 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 text-sm font-bold text-[var(--zark-text)]">
                      {t.ux.tvZoom}
                    </span>
                    <div className="inline-flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        data-tv-remote-zoom-out="true"
                        disabled={tvDisplay.itemScale <= MIN_ITEM_SCALE}
                        onClick={() =>
                          applyTvPatch({
                            itemScale: clampRound(
                              tvDisplay.itemScale - ITEM_SCALE_STEP,
                              MIN_ITEM_SCALE,
                              MAX_ITEM_SCALE,
                            ),
                          })
                        }
                        aria-label={`${t.ux.tvZoom}: ${t.displayScale.smaller}`}
                        className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <span
                        data-tv-remote-item-scale="true"
                        className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-secondary)]"
                      >
                        {Math.round(tvDisplay.itemScale * 100)}%
                      </span>
                      <button
                        type="button"
                        data-tv-remote-zoom-in="true"
                        disabled={tvDisplay.itemScale >= MAX_ITEM_SCALE}
                        onClick={() =>
                          applyTvPatch({
                            itemScale: clampRound(
                              tvDisplay.itemScale + ITEM_SCALE_STEP,
                              MIN_ITEM_SCALE,
                              MAX_ITEM_SCALE,
                            ),
                          })
                        }
                        aria-label={`${t.ux.tvZoom}: ${t.displayScale.bigger}`}
                        className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                      >
                        <Plus className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 text-sm font-bold text-[var(--zark-text)]">
                      {t.ux.tvTextSize}
                    </span>
                    <div className="inline-flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={tvDisplay.textScale <= MIN_TEXT_SCALE}
                        onClick={() =>
                          applyTvPatch({
                            textScale: clampRound(
                              tvDisplay.textScale - TEXT_SCALE_STEP,
                              MIN_TEXT_SCALE,
                              MAX_TEXT_SCALE,
                            ),
                          })
                        }
                        aria-label={`${t.ux.tvTextSize}: ${t.displayScale.smaller}`}
                        className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                      >
                        <Minus className="h-5 w-5" aria-hidden="true" />
                      </button>
                      <span className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-accent)]">
                        {Math.round(tvDisplay.textScale * 100)}%
                      </span>
                      <button
                        type="button"
                        disabled={tvDisplay.textScale >= MAX_TEXT_SCALE}
                        onClick={() =>
                          applyTvPatch({
                            textScale: clampRound(
                              tvDisplay.textScale + TEXT_SCALE_STEP,
                              MIN_TEXT_SCALE,
                              MAX_TEXT_SCALE,
                            ),
                          })
                        }
                        aria-label={`${t.ux.tvTextSize}: ${t.displayScale.bigger}`}
                        className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
                      >
                        <Plus className="h-5 w-5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {[
                      { label: t.displayScale.presetDefault, text: 1, item: 1 },
                      { label: t.displayScale.presetLarge, text: 1.15, item: 1.3 },
                      { label: t.displayScale.presetTv, text: 1.3, item: 1.65 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          applyTvPatch({ textScale: preset.text, itemScale: preset.item })
                        }
                        className="btn-tactile btn-tactile-surface min-h-[48px] rounded-xl px-2 py-1.5 text-xs font-extrabold"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. TV Theme Picker */}
                <div>
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                    {t.ux.tvTheme}
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {ZARK_THEMES.map((themeId) => {
                      const active = tvDisplay.theme === themeId;
                      return (
                        <button
                          key={themeId}
                          type="button"
                          data-tv-remote-theme={themeId}
                          aria-pressed={active}
                          onClick={() => applyTvPatch({ theme: themeId })}
                          className={`btn-tactile inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 py-2 text-sm font-extrabold ${
                            active ? 'btn-tactile-gold' : 'btn-tactile-surface'
                          }`}
                        >
                          {renderThemeIcon(themeId)}
                          <span className="min-w-0 break-words">{t.themes[themeId]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 5. TV Language Picker */}
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[var(--zark-text-muted)]">
                    <Globe className="h-3.5 w-3.5 text-[var(--zark-accent)]" aria-hidden="true" />
                    <span>{t.ux.tvLanguage}</span>
                  </p>
                  <div className="grid grid-cols-4 gap-1.5">
                    {SUPPORTED_LOCALE_CODES.map((code: SupportedLocale) => {
                      const active = tvDisplay.locale === code;
                      return (
                        <button
                          key={code}
                          type="button"
                          data-tv-remote-locale={code}
                          aria-pressed={active}
                          onClick={() => applyTvPatch({ locale: code })}
                          className={`btn-tactile min-h-[48px] rounded-xl px-2 py-2 font-mono text-sm font-extrabold uppercase ${
                            active ? 'btn-tactile-gold' : 'btn-tactile-surface'
                          }`}
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <p className="text-xs font-medium text-[var(--zark-text-muted)]">
                  {t.ux.tvAudioAutoplayNote}
                </p>
              </>
            ) : (
              /* Connect a Standby TV via 4-Digit Code */
              <form
                data-connect-tv-form="true"
                onSubmit={(e) => void handleLinkTvSubmit(e)}
                className="space-y-3 rounded-2xl border-2 border-[var(--zark-secondary)]/70 bg-[var(--zark-secondary-soft)] p-4"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--zark-panel-solid)] text-[var(--zark-secondary)] shadow">
                    <Tv className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-bold text-[var(--zark-text)]">
                      {t.ux.connectTv}
                    </h3>
                    <p className="mt-0.5 text-sm font-medium text-[var(--zark-text-muted)]">
                      {t.ux.connectTvHint}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor={tvCodeInputId} className="sr-only">
                    {t.ux.tvCodePlaceholder}
                  </label>
                  <input
                    id={tvCodeInputId}
                    data-connect-tv-input="true"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    value={pairCodeInput}
                    onChange={(e) => {
                      setPairCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setLinkError(null);
                    }}
                    placeholder="1234"
                    className="min-h-[52px] min-w-[120px] flex-1 rounded-2xl border-2 border-[var(--zark-border-strong)] bg-[var(--zark-panel-solid)] px-4 py-2 text-center font-mono text-2xl font-black tracking-[0.28em] text-[var(--zark-text)] focus:border-[var(--zark-accent)]"
                  />
                  <button
                    type="submit"
                    data-connect-tv-submit="true"
                    disabled={pairCodeInput.replace(/\D/g, '').length < 4 || linkingTv}
                    className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[110px] items-center justify-center gap-2 rounded-2xl px-5 py-2 text-sm font-extrabold disabled:opacity-45"
                  >
                    {linkingTv ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Tv className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>{t.ux.linkTvAction}</span>
                  </button>
                </div>

                {linkError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-[var(--zark-danger)] bg-[var(--zark-danger-soft)] px-3 py-2 text-xs font-bold text-[var(--zark-text)]"
                  >
                    {linkError}
                  </p>
                )}
              </form>
            )}

            {/* Local Phone QR Invite Shortcut */}
            {onOpenPhoneQr && (
              <button
                type="button"
                onClick={() => {
                  play('tap');
                  onClose();
                  onOpenPhoneQr();
                }}
                className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
              >
                <QrCode className="h-4 w-4 shrink-0 text-[var(--zark-accent)]" aria-hidden="true" />
                <span>
                  {t.tabletop.showQr} ({room.code})
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
