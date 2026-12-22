import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  HelpCircle,
  History,
  RefreshCw,
  Sparkles,
  Tv,
  X,
} from 'lucide-react';
import {
  getGamePack,
  type DeckPreset,
  type RoomState,
  type TableEdge,
  type TabletopClientState,
  type TvDisplayUpdatePayload,
} from '@zark/shared';
import { useAppActions } from '../hooks/useAppActions';
import { useModalFocusAndEscape } from '../hooks/useModalFocusAndEscape';
import { useSound } from '../hooks/useSound';
import { getLocalizedError, useI18n } from '../i18n';
import { DealerControlsTab } from './tv/DealerControlsTab';
import { TvRemoteControlsTab } from './tv/TvRemoteControlsTab';

type SheetTab = 'dealer' | 'tv';
type DestructiveActionId = 'new_round' | 'recall_all' | 'deck_52' | 'deck_32' | 'reset_chips';
type WinnerPickerKind = 'none' | 'award_pot' | 'claim_trick';

const CONFIRM_TIMEOUT_MS = 4000;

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
  onEndWordAgentsTurn?: () => void;
  onEndTileRummyTurn?: () => void;
  onTtrShuffleDiscard?: () => void;
  onTtrRefreshMarket?: () => void;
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
  onEndWordAgentsTurn,
  onEndTileRummyTurn,
  onTtrShuffleDiscard,
  onTtrRefreshMarket,
}: PhoneTvDealerSheetProps) {
  const { t } = useI18n();
  const { play } = useSound();
  const {
    notify,
    updateTvDisplay,
    claimTv,
    claimSeat,
    leaveSeat,
    removePlayer,
    customPacks,
    openHistory,
    openRules,
  } = useAppActions();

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
  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox', customPacks);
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

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-open-rules-btn="sheet"
              onClick={() => {
                play('tap');
                onClose();
                openRules(activePack.id);
              }}
              aria-label={t.rulesUi.howToPlay}
              title={t.rulesUi.howToPlay}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
            >
              <HelpCircle className="h-5 w-5 text-[var(--zark-accent)]" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-open-history-btn="sheet"
              onClick={() => {
                play('tap');
                onClose();
                openHistory();
              }}
              aria-label={t.ux.historyButton}
              title={t.ux.historyButton}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl"
            >
              <History className="h-5 w-5 text-[var(--zark-accent)]" aria-hidden="true" />
            </button>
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
          <DealerControlsTab
            room={room}
            tabletop={tabletop}
            activePack={activePack}
            isLudoMode={isLudoMode}
            hasTv={hasTv}
            hasSeatedPlayers={hasSeatedPlayers}
            seatedPlayers={seatedPlayers}
            currentPlayerId={currentPlayerId}
            communityCount={communityCount}
            holdemStageLabel={holdemStageLabel}
            pickerMode={pickerMode}
            setPickerMode={setPickerMode}
            diceExpanded={diceExpanded}
            setDiceExpanded={setDiceExpanded}
            seatsExpanded={seatsExpanded}
            setSeatsExpanded={setSeatsExpanded}
            assigningPlayerId={assigningPlayerId}
            setAssigningPlayerId={setAssigningPlayerId}
            getEdgeOccupancy={getEdgeOccupancy}
            claimSeat={claimSeat}
            leaveSeat={leaveSeat}
            removePlayer={removePlayer}
            notify={notify}
            onCloseSheet={onClose}
            onSwitchToTableView={onSwitchToTableView}
            onDealCards={onDealCards}
            onShuffleDeck={onShuffleDeck}
            onNewRound={onNewRound}
            onRecallAll={onRecallAll}
            onSpawnDeck={onSpawnDeck}
            onDealHoldemStage={onDealHoldemStage}
            onAwardPot={onAwardPot}
            onResetChips={onResetChips}
            onClaimTrick={onClaimTrick}
            onAdvanceTurn={onAdvanceTurn}
            onRollDice={onRollDice}
            onToggleDieLock={onToggleDieLock}
            onSetDiceCount={onSetDiceCount}
            onEndWordAgentsTurn={onEndWordAgentsTurn}
            onEndTileRummyTurn={onEndTileRummyTurn}
            onTtrShuffleDiscard={onTtrShuffleDiscard}
            onTtrRefreshMarket={onTtrRefreshMarket}
            renderConfirmedBtn={renderConfirmedBtn}
            play={play}
          />
        )}

        {/* TAB 2: TV REMOTE (when TV connected) OR CONNECT TV (when Phones-Only) */}
        {(context === 'lobby' || tab === 'tv') && (
          <TvRemoteControlsTab
            context={context}
            hasTv={hasTv}
            room={room}
            activePack={activePack}
            isLudoMode={isLudoMode}
            tvDisplay={tvDisplay}
            tvCodeInputId={tvCodeInputId}
            pairCodeInput={pairCodeInput}
            linkingTv={linkingTv}
            linkError={linkError}
            onPairCodeChange={(val) => {
              setPairCodeInput(val.replace(/\D/g, '').slice(0, 4));
              setLinkError(null);
            }}
            onLinkTvSubmit={handleLinkTvSubmit}
            onApplyTvPatch={applyTvPatch}
            onOpenPhoneQr={onOpenPhoneQr}
            onCloseSheet={onClose}
            play={play}
          />
        )}
      </div>
    </div>,
    document.body,
  );
}
