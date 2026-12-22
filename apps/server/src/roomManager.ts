import crypto from 'node:crypto';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  PLAYER_AVATARS,
  SEAT_ACCENTS,
  TABLE_EDGES,
  createDefaultTvDisplay,
  extractInitials,
  getGamePack,
  normalizeLocale,
  normalizeRoomCode,
  type CardBackStyle,
  type CardLiveMovedEvent,
  type DeckPreset,
  type DeviceRole,
  type GamePackDef,
  type GamePackId,
  type LudoPosition,
  type PlayerAvatarId,
  type RoomActionResponse,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type RoomLookupResponse,
  type RoomPhase,
  type RoomSessionResponse,
  type RoomState,
  type SavedGameSummary,
  type SeatPosition,
  type SessionHistoryEntry,
  type SessionStanding,
  type TableEdge,
  type TabletopActionResponse,
  type TabletopClientState,
  type TeamId,
  type ThrowAimPreviewPayload,
  type ThrowAimUpdatedEvent,
  type TrainPlayerColor,
  type TrainRouteLength,
  type TvDisplayUpdatePayload,
  type WordAgentsPlayerRole,
  type WordAgentsTeam,
  type YahtzeeCategory,
} from '@zark/shared';
import type { ZarkDatabase } from './db.js';
import {
  hydratePersistedRoom,
  serializePersistedRoom,
  serializePublicRoom as buildPublicRoom,
  type InternalPlayer,
  type InternalRoom,
} from './roomPersistence.js';
import {
  VALID_ACCENT_IDS,
  VALID_AVATAR_IDS,
  VALID_TV_OVERLAYS,
  VALID_TV_THEMES,
  clampScale,
  sanitizePlayerName,
} from './roomSanitizers.js';
import { TabletopEngine } from './tabletopEngine.js';
import { generateWordPairCode } from './wordCodes.js';

export interface SocketBinding {
  code: string;
  role: DeviceRole;
  playerId?: string;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketBindings = new Map<string, SocketBinding>();
  private readonly tvPairCodeToRoomCode = new Map<string, string>();

  constructor(
    private readonly database: ZarkDatabase,
    private readonly extraPacks: readonly GamePackDef[] = [],
  ) {
    this.restoreFromDatabase();
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getSocketBinding(socketId: string): SocketBinding | undefined {
    return this.socketBindings.get(socketId);
  }

  lookupRoom(rawCode: string): RoomLookupResponse {
    const code = normalizeRoomCode(rawCode);
    const room = this.rooms.get(code);
    if (!room) {
      return { exists: false, code };
    }
    const seatedCount = Array.from(room.players.values()).filter((p) => p.seat !== null).length;
    return {
      exists: true,
      code: room.code,
      phase: room.phase,
      seatedCount,
      maxSeated: MAX_SEATED_PLAYERS,
      tableScreenCount: room.tableSocketIds.size,
    };
  }

  getPublicState(code: string): RoomState | undefined {
    const room = this.rooms.get(code);
    if (!room) return undefined;
    return this.serializePublicRoom(room);
  }

  getTabletopStateForSocket(socketId: string): TabletopClientState | undefined {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return undefined;
    const room = this.rooms.get(binding.code);
    if (!room) return undefined;
    return room.tabletop.projectForClient(binding.role, binding.playerId);
  }

  getTabletopStateForClient(
    code: string,
    role: DeviceRole,
    playerId?: string,
  ): TabletopClientState | undefined {
    const room = this.rooms.get(code);
    if (!room) return undefined;
    return room.tabletop.projectForClient(role, playerId);
  }

  createRoom(socketId: string, payload: RoomCreatePayload): RoomSessionResponse {
    this.detachSocket(socketId);

    const locale = normalizeLocale(payload.locale);
    const existingCodes = new Set(this.rooms.keys());
    const code = generateWordPairCode(existingCodes, locale);
    const now = Date.now();

    const passiveTv = Boolean(payload.role === 'table' && payload.passiveTv);
    const room: InternalRoom = {
      code,
      locale,
      phase: 'lobby',
      createdAt: now,
      updatedAt: now,
      players: new Map(),
      tableSocketIds: new Set(),
      tabletop: new TabletopEngine(undefined, this.extraPacks),
      tvDisplay: createDefaultTvDisplay(locale, passiveTv),
      tvPairCode: null,
      lastRecordedOutcomeKey: null,
    };

    if (payload.role === 'player') {
      const name = sanitizePlayerName(payload.playerName);
      if (!name) {
        return { ok: false, error: 'INVALID_NAME' };
      }

      const player = this.createPlayerRecord(
        room,
        name,
        payload.accentId,
        payload.avatarId,
        false,
        now,
      );
      player.socketIds.add(socketId);
      room.players.set(player.id, player);
      room.tabletop.ensurePlayerTracked(player.id);
      this.rooms.set(code, room);
      this.socketBindings.set(socketId, { code, role: 'player', playerId: player.id });
      this.persistRoom(room);

      return {
        ok: true,
        room: this.serializePublicRoom(room),
        role: 'player',
        playerId: player.id,
        playerToken: player.token,
      };
    }

    room.tableSocketIds.add(socketId);
    this.rooms.set(code, room);
    this.socketBindings.set(socketId, { code, role: 'table' });
    this.syncTvPairCode(room);
    this.persistRoom(room);

    return {
      ok: true,
      room: this.serializePublicRoom(room),
      role: 'table',
    };
  }

  joinRoom(socketId: string, payload: RoomJoinPayload): RoomSessionResponse {
    const code = normalizeRoomCode(payload.code);
    if (!code || code.length < 3) {
      return { ok: false, error: 'INVALID_CODE' };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, error: 'ROOM_NOT_FOUND' };
    }

    this.detachSocket(socketId);

    const now = Date.now();
    room.updatedAt = now;

    if (payload.role === 'table') {
      room.tableSocketIds.add(socketId);
      this.socketBindings.set(socketId, { code: room.code, role: 'table' });
      this.syncTvPairCode(room);
      this.persistRoom(room);
      return {
        ok: true,
        room: this.serializePublicRoom(room),
        role: 'table',
      };
    }

    if (payload.playerToken) {
      const existing = this.findPlayerByToken(room, payload.playerToken);
      if (existing) {
        existing.socketIds.add(socketId);
        existing.presence = 'online';

        const updatedName = sanitizePlayerName(payload.playerName);
        if (updatedName) {
          existing.name = updatedName;
          existing.initials = extractInitials(updatedName);
        }
        if (payload.accentId && VALID_ACCENT_IDS.has(payload.accentId)) {
          existing.accentId = payload.accentId;
        }
        if (payload.avatarId && VALID_AVATAR_IDS.has(payload.avatarId)) {
          existing.avatarId = payload.avatarId;
        }

        room.tabletop.ensurePlayerTracked(existing.id);
        this.socketBindings.set(socketId, {
          code: room.code,
          role: 'player',
          playerId: existing.id,
        });
        this.syncTvPairCode(room);
        this.persistRoom(room);

        return {
          ok: true,
          room: this.serializePublicRoom(room),
          role: 'player',
          playerId: existing.id,
          playerToken: existing.token,
        };
      }
    }

    const name = sanitizePlayerName(payload.playerName);
    if (!name) {
      return { ok: false, error: 'INVALID_NAME' };
    }

    const player = this.createPlayerRecord(
      room,
      name,
      payload.accentId,
      payload.avatarId,
      Boolean(payload.spectate),
      now,
    );
    player.socketIds.add(socketId);
    room.players.set(player.id, player);
    room.tabletop.ensurePlayerTracked(player.id);

    this.socketBindings.set(socketId, {
      code: room.code,
      role: 'player',
      playerId: player.id,
    });
    this.syncTvPairCode(room);
    this.persistRoom(room);

    return {
      ok: true,
      room: this.serializePublicRoom(room),
      role: 'player',
      playerId: player.id,
      playerToken: player.token,
    };
  }

  claimSeat(socketId: string, edge: TableEdge, targetPlayerId?: string): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const playerId = targetPlayerId ?? binding.playerId;
    if (!playerId) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    if (player.seat?.edge === edge) {
      return { ok: true, room: this.serializePublicRoom(room) };
    }

    const seatedPlayers = Array.from(room.players.values()).filter((p) => p.seat !== null);
    if (player.seat === null && seatedPlayers.length >= MAX_SEATED_PLAYERS) {
      return { ok: false, error: 'ROOM_FULL' };
    }

    const onEdge = seatedPlayers.filter((p) => p.seat?.edge === edge);
    if (onEdge.length >= EDGE_CAPACITY[edge]) {
      return { ok: false, error: 'EDGE_FULL' };
    }

    const previousEdge = player.seat?.edge ?? null;
    player.seat = { edge, slot: onEdge.length };
    if (previousEdge) {
      this.repackEdgeSlots(room, previousEdge);
    }
    this.repackEdgeSlots(room, edge);

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  leaveSeat(
    socketId: string,
    targetPlayerId?: string,
  ): RoomActionResponse & { tabletopChanged?: boolean } {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const playerId = targetPlayerId ?? binding.playerId;
    if (!playerId) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const seatedBefore = this.getSeatedPlayerIds(room);
    const previousEdge = player.seat?.edge ?? null;
    player.seat = null;
    if (previousEdge) {
      this.repackEdgeSlots(room, previousEdge);
    }
    const seatedAfter = this.getSeatedPlayerIds(room);
    const tabletopChanged = room.tabletop.handlePlayerRemovedFromSeats(
      playerId,
      seatedBefore,
      seatedAfter,
    );

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room), tabletopChanged };
  }

  updateProfile(
    socketId: string,
    updates: { name?: string; accentId?: string; avatarId?: PlayerAvatarId },
  ): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding || !binding.playerId) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const player = room.players.get(binding.playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    if (updates.name !== undefined) {
      const cleaned = sanitizePlayerName(updates.name);
      if (!cleaned) return { ok: false, error: 'INVALID_NAME' };
      player.name = cleaned;
      player.initials = extractInitials(cleaned);
    }

    if (updates.accentId !== undefined && VALID_ACCENT_IDS.has(updates.accentId)) {
      player.accentId = updates.accentId;
    }

    if (updates.avatarId !== undefined && VALID_AVATAR_IDS.has(updates.avatarId)) {
      player.avatarId = updates.avatarId;
    }

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  removePlayer(
    socketId: string,
    targetPlayerId: string,
  ): RoomActionResponse & { tabletopChanged?: boolean; evictedSocketIds?: string[] } {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const target = room.players.get(targetPlayerId);
    if (!target) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const seatedBefore = this.getSeatedPlayerIds(room);
    const previousEdge = target.seat?.edge ?? null;
    const evictedSocketIds = Array.from(target.socketIds);
    let tabletopChanged = false;
    for (const sockId of evictedSocketIds) {
      if (room.tabletop.releaseLocksForSocket(sockId)) {
        tabletopChanged = true;
      }
      this.socketBindings.delete(sockId);
    }
    if (room.tabletop.returnPlayerCardsToTable(targetPlayerId)) {
      tabletopChanged = true;
    }
    room.players.delete(targetPlayerId);
    if (previousEdge) {
      this.repackEdgeSlots(room, previousEdge);
    }
    const seatedAfter = this.getSeatedPlayerIds(room);
    if (room.tabletop.handlePlayerRemovedFromSeats(targetPlayerId, seatedBefore, seatedAfter)) {
      tabletopChanged = true;
    }

    room.updatedAt = Date.now();
    this.syncTvPairCode(room);
    this.persistRoom(room);
    return {
      ok: true,
      room: this.serializePublicRoom(room),
      tabletopChanged,
      evictedSocketIds,
    };
  }

  setPhase(socketId: string, phase: RoomPhase): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    room.phase = phase;
    room.tvDisplay.activeOverlay = 'none';
    if (phase === 'tabletop' && !room.tabletop.hasActiveGameContent()) {
      room.tabletop.spawnDeck('standard-52', 'obsidian');
    }
    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  launchGame(socketId: string, gameId: GamePackId): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const seatedPlayerIds = this.getSeatedPlayerIds(room);
    room.phase = 'tabletop';
    room.tvDisplay.activeOverlay = 'none';
    room.lastRecordedOutcomeKey = null;
    room.tabletop.setupGame(gameId, seatedPlayerIds, {
      resetMatchState: true,
      locale: room.locale,
    });
    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  saveGame(socketId: string, rawLabel: string): RoomActionResponse {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    const { room } = ctx;
    const label = rawLabel.trim().replace(/\s+/g, ' ').slice(0, 48) || room.tabletop.getActiveGameId();
    const playerNames = Array.from(room.players.values())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => p.name);
    const now = Date.now();
    const id = `save_${crypto.randomBytes(8).toString('hex')}`;

    this.database.saveGameSnapshot({
      id,
      roomCode: room.code,
      label,
      gameId: room.tabletop.getActiveGameId(),
      playerNamesJson: JSON.stringify(playerNames),
      stateJson: JSON.stringify(room.tabletop.serialize()),
      createdAt: now,
    });
    room.updatedAt = now;
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  loadSavedGame(socketId: string, saveId: string): RoomActionResponse {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    const row = this.database.getSavedGame(saveId);
    if (!row) return { ok: false, error: 'SAVE_NOT_FOUND' };

    const { room } = ctx;
    try {
      const parsed = JSON.parse(row.stateJson) as ReturnType<TabletopEngine['serialize']>;
      room.tabletop = new TabletopEngine(parsed, this.extraPacks);
    } catch {
      return { ok: false, error: 'SAVE_NOT_FOUND' };
    }

    room.phase = 'tabletop';
    room.tvDisplay.activeOverlay = 'none';
    room.lastRecordedOutcomeKey = null;
    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  deleteSavedGame(socketId: string, saveId: string): RoomActionResponse {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    const deleted = this.database.deleteSavedGame(saveId);
    if (!deleted) return { ok: false, error: 'SAVE_NOT_FOUND' };

    ctx.room.updatedAt = Date.now();
    return { ok: true, room: this.serializePublicRoom(ctx.room) };
  }

  recordSessionHistory(socketId: string, explicitWinnerName?: string | null): RoomActionResponse {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    this.appendRoomHistoryEntry(ctx.room, explicitWinnerName ?? null);
    ctx.room.updatedAt = Date.now();
    return { ok: true, room: this.serializePublicRoom(ctx.room) };
  }

  updateTvDisplay(socketId: string, patch: TvDisplayUpdatePayload): RoomActionResponse {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    const { room } = ctx;
    const next = { ...room.tvDisplay };
    let changed = false;

    if (typeof patch.cleanMode === 'boolean') {
      next.cleanMode = patch.cleanMode;
      changed = true;
    }
    if (patch.theme && VALID_TV_THEMES.has(patch.theme)) {
      next.theme = patch.theme;
      changed = true;
    }
    if (patch.locale !== undefined) {
      next.locale = normalizeLocale(patch.locale);
      changed = true;
    }
    if (typeof patch.itemScale === 'number' && Number.isFinite(patch.itemScale)) {
      next.itemScale = clampScale(patch.itemScale, 0.75, 2.0);
      changed = true;
    }
    if (typeof patch.textScale === 'number' && Number.isFinite(patch.textScale)) {
      next.textScale = clampScale(patch.textScale, 0.85, 1.6);
      changed = true;
    }
    if (typeof patch.fourColorSuits === 'boolean') {
      next.fourColorSuits = patch.fourColorSuits;
      changed = true;
    }
    if (typeof patch.flatTableRotate === 'boolean') {
      next.flatTableRotate = patch.flatTableRotate;
      changed = true;
    }
    if (typeof patch.muted === 'boolean') {
      next.muted = patch.muted;
      changed = true;
    }
    if (patch.activeOverlay && VALID_TV_OVERLAYS.has(patch.activeOverlay)) {
      next.activeOverlay = patch.activeOverlay;
      changed = true;
    }

    if (changed) {
      next.revision = room.tvDisplay.revision + 1;
      room.tvDisplay = next;
      room.updatedAt = Date.now();
      this.persistRoom(room);
    }

    return { ok: true, room: this.serializePublicRoom(room) };
  }

  claimTvByPairCode(
    socketId: string,
    rawPairCode: string,
  ): RoomActionResponse & { movedSocketIds?: string[]; oldRoomCode?: string } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { ok: false, error: 'NOT_IN_ROOM' };

    const pairCode = (rawPairCode ?? '').replace(/\D/g, '');
    if (!pairCode) {
      return { ok: false, error: 'TV_PAIR_CODE_NOT_FOUND' };
    }

    const standbyRoomCode = this.tvPairCodeToRoomCode.get(pairCode);
    if (!standbyRoomCode) {
      return { ok: false, error: 'TV_PAIR_CODE_NOT_FOUND' };
    }

    const standbyRoom = this.rooms.get(standbyRoomCode);
    if (!standbyRoom || standbyRoom.code === ctx.room.code) {
      return { ok: false, error: 'TV_PAIR_CODE_NOT_FOUND' };
    }

    if (
      standbyRoom.players.size > 0 ||
      standbyRoom.phase !== 'lobby' ||
      standbyRoom.tableSocketIds.size === 0
    ) {
      return { ok: false, error: 'TV_ROOM_OCCUPIED' };
    }

    const hadNoTableBefore = ctx.room.tableSocketIds.size === 0;
    const movedSocketIds = Array.from(standbyRoom.tableSocketIds);
    for (const tvSocketId of movedSocketIds) {
      standbyRoom.tableSocketIds.delete(tvSocketId);
      ctx.room.tableSocketIds.add(tvSocketId);
      this.socketBindings.set(tvSocketId, { code: ctx.room.code, role: 'table' });
    }

    if (standbyRoom.tvDisplay.cleanMode && hadNoTableBefore) {
      ctx.room.tvDisplay = {
        ...ctx.room.tvDisplay,
        cleanMode: true,
        itemScale:
          ctx.room.tvDisplay.revision === 0
            ? standbyRoom.tvDisplay.itemScale
            : ctx.room.tvDisplay.itemScale,
        textScale:
          ctx.room.tvDisplay.revision === 0
            ? standbyRoom.tvDisplay.textScale
            : ctx.room.tvDisplay.textScale,
        revision: ctx.room.tvDisplay.revision + 1,
      };
    }

    this.releaseTvPairCode(standbyRoom);
    this.rooms.delete(standbyRoom.code);
    this.database.deleteRoomSnapshot(standbyRoom.code);

    this.syncTvPairCode(ctx.room);
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);

    return {
      ok: true,
      room: this.serializePublicRoom(ctx.room),
      movedSocketIds,
      oldRoomCode: standbyRoom.code,
    };
  }

  // --- Milestone 2 & 3 Tabletop Actions ---

  newRound(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    ctx.room.lastRecordedOutcomeKey = null;
    ctx.room.tabletop.newRound(this.getSeatedPlayerIds(ctx.room), ctx.room.locale);
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);
    return { code: ctx.room.code, result: { ok: true } };
  }

  spawnDeck(
    socketId: string,
    preset: DeckPreset,
    backStyle?: CardBackStyle,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    ctx.room.tabletop.spawnDeck(preset, backStyle ?? 'obsidian');
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);
    return { code: ctx.room.code, result: { ok: true } };
  }

  dealCards(
    socketId: string,
    countPerPlayer: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const pack = getGamePack(ctx.room.tabletop.getActiveGameId(), this.extraPacks);
    if (pack.modules.disablePlayerDraw) {
      return { code: ctx.room.code, result: { ok: false, error: 'INVALID_MOVE' } };
    }

    const result = ctx.room.tabletop.dealCards(this.getSeatedPlayerIds(ctx.room), countPerPlayer);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  dealHoldemStage(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.dealHoldemStage();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  advanceTurn(
    socketId: string,
    playerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.advanceTurn(this.getSeatedPlayerIds(ctx.room), playerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  reverseDirection(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    ctx.room.tabletop.reverseDirection();
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);
    return { code: ctx.room.code, result: { ok: true } };
  }

  betChips(
    socketId: string,
    amount: number,
    allIn?: boolean,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    if (!ctx.binding.playerId) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const player = ctx.room.players.get(ctx.binding.playerId);
    if (!player) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }
    if (player.seat === null) {
      return { code: ctx.room.code, result: { ok: false, error: 'SEAT_REQUIRED' } };
    }

    const result = ctx.room.tabletop.betChips(ctx.binding.playerId, amount, allIn);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  awardPot(
    socketId: string,
    winnerPlayerId: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    if (!ctx.room.players.has(winnerPlayerId)) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.awardPot(winnerPlayerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  resetChips(
    socketId: string,
    startingChips?: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    ctx.room.tabletop.resetChips(Array.from(ctx.room.players.keys()), startingChips ?? 1000);
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);
    return { code: ctx.room.code, result: { ok: true } };
  }

  claimTrick(
    socketId: string,
    winnerPlayerId: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    if (!ctx.room.players.has(winnerPlayerId)) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.claimTrick(winnerPlayerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  setBid(
    socketId: string,
    bid: number | null,
    targetPlayerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const pid = targetPlayerId ?? ctx.binding.playerId;
    if (!pid || !ctx.room.players.has(pid)) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.setBid(pid, bid);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  adjustScore(
    socketId: string,
    targetPlayerId: string,
    delta: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    if (!ctx.room.players.has(targetPlayerId)) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.adjustScore(targetPlayerId, delta);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  setPlayerTeam(
    socketId: string,
    targetPlayerId: string,
    team: TeamId | null,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    if (!ctx.room.players.has(targetPlayerId)) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.setPlayerTeam(targetPlayerId, team);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  commitWizardRound(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.commitWizardRound(this.getSeatedPlayerIds(ctx.room));
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  rollDice(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.rollDice(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  toggleDieLock(socketId: string, dieId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.toggleDieLock(dieId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  setDiceCount(socketId: string, count: number): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.setDiceCount(count);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  moveLudoPawn(
    socketId: string,
    pawnId: string,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.moveLudoPawn(pawnId, this.getSeatedPlayerIds(ctx.room));
    let roomChanged = false;
    if (result.ok) {
      roomChanged = this.maybeAutoRecordLudoWinner(ctx.room);
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  dragLudoPawn(
    socketId: string,
    pawnId: string,
    target: LudoPosition,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.dragLudoPawn(pawnId, target, ctx.binding.playerId ?? null);
    let roomChanged = false;
    if (result.ok) {
      roomChanged = this.maybeAutoRecordLudoWinner(ctx.room);
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  scoreYahtzeeCategory(
    socketId: string,
    category: YahtzeeCategory,
    targetPlayerId?: string,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getYahtzeeWinnerInfo()?.finished);
    const result = ctx.room.tabletop.scoreYahtzeeCategory(
      category,
      ctx.binding.playerId ?? null,
      targetPlayerId,
    );
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordYahtzeeWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  setWordAgentsRole(
    socketId: string,
    team?: WordAgentsTeam,
    role?: WordAgentsPlayerRole,
    targetPlayerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };
    const pid = targetPlayerId ?? ctx.binding.playerId;
    if (!pid) return { result: { ok: false, error: 'PLAYER_NOT_FOUND' } };

    const result = ctx.room.tabletop.setWordAgentsRole(pid, team, role);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  giveWordAgentsClue(
    socketId: string,
    word: string,
    count: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.giveWordAgentsClue(ctx.binding.playerId ?? null, word, count);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  revealWordAgentsCard(
    socketId: string,
    cardId: string,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getWordAgentsWinnerInfo()?.winnerTeam);
    const result = ctx.room.tabletop.revealWordAgentsCard(cardId, ctx.binding.playerId ?? null);
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordWordAgentsWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  endWordAgentsTurn(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.endWordAgentsTurn();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  drawTileRummyTile(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.drawTileRummyTile(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  discardTileRummyTile(
    socketId: string,
    tileId: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.discardTileRummyTile(ctx.binding.playerId ?? null, tileId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  drawTileRummyDiscard(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.drawTileRummyDiscard(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  playTileRummyMeld(
    socketId: string,
    tileIds: string[],
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.playTileRummyMeld(ctx.binding.playerId ?? null, tileIds);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  addTileRummyToMeld(
    socketId: string,
    tileIds: string | string[],
    meldId: string,
    position?: 'start' | 'end',
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.addTileRummyToMeld(
      ctx.binding.playerId ?? null,
      tileIds,
      meldId,
      position,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  moveTileRummyTile(
    socketId: string,
    tileId: string,
    fromMeldId: string,
    toMeldId: string,
    position?: 'start' | 'end',
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.moveTileRummyTile(
      ctx.binding.playerId ?? null,
      tileId,
      fromMeldId,
      toMeldId,
      position,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  returnTileRummyTile(
    socketId: string,
    tileId: string,
    fromMeldId: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.returnTileRummyTile(
      ctx.binding.playerId ?? null,
      tileId,
      fromMeldId,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  sortTileRummyRack(
    socketId: string,
    mode: 'color' | 'number',
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.sortTileRummyRack(ctx.binding.playerId ?? null, mode);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  undoTileRummyTurn(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.undoTileRummyTurn(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  endTileRummyTurn(
    socketId: string,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getTileRummyWinnerInfo()?.winnerPlayerId);
    const result = ctx.room.tabletop.endTileRummyTurn(ctx.binding.playerId ?? null);
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordTileRummyWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  skyjoFlipCard(
    socketId: string,
    slotIndex: number,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getSkyjoWinnerInfo()?.finished);
    const result = ctx.room.tabletop.skyjoFlipCard(ctx.binding.playerId ?? null, slotIndex);
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordSkyjoWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  skyjoDrawPile(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.skyjoDrawPile(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  skyjoTakeDiscard(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.skyjoTakeDiscard(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  skyjoSwapSlot(
    socketId: string,
    slotIndex: number,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getSkyjoWinnerInfo()?.finished);
    const result = ctx.room.tabletop.skyjoSwapSlot(ctx.binding.playerId ?? null, slotIndex);
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordSkyjoWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  skyjoDiscardHeld(
    socketId: string,
  ): { code?: string; result: TabletopActionResponse; roomChanged?: boolean } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const wasFinished = Boolean(ctx.room.tabletop.getSkyjoWinnerInfo()?.finished);
    const result = ctx.room.tabletop.skyjoDiscardHeld(ctx.binding.playerId ?? null);
    let roomChanged = false;
    if (result.ok) {
      if (!wasFinished) {
        roomChanged = this.maybeAutoRecordSkyjoWinner(ctx.room);
      }
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result, roomChanged };
  }

  skyjoCancelHeld(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.skyjoCancelHeld(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  skyjoNextRound(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.skyjoNextRound();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrDrawPile(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrDrawPile(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrTakeMarket(
    socketId: string,
    slotIndex: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrTakeMarket(ctx.binding.playerId ?? null, slotIndex);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrDiscardCards(
    socketId: string,
    cardIds: string[],
    routeLength?: TrainRouteLength,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrDiscardCards(
      ctx.binding.playerId ?? null,
      cardIds,
      routeLength,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrTakeDiscard(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrTakeDiscard(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrShuffleDiscard(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrShuffleDiscard();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrRefreshMarket(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrRefreshMarket();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrSortHand(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrSortHand(ctx.binding.playerId ?? null);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrSetPlayerColor(
    socketId: string,
    color: TrainPlayerColor,
    playerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrSetPlayerColor(
      ctx.binding.playerId ?? null,
      color,
      playerId,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrScoreRoute(
    socketId: string,
    routeLength: TrainRouteLength,
    playerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrScoreRoute(
      ctx.binding.playerId ?? null,
      routeLength,
      playerId,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrAdjustScore(
    socketId: string,
    delta: number,
    playerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrAdjustScore(
      ctx.binding.playerId ?? null,
      delta,
      playerId,
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrUndoScore(
    socketId: string,
    playerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrUndoScore(ctx.binding.playerId ?? null, playerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  ttrEndTurn(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.ttrEndTurn();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  shuffleDeck(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.shuffleDrawPile();
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  recallAllCards(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    ctx.room.tabletop.recallAll();
    ctx.room.updatedAt = Date.now();
    this.persistRoom(ctx.room);
    return { code: ctx.room.code, result: { ok: true } };
  }

  startCardDrag(
    socketId: string,
    cardId: string,
  ): { code?: string; event?: CardLiveMovedEvent; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const player = ctx.binding.playerId ? ctx.room.players.get(ctx.binding.playerId) : undefined;
    const accentId = player?.accentId ?? 'cyan';

    const lockRes = ctx.room.tabletop.lockCard(
      cardId,
      socketId,
      ctx.binding.playerId ?? null,
      accentId,
    );
    if (!lockRes.ok) {
      return { code: ctx.room.code, result: lockRes };
    }
    return { code: ctx.room.code, event: lockRes.event, result: { ok: true } };
  }

  moveCardDrag(
    socketId: string,
    cardId: string,
    x: number,
    y: number,
  ): { code: string; event: CardLiveMovedEvent } | null {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return null;
    const event = ctx.room.tabletop.moveLockedCard(cardId, socketId, x, y);
    if (!event) return null;
    return { code: ctx.room.code, event };
  }

  endCardDrag(
    socketId: string,
    cardId: string,
    x: number,
    y: number,
    rotation?: number,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.releaseCard(cardId, socketId, x, y, rotation);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  flipCard(socketId: string, cardId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.flipCard(ctx.binding.role, ctx.binding.playerId, cardId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  sendToCommunity(
    socketId: string,
    cardIds: string[],
    xHint?: number,
    yHint?: number,
    rotateToSeat?: boolean,
    target?: { x?: number; y?: number; zoneId?: string },
    faceUp?: boolean,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx || ctx.binding.role !== 'player' || !ctx.binding.playerId) {
      return { result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const player = ctx.room.players.get(ctx.binding.playerId);
    if (!player) return { result: { ok: false, error: 'PLAYER_NOT_FOUND' } };

    const result = ctx.room.tabletop.sendToCommunity(
      player.id,
      player.seat?.edge ?? null,
      cardIds,
      xHint,
      yHint,
      rotateToSeat,
      target,
      faceUp,
      this.getSeatedPlayerIds(ctx.room),
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  buildThrowAimEvent(
    socketId: string,
    payload: ThrowAimPreviewPayload,
  ): { code: string; event: ThrowAimUpdatedEvent } | null {
    const ctx = this.resolveRoom(socketId);
    if (!ctx || ctx.binding.role !== 'player' || !ctx.binding.playerId) {
      return null;
    }

    const player = ctx.room.players.get(ctx.binding.playerId);
    if (!player) return null;

    const rawX = typeof payload.x === 'number' && Number.isFinite(payload.x) ? payload.x : 0.56;
    const rawY = typeof payload.y === 'number' && Number.isFinite(payload.y) ? payload.y : 0.5;
    const x = Math.max(0.12, Math.min(0.88, rawX));
    const y = Math.max(0.14, Math.min(0.86, rawY));
    const rawCount =
      typeof payload.cardCount === 'number' && Number.isFinite(payload.cardCount)
        ? Math.round(payload.cardCount)
        : 1;
    const cardCount = Math.max(1, Math.min(20, rawCount));
    const zoneId =
      typeof payload.zoneId === 'string' && payload.zoneId.length <= 32 ? payload.zoneId : null;

    return {
      code: ctx.room.code,
      event: {
        playerId: player.id,
        playerName: player.name,
        accentId: player.accentId,
        avatarId: player.avatarId ?? 'fox',
        active: Boolean(payload.active),
        x,
        y,
        zoneId,
        cardCount,
      },
    };
  }

  pullToHand(
    socketId: string,
    cardId?: string,
    targetPlayerId?: string,
    cardIds?: string[],
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    if (ctx.binding.role === 'player' && ctx.binding.playerId) {
      const caller = ctx.room.players.get(ctx.binding.playerId);
      if (!caller) {
        return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
      }
      if (caller.seat === null) {
        return { code: ctx.room.code, result: { ok: false, error: 'SEAT_REQUIRED' } };
      }
    }

    const resolvedPlayerId = targetPlayerId ?? ctx.binding.playerId;
    const targetPlayer = resolvedPlayerId ? ctx.room.players.get(resolvedPlayerId) : undefined;
    if (!resolvedPlayerId || !targetPlayer) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }
    if (targetPlayer.seat === null) {
      return { code: ctx.room.code, result: { ok: false, error: 'SEAT_REQUIRED' } };
    }

    const result = ctx.room.tabletop.pullToHand(resolvedPlayerId, cardId, cardIds);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  pullDiscardPile(
    socketId: string,
    targetPlayerId?: string,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    if (ctx.binding.role === 'player' && ctx.binding.playerId) {
      const caller = ctx.room.players.get(ctx.binding.playerId);
      if (!caller) {
        return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
      }
      if (caller.seat === null) {
        return { code: ctx.room.code, result: { ok: false, error: 'SEAT_REQUIRED' } };
      }
    }

    const resolvedPlayerId = targetPlayerId ?? ctx.binding.playerId;
    const targetPlayer = resolvedPlayerId ? ctx.room.players.get(resolvedPlayerId) : undefined;
    if (!resolvedPlayerId || !targetPlayer) {
      return { code: ctx.room.code, result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }
    if (targetPlayer.seat === null) {
      return { code: ctx.room.code, result: { ok: false, error: 'SEAT_REQUIRED' } };
    }

    const result = ctx.room.tabletop.pullDiscardPile(resolvedPlayerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  reorderHand(
    socketId: string,
    orderedCardIds: string[],
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx || ctx.binding.role !== 'player' || !ctx.binding.playerId) {
      return { result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.reorderHand(ctx.binding.playerId, orderedCardIds);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  sortHand(socketId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx || ctx.binding.role !== 'player' || !ctx.binding.playerId) {
      return { result: { ok: false, error: 'PLAYER_NOT_FOUND' } };
    }

    const result = ctx.room.tabletop.sortHand(ctx.binding.playerId);
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  leaveRoom(socketId: string): { code: string; room: RoomState; tabletopChanged: boolean } | null {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return null;

    this.socketBindings.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room) return null;

    let tabletopChanged = room.tabletop.releaseLocksForSocket(socketId);

    if (binding.role === 'table') {
      room.tableSocketIds.delete(socketId);
    } else if (binding.playerId) {
      const player = room.players.get(binding.playerId);
      if (player) {
        const previousEdge = player.seat?.edge ?? null;
        player.socketIds.delete(socketId);
        if (player.socketIds.size === 0) {
          const seatedBefore = this.getSeatedPlayerIds(room);
          if (room.tabletop.returnPlayerCardsToTable(binding.playerId)) {
            tabletopChanged = true;
          }
          room.players.delete(binding.playerId);
          if (previousEdge) {
            this.repackEdgeSlots(room, previousEdge);
          }
          const seatedAfter = this.getSeatedPlayerIds(room);
          if (
            room.tabletop.handlePlayerRemovedFromSeats(
              binding.playerId,
              seatedBefore,
              seatedAfter,
            )
          ) {
            tabletopChanged = true;
          }
        }
      }
    }

    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { code: room.code, room: this.serializePublicRoom(room), tabletopChanged };
  }

  detachSocket(
    socketId: string,
  ): { code: string; room: RoomState; tabletopChanged: boolean } | null {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return null;

    this.socketBindings.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room) return null;

    const tabletopChanged = room.tabletop.releaseLocksForSocket(socketId);

    if (binding.role === 'table') {
      room.tableSocketIds.delete(socketId);
    } else if (binding.playerId) {
      const player = room.players.get(binding.playerId);
      if (player) {
        player.socketIds.delete(socketId);
        if (player.socketIds.size === 0) {
          player.presence = 'away';
        }
      }
    }

    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { code: room.code, room: this.serializePublicRoom(room), tabletopChanged };
  }

  sweepExpiredRooms(ttlMs: number, now: number = Date.now()): string[] {
    const expiredCodes: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      const hasOnlinePlayer = Array.from(room.players.values()).some(
        (p) => p.presence === 'online',
      );
      const isIdle = room.tableSocketIds.size === 0 && !hasOnlinePlayer;
      if (isIdle && now - room.updatedAt > ttlMs) {
        this.releaseTvPairCode(room);
        this.rooms.delete(code);
        this.database.deleteRoomSnapshot(code);
        expiredCodes.push(code);
      }
    }
    return expiredCodes;
  }

  private allocateTvPairCode(): string | null {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const code = crypto.randomInt(0, 10000).toString().padStart(4, '0');
      if (!this.tvPairCodeToRoomCode.has(code)) {
        return code;
      }
    }
    for (let i = 0; i < 10000; i += 1) {
      const code = i.toString().padStart(4, '0');
      if (!this.tvPairCodeToRoomCode.has(code)) {
        return code;
      }
    }
    return null;
  }

  private releaseTvPairCode(room: InternalRoom): void {
    if (room.tvPairCode) {
      if (this.tvPairCodeToRoomCode.get(room.tvPairCode) === room.code) {
        this.tvPairCodeToRoomCode.delete(room.tvPairCode);
      }
      room.tvPairCode = null;
    }
  }

  private syncTvPairCode(room: InternalRoom): void {
    const shouldHaveCode =
      room.tableSocketIds.size > 0 && room.players.size === 0 && room.phase === 'lobby';
    if (shouldHaveCode) {
      if (!room.tvPairCode) {
        const allocated = this.allocateTvPairCode();
        if (allocated) {
          room.tvPairCode = allocated;
          this.tvPairCodeToRoomCode.set(allocated, room.code);
        }
      }
    } else {
      this.releaseTvPairCode(room);
    }
  }

  private getSeatedPlayerIds(room: InternalRoom): string[] {
    // Clockwise spatial order around the rectangular table: South -> West -> North -> East
    const edgeRank: Record<TableEdge, number> = { south: 0, west: 1, north: 2, east: 3 };
    return Array.from(room.players.values())
      .filter((p) => p.seat !== null)
      .sort((a, b) => {
        const edgeDiff = edgeRank[a.seat!.edge] - edgeRank[b.seat!.edge];
        if (edgeDiff !== 0) return edgeDiff;
        return a.seat!.slot - b.seat!.slot;
      })
      .map((p) => p.id);
  }

  private resolveRoom(socketId: string): { binding: SocketBinding; room: InternalRoom } | null {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return null;
    const room = this.rooms.get(binding.code);
    if (!room) return null;
    return { binding, room };
  }

  private createPlayerRecord(
    room: InternalRoom,
    name: string,
    requestedAccentId: string | undefined,
    requestedAvatarId: PlayerAvatarId | undefined,
    spectate: boolean,
    now: number,
  ): InternalPlayer {
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(16).toString('hex');
    const accentId = this.pickAccentId(room, requestedAccentId);
    const avatarId = this.pickAvatarId(room, requestedAvatarId);
    const seat = spectate ? null : this.findAutoSeat(room);

    return {
      id,
      token,
      name,
      initials: extractInitials(name),
      accentId,
      avatarId,
      seat,
      presence: 'online',
      joinedAt: now,
      socketIds: new Set(),
    };
  }

  private pickAccentId(room: InternalRoom, requested?: string): string {
    if (requested && VALID_ACCENT_IDS.has(requested)) {
      return requested;
    }
    const used = new Set(Array.from(room.players.values()).map((p) => p.accentId));
    const unused = SEAT_ACCENTS.find((a) => !used.has(a.id));
    if (unused) return unused.id;
    return SEAT_ACCENTS[room.players.size % SEAT_ACCENTS.length]!.id;
  }

  private pickAvatarId(room: InternalRoom, requested?: PlayerAvatarId): PlayerAvatarId {
    if (requested && VALID_AVATAR_IDS.has(requested)) {
      return requested;
    }
    const used = new Set(Array.from(room.players.values()).map((p) => p.avatarId));
    const unused = PLAYER_AVATARS.find((a) => !used.has(a.id));
    if (unused) return unused.id;
    return PLAYER_AVATARS[room.players.size % PLAYER_AVATARS.length]!.id;
  }

  private findAutoSeat(room: InternalRoom): SeatPosition | null {
    const seated = Array.from(room.players.values()).filter((p) => p.seat !== null);
    if (seated.length >= MAX_SEATED_PLAYERS) {
      return null;
    }

    const edgeOrder: TableEdge[] = ['south', 'north', 'west', 'east'];
    let bestEdge: TableEdge | null = null;
    let bestCount = Number.POSITIVE_INFINITY;

    for (const edge of edgeOrder) {
      const count = seated.filter((p) => p.seat?.edge === edge).length;
      if (count < EDGE_CAPACITY[edge] && count < bestCount) {
        bestCount = count;
        bestEdge = edge;
      }
    }

    if (!bestEdge) return null;
    return { edge: bestEdge, slot: bestCount };
  }

  private repackEdgeSlots(room: InternalRoom, edge: TableEdge): void {
    const onEdge = Array.from(room.players.values())
      .filter((p) => p.seat?.edge === edge)
      .sort((a, b) => a.seat!.slot - b.seat!.slot || a.joinedAt - b.joinedAt);

    onEdge.forEach((player, index) => {
      player.seat = { edge, slot: index };
    });
  }

  private findPlayerByToken(room: InternalRoom, token: string): InternalPlayer | undefined {
    for (const player of room.players.values()) {
      if (player.token === token) return player;
    }
    return undefined;
  }

  private listRoomSavedGames(roomCode: string): SavedGameSummary[] {
    return this.database.listSavedGames(roomCode).map((row) => {
      let playerNames: string[] = [];
      try {
        const parsed = JSON.parse(row.playerNamesJson) as unknown;
        if (Array.isArray(parsed)) {
          playerNames = parsed.filter((n): n is string => typeof n === 'string');
        }
      } catch {
        // Ignore malformed names JSON
      }
      return {
        id: row.id,
        roomCode: row.roomCode,
        label: row.label,
        gameId: row.gameId,
        playerNames,
        createdAt: row.createdAt,
      };
    });
  }

  private listRoomHistory(roomCode: string): SessionHistoryEntry[] {
    return this.database.listSessionHistory(roomCode).map((row) => {
      let standings: SessionStanding[] = [];
      try {
        const parsed = JSON.parse(row.standingsJson) as unknown;
        if (Array.isArray(parsed)) {
          standings = parsed.filter(
            (s): s is SessionStanding =>
              Boolean(s && typeof s === 'object' && typeof (s as SessionStanding).name === 'string'),
          );
        }
      } catch {
        // Ignore malformed standings JSON
      }
      return {
        id: row.id,
        roomCode: row.roomCode,
        gameId: row.gameId,
        winnerName: row.winnerName,
        standings,
        playedAt: row.playedAt,
      };
    });
  }

  private appendRoomHistoryEntry(
    room: InternalRoom,
    explicitWinnerName: string | null,
    overrideStandings?: SessionStanding[],
  ): void {
    const scores = room.tabletop.getScores();
    const chips = room.tabletop.getChips();
    const gameId = room.tabletop.getActiveGameId();
    const hasChipValues = Object.values(chips).some((v) => v !== 0);

    const standings: SessionStanding[] =
      overrideStandings ??
      Array.from(room.players.values())
        .map((p) => ({
          playerId: p.id,
          name: p.name,
          score: gameId === 'texas-holdem' && hasChipValues ? (chips[p.id] ?? 0) : (scores[p.id] ?? 0),
          accentId: p.accentId,
        }))
        .sort((a, b) => b.score - a.score);

    const winnerName =
      explicitWinnerName?.trim() ||
      (standings.length > 0 && standings[0]!.score > 0 ? standings[0]!.name : null);

    this.database.appendSessionHistory({
      id: `hist_${crypto.randomBytes(8).toString('hex')}`,
      roomCode: room.code,
      gameId,
      winnerName,
      standingsJson: JSON.stringify(standings),
      playedAt: Date.now(),
    });
  }

  private maybeAutoRecordLudoWinner(room: InternalRoom): boolean {
    const winner = room.tabletop.getLudoWinnerInfo();
    if (!winner) return false;
    const outcomeKey = `ludo:${room.tabletop.getRoundNumber()}:${winner.winnerPlayerId ?? winner.winnerCorner ?? 'win'}`;
    if (room.lastRecordedOutcomeKey === outcomeKey) return false;
    room.lastRecordedOutcomeKey = outcomeKey;

    const winnerPlayer = winner.winnerPlayerId
      ? room.players.get(winner.winnerPlayerId)
      : undefined;
    const winnerName = winnerPlayer
      ? winnerPlayer.name
      : winner.winnerCorner !== null
        ? `Corner ${winner.winnerCorner + 1}`
        : null;

    const standings: SessionStanding[] = Array.from(room.players.values())
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        score: p.id === winner.winnerPlayerId ? 1 : 0,
        accentId: p.accentId,
      }))
      .sort((a, b) => b.score - a.score);

    this.appendRoomHistoryEntry(room, winnerName, standings);
    return true;
  }

  private maybeAutoRecordYahtzeeWinner(room: InternalRoom): boolean {
    const info = room.tabletop.getYahtzeeWinnerInfo();
    if (!info || !info.finished) return false;
    const outcomeKey = `yahtzee:${room.tabletop.getRoundNumber()}:${info.winnerPlayerIds.join(',')}`;
    if (room.lastRecordedOutcomeKey === outcomeKey) return false;
    room.lastRecordedOutcomeKey = outcomeKey;

    const standings: SessionStanding[] = Object.entries(info.totals)
      .map(([pid, totals]) => {
        const player = room.players.get(pid);
        return {
          playerId: player?.id ?? null,
          name: player?.name ?? (pid === 'solo' ? 'Solo' : pid),
          score: totals.grandTotal,
          accentId: player?.accentId,
        };
      })
      .sort((a, b) => b.score - a.score);

    const winnerName = info.winnerPlayerIds
      .map((pid) => room.players.get(pid)?.name ?? (pid === 'solo' ? 'Solo' : pid))
      .join(' & ');

    this.appendRoomHistoryEntry(room, winnerName || null, standings);
    return true;
  }

  private maybeAutoRecordWordAgentsWinner(room: InternalRoom): boolean {
    const info = room.tabletop.getWordAgentsWinnerInfo();
    if (!info || !info.winnerTeam) return false;
    const outcomeKey = `word-agents:${room.tabletop.getRoundNumber()}:${info.winnerTeam}`;
    if (room.lastRecordedOutcomeKey === outcomeKey) return false;
    room.lastRecordedOutcomeKey = outcomeKey;

    const standings: SessionStanding[] = Array.from(room.players.values())
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        score: info.teams[p.id] === info.winnerTeam ? 1 : 0,
        accentId: p.accentId,
      }))
      .sort((a, b) => b.score - a.score);

    const teamLabel = info.winnerTeam === 'red' ? 'Red Team' : 'Blue Team';
    this.appendRoomHistoryEntry(room, teamLabel, standings);
    return true;
  }

  private maybeAutoRecordTileRummyWinner(room: InternalRoom): boolean {
    const info = room.tabletop.getTileRummyWinnerInfo();
    if (!info || !info.winnerPlayerId) return false;
    const outcomeKey = `tile-rummy:${room.tabletop.getRoundNumber()}:${info.winnerPlayerId}`;
    if (room.lastRecordedOutcomeKey === outcomeKey) return false;
    room.lastRecordedOutcomeKey = outcomeKey;

    const winnerPlayer = room.players.get(info.winnerPlayerId);
    const standings: SessionStanding[] = Array.from(room.players.values())
      .map((p) => ({
        playerId: p.id,
        name: p.name,
        score: info.scores[p.id] ?? 0,
        accentId: p.accentId,
      }))
      .sort((a, b) => b.score - a.score);

    this.appendRoomHistoryEntry(room, winnerPlayer?.name ?? null, standings);
    return true;
  }

  private maybeAutoRecordSkyjoWinner(room: InternalRoom): boolean {
    const info = room.tabletop.getSkyjoWinnerInfo();
    if (!info || !info.finished || info.winnerPlayerIds.length === 0) return false;
    const outcomeKey = `skyjo:${room.tabletop.getRoundNumber()}:${info.winnerPlayerIds.join(',')}`;
    if (room.lastRecordedOutcomeKey === outcomeKey) return false;
    room.lastRecordedOutcomeKey = outcomeKey;

    const order = Object.keys(info.totalScores);
    const standings: SessionStanding[] = order
      .map((pid) => {
        const player = room.players.get(pid);
        return {
          playerId: player?.id ?? null,
          name: player?.name ?? (pid === 'solo' ? 'Solo' : pid),
          score: info.totalScores[pid] ?? 0,
          accentId: player?.accentId,
        };
      })
      .sort((a, b) => a.score - b.score);

    const winnerName = info.winnerPlayerIds
      .map((pid) => room.players.get(pid)?.name ?? (pid === 'solo' ? 'Solo' : pid))
      .join(' & ');

    this.appendRoomHistoryEntry(room, winnerName || null, standings);
    return true;
  }

  private serializePublicRoom(room: InternalRoom): RoomState {
    return buildPublicRoom(
      room,
      this.listRoomSavedGames(room.code),
      this.listRoomHistory(room.code),
    );
  }

  private persistRoom(room: InternalRoom): void {
    const payload = serializePersistedRoom(room);
    this.database.saveRoomSnapshot(room.code, JSON.stringify(payload), room.updatedAt);
  }

  private restoreFromDatabase(): void {
    const snapshots = this.database.loadAllRoomSnapshots();
    for (const snap of snapshots) {
      try {
        const room = hydratePersistedRoom(snap.stateJson, this.extraPacks);
        this.rooms.set(room.code, room);
      } catch {
        // Ignore corrupted snapshot rows rather than crashing boot
      }
    }
  }
}

export { TABLE_EDGES };
