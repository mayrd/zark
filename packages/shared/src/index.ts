/**
 * Shared protocol types, constants, and domain primitives between
 * @zark/server and @zark/web.
 */

export * from './room.js';
export * from './board.js';
export * from './gamePacks.js';
export * from './tabletop.js';
export * from './canasta.js';
export * from './yahtzee.js';
export * from './wordAgents.js';
export * from './tileRummy.js';
export * from './skyjo.js';
export * from './ticketToRide.js';

import type { SkyjoSlotPayload } from './skyjo.js';
import type {
  TtrAdjustScorePayload,
  TtrDiscardCardsPayload,
  TtrMarketSlotPayload,
  TtrScoreRoutePayload,
  TtrSetPlayerColorPayload,
  TtrUndoScorePayload,
} from './ticketToRide.js';

import type {
  DragLudoPawnPayload,
  MoveLudoPawnPayload,
  SetDiceCountPayload,
  ToggleDieLockPayload,
} from './board.js';
import type { CustomGamePackDef } from './gamePacks.js';
import type {
  ClaimSeatPayload,
  ClaimTvPayload,
  DeleteSavedGamePayload,
  LeaveSeatPayload,
  LoadSavedGamePayload,
  RecordHistoryPayload,
  RemovePlayerPayload,
  RoomActionResponse,
  RoomCreatePayload,
  RoomJoinPayload,
  RoomSessionResponse,
  RoomState,
  SaveGamePayload,
  SetPhasePayload,
  TvDisplayUpdatePayload,
  TvLinkedEvent,
  UpdateProfilePayload,
} from './room.js';
import type {
  AdjustScorePayload,
  AdvanceTurnPayload,
  AwardPotPayload,
  BetChipsPayload,
  CardDragEndPayload,
  CardDragMovePayload,
  CardDragStartPayload,
  CardLiveMovedEvent,
  ClaimTrickPayload,
  DealCardsPayload,
  FlipCardPayload,
  LaunchGamePayload,
  PullDiscardPilePayload,
  PullToHandPayload,
  ReorderHandPayload,
  ResetChipsPayload,
  SendToCommunityPayload,
  SetBidPayload,
  SetPlayerTeamPayload,
  SpawnDeckPayload,
  TabletopActionResponse,
  TabletopClientState,
  ThrowAimPreviewPayload,
  ThrowAimUpdatedEvent,
} from './tabletop.js';
import type {
  TileRummyAddToMeldPayload,
  TileRummyDiscardTilePayload,
  TileRummyMoveTilePayload,
  TileRummyPlayMeldPayload,
  TileRummyReturnTilePayload,
  TileRummySortRackPayload,
} from './tileRummy.js';
import type {
  WordAgentsGiveCluePayload,
  WordAgentsRevealCardPayload,
  WordAgentsSetRolePayload,
} from './wordAgents.js';
import type { ScoreYahtzeePayload } from './yahtzee.js';

export const ZARK_VERSION = '0.8.0';

export interface ServerPublicConfig {
  pinRequired: boolean;
  customPacks: CustomGamePackDef[];
}

/**
 * Modern Dark Studio neon seat accent palette.
 * Used on both the Community Table seat docks and Player Mobile views.
 */
export interface SeatAccent {
  id: string;
  label: string;
  hex: string;
  glow: string;
}

export const SEAT_ACCENTS: readonly SeatAccent[] = [
  { id: 'cyan', label: 'Cyan', hex: '#22d3ee', glow: 'rgba(34, 211, 238, 0.35)' },
  { id: 'violet', label: 'Violet', hex: '#a78bfa', glow: 'rgba(167, 139, 250, 0.35)' },
  { id: 'emerald', label: 'Emerald', hex: '#34d399', glow: 'rgba(52, 211, 153, 0.35)' },
  { id: 'amber', label: 'Amber', hex: '#fbbf24', glow: 'rgba(251, 191, 36, 0.35)' },
  { id: 'rose', label: 'Rose', hex: '#fb7185', glow: 'rgba(251, 113, 133, 0.35)' },
  { id: 'sky', label: 'Sky', hex: '#38bdf8', glow: 'rgba(56, 189, 248, 0.35)' },
  { id: 'lime', label: 'Lime', hex: '#a3e635', glow: 'rgba(163, 230, 53, 0.35)' },
  { id: 'fuchsia', label: 'Fuchsia', hex: '#e879f9', glow: 'rgba(232, 121, 249, 0.35)' },
] as const;

export function getSeatAccent(accentId: string): SeatAccent {
  return SEAT_ACCENTS.find((a) => a.id === accentId) ?? SEAT_ACCENTS[0]!;
}

export interface HealthResponse {
  status: 'ok';
  service: 'zark';
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  db: {
    status: 'connected';
    path: string;
    schemaVersion: number;
  };
  proxy: {
    trustProxy: boolean;
    publicUrl: string;
    detectedOrigin: string;
  };
  connectedClients: number;
  activeRooms: number;
}

export interface DiagnosticsPingPayload {
  clientTimestamp: number;
  seq: number;
  message?: string;
}

export interface DiagnosticsPongPayload {
  clientTimestamp: number;
  serverTimestamp: number;
  seq: number;
  message?: string;
  socketId: string;
  connectedClients: number;
}

export interface ServerToClientEvents {
  'diagnostics:pong': (payload: DiagnosticsPongPayload) => void;
  'diagnostics:clients': (count: number) => void;
  'room:state': (room: RoomState) => void;
  'room:closed': (payload: { code: string; reason: 'expired' | 'closed' }) => void;
  'room:removed': (payload: { code: string; reason: 'removed_by_table' }) => void;
  'tv:linked': (payload: TvLinkedEvent) => void;
  'tabletop:state': (state: TabletopClientState) => void;
  'tabletop:card_moved': (event: CardLiveMovedEvent) => void;
  'tabletop:aim_updated': (event: ThrowAimUpdatedEvent) => void;
}

export interface ClientToServerEvents {
  'diagnostics:ping': (
    payload: DiagnosticsPingPayload,
    ack?: (response: DiagnosticsPongPayload) => void,
  ) => void;
  'room:create': (
    payload: RoomCreatePayload,
    ack?: (response: RoomSessionResponse) => void,
  ) => void;
  'room:join': (
    payload: RoomJoinPayload,
    ack?: (response: RoomSessionResponse) => void,
  ) => void;
  'room:claim_seat': (
    payload: ClaimSeatPayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:leave_seat': (
    payload: LeaveSeatPayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:update_profile': (
    payload: UpdateProfilePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:remove_player': (
    payload: RemovePlayerPayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:set_phase': (
    payload: SetPhasePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:launch_game': (
    payload: LaunchGamePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:update_tv_display': (
    payload: TvDisplayUpdatePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'tv:claim': (
    payload: ClaimTvPayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:save_game': (
    payload: SaveGamePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:load_saved_game': (
    payload: LoadSavedGamePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:delete_saved_game': (
    payload: DeleteSavedGamePayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:record_history': (
    payload: RecordHistoryPayload,
    ack?: (response: RoomActionResponse) => void,
  ) => void;
  'room:leave': (ack?: (response: { ok: true }) => void) => void;
  'tabletop:spawn_deck': (
    payload: SpawnDeckPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:new_round': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:deal': (
    payload: DealCardsPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:shuffle': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:recall_all': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:drag_start': (
    payload: CardDragStartPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:drag_move': (payload: CardDragMovePayload) => void;
  'tabletop:drag_end': (
    payload: CardDragEndPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:flip_card': (
    payload: FlipCardPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:send_to_community': (
    payload: SendToCommunityPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:aim_preview': (payload: ThrowAimPreviewPayload) => void;
  'tabletop:pull_to_hand': (
    payload: PullToHandPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:pull_discard_pile': (
    payload: PullDiscardPilePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:reorder_hand': (
    payload: ReorderHandPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:sort_hand': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:advance_turn': (
    payload: AdvanceTurnPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:reverse_direction': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:bet_chips': (
    payload: BetChipsPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:award_pot': (
    payload: AwardPotPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:reset_chips': (
    payload: ResetChipsPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:deal_holdem_stage': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:claim_trick': (
    payload: ClaimTrickPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:set_bid': (
    payload: SetBidPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:adjust_score': (
    payload: AdjustScorePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:set_team': (
    payload: SetPlayerTeamPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:commit_wizard_round': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:roll_dice': (ack?: (response: TabletopActionResponse) => void) => void;
  'tabletop:toggle_die_lock': (
    payload: ToggleDieLockPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tabletop:set_dice_count': (
    payload: SetDiceCountPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'board:move_pawn': (
    payload: MoveLudoPawnPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'board:drag_pawn': (
    payload: DragLudoPawnPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'yahtzee:score_category': (
    payload: ScoreYahtzeePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'word_agents:set_role': (
    payload: WordAgentsSetRolePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'word_agents:give_clue': (
    payload: WordAgentsGiveCluePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'word_agents:reveal_card': (
    payload: WordAgentsRevealCardPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'word_agents:end_turn': (ack?: (response: TabletopActionResponse) => void) => void;
  'tile_rummy:draw_tile': (ack?: (response: TabletopActionResponse) => void) => void;
  'tile_rummy:discard_tile': (
    payload: TileRummyDiscardTilePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:draw_discard': (ack?: (response: TabletopActionResponse) => void) => void;
  'tile_rummy:play_meld': (
    payload: TileRummyPlayMeldPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:add_to_meld': (
    payload: TileRummyAddToMeldPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:move_tile': (
    payload: TileRummyMoveTilePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:return_tile': (
    payload: TileRummyReturnTilePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:sort_rack': (
    payload: TileRummySortRackPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'tile_rummy:undo_turn': (ack?: (response: TabletopActionResponse) => void) => void;
  'tile_rummy:end_turn': (ack?: (response: TabletopActionResponse) => void) => void;
  'skyjo:flip_card': (
    payload: SkyjoSlotPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'skyjo:draw_pile': (ack?: (response: TabletopActionResponse) => void) => void;
  'skyjo:take_discard': (ack?: (response: TabletopActionResponse) => void) => void;
  'skyjo:swap_slot': (
    payload: SkyjoSlotPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'skyjo:discard_held': (ack?: (response: TabletopActionResponse) => void) => void;
  'skyjo:cancel_held': (ack?: (response: TabletopActionResponse) => void) => void;
  'skyjo:next_round': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:draw_pile': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:take_market': (
    payload: TtrMarketSlotPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:discard_cards': (
    payload: TtrDiscardCardsPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:take_discard': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:shuffle_discard': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:refresh_market': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:sort_hand': (ack?: (response: TabletopActionResponse) => void) => void;
  'ttr:set_player_color': (
    payload: TtrSetPlayerColorPayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:score_route': (
    payload: TtrScoreRoutePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:adjust_score': (
    payload: TtrAdjustScorePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:undo_score': (
    payload: TtrUndoScorePayload,
    ack?: (response: TabletopActionResponse) => void,
  ) => void;
  'ttr:end_turn': (ack?: (response: TabletopActionResponse) => void) => void;
}
