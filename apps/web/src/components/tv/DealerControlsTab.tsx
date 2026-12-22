import type { ReactNode } from 'react';
import {
  ArrowRightLeft,
  ChevronRight,
  Coins,
  Dices,
  Hand,
  Layers,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  UserMinus,
  UserX,
  Users,
} from 'lucide-react';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  TABLE_EDGES,
  getSeatAccent,
  type DeckPreset,
  type GamePackDef,
  type RoomPlayer,
  type RoomState,
  type TableEdge,
  type TabletopClientState,
} from '@zark/shared';
import type { ToastTone } from '../../hooks/useAppActions';
import type { SoundEffectName } from '../../hooks/useSound';
import { useI18n } from '../../i18n';
import { DiceTrayWidget } from '../DiceTrayWidget';
import { PlayerAvatarIcon } from '../art/PlayerAvatarIcon';

type DestructiveActionId = 'new_round' | 'recall_all' | 'deck_52' | 'deck_32' | 'reset_chips';
type WinnerPickerKind = 'none' | 'award_pot' | 'claim_trick';

const EDGE_ARROWS: Readonly<Record<TableEdge, string>> = {
  north: '↑',
  south: '↓',
  east: '→',
  west: '←',
};

export interface DealerControlsTabProps {
  room: RoomState;
  tabletop: TabletopClientState | null;
  activePack: GamePackDef;
  isLudoMode: boolean;
  hasTv: boolean;
  hasSeatedPlayers: boolean;
  seatedPlayers: RoomPlayer[];
  currentPlayerId: string | null;
  communityCount: number;
  holdemStageLabel: string;
  pickerMode: WinnerPickerKind;
  setPickerMode: (next: WinnerPickerKind | ((prev: WinnerPickerKind) => WinnerPickerKind)) => void;
  diceExpanded: boolean;
  setDiceExpanded: (next: boolean | ((prev: boolean) => boolean)) => void;
  seatsExpanded: boolean;
  setSeatsExpanded: (next: boolean | ((prev: boolean) => boolean)) => void;
  assigningPlayerId: string | null;
  setAssigningPlayerId: (next: string | null | ((prev: string | null) => string | null)) => void;
  getEdgeOccupancy: (edge: TableEdge) => number;
  claimSeat: (edge: TableEdge, targetPlayerId?: string) => void;
  leaveSeat: (targetPlayerId?: string) => void;
  removePlayer: (playerId: string) => void;
  notify: (message: string, tone?: ToastTone) => void;
  onCloseSheet: () => void;
  onSwitchToTableView?: () => void;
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
  renderConfirmedBtn: (opts: {
    id: DestructiveActionId;
    label: string;
    icon: typeof RefreshCw;
    toneClass: string;
    onConfirm: () => void;
  }) => ReactNode;
  play: (effect: SoundEffectName) => void;
}

export function DealerControlsTab({
  room,
  tabletop,
  activePack,
  isLudoMode,
  hasTv,
  hasSeatedPlayers,
  seatedPlayers,
  currentPlayerId,
  communityCount,
  holdemStageLabel,
  pickerMode,
  setPickerMode,
  diceExpanded,
  setDiceExpanded,
  seatsExpanded,
  setSeatsExpanded,
  assigningPlayerId,
  setAssigningPlayerId,
  getEdgeOccupancy,
  claimSeat,
  leaveSeat,
  removePlayer,
  notify,
  onCloseSheet,
  onSwitchToTableView,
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
  renderConfirmedBtn,
  play,
}: DealerControlsTabProps) {
  const { t } = useI18n();
  const mode = activePack.modules.mode ?? 'cards';
  const isCardMode = !isLudoMode && mode === 'cards';
  const isYahtzeeMode = mode === 'yahtzee';
  const isWordAgentsMode = mode === 'word-agents';
  const isTileRummyMode = mode === 'tile-rummy';
  const isSkyjoMode = mode === 'skyjo';
  const isTicketToRideMode = mode === 'ticket-to-ride';

  return (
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

        {(isLudoMode || isYahtzeeMode) && onRollDice && (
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
            <span>{isYahtzeeMode ? t.yahtzee.rollDice : t.board.rollDie}</span>
          </button>
        )}

        {(isLudoMode || isYahtzeeMode || isSkyjoMode || isTicketToRideMode) && onAdvanceTurn && (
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

        {isTicketToRideMode && onTtrShuffleDiscard && (
          <button
            type="button"
            data-dealer-action="ttr_shuffle_discard"
            disabled={(tabletop?.ticketToRide?.discardCount ?? 0) === 0}
            onClick={() => {
              play('shuffle');
              onTtrShuffleDiscard();
              notify(t.ticketToRide.shuffleDiscard, 'info');
            }}
            className="btn-tactile btn-tactile-gold inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40"
          >
            <Shuffle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {t.ticketToRide.shuffleDiscard} ({tabletop?.ticketToRide?.discardCount ?? 0})
            </span>
          </button>
        )}

        {isTicketToRideMode && onTtrRefreshMarket && (
          <button
            type="button"
            data-dealer-action="ttr_refresh_market"
            onClick={() => {
              play('shuffle');
              onTtrRefreshMarket();
              notify(t.ticketToRide.refreshMarket, 'info');
            }}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
          >
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.ticketToRide.refreshMarket}</span>
          </button>
        )}

        {isWordAgentsMode && onEndWordAgentsTurn && (
          <button
            type="button"
            data-dealer-action="end_word_agents_turn"
            onClick={() => {
              play('turn');
              onEndWordAgentsTurn();
            }}
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
          >
            <span>{t.wordAgents.endTurn}</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        )}

        {isTileRummyMode && onEndTileRummyTurn && (
          <button
            type="button"
            data-dealer-action="end_tile_rummy_turn"
            onClick={() => {
              play('turn');
              onEndTileRummyTurn();
            }}
            className="btn-tactile btn-tactile-emerald inline-flex min-h-[52px] min-w-[48px] flex-1 items-center justify-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold"
          >
            <span>{t.tileRummy.endTurn}</span>
            <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </button>
        )}

        {isCardMode && activePack.modules.diceTray && onRollDice && (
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
      {isCardMode &&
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
      {isCardMode && (
        <div className="flex flex-wrap items-center gap-2">
          {onDealCards && !activePack.modules.disablePlayerDraw && (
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

        {isCardMode &&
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

        {isCardMode &&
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
        {isCardMode && hasTv && onSwitchToTableView && (
          <button
            type="button"
            data-dealer-action="switch_table_live"
            onClick={() => {
              play('tap');
              onCloseSheet();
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
  );
}
