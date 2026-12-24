import type {
  CardBackStyle,
  CardFace,
  DeckPreset,
  DeviceRole,
  DiceState,
  GamePackId,
  HoldemStage,
  LudoBoardState,
  PrivateHandCard,
  PublicCommunityCard,
  ScoreRoundEntry,
  SkyjoState,
  TableEdge,
  TabletopClientState,
  TeamId,
  TicketToRideState,
  TileRummyState,
  YahtzeeState,
} from '@zark/shared';
import type { PersistedSkyjoState } from './skyjoEngine.js';
import type { PersistedTicketToRideState } from './ticketToRideEngine.js';
import type { PersistedTileRummyState } from './tileRummyEngine.js';
import type { PersistedYahtzeeState } from './yahtzeeEngine.js';

export interface InternalCard {
  id: string;
  face: CardFace;
  backStyle: CardBackStyle;
  zone: 'community' | 'hand' | 'won_trick';
  ownerPlayerId: string | null;
  faceUp: boolean;
  x: number;
  y: number;
  rotation: number;
  zIndex: number;
  handOrder: number;
  lastOriginEdge?: TableEdge;
  playedByPlayerId?: string;
  lockedBySocketId?: string;
  lockedByPlayerId?: string | null;
  lockedByAccentId?: string;
}

export interface PersistedTabletopState {
  activeGameId?: GamePackId;
  deckPreset: DeckPreset;
  backStyle: CardBackStyle;
  roundNumber?: number;
  turnPlayerId?: string | null;
  turnDirection?: 1 | -1;
  chips?: Record<string, number>;
  pot?: number;
  playerBets?: Record<string, number>;
  holdemStage?: HoldemStage;
  foldedPlayerIds?: string[];
  checkedPlayerIds?: string[];
  potAwardedWinnerId?: string | null;
  tricks?: Record<string, number>;
  bids?: Record<string, number | null>;
  scores?: Record<string, number>;
  scoreHistory?: ScoreRoundEntry[];
  teams?: Record<string, TeamId | null>;
  dice?: DiceState;
  ludo?: LudoBoardState | null;
  yahtzee?: PersistedYahtzeeState | null;
  tileRummy?: PersistedTileRummyState | null;
  skyjo?: PersistedSkyjoState | null;
  ticketToRide?: PersistedTicketToRideState | null;
  nextZIndex: number;
  updatedAt: number;
  cards: Array<Omit<InternalCard, 'lockedBySocketId' | 'lockedByPlayerId' | 'lockedByAccentId'>>;
}

export interface TabletopProjectionInput {
  activeGameId: GamePackId;
  deckPreset: DeckPreset;
  backStyle: CardBackStyle;
  roundNumber: number;
  turnPlayerId: string | null;
  turnDirection: 1 | -1;
  chips: Record<string, number>;
  pot: number;
  playerBets: Record<string, number>;
  holdemStage: HoldemStage;
  foldedPlayerIds: string[];
  checkedPlayerIds: string[];
  potAwardedWinnerId: string | null;
  tricks: Record<string, number>;
  bids: Record<string, number | null>;
  scores: Record<string, number>;
  scoreHistory: ScoreRoundEntry[];
  teams: Record<string, TeamId | null>;
  dice: DiceState;
  ludo: LudoBoardState | null;
  yahtzee: YahtzeeState | null;
  tileRummy: TileRummyState | null;
  skyjo: SkyjoState | null;
  ticketToRide: TicketToRideState | null;
  nextZIndex: number;
  updatedAt: number;
  cards: Iterable<InternalCard>;
}

export function projectTabletopForClient(
  state: TabletopProjectionInput,
  isNearDrawPile: (card: InternalCard) => boolean,
  role: DeviceRole,
  viewerPlayerId?: string,
): TabletopClientState {
  const communityCards: PublicCommunityCard[] = [];
  const myHand: PrivateHandCard[] = [];
  const handCounts: Record<string, number> = {};
  let drawPileCount = 0;

  for (const card of state.cards) {
    if (card.zone === 'community') {
      if (!card.faceUp && !card.playedByPlayerId && isNearDrawPile(card)) {
        drawPileCount++;
      }
      const projected: PublicCommunityCard = {
        id: card.id,
        faceUp: card.faceUp,
        backStyle: card.backStyle,
        x: card.x,
        y: card.y,
        rotation: card.rotation,
        zIndex: card.zIndex,
        lastOriginEdge: card.lastOriginEdge,
      };
      if (card.playedByPlayerId) {
        projected.playedByPlayerId = card.playedByPlayerId;
      }
      if (card.faceUp) {
        projected.face = { ...card.face };
      }
      if (card.lockedByAccentId) {
        projected.lockedBy = {
          playerId: card.lockedByPlayerId ?? null,
          accentId: card.lockedByAccentId,
        };
      }
      communityCards.push(projected);
    } else if (card.zone === 'hand' && card.ownerPlayerId) {
      handCounts[card.ownerPlayerId] = (handCounts[card.ownerPlayerId] ?? 0) + 1;
      if (role === 'player' && viewerPlayerId && card.ownerPlayerId === viewerPlayerId) {
        myHand.push({
          id: card.id,
          face: { ...card.face },
          backStyle: card.backStyle,
          faceUp: card.faceUp,
          handOrder: card.handOrder,
        });
      }
    }
  }

  communityCards.sort((a, b) => a.zIndex - b.zIndex);
  myHand.sort((a, b) => a.handOrder - b.handOrder);

  return {
    activeGameId: state.activeGameId,
    deckPreset: state.deckPreset,
    roundNumber: state.roundNumber,
    turnPlayerId: state.turnPlayerId,
    turnDirection: state.turnDirection,
    communityCards,
    myHand,
    handCounts,
    drawPileCount,
    chips: { ...state.chips },
    pot: state.pot,
    playerBets: { ...state.playerBets },
    holdemStage: state.holdemStage,
    foldedPlayerIds: [...state.foldedPlayerIds],
    checkedPlayerIds: [...state.checkedPlayerIds],
    potAwardedWinnerId: state.potAwardedWinnerId,
    tricks: { ...state.tricks },
    bids: { ...state.bids },
    scores: { ...state.scores },
    scoreHistory: state.scoreHistory.map((entry) => ({
      round: entry.round,
      deltas: { ...entry.deltas },
      bids: entry.bids ? { ...entry.bids } : undefined,
      tricks: entry.tricks ? { ...entry.tricks } : undefined,
    })),
    teams: { ...state.teams },
    dice: state.dice,
    ludo: state.ludo,
    yahtzee: state.yahtzee,
    tileRummy: state.tileRummy,
    skyjo: state.skyjo,
    ticketToRide: state.ticketToRide,
    updatedAt: state.updatedAt,
  };
}

export interface TabletopSerializeInput {
  activeGameId: GamePackId;
  deckPreset: DeckPreset;
  backStyle: CardBackStyle;
  roundNumber: number;
  turnPlayerId: string | null;
  turnDirection: 1 | -1;
  chips: Record<string, number>;
  pot: number;
  playerBets: Record<string, number>;
  holdemStage: HoldemStage;
  foldedPlayerIds: string[];
  checkedPlayerIds: string[];
  potAwardedWinnerId: string | null;
  tricks: Record<string, number>;
  bids: Record<string, number | null>;
  scores: Record<string, number>;
  scoreHistory: ScoreRoundEntry[];
  teams: Record<string, TeamId | null>;
  dice: DiceState;
  ludo: LudoBoardState | null;
  yahtzee: PersistedYahtzeeState | null;
  tileRummy: PersistedTileRummyState | null;
  skyjo: PersistedSkyjoState | null;
  ticketToRide: PersistedTicketToRideState | null;
  nextZIndex: number;
  updatedAt: number;
  cards: Iterable<InternalCard>;
}

export function serializeTabletopState(state: TabletopSerializeInput): PersistedTabletopState {
  return {
    activeGameId: state.activeGameId,
    deckPreset: state.deckPreset,
    backStyle: state.backStyle,
    roundNumber: state.roundNumber,
    turnPlayerId: state.turnPlayerId,
    turnDirection: state.turnDirection,
    chips: { ...state.chips },
    pot: state.pot,
    playerBets: { ...state.playerBets },
    holdemStage: state.holdemStage,
    foldedPlayerIds: [...state.foldedPlayerIds],
    checkedPlayerIds: [...state.checkedPlayerIds],
    potAwardedWinnerId: state.potAwardedWinnerId,
    tricks: { ...state.tricks },
    bids: { ...state.bids },
    scores: { ...state.scores },
    scoreHistory: state.scoreHistory,
    teams: { ...state.teams },
    dice: state.dice,
    ludo: state.ludo,
    yahtzee: state.yahtzee,
    tileRummy: state.tileRummy,
    skyjo: state.skyjo,
    ticketToRide: state.ticketToRide,
    nextZIndex: state.nextZIndex,
    updatedAt: state.updatedAt,
    cards: Array.from(state.cards).map((c) => ({
      id: c.id,
      face: { ...c.face },
      backStyle: c.backStyle,
      zone: c.zone,
      ownerPlayerId: c.ownerPlayerId,
      faceUp: c.faceUp,
      x: c.x,
      y: c.y,
      rotation: c.rotation,
      zIndex: c.zIndex,
      handOrder: c.handOrder,
      lastOriginEdge: c.lastOriginEdge,
      playedByPlayerId: c.playedByPlayerId,
    })),
  };
}
