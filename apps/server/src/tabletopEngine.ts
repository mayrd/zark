import {
  buildPlayerMeldZones,
  compareCardFaces,
  getGamePack,
  getPlayerMeldZoneId,
  type CardBackStyle,
  type CardLiveMovedEvent,
  type DeckPreset,
  type DeviceRole,
  type GamePackDef,
  type GamePackId,
  type HoldemStage,
  type LudoPosition,
  type ScoreRoundEntry,
  type SeatedMeldPlayer,
  type SupportedLocale,
  type TableEdge,
  type TabletopActionResponse,
  type TabletopClientState,
  type TableZoneDef,
  type TeamId,
  type TrainPlayerColor,
  type TrainRouteLength,
  type YahtzeeCategory,
} from '@zark/shared';
import { DiceEngine, LudoEngine } from './boardEngine.js';
import {
  buildFacesForPreset,
  clamp,
  edgeBaseRotation,
  organicJitter,
  shuffleInPlace,
} from './engines/deckBuilder.js';
import {
  projectTabletopForClient,
  serializeTabletopState,
  type InternalCard,
  type PersistedTabletopState,
} from './engines/tabletopProjection.js';
import { SkyjoEngine } from './engines/skyjoEngine.js';
import { TicketToRideEngine } from './engines/ticketToRideEngine.js';
import { TileRummyEngine } from './engines/tileRummyEngine.js';
import { YahtzeeEngine } from './engines/yahtzeeEngine.js';

export type { InternalCard, PersistedTabletopState };

const DEFAULT_DRAW_X = 0.24;
const DEFAULT_DRAW_Y = 0.5;
const DRAW_PILE_RADIUS = 0.14;

export class TabletopEngine {
  private activeGameId: GamePackId = 'sandbox';
  private deckPreset: DeckPreset = 'standard-52';
  private backStyle: CardBackStyle = 'obsidian';
  private roundNumber = 1;
  private turnPlayerId: string | null = null;
  private turnDirection: 1 | -1 = 1;
  private chips: Record<string, number> = {};
  private pot = 0;
  private playerBets: Record<string, number> = {};
  private holdemStage: HoldemStage = 'preflop';
  private foldedPlayerIds: string[] = [];
  private checkedPlayerIds: string[] = [];
  private potAwardedWinnerId: string | null = null;
  private tricks: Record<string, number> = {};
  private bids: Record<string, number | null> = {};
  private scores: Record<string, number> = {};
  private scoreHistory: ScoreRoundEntry[] = [];
  private teams: Record<string, TeamId | null> = {};
  private diceEngine = new DiceEngine();
  private ludoEngine: LudoEngine | null = null;
  private yahtzeeEngine: YahtzeeEngine | null = null;
  private tileRummyEngine: TileRummyEngine | null = null;
  private skyjoEngine: SkyjoEngine | null = null;
  private ticketToRideEngine: TicketToRideEngine | null = null;
  private nextZIndex = 1;
  private updatedAt = Date.now();
  private cards = new Map<string, InternalCard>();

  constructor(
    persisted?: PersistedTabletopState,
    private readonly extraPacks: readonly GamePackDef[] = [],
  ) {
    if (persisted) {
      this.activeGameId = persisted.activeGameId ?? 'sandbox';
      this.deckPreset = persisted.deckPreset;
      this.backStyle = persisted.backStyle;
      this.roundNumber = persisted.roundNumber ?? 1;
      this.turnPlayerId = persisted.turnPlayerId ?? null;
      this.turnDirection = persisted.turnDirection ?? 1;
      this.chips = { ...(persisted.chips ?? {}) };
      this.pot = persisted.pot ?? 0;
      this.playerBets = { ...(persisted.playerBets ?? {}) };
      this.holdemStage = persisted.holdemStage ?? 'preflop';
      this.foldedPlayerIds = [...(persisted.foldedPlayerIds ?? [])];
      this.checkedPlayerIds = [...(persisted.checkedPlayerIds ?? [])];
      this.potAwardedWinnerId = persisted.potAwardedWinnerId ?? null;
      this.tricks = { ...(persisted.tricks ?? {}) };
      this.bids = { ...(persisted.bids ?? {}) };
      this.scores = { ...(persisted.scores ?? {}) };
      this.scoreHistory = (persisted.scoreHistory ?? []).map((entry) => ({
        round: entry.round,
        deltas: { ...entry.deltas },
        bids: entry.bids ? { ...entry.bids } : undefined,
        tricks: entry.tricks ? { ...entry.tricks } : undefined,
      }));
      this.teams = { ...(persisted.teams ?? {}) };
      this.diceEngine = new DiceEngine(persisted.dice);
      this.ludoEngine = persisted.ludo ? new LudoEngine(persisted.ludo) : null;
      this.yahtzeeEngine = persisted.yahtzee ? new YahtzeeEngine(persisted.yahtzee) : null;
      this.tileRummyEngine = persisted.tileRummy ? new TileRummyEngine(persisted.tileRummy) : null;
      this.skyjoEngine = persisted.skyjo ? new SkyjoEngine(persisted.skyjo) : null;
      this.ticketToRideEngine = persisted.ticketToRide
        ? new TicketToRideEngine(persisted.ticketToRide)
        : null;
      this.nextZIndex = persisted.nextZIndex;
      this.updatedAt = persisted.updatedAt;
      for (const card of persisted.cards) {
        this.cards.set(card.id, { ...card, face: { ...card.face } });
      }
    }
  }

  hasCards(): boolean {
    return this.cards.size > 0;
  }

  hasActiveGameContent(): boolean {
    return Boolean(
      this.cards.size > 0 ||
        this.ludoEngine ||
        this.yahtzeeEngine ||
        this.tileRummyEngine ||
        this.skyjoEngine ||
        this.ticketToRideEngine,
    );
  }

  getActiveGameId(): GamePackId {
    return this.activeGameId;
  }

  getRoundNumber(): number {
    return this.roundNumber;
  }

  getScores(): Record<string, number> {
    return { ...this.scores };
  }

  getChips(): Record<string, number> {
    return { ...this.chips };
  }

  getLudoWinnerInfo(): { winnerPlayerId: string | null; winnerCorner: number | null } | null {
    if (!this.ludoEngine) return null;
    const proj = this.ludoEngine.project(this.turnPlayerId, null);
    if (!proj.winnerPlayerId && proj.winnerCorner === null) return null;
    return { winnerPlayerId: proj.winnerPlayerId, winnerCorner: proj.winnerCorner };
  }

  getYahtzeeWinnerInfo() {
    return this.yahtzeeEngine?.getWinnerInfo() ?? null;
  }

  getTileRummyWinnerInfo() {
    return this.tileRummyEngine?.getWinnerInfo() ?? null;
  }

  getSkyjoWinnerInfo() {
    return this.skyjoEngine?.getWinnerInfo() ?? null;
  }

  private getDrawAnchor(): { x: number; y: number } {
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const drawZone = pack.zones.find((z) => z.kind === 'draw');
    if (drawZone) {
      return { x: drawZone.x, y: drawZone.y };
    }
    return { x: DEFAULT_DRAW_X, y: DEFAULT_DRAW_Y };
  }

  setupGame(
    gameId: GamePackId,
    seatedPlayerIds: string[],
    options: { resetMatchState?: boolean; locale?: SupportedLocale } = {},
  ): void {
    const pack = getGamePack(gameId, this.extraPacks);
    const resetMatch = options.resetMatchState ?? true;

    this.activeGameId = pack.id;
    this.holdemStage = 'preflop';
    this.foldedPlayerIds = [];
    this.checkedPlayerIds = [];
    this.potAwardedWinnerId = null;
    this.pot = 0;
    this.playerBets = {};
    this.tricks = {};
    this.bids = {};

    if (resetMatch) {
      this.roundNumber = 1;
      this.turnDirection = 1;
      this.turnPlayerId = seatedPlayerIds[0] ?? null;
      this.scores = {};
      this.scoreHistory = [];
      this.teams = {};
      this.chips = {};

      for (const pid of seatedPlayerIds) {
        this.scores[pid] = 0;
        if (pack.startingChips) {
          this.chips[pid] = pack.startingChips;
        }
      }
    } else {
      for (const pid of seatedPlayerIds) {
        if (this.scores[pid] === undefined) this.scores[pid] = 0;
        if (pack.startingChips && this.chips[pid] === undefined) {
          this.chips[pid] = pack.startingChips;
        }
      }
      if (!this.turnPlayerId || !seatedPlayerIds.includes(this.turnPlayerId)) {
        this.turnPlayerId = seatedPlayerIds[0] ?? null;
      }
    }

    for (const pid of seatedPlayerIds) {
      this.tricks[pid] = 0;
      this.bids[pid] = null;
      this.playerBets[pid] = 0;
    }

    // Clear alternate mode engines before setting up the chosen pack
    this.ludoEngine = null;
    this.yahtzeeEngine = null;
    this.tileRummyEngine = null;
    this.skyjoEngine = null;
    this.ticketToRideEngine = null;

    // Ludo / Mensch ärgere dich nicht board setup
    if (pack.modules.mode === 'ludo') {
      this.cards.clear();
      this.ludoEngine = new LudoEngine();
      this.ludoEngine.setup(seatedPlayerIds);
      this.diceEngine.resetSingleDie();
      const ludoPlayers = this.ludoEngine.getActivePlayerIds();
      if (resetMatch || !this.turnPlayerId || !ludoPlayers.includes(this.turnPlayerId)) {
        this.turnPlayerId = ludoPlayers[0] ?? null;
      }
      this.updatedAt = Date.now();
      return;
    }

    // Yahtzee / Kniffel setup (5 DiceEngine dice)
    if (pack.modules.mode === 'yahtzee') {
      this.cards.clear();
      this.yahtzeeEngine = new YahtzeeEngine();
      this.yahtzeeEngine.setup(seatedPlayerIds);
      this.diceEngine.setCount(5);
      this.diceEngine.clearActiveRoll();
      this.turnPlayerId = this.yahtzeeEngine.getCurrentPlayerId();
      this.updatedAt = Date.now();
      return;
    }

    // Tile Rummy / Rummikub-style setup
    if (pack.modules.mode === 'tile-rummy') {
      this.cards.clear();
      this.tileRummyEngine = new TileRummyEngine();
      this.tileRummyEngine.setup(seatedPlayerIds);
      this.diceEngine.clearActiveRoll();
      const proj = this.tileRummyEngine.projectForClient('table');
      this.turnPlayerId = proj.turnPlayerId;
      this.updatedAt = Date.now();
      return;
    }

    // Skyjo 4×3 card grid game setup
    if (pack.modules.mode === 'skyjo') {
      this.cards.clear();
      this.skyjoEngine = new SkyjoEngine();
      this.skyjoEngine.setup(seatedPlayerIds);
      this.diceEngine.clearActiveRoll();
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
      return;
    }

    // Zug um Zug / Ticket to Ride card & score-track setup
    if (pack.modules.mode === 'ticket-to-ride') {
      this.cards.clear();
      this.ticketToRideEngine = new TicketToRideEngine();
      this.ticketToRideEngine.setup(seatedPlayerIds);
      this.diceEngine.clearActiveRoll();
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
      return;
    }

    this.diceEngine.clearActiveRoll();

    const backStyle: CardBackStyle =
      pack.id === 'color-match'
        ? 'crimson'
        : pack.deckPreset === 'wizard-60' || pack.id === 'canasta'
          ? 'cobalt'
          : 'obsidian';

    this.spawnDeck(pack.deckPreset, backStyle);

    // Pack-specific initial deal
    if (seatedPlayerIds.length > 0) {
      let dealCount = pack.initialDealCount;
      const reserve = pack.flipStarterToDiscard ? 1 : pack.dealSkatBlind ? 2 : 0;
      if (dealCount === -1) {
        // Wizard round-based deal (1 card in round 1, 2 in round 2, capped by deck size)
        const maxPossible = Math.max(1, Math.floor(this.cards.size / seatedPlayerIds.length));
        dealCount = clamp(this.roundNumber, 1, maxPossible);
      } else if (dealCount === -2) {
        // Canasta variable deal: 1–2 players -> 15, 3 players -> 13, 4+ players -> 11
        const canastaTarget =
          seatedPlayerIds.length <= 2 ? 15 : seatedPlayerIds.length === 3 ? 13 : 11;
        const maxSafe = Math.max(
          1,
          Math.floor((this.cards.size - reserve) / seatedPlayerIds.length),
        );
        dealCount = Math.min(canastaTarget, maxSafe);
      } else if (dealCount > 0) {
        const maxSafe = Math.max(
          1,
          Math.floor((this.cards.size - reserve) / seatedPlayerIds.length),
        );
        dealCount = Math.min(dealCount, maxSafe);
      }

      if (dealCount > 0) {
        this.dealCards(seatedPlayerIds, dealCount);
      }
    }

    // Flip 1 starter card into Discard zone (Color Match / Mau-Mau / Rummy)
    if (pack.flipStarterToDiscard) {
      const discardZone = pack.zones.find((z) => z.kind === 'discard');
      const top = this.getDrawCandidates()[0];
      if (top) {
        top.faceUp = true;
        top.x = discardZone?.x ?? 0.66;
        top.y = discardZone?.y ?? 0.5;
        top.rotation = organicJitter(5);
        top.zIndex = this.nextZIndex++;
      }
    }

    // Place 2 face-down cards into Skat Blind zone
    if (pack.dealSkatBlind) {
      const blindZone = pack.zones.find((z) => z.kind === 'blind');
      const bx = blindZone?.x ?? 0.82;
      const by = blindZone?.y ?? 0.34;
      const candidates = this.getDrawCandidates().slice(0, 2);
      candidates.forEach((card, idx) => {
        card.faceUp = false;
        card.x = clamp(bx + (idx === 0 ? -0.035 : 0.035), 0.08, 0.92);
        card.y = by;
        card.rotation = idx === 0 ? -4 : 4;
        card.zIndex = this.nextZIndex++;
      });
    }

    // Flip 1 Trump card into Trump zone (Wizard)
    if (pack.flipTrumpCard) {
      const trumpZone = pack.zones.find((z) => z.kind === 'trump');
      const top = this.getDrawCandidates()[0];
      if (top) {
        top.faceUp = true;
        top.x = trumpZone?.x ?? 0.83;
        top.y = trumpZone?.y ?? 0.36;
        top.rotation = organicJitter(3);
        top.zIndex = this.nextZIndex++;
      }
    }

    this.updatedAt = Date.now();
  }

  newRound(seatedPlayerIds: string[], locale?: SupportedLocale): void {
    if (this.skyjoEngine) {
      this.skyjoEngine.startNextRound();
      this.roundNumber = this.skyjoEngine.getRoundNumber();
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
      return;
    }
    if (this.ticketToRideEngine) {
      this.ticketToRideEngine.startNewGame();
      this.roundNumber = this.ticketToRideEngine.getRoundNumber();
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
      return;
    }
    this.roundNumber += 1;
    // Rotate starting turn to the next seated player for the new round
    if (seatedPlayerIds.length > 0 && this.turnPlayerId) {
      const idx = seatedPlayerIds.indexOf(this.turnPlayerId);
      if (idx !== -1) {
        this.turnPlayerId = seatedPlayerIds[(idx + 1) % seatedPlayerIds.length]!;
      }
    }
    this.setupGame(this.activeGameId, seatedPlayerIds, {
      resetMatchState: false,
      locale: locale ?? 'en',
    });
  }

  ensurePlayerTracked(playerId: string): void {
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    if (this.scores[playerId] === undefined) {
      this.scores[playerId] = 0;
    }
    if (pack.startingChips && this.chips[playerId] === undefined) {
      this.chips[playerId] = pack.startingChips;
    }
    if (this.tricks[playerId] === undefined) {
      this.tricks[playerId] = 0;
    }
    if (this.bids[playerId] === undefined) {
      this.bids[playerId] = null;
    }
    if (this.playerBets[playerId] === undefined) {
      this.playerBets[playerId] = 0;
    }
    if (this.yahtzeeEngine) {
      this.yahtzeeEngine.ensurePlayer(playerId);
      this.turnPlayerId = this.yahtzeeEngine.getCurrentPlayerId();
    }
    if (this.tileRummyEngine) {
      this.tileRummyEngine.ensurePlayer(playerId);
      this.turnPlayerId = this.tileRummyEngine.projectForClient('table').turnPlayerId;
    }
    if (this.skyjoEngine) {
      this.skyjoEngine.ensurePlayer(playerId);
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
    }
    if (this.ticketToRideEngine) {
      this.ticketToRideEngine.ensurePlayer(playerId);
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.scores = this.ticketToRideEngine.getScores();
    }
  }

  spawnDeck(preset: DeckPreset = 'standard-52', backStyle: CardBackStyle = 'obsidian'): void {
    this.deckPreset = preset;
    this.backStyle = backStyle;
    this.cards.clear();
    this.nextZIndex = 1;
    this.holdemStage = 'preflop';
    this.foldedPlayerIds = [];
    this.checkedPlayerIds = [];
    this.potAwardedWinnerId = null;

    const anchor = this.getDrawAnchor();
    const rawFaces = buildFacesForPreset(preset);
    shuffleInPlace(rawFaces);

    rawFaces.forEach((face, idx) => {
      const id = `c_${idx + 1}_${preset}`;
      const stackOffset = Math.min(idx, 12) * 0.0008;
      this.cards.set(id, {
        id,
        face,
        backStyle,
        zone: 'community',
        ownerPlayerId: null,
        faceUp: false,
        x: clamp(anchor.x - stackOffset, 0.06, 0.94),
        y: clamp(anchor.y - stackOffset, 0.08, 0.92),
        rotation: 0,
        zIndex: this.nextZIndex++,
        handOrder: 0,
      });
    });

    this.updatedAt = Date.now();
  }

  dealCards(seatedPlayerIds: string[], countPerPlayer: number): TabletopActionResponse {
    if (seatedPlayerIds.length === 0) {
      return { ok: false, error: 'NO_SEATED_PLAYERS' };
    }

    const safeCount = clamp(Math.floor(countPerPlayer), 1, 20);
    const drawCandidates = this.getDrawCandidates();
    if (drawCandidates.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    let dealtAny = false;
    for (let round = 0; round < safeCount; round++) {
      for (const playerId of seatedPlayerIds) {
        const card = drawCandidates.shift();
        if (!card) break;

        card.zone = 'hand';
        card.ownerPlayerId = playerId;
        card.faceUp = true;
        card.lastOriginEdge = undefined;
        card.playedByPlayerId = undefined;
        this.clearLock(card);
        card.handOrder = this.getNextHandOrder(playerId);
        dealtAny = true;
      }
    }

    if (!dealtAny) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  /**
   * 1-tap Texas Hold'em community board dealer:
   * preflop -> deals 3 face-up cards into Flop
   * flop    -> deals 1 face-up card into Turn
   * turn    -> deals 1 face-up card into River
   */
  dealHoldemStage(seatedPlayerIds?: string[]): TabletopActionResponse {
    const candidates = this.getDrawCandidates();
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const flopZone = pack.zones.find((z) => z.kind === 'flop');
    const turnZone = pack.zones.find((z) => z.kind === 'turn');
    const riverZone = pack.zones.find((z) => z.kind === 'river');

    const finishStreet = () => {
      for (const pid of Object.keys(this.playerBets)) {
        this.playerBets[pid] = 0;
      }
      this.checkedPlayerIds = [];
      this.potAwardedWinnerId = null;
      if (seatedPlayerIds && seatedPlayerIds.length > 0) {
        const remainingActive = seatedPlayerIds.filter(
          (pid) => !this.foldedPlayerIds.includes(pid),
        );
        if (remainingActive.length > 0) {
          this.turnPlayerId = remainingActive[0]!;
        }
      }
      this.updatedAt = Date.now();
    };

    if (this.holdemStage === 'preflop') {
      if (candidates.length < 3) return { ok: false, error: 'NO_CARDS_AVAILABLE' };
      const flopCenterX = flopZone?.x ?? 0.44;
      const flopY = flopZone?.y ?? 0.39;
      const flopStep = flopZone ? Number((flopZone.w * 0.35).toFixed(4)) : 0.14;
      const flopXs = [
        clamp(Number((flopCenterX - flopStep).toFixed(4)), 0.12, 0.88),
        clamp(flopCenterX, 0.12, 0.88),
        clamp(Number((flopCenterX + flopStep).toFixed(4)), 0.12, 0.88),
      ];
      flopXs.forEach((x, idx) => {
        const card = candidates[idx]!;
        card.zone = 'community';
        card.ownerPlayerId = null;
        card.faceUp = true;
        card.x = x;
        card.y = flopY;
        card.rotation = organicJitter(2);
        card.zIndex = this.nextZIndex++;
        card.playedByPlayerId = undefined;
        this.clearLock(card);
      });
      this.holdemStage = 'flop';
      finishStreet();
      return { ok: true };
    }

    if (this.holdemStage === 'flop') {
      const card = candidates[0];
      if (!card) return { ok: false, error: 'NO_CARDS_AVAILABLE' };
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = true;
      card.x = turnZone?.x ?? 0.73;
      card.y = turnZone?.y ?? 0.39;
      card.rotation = organicJitter(2);
      card.zIndex = this.nextZIndex++;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
      this.holdemStage = 'turn';
      finishStreet();
      return { ok: true };
    }

    if (this.holdemStage === 'turn') {
      const card = candidates[0];
      if (!card) return { ok: false, error: 'NO_CARDS_AVAILABLE' };
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = true;
      card.x = riverZone?.x ?? 0.87;
      card.y = riverZone?.y ?? 0.39;
      card.rotation = organicJitter(2);
      card.zIndex = this.nextZIndex++;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
      this.holdemStage = 'river';
      finishStreet();
      return { ok: true };
    }

    return { ok: false, error: 'NO_CARDS_AVAILABLE' };
  }

  private getNextActiveHoldemPlayer(
    seatedPlayerIds: string[],
    afterPlayerId: string | null,
  ): string | null {
    const nonFolded = seatedPlayerIds.filter((pid) => !this.foldedPlayerIds.includes(pid));
    if (nonFolded.length === 0) return null;
    if (nonFolded.length === 1) return nonFolded[0]!;

    const hasOtherWithChips = nonFolded.some(
      (pid) => pid !== afterPlayerId && (this.chips[pid] ?? 0) > 0,
    );

    const startIdx = afterPlayerId ? seatedPlayerIds.indexOf(afterPlayerId) : -1;
    const len = seatedPlayerIds.length;
    if (startIdx === -1) {
      if (hasOtherWithChips) {
        return nonFolded.find((pid) => (this.chips[pid] ?? 0) > 0) ?? nonFolded[0]!;
      }
      return nonFolded[0]!;
    }

    for (let step = 1; step <= len; step++) {
      const idx = (((startIdx + step * this.turnDirection) % len) + len) % len;
      const candidate = seatedPlayerIds[idx]!;
      if (this.foldedPlayerIds.includes(candidate)) continue;
      if (hasOtherWithChips && candidate !== afterPlayerId && (this.chips[candidate] ?? 0) <= 0) {
        continue;
      }
      return candidate;
    }

    return nonFolded[0]!;
  }

  advanceTurn(seatedPlayerIds: string[], explicitPlayerId?: string): TabletopActionResponse {
    if (this.skyjoEngine) {
      this.skyjoEngine.advanceTurn();
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.diceEngine.clearActiveRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    if (this.ticketToRideEngine) {
      this.ticketToRideEngine.endTurn();
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.diceEngine.clearActiveRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    if (this.yahtzeeEngine) {
      this.yahtzeeEngine.advanceTurn();
      const curr = this.diceEngine.serialize();
      for (const die of curr.dice) {
        if (die.locked) this.diceEngine.toggleLock(die.id);
      }
      this.turnPlayerId = this.yahtzeeEngine.getCurrentPlayerId();
      this.diceEngine.clearActiveRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    if (this.ludoEngine && this.ludoEngine.getActivePlayerIds().length === 0) {
      this.turnPlayerId = null;
      this.ludoEngine.advanceActiveCorner(this.turnDirection);
      this.diceEngine.clearActiveRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const baseOrder =
      this.ludoEngine && this.ludoEngine.getActivePlayerIds().length > 0
        ? this.ludoEngine.getActivePlayerIds()
        : seatedPlayerIds;
    const activeHoldemOrder =
      pack.modules.holdemBoard && !explicitPlayerId
        ? baseOrder.filter((pid) => !this.foldedPlayerIds.includes(pid))
        : [];
    const order = activeHoldemOrder.length > 0 ? activeHoldemOrder : baseOrder;

    if (order.length === 0) {
      this.turnPlayerId = null;
      return { ok: false, error: 'NO_SEATED_PLAYERS' };
    }

    if (explicitPlayerId && order.includes(explicitPlayerId)) {
      this.turnPlayerId = explicitPlayerId;
      this.diceEngine.clearActiveRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    const currentIdx = this.turnPlayerId ? order.indexOf(this.turnPlayerId) : -1;
    if (currentIdx === -1) {
      this.turnPlayerId = order[0]!;
    } else {
      const len = order.length;
      const nextIdx = (currentIdx + this.turnDirection + len) % len;
      this.turnPlayerId = order[nextIdx]!;
    }

    this.diceEngine.clearActiveRoll();
    this.updatedAt = Date.now();
    return { ok: true };
  }

  handlePlayerRemovedFromSeats(
    departingPlayerId: string,
    seatedOrderBefore: string[],
    seatedOrderAfter: string[],
  ): boolean {
    let changed = false;

    const ludoOrderBefore = this.ludoEngine ? this.ludoEngine.getActivePlayerIds() : [];
    if (this.ludoEngine) {
      const released = this.ludoEngine.releasePlayerCorner(departingPlayerId, this.turnDirection);
      if (released !== null) {
        changed = true;
      }
    }
    const ludoOrderAfter = this.ludoEngine ? this.ludoEngine.getActivePlayerIds() : [];

    if (this.turnPlayerId === departingPlayerId) {
      const useLudoOrder =
        this.ludoEngine !== null && (ludoOrderBefore.length > 0 || ludoOrderAfter.length > 0);
      const orderBefore = useLudoOrder ? ludoOrderBefore : seatedOrderBefore;
      const orderAfter = useLudoOrder ? ludoOrderAfter : seatedOrderAfter;

      if (orderAfter.length === 0) {
        this.turnPlayerId = null;
      } else {
        const afterSet = new Set(orderAfter);
        const oldIdx = orderBefore.indexOf(departingPlayerId);
        let nextPlayerId: string | null = null;
        if (oldIdx !== -1 && orderBefore.length > 0) {
          for (let step = 1; step <= orderBefore.length; step++) {
            const candidateIdx =
              (((oldIdx + step * this.turnDirection) % orderBefore.length) + orderBefore.length) %
              orderBefore.length;
            const candidate = orderBefore[candidateIdx]!;
            if (afterSet.has(candidate)) {
              nextPlayerId = candidate;
              break;
            }
          }
        }
        this.turnPlayerId = nextPlayerId ?? orderAfter[0]!;
      }

      this.diceEngine.clearActiveRoll();
      changed = true;
    }

    if (this.yahtzeeEngine) {
      this.yahtzeeEngine.handlePlayerRemoved(departingPlayerId, seatedOrderAfter);
      this.turnPlayerId = this.yahtzeeEngine.getCurrentPlayerId();
      changed = true;
    }
    if (this.tileRummyEngine) {
      this.tileRummyEngine.handlePlayerRemoved(departingPlayerId);
      this.turnPlayerId = this.tileRummyEngine.projectForClient('table').turnPlayerId;
      changed = true;
    }
    if (this.skyjoEngine) {
      this.skyjoEngine.handlePlayerRemoved(departingPlayerId);
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      changed = true;
    }
    if (this.ticketToRideEngine) {
      this.ticketToRideEngine.handlePlayerRemoved(departingPlayerId);
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.scores = this.ticketToRideEngine.getScores();
      changed = true;
    }

    if (departingPlayerId in this.teams) {
      delete this.teams[departingPlayerId];
      changed = true;
    }

    if (this.foldedPlayerIds.includes(departingPlayerId)) {
      this.foldedPlayerIds = this.foldedPlayerIds.filter((pid) => pid !== departingPlayerId);
      changed = true;
    }

    if (this.checkedPlayerIds.includes(departingPlayerId)) {
      this.checkedPlayerIds = this.checkedPlayerIds.filter((pid) => pid !== departingPlayerId);
      changed = true;
    }

    if (this.potAwardedWinnerId === departingPlayerId) {
      this.potAwardedWinnerId = null;
      changed = true;
    }

    if (changed) {
      this.updatedAt = Date.now();
    }
    return changed;
  }

  reverseDirection(): void {
    this.turnDirection = this.turnDirection === 1 ? -1 : 1;
    this.updatedAt = Date.now();
  }

  betChips(
    playerId: string,
    amount: number,
    allIn?: boolean,
    seatedPlayerIds?: string[],
  ): TabletopActionResponse {
    if (this.foldedPlayerIds.includes(playerId)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    this.ensurePlayerTracked(playerId);
    const balance = this.chips[playerId] ?? 0;
    const bet = allIn ? balance : Math.floor(amount);
    if (!Number.isFinite(bet) || bet <= 0 || bet > balance) {
      return { ok: false, error: 'INSUFFICIENT_CHIPS' };
    }

    const prevHighestBet = Math.max(0, ...Object.values(this.playerBets));
    this.chips[playerId] = balance - bet;
    this.pot += bet;
    this.playerBets[playerId] = (this.playerBets[playerId] ?? 0) + bet;
    this.potAwardedWinnerId = null;

    if (this.playerBets[playerId]! > prevHighestBet) {
      this.checkedPlayerIds = [playerId];
    } else if (!this.checkedPlayerIds.includes(playerId)) {
      this.checkedPlayerIds.push(playerId);
    }

    if (seatedPlayerIds && seatedPlayerIds.length >= 2 && this.turnPlayerId === playerId) {
      this.turnPlayerId =
        this.getNextActiveHoldemPlayer(seatedPlayerIds, playerId) ?? this.turnPlayerId;
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  checkTurn(playerId: string, seatedPlayerIds: string[]): TabletopActionResponse {
    if (!seatedPlayerIds.includes(playerId) || this.foldedPlayerIds.includes(playerId)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    this.ensurePlayerTracked(playerId);
    const highestBet = Math.max(0, ...Object.values(this.playerBets));
    const myBet = this.playerBets[playerId] ?? 0;
    if (myBet < highestBet) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    if (!this.checkedPlayerIds.includes(playerId)) {
      this.checkedPlayerIds.push(playerId);
    }
    if (seatedPlayerIds.length >= 2 && (this.turnPlayerId === playerId || !this.turnPlayerId)) {
      this.turnPlayerId =
        this.getNextActiveHoldemPlayer(seatedPlayerIds, playerId) ?? this.turnPlayerId;
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  foldHand(playerId: string, seatedPlayerIds: string[]): TabletopActionResponse {
    if (!seatedPlayerIds.includes(playerId) || this.foldedPlayerIds.includes(playerId)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    // Zero-trust muck: move folded hole cards to won_trick face-down with no owner
    // so they are never exposed in communityCards, myHand, or handCounts.
    for (const card of this.cards.values()) {
      if (card.zone === 'hand' && card.ownerPlayerId === playerId) {
        card.zone = 'won_trick';
        card.ownerPlayerId = null;
        card.faceUp = false;
        card.playedByPlayerId = undefined;
        this.clearLock(card);
      }
    }

    this.foldedPlayerIds.push(playerId);
    this.checkedPlayerIds = this.checkedPlayerIds.filter((pid) => pid !== playerId);

    const remainingActive = seatedPlayerIds.filter((pid) => !this.foldedPlayerIds.includes(pid));
    if (seatedPlayerIds.length >= 2 && remainingActive.length === 1) {
      const winnerId = remainingActive[0]!;
      this.ensurePlayerTracked(winnerId);
      this.chips[winnerId] = (this.chips[winnerId] ?? 0) + this.pot;
      this.pot = 0;
      for (const pid of Object.keys(this.playerBets)) {
        this.playerBets[pid] = 0;
      }
      this.checkedPlayerIds = [];
      this.potAwardedWinnerId = winnerId;
      this.turnPlayerId = winnerId;
    } else if (this.turnPlayerId === playerId) {
      this.turnPlayerId = this.getNextActiveHoldemPlayer(seatedPlayerIds, playerId);
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  awardPot(winnerPlayerId: string): TabletopActionResponse {
    this.ensurePlayerTracked(winnerPlayerId);
    this.chips[winnerPlayerId] = (this.chips[winnerPlayerId] ?? 0) + this.pot;
    this.pot = 0;
    for (const pid of Object.keys(this.playerBets)) {
      this.playerBets[pid] = 0;
    }
    this.checkedPlayerIds = [];
    this.potAwardedWinnerId = winnerPlayerId;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  resetChips(playerIds: string[], startingChips: number = 1000): void {
    const safeStart = clamp(Math.floor(startingChips), 50, 100_000);
    this.pot = 0;
    this.playerBets = {};
    this.foldedPlayerIds = [];
    this.checkedPlayerIds = [];
    this.potAwardedWinnerId = null;
    for (const pid of playerIds) {
      this.chips[pid] = safeStart;
      this.playerBets[pid] = 0;
    }
    this.updatedAt = Date.now();
  }

  /**
   * Sweeps face-up center trick cards off the community table (preserving any
   * Trump card resting inside the Trump zone) and increments the winner's trick count.
   */
  claimTrick(winnerPlayerId: string): TabletopActionResponse {
    this.ensurePlayerTracked(winnerPlayerId);
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const trumpZone = pack.zones.find((z) => z.kind === 'trump');

    const isTrumpCard = (c: InternalCard): boolean => {
      if (!trumpZone) return false;
      return (
        Math.abs(c.x - trumpZone.x) <= trumpZone.w / 2 + 0.03 &&
        Math.abs(c.y - trumpZone.y) <= trumpZone.h / 2 + 0.03
      );
    };

    const trickCards = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'community' && c.faceUp && !isTrumpCard(c),
    );

    for (const card of trickCards) {
      card.zone = 'won_trick';
      card.ownerPlayerId = winnerPlayerId;
      card.faceUp = false;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
    }

    this.tricks[winnerPlayerId] = (this.tricks[winnerPlayerId] ?? 0) + 1;
    this.turnPlayerId = winnerPlayerId;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  setBid(playerId: string, bid: number | null): TabletopActionResponse {
    this.ensurePlayerTracked(playerId);
    this.bids[playerId] = bid === null ? null : clamp(Math.floor(bid), 0, 20);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  adjustScore(playerId: string, delta: number): TabletopActionResponse {
    this.ensurePlayerTracked(playerId);
    const safeDelta = Math.trunc(delta);
    this.scores[playerId] = (this.scores[playerId] ?? 0) + safeDelta;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  setPlayerTeam(playerId: string, team: TeamId | null): TabletopActionResponse {
    this.ensurePlayerTracked(playerId);
    if (team !== null && team !== 'A' && team !== 'B' && team !== 'C' && team !== 'D') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    if (team === null) {
      delete this.teams[playerId];
    } else {
      this.teams[playerId] = team;
    }
    this.updatedAt = Date.now();
    return { ok: true };
  }

  /**
   * Auto-calculates Wizard round scores:
   * - Exact bid (`bid === tricks`): +20 + 10 * tricks
   * - Missed bid: -10 * |bid - tricks|
   * Logs the round in `scoreHistory`, advances `roundNumber`, and deals the next round!
   */
  commitWizardRound(seatedPlayerIds: string[]): TabletopActionResponse {
    if (seatedPlayerIds.length === 0) {
      return { ok: false, error: 'NO_SEATED_PLAYERS' };
    }

    const deltas: Record<string, number> = {};
    const roundBids: Record<string, number | null> = {};
    const roundTricks: Record<string, number> = {};

    for (const pid of seatedPlayerIds) {
      this.ensurePlayerTracked(pid);
      const bid = this.bids[pid] ?? 0;
      const tricksWon = this.tricks[pid] ?? 0;
      const delta = bid === tricksWon ? 20 + 10 * tricksWon : -10 * Math.abs(bid - tricksWon);
      deltas[pid] = delta;
      roundBids[pid] = this.bids[pid] ?? 0;
      roundTricks[pid] = tricksWon;
      this.scores[pid] = (this.scores[pid] ?? 0) + delta;
    }

    this.scoreHistory.push({
      round: this.roundNumber,
      deltas,
      bids: roundBids,
      tricks: roundTricks,
    });

    this.newRound(seatedPlayerIds);
    return { ok: true };
  }

  shuffleDrawPile(): TabletopActionResponse {
    const faceDownCommunity = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'community' && !c.faceUp && !c.playedByPlayerId && !c.lockedBySocketId,
    );

    if (faceDownCommunity.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    const anchor = this.getDrawAnchor();
    const pileCards = faceDownCommunity.filter((c) => this.isNearDrawPile(c));
    const target = pileCards.length > 0 ? pileCards : faceDownCommunity;

    shuffleInPlace(target);
    target.forEach((card, idx) => {
      const stackOffset = Math.min(idx, 12) * 0.0008;
      card.x = clamp(anchor.x - stackOffset, 0.06, 0.94);
      card.y = clamp(anchor.y - stackOffset, 0.08, 0.92);
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.lastOriginEdge = undefined;
      card.playedByPlayerId = undefined;
    });

    this.updatedAt = Date.now();
    return { ok: true };
  }

  recallAll(): void {
    if (this.cards.size === 0) {
      this.spawnDeck(this.deckPreset, this.backStyle);
      return;
    }

    const anchor = this.getDrawAnchor();
    const allCards = Array.from(this.cards.values());
    shuffleInPlace(allCards);
    this.nextZIndex = 1;
    this.holdemStage = 'preflop';

    allCards.forEach((card, idx) => {
      const stackOffset = Math.min(idx, 12) * 0.0008;
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = false;
      card.x = clamp(anchor.x - stackOffset, 0.06, 0.94);
      card.y = clamp(anchor.y - stackOffset, 0.08, 0.92);
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.handOrder = 0;
      card.lastOriginEdge = undefined;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
    });

    this.updatedAt = Date.now();
  }

  returnPlayerCardsToTable(playerId: string): boolean {
    const owned = Array.from(this.cards.values()).filter(
      (c) => (c.zone === 'hand' || c.zone === 'won_trick') && c.ownerPlayerId === playerId,
    );
    if (owned.length === 0) return false;

    const anchor = this.getDrawAnchor();
    for (const card of owned) {
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.faceUp = false;
      card.x = anchor.x;
      card.y = anchor.y;
      card.rotation = 0;
      card.zIndex = this.nextZIndex++;
      card.handOrder = 0;
      card.lastOriginEdge = undefined;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
    }

    this.updatedAt = Date.now();
    return true;
  }

  lockCard(
    cardId: string,
    socketId: string,
    playerId: string | null,
    accentId: string,
  ): { ok: true; event: CardLiveMovedEvent } | { ok: false; error: 'CARD_NOT_FOUND' | 'CARD_LOCKED' } {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    if (pack.modules.disablePlayerDraw && !card.faceUp && !card.playedByPlayerId && this.isNearDrawPile(card)) {
      return { ok: false, error: 'CARD_LOCKED' };
    }
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) {
      return { ok: false, error: 'CARD_LOCKED' };
    }

    card.lockedBySocketId = socketId;
    card.lockedByPlayerId = playerId;
    card.lockedByAccentId = accentId;
    card.zIndex = this.nextZIndex++;
    this.updatedAt = Date.now();

    return {
      ok: true,
      event: {
        cardId: card.id,
        x: card.x,
        y: card.y,
        zIndex: card.zIndex,
        lockedBy: { playerId, accentId },
      },
    };
  }

  moveLockedCard(cardId: string, socketId: string, x: number, y: number): CardLiveMovedEvent | null {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') return null;
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) return null;

    card.x = clamp(x, 0.06, 0.94);
    card.y = clamp(y, 0.08, 0.92);

    return {
      cardId: card.id,
      x: card.x,
      y: card.y,
      zIndex: card.zIndex,
      lockedBy: card.lockedByAccentId
        ? { playerId: card.lockedByPlayerId ?? null, accentId: card.lockedByAccentId }
        : undefined,
    };
  }

  releaseCard(
    cardId: string,
    socketId: string,
    x: number,
    y: number,
    rotation?: number,
  ): TabletopActionResponse {
    const card = this.cards.get(cardId);
    if (!card || card.zone !== 'community') {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }
    if (card.lockedBySocketId && card.lockedBySocketId !== socketId) {
      return { ok: false, error: 'CARD_LOCKED' };
    }

    card.x = clamp(x, 0.06, 0.94);
    card.y = clamp(y, 0.08, 0.92);
    if (typeof rotation === 'number' && Number.isFinite(rotation)) {
      card.rotation = rotation;
    }
    this.clearLock(card);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  releaseLocksForSocket(socketId: string): boolean {
    let released = false;
    for (const card of this.cards.values()) {
      if (card.lockedBySocketId === socketId) {
        this.clearLock(card);
        released = true;
      }
    }
    if (released) {
      this.updatedAt = Date.now();
    }
    return released;
  }

  flipCard(
    actorRole: DeviceRole,
    actorPlayerId: string | undefined,
    cardId: string,
  ): TabletopActionResponse {
    const card = this.cards.get(cardId);
    if (!card || card.zone === 'won_trick') {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }

    if (card.zone === 'hand') {
      if (actorRole !== 'player' || !actorPlayerId || card.ownerPlayerId !== actorPlayerId) {
        return { ok: false, error: 'NOT_CARD_OWNER' };
      }
      card.faceUp = !card.faceUp;
      this.updatedAt = Date.now();
      return { ok: true };
    }

    const pack = getGamePack(this.activeGameId, this.extraPacks);
    if (pack.modules.disablePlayerDraw && !card.faceUp && !card.playedByPlayerId && this.isNearDrawPile(card)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    card.faceUp = !card.faceUp;
    card.zIndex = this.nextZIndex++;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  sendToCommunity(
    playerId: string,
    edge: TableEdge | null,
    cardIds: string[],
    xHint: number = 0,
    yHint: number = 0,
    rotateToSeat: boolean = false,
    target?: { x?: number; y?: number; zoneId?: string },
    faceUp?: boolean,
    seatedPlayerIds?: string[],
    seatedPlayers?: readonly SeatedMeldPlayer[],
  ): TabletopActionResponse {
    if (cardIds.length === 0) {
      return { ok: false, error: 'CARD_NOT_FOUND' };
    }

    const cardsToMove: InternalCard[] = [];
    for (const id of cardIds) {
      const card = this.cards.get(id);
      if (!card) return { ok: false, error: 'CARD_NOT_FOUND' };
      if (card.zone !== 'hand' || card.ownerPlayerId !== playerId) {
        return { ok: false, error: 'NOT_CARD_OWNER' };
      }
      cardsToMove.push(card);
    }

    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const playerMeldZones =
      pack.modules.playerMelds && seatedPlayers ? buildPlayerMeldZones(seatedPlayers) : [];
    const allZones: TableZoneDef[] = [...pack.zones, ...playerMeldZones];
    const hasExplicitCoords =
      target !== undefined &&
      typeof target.x === 'number' &&
      Number.isFinite(target.x) &&
      typeof target.y === 'number' &&
      Number.isFinite(target.y);
    const matchedZone =
      !hasExplicitCoords && target?.zoneId
        ? allZones.find((z) => z.id === target.zoneId)
        : undefined;

    let baseX: number;
    let baseY: number;
    let spreadStep = cardsToMove.length > 1 ? 0.055 : 0;
    let spreadStepY = 0;
    let jitterAmp = 4;
    let clampZone: TableZoneDef | null = null;

    const autoPlayerMeldZone =
      !hasExplicitCoords &&
      !matchedZone &&
      !pack.modules.holdemBoard &&
      pack.modules.playerMelds &&
      (cardsToMove.length > 1 || !pack.zones.some((z) => z.kind === 'discard'))
        ? playerMeldZones.find((z) => z.id === getPlayerMeldZoneId(playerId))
        : undefined;

    const targetMeldZone =
      matchedZone?.ownerPlayerId !== undefined ? matchedZone : autoPlayerMeldZone;

    if (hasExplicitCoords) {
      baseX = clamp(target.x!, 0.12, 0.88);
      baseY = clamp(target.y!, 0.14, 0.86);
    } else if (targetMeldZone) {
      clampZone = targetMeldZone;
      const inZone = Array.from(this.cards.values()).filter(
        (c) =>
          c.zone === 'community' &&
          Math.abs(c.x - targetMeldZone.x) <= targetMeldZone.w / 2 &&
          Math.abs(c.y - targetMeldZone.y) <= targetMeldZone.h / 2,
      );
      const isVerticalZone = targetMeldZone.h > targetMeldZone.w;
      if (isVerticalZone) {
        const slotCount = Math.max(2, Math.floor(targetMeldZone.h / 0.14));
        const slotIdx = Math.floor(inZone.length / 3) % slotCount;
        const minY = targetMeldZone.y - targetMeldZone.h / 2 + 0.08;
        const maxY = targetMeldZone.y + targetMeldZone.h / 2 - 0.08;
        const tSlot = slotCount <= 1 ? 0.5 : slotIdx / (slotCount - 1);
        baseX = targetMeldZone.x;
        baseY = minY + tSlot * Math.max(0, maxY - minY);
        spreadStep = cardsToMove.length > 1 ? 0.022 : 0;
        spreadStepY = cardsToMove.length > 1 ? 0.014 : 0;
      } else {
        const spreadBudget = targetMeldZone.w * 0.55;
        spreadStep =
          cardsToMove.length > 1 ? Math.min(0.042, spreadBudget / cardsToMove.length) : 0;
        const minX = targetMeldZone.x - targetMeldZone.w / 2 + 0.07;
        const maxX = targetMeldZone.x + targetMeldZone.w / 2 - 0.07;
        if (inZone.length > 0 && maxX > minX) {
          const maxExistingX = Math.max(...inZone.map((c) => c.x));
          const candidateX = maxExistingX + 0.075 + (cardsToMove.length - 1) * spreadStep * 0.5;
          baseX = candidateX <= maxX ? candidateX : minX + ((inZone.length * 0.03) % (maxX - minX));
        } else {
          baseX = targetMeldZone.x;
        }
        baseY = targetMeldZone.y;
      }
      jitterAmp = 2;
    } else if (matchedZone) {
      baseX = clamp(matchedZone.x, 0.12, 0.88);
      baseY = clamp(matchedZone.y, 0.14, 0.86);
    } else if (pack.modules.holdemBoard) {
      const existing = Array.from(this.cards.values())
        .filter((c) => c.zone === 'community' && c.playedByPlayerId === playerId)
        .sort((a, b) => a.x - b.x);
      const seatOrder =
        seatedPlayerIds && seatedPlayerIds.length > 0 ? seatedPlayerIds : [playerId];
      const total = seatOrder.length;
      const idx = Math.max(0, seatOrder.indexOf(playerId));

      if (cardsToMove.length === 1 && existing.length > 0) {
        const last = existing[existing.length - 1]!;
        baseX = clamp(last.x + 0.055, 0.14, 0.86);
        baseY = last.y;
      } else if (total <= 4) {
        baseY = 0.65;
        const slotXs =
          total === 1
            ? [0.5]
            : total === 2
              ? [0.32, 0.68]
              : total === 3
                ? [0.22, 0.5, 0.78]
                : [0.18, 0.39, 0.61, 0.82];
        baseX = slotXs[idx] ?? 0.5;
      } else {
        const topCount = Math.ceil(total / 2);
        const isTopRow = idx < topCount;
        baseY = isTopRow ? 0.6 : 0.72;
        const rowCount = isTopRow ? topCount : total - topCount;
        const rowIdx = isTopRow ? idx : idx - topCount;
        baseX = rowCount <= 1 ? 0.5 : 0.18 + (rowIdx / (rowCount - 1)) * (0.82 - 0.18);
      }

      spreadStep = cardsToMove.length > 1 ? (total <= 3 ? 0.065 : 0.05) : 0;
      jitterAmp = 2;
    } else {
      const primaryTargetZone =
        cardsToMove.length > 1
          ? (pack.zones.find((z) => z.kind === 'melds') ??
            pack.zones.find((z) => z.kind === 'discard') ??
            pack.zones.find((z) => z.kind === 'trick'))
          : (pack.zones.find((z) => z.kind === 'discard') ??
            pack.zones.find((z) => z.kind === 'trick') ??
            pack.zones.find((z) => z.kind === 'melds'));

      const clampedXHint = clamp(xHint, -1, 1);
      const clampedYHint = clamp(yHint, -1, 1);

      baseX = primaryTargetZone ? primaryTargetZone.x : 0.56;
      baseY = primaryTargetZone ? primaryTargetZone.y : 0.5;

      // Keep 1-card discards cleanly inside the central discard pile in playerMelds games
      if (pack.modules.playerMelds && primaryTargetZone?.kind === 'discard') {
        baseX += clampedXHint * 0.02;
        baseY += clampedYHint * 0.02;
        jitterAmp = 3;
      } else {
        switch (edge) {
          case 'south':
            baseX += clampedXHint * 0.16;
            baseY += 0.06 - clampedYHint * 0.1;
            break;
          case 'north':
            baseX -= clampedXHint * 0.16;
            baseY -= 0.06 - clampedYHint * 0.1;
            break;
          case 'west':
            baseX -= 0.06 - clampedYHint * 0.1;
            baseY += clampedXHint * 0.14;
            break;
          case 'east':
            baseX += 0.06 - clampedYHint * 0.1;
            baseY -= clampedXHint * 0.14;
            break;
          default:
            baseX += clampedXHint * 0.16;
            break;
        }
      }
    }

    const startOffset = -((cardsToMove.length - 1) * spreadStep) / 2;
    const startOffsetY = -((cardsToMove.length - 1) * spreadStepY) / 2;

    cardsToMove.forEach((card, index) => {
      card.zone = 'community';
      card.ownerPlayerId = null;
      card.playedByPlayerId = playerId;
      if (typeof faceUp === 'boolean') {
        card.faceUp = faceUp;
      }
      const targetX = baseX + startOffset + index * spreadStep;
      const staggerY =
        spreadStepY > 0
          ? startOffsetY + index * spreadStepY
          : cardsToMove.length > 1
            ? index % 2 === 0
              ? -0.008
              : 0.008
            : 0;
      const targetY = baseY + staggerY;
      if (clampZone) {
        const minX = clampZone.x - clampZone.w / 2 + 0.03;
        const maxX = clampZone.x + clampZone.w / 2 - 0.03;
        const minY = clampZone.y - clampZone.h / 2 + 0.04;
        const maxY = clampZone.y + clampZone.h / 2 - 0.04;
        card.x = clamp(targetX, Math.max(0.06, minX), Math.min(0.94, maxX));
        card.y = clamp(targetY, Math.max(0.08, minY), Math.min(0.92, maxY));
      } else {
        card.x = clamp(targetX, 0.12, 0.88);
        card.y = clamp(targetY, 0.14, 0.86);
      }
      card.rotation = edgeBaseRotation(edge, rotateToSeat) + organicJitter(jitterAmp);
      card.zIndex = this.nextZIndex++;
      card.lastOriginEdge = edge ?? 'south';
      this.clearLock(card);
    });

    this.repackHandOrder(playerId);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  pullToHand(
    targetPlayerId: string,
    cardId?: string,
    cardIds?: string[],
  ): TabletopActionResponse {
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const drawDisabled = Boolean(pack.modules.disablePlayerDraw);

    if (cardIds && cardIds.length > 0) {
      const seen = new Set<string>();
      const unlockedCards: InternalCard[] = [];
      for (const id of cardIds) {
        if (seen.has(id)) continue;
        seen.add(id);
        const candidate = this.cards.get(id);
        if (
          candidate &&
          candidate.zone === 'community' &&
          !candidate.lockedBySocketId &&
          (!drawDisabled || candidate.playedByPlayerId === targetPlayerId)
        ) {
          unlockedCards.push(candidate);
        }
      }

      if (unlockedCards.length === 0) {
        return { ok: false, error: drawDisabled ? 'INVALID_MOVE' : 'CARD_NOT_FOUND' };
      }

      let nextOrder = this.getNextHandOrder(targetPlayerId);
      for (const recalled of unlockedCards) {
        recalled.zone = 'hand';
        recalled.ownerPlayerId = targetPlayerId;
        recalled.faceUp = true;
        recalled.lastOriginEdge = undefined;
        recalled.playedByPlayerId = undefined;
        this.clearLock(recalled);
        recalled.handOrder = nextOrder++;
      }

      this.updatedAt = Date.now();
      return { ok: true };
    }

    let card: InternalCard | undefined;

    if (cardId) {
      card = this.cards.get(cardId);
      if (!card || card.zone !== 'community') {
        return { ok: false, error: 'CARD_NOT_FOUND' };
      }
      if (drawDisabled && card.playedByPlayerId !== targetPlayerId) {
        return { ok: false, error: 'INVALID_MOVE' };
      }
    } else {
      if (drawDisabled) {
        return { ok: false, error: 'INVALID_MOVE' };
      }
      const candidates = this.getDrawCandidates();
      card = candidates[0];
      if (!card) {
        const anyCommunity = Array.from(this.cards.values())
          .filter((c) => c.zone === 'community')
          .sort((a, b) => b.zIndex - a.zIndex);
        card = anyCommunity[0];
      }
      if (!card) {
        return { ok: false, error: 'NO_CARDS_AVAILABLE' };
      }
    }

    card.zone = 'hand';
    card.ownerPlayerId = targetPlayerId;
    card.faceUp = true;
    card.lastOriginEdge = undefined;
    card.playedByPlayerId = undefined;
    this.clearLock(card);
    card.handOrder = this.getNextHandOrder(targetPlayerId);

    this.updatedAt = Date.now();
    return { ok: true };
  }

  pullDiscardPile(targetPlayerId: string): TabletopActionResponse {
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const discardZone = pack.zones.find((z) => z.kind === 'discard') ?? {
      id: 'discard',
      kind: 'discard' as const,
      x: 0.58,
      y: 0.5,
      w: 0.14,
      h: 0.26,
    };

    const pileCards = Array.from(this.cards.values())
      .filter(
        (c) =>
          c.zone === 'community' &&
          !c.lockedBySocketId &&
          Math.abs(c.x - discardZone.x) <= discardZone.w / 2 + 0.03 &&
          Math.abs(c.y - discardZone.y) <= discardZone.h / 2 + 0.015,
      )
      .sort((a, b) => a.zIndex - b.zIndex);

    if (pileCards.length === 0) {
      return { ok: false, error: 'NO_CARDS_AVAILABLE' };
    }

    let order = this.getNextHandOrder(targetPlayerId);
    for (const card of pileCards) {
      card.zone = 'hand';
      card.ownerPlayerId = targetPlayerId;
      card.faceUp = true;
      card.lastOriginEdge = undefined;
      card.playedByPlayerId = undefined;
      this.clearLock(card);
      card.handOrder = order++;
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  reorderHand(playerId: string, orderedCardIds: string[]): TabletopActionResponse {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    const ownedMap = new Map(owned.map((c) => [c.id, c]));

    let order = 0;
    const seen = new Set<string>();
    for (const id of orderedCardIds) {
      const card = ownedMap.get(id);
      if (card && !seen.has(id)) {
        card.handOrder = order++;
        seen.add(id);
      }
    }
    for (const card of owned) {
      if (!seen.has(card.id)) {
        card.handOrder = order++;
      }
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  sortHand(playerId: string): TabletopActionResponse {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    owned.sort((a, b) => compareCardFaces(a.face, b.face));

    owned.forEach((card, index) => {
      card.handOrder = index;
    });

    this.updatedAt = Date.now();
    return { ok: true };
  }

  rollDice(rolledByPlayerId: string | null, forcedValues?: number[]): TabletopActionResponse {
    if (this.yahtzeeEngine) {
      this.diceEngine.roll(rolledByPlayerId, forcedValues);
      this.yahtzeeEngine.recordRoll();
      this.updatedAt = Date.now();
      return { ok: true };
    }

    this.diceEngine.roll(rolledByPlayerId, forcedValues);

    if (
      this.ludoEngine &&
      this.ludoEngine.getActivePlayerIds().length === 0 &&
      !this.ludoEngine.getWinnerPlayerId()
    ) {
      const activeRoll = this.diceEngine.getActiveRollValue();
      if (activeRoll !== null && this.ludoEngine.computeValidMoves(null, activeRoll).length === 0) {
        this.diceEngine.markRollUsed();
        this.ludoEngine.advanceActiveCorner(this.turnDirection);
      }
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  toggleDieLock(dieId: string): TabletopActionResponse {
    if (!this.diceEngine.toggleLock(dieId)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    this.updatedAt = Date.now();
    return { ok: true };
  }

  setDiceCount(count: number): TabletopActionResponse {
    this.diceEngine.setCount(count);
    this.updatedAt = Date.now();
    return { ok: true };
  }

  scoreYahtzeeCategory(
    category: YahtzeeCategory,
    actorPlayerId: string | null,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!this.yahtzeeEngine) return { ok: false, error: 'INVALID_MOVE' };
    const values = this.diceEngine.serialize().dice.map((d) => d.value);
    const res = this.yahtzeeEngine.scoreCategory(category, values, actorPlayerId, targetPlayerId);
    if (!res.ok) return res;

    // Reset dice locks and turn state after scoring
    const curr = this.diceEngine.serialize();
    for (const die of curr.dice) {
      if (die.locked) this.diceEngine.toggleLock(die.id);
    }
    this.diceEngine.clearActiveRoll();
    this.turnPlayerId = this.yahtzeeEngine.getCurrentPlayerId();
    const yProj = this.yahtzeeEngine.project();
    this.roundNumber = yProj.roundNumber;
    this.updatedAt = Date.now();
    return { ok: true };
  }

  drawTileRummyTile(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.drawTile(actorPlayerId);
    if (res.ok) {
      const proj = this.tileRummyEngine.projectForClient('table');
      this.turnPlayerId = proj.turnPlayerId;
      this.roundNumber = proj.roundNumber;
      this.updatedAt = Date.now();
    }
    return res;
  }

  discardTileRummyTile(actorPlayerId: string | null, tileId: string): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.discardTile(actorPlayerId, tileId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  drawTileRummyDiscard(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.drawDiscard(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  playTileRummyMeld(actorPlayerId: string | null, tileIds: string[]): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.playMeld(actorPlayerId, tileIds);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  addTileRummyToMeld(
    actorPlayerId: string | null,
    tileIds: string | string[],
    meldId: string,
    position?: 'start' | 'end',
  ): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.addToMeld(actorPlayerId, tileIds, meldId, position);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  moveTileRummyTile(
    actorPlayerId: string | null,
    tileId: string,
    fromMeldId: string,
    toMeldId: string,
    position?: 'start' | 'end',
  ): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.moveTileBetweenMelds(
      actorPlayerId,
      tileId,
      fromMeldId,
      toMeldId,
      position,
    );
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  returnTileRummyTile(
    actorPlayerId: string | null,
    tileId: string,
    fromMeldId: string,
  ): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.returnTileToRack(actorPlayerId, tileId, fromMeldId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  sortTileRummyRack(
    actorPlayerId: string | null,
    mode: 'color' | 'number',
  ): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.sortRack(actorPlayerId, mode);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  undoTileRummyTurn(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.undoTurn(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  endTileRummyTurn(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.tileRummyEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.tileRummyEngine.endTurn(actorPlayerId);
    if (res.ok) {
      const proj = this.tileRummyEngine.projectForClient('table');
      this.turnPlayerId = proj.turnPlayerId;
      this.roundNumber = proj.roundNumber;
      this.updatedAt = Date.now();
    }
    return res;
  }

  skyjoFlipCard(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.flipCard(actorPlayerId, slotIndex);
    if (res.ok) {
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
    }
    return res;
  }

  skyjoDrawPile(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.drawFromPile(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  skyjoTakeDiscard(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.takeFromDiscard(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  skyjoSwapSlot(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.swapWithSlot(actorPlayerId, slotIndex);
    if (res.ok) {
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
    }
    return res;
  }

  skyjoDiscardHeld(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.discardHeldCard(actorPlayerId);
    if (res.ok) {
      this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
    }
    return res;
  }

  skyjoCancelHeld(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.skyjoEngine.cancelHeldCard(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  skyjoNextRound(): TabletopActionResponse {
    if (!this.skyjoEngine) return { ok: false, error: 'INVALID_MOVE' };
    this.skyjoEngine.startNextRound();
    this.roundNumber = this.skyjoEngine.getRoundNumber();
    this.turnPlayerId = this.skyjoEngine.getTurnPlayerId();
    this.updatedAt = Date.now();
    return { ok: true };
  }

  ttrDrawPile(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.drawFromPile(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrTakeMarket(actorPlayerId: string | null, slotIndex: number): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.takeMarketCard(actorPlayerId, slotIndex);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrDiscardCards(
    actorPlayerId: string | null,
    cardIds: string[],
    routeLength?: TrainRouteLength,
  ): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.discardCards(actorPlayerId, cardIds, routeLength);
    if (res.ok) {
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
    }
    return res;
  }

  ttrTakeDiscard(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.takeTopDiscard(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrShuffleDiscard(): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.shuffleDiscardIntoDraw();
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrRefreshMarket(): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.refreshMarket();
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrSortHand(actorPlayerId: string | null): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.sortHand(actorPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrSetPlayerColor(
    actorPlayerId: string | null,
    color: TrainPlayerColor,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.setPlayerColor(actorPlayerId, color, targetPlayerId);
    if (res.ok) this.updatedAt = Date.now();
    return res;
  }

  ttrScoreRoute(
    actorPlayerId: string | null,
    routeLength: TrainRouteLength,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.scoreRoute(actorPlayerId, routeLength, targetPlayerId);
    if (res.ok) {
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
    }
    return res;
  }

  ttrAdjustScore(
    actorPlayerId: string | null,
    delta: number,
    targetPlayerId?: string,
  ): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.adjustScore(actorPlayerId, delta, targetPlayerId);
    if (res.ok) {
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
    }
    return res;
  }

  ttrUndoScore(actorPlayerId: string | null, targetPlayerId?: string): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.undoLastScore(actorPlayerId, targetPlayerId);
    if (res.ok) {
      this.scores = this.ticketToRideEngine.getScores();
      this.updatedAt = Date.now();
    }
    return res;
  }

  ttrEndTurn(): TabletopActionResponse {
    if (!this.ticketToRideEngine) return { ok: false, error: 'INVALID_MOVE' };
    const res = this.ticketToRideEngine.endTurn();
    if (res.ok) {
      this.turnPlayerId = this.ticketToRideEngine.getTurnPlayerId();
      this.updatedAt = Date.now();
    }
    return res;
  }

  moveLudoPawn(pawnId: string, seatedPlayerIds: string[]): TabletopActionResponse {
    if (!this.ludoEngine) return { ok: false, error: 'INVALID_MOVE' };
    const activeRoll = this.diceEngine.getActiveRollValue();
    const res = this.ludoEngine.movePawnAssisted(pawnId, this.turnPlayerId, activeRoll);
    if (!res.ok) return { ok: false, error: 'INVALID_MOVE' };

    if (res.assisted) {
      this.diceEngine.markRollUsed();

      if (!res.bonusRoll && !res.won) {
        const ludoPlayers = this.ludoEngine.getActivePlayerIds();
        const order = ludoPlayers.length > 0 ? ludoPlayers : seatedPlayerIds;
        this.advanceTurn(order);
        this.diceEngine.clearActiveRoll();
      }
    }

    this.updatedAt = Date.now();
    return { ok: true };
  }

  dragLudoPawn(
    pawnId: string,
    target: LudoPosition,
    actorPlayerId: string | null,
  ): TabletopActionResponse {
    if (!this.ludoEngine) return { ok: false, error: 'INVALID_MOVE' };
    if (!this.ludoEngine.dragPawnToSlot(pawnId, target, actorPlayerId)) {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    this.updatedAt = Date.now();
    return { ok: true };
  }

  projectForClient(role: DeviceRole, viewerPlayerId?: string): TabletopClientState {
    return projectTabletopForClient(
      {
        activeGameId: this.activeGameId,
        deckPreset: this.deckPreset,
        backStyle: this.backStyle,
        roundNumber: this.roundNumber,
        turnPlayerId: this.turnPlayerId,
        turnDirection: this.turnDirection,
        chips: this.chips,
        pot: this.pot,
        playerBets: this.playerBets,
        holdemStage: this.holdemStage,
        foldedPlayerIds: this.foldedPlayerIds,
        checkedPlayerIds: this.checkedPlayerIds,
        potAwardedWinnerId: this.potAwardedWinnerId,
        tricks: this.tricks,
        bids: this.bids,
        scores: this.scores,
        scoreHistory: this.scoreHistory,
        teams: this.teams,
        dice: this.diceEngine.serialize(),
        ludo: this.ludoEngine
          ? this.ludoEngine.project(this.turnPlayerId, this.diceEngine.getActiveRollValue())
          : null,
        yahtzee: this.yahtzeeEngine ? this.yahtzeeEngine.project() : null,
        tileRummy: this.tileRummyEngine
          ? this.tileRummyEngine.projectForClient(role, viewerPlayerId)
          : null,
        skyjo: this.skyjoEngine
          ? this.skyjoEngine.projectForClient(role, viewerPlayerId)
          : null,
        ticketToRide: this.ticketToRideEngine
          ? this.ticketToRideEngine.projectForClient(role, viewerPlayerId)
          : null,
        nextZIndex: this.nextZIndex,
        updatedAt: this.updatedAt,
        cards: this.cards.values(),
      },
      (card) => this.isNearDrawPile(card),
      role,
      viewerPlayerId,
    );
  }

  serialize(): PersistedTabletopState {
    return serializeTabletopState({
      activeGameId: this.activeGameId,
      deckPreset: this.deckPreset,
      backStyle: this.backStyle,
      roundNumber: this.roundNumber,
      turnPlayerId: this.turnPlayerId,
      turnDirection: this.turnDirection,
      chips: this.chips,
      pot: this.pot,
      playerBets: this.playerBets,
      holdemStage: this.holdemStage,
      foldedPlayerIds: this.foldedPlayerIds,
      checkedPlayerIds: this.checkedPlayerIds,
      potAwardedWinnerId: this.potAwardedWinnerId,
      tricks: this.tricks,
      bids: this.bids,
      scores: this.scores,
      scoreHistory: this.scoreHistory,
      teams: this.teams,
      dice: this.diceEngine.serialize(),
      ludo: this.ludoEngine ? this.ludoEngine.project(this.turnPlayerId, null) : null,
      yahtzee: this.yahtzeeEngine ? this.yahtzeeEngine.serialize() : null,
      tileRummy: this.tileRummyEngine ? this.tileRummyEngine.serialize() : null,
      skyjo: this.skyjoEngine ? this.skyjoEngine.serialize() : null,
      ticketToRide: this.ticketToRideEngine ? this.ticketToRideEngine.serialize() : null,
      nextZIndex: this.nextZIndex,
      updatedAt: this.updatedAt,
      cards: this.cards.values(),
    });
  }

  private getDrawCandidates(): InternalCard[] {
    const pack = getGamePack(this.activeGameId, this.extraPacks);
    const faceDown = Array.from(this.cards.values())
      .filter(
        (c) =>
          c.zone === 'community' &&
          !c.faceUp &&
          !c.lockedBySocketId &&
          (!pack.modules.disablePlayerDraw || !c.playedByPlayerId),
      )
      .sort((a, b) => b.zIndex - a.zIndex);

    const inPile = faceDown.filter((c) => !c.playedByPlayerId && this.isNearDrawPile(c));
    return inPile.length > 0 ? inPile : faceDown;
  }

  private isNearDrawPile(card: InternalCard): boolean {
    const anchor = this.getDrawAnchor();
    const dx = card.x - anchor.x;
    const dy = card.y - anchor.y;
    return Math.hypot(dx, dy) <= DRAW_PILE_RADIUS;
  }

  private getNextHandOrder(playerId: string): number {
    let maxOrder = -1;
    for (const card of this.cards.values()) {
      if (card.zone === 'hand' && card.ownerPlayerId === playerId && card.handOrder > maxOrder) {
        maxOrder = card.handOrder;
      }
    }
    return maxOrder + 1;
  }

  private repackHandOrder(playerId: string): void {
    const owned = Array.from(this.cards.values()).filter(
      (c) => c.zone === 'hand' && c.ownerPlayerId === playerId,
    );
    owned.sort((a, b) => a.handOrder - b.handOrder);
    owned.forEach((card, index) => {
      card.handOrder = index;
    });
  }

  private clearLock(card: InternalCard): void {
    card.lockedBySocketId = undefined;
    card.lockedByPlayerId = undefined;
    card.lockedByAccentId = undefined;
  }
}
