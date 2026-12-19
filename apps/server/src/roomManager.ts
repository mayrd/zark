import crypto from 'node:crypto';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  PLAYER_AVATARS,
  PLAYER_AVATAR_IDS,
  SEAT_ACCENTS,
  TABLE_EDGES,
  createDefaultTvDisplay,
  extractInitials,
  normalizeAvatarId,
  normalizeLocale,
  normalizeRoomCode,
  type CardBackStyle,
  type CardLiveMovedEvent,
  type DeckPreset,
  type DeviceRole,
  type GamePackId,
  type LudoPosition,
  type PlayerAvatarId,
  type RoomActionResponse,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type RoomLookupResponse,
  type RoomPhase,
  type RoomPlayer,
  type RoomSessionResponse,
  type RoomState,
  type SeatPosition,
  type SupportedLocale,
  type TableEdge,
  type TabletopActionResponse,
  type TabletopClientState,
  type TvDisplaySettings,
  type TvDisplayUpdatePayload,
  type TvOverlayKind,
  type TvThemeId,
} from '@zark/shared';
import type { ZarkDatabase } from './db.js';
import { TabletopEngine, type PersistedTabletopState } from './tabletopEngine.js';
import { generateWordPairCode } from './wordCodes.js';

interface InternalPlayer extends RoomPlayer {
  token: string;
  socketIds: Set<string>;
}

interface InternalRoom {
  code: string;
  locale: SupportedLocale;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  players: Map<string, InternalPlayer>;
  tableSocketIds: Set<string>;
  tabletop: TabletopEngine;
  tvDisplay: TvDisplaySettings;
  tvPairCode: string | null;
}

interface PersistedRoomPayload {
  code: string;
  locale?: SupportedLocale;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  players: Array<{
    id: string;
    token: string;
    name: string;
    initials: string;
    accentId: string;
    avatarId?: PlayerAvatarId;
    seat: SeatPosition | null;
    joinedAt: number;
  }>;
  tabletop?: PersistedTabletopState;
  tvDisplay?: Partial<TvDisplaySettings>;
}

export interface SocketBinding {
  code: string;
  role: DeviceRole;
  playerId?: string;
}

const VALID_ACCENT_IDS = new Set(SEAT_ACCENTS.map((a) => a.id));
const VALID_AVATAR_IDS = new Set<string>(PLAYER_AVATAR_IDS);
const VALID_TV_THEMES = new Set<TvThemeId>(['walnut', 'sunlit', 'midnight']);
const VALID_TV_OVERLAYS = new Set<TvOverlayKind>(['none', 'qr', 'scoreboard']);

function clampScale(value: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

function sanitizeTvDisplay(
  raw: Partial<TvDisplaySettings> | undefined,
  fallbackLocale: SupportedLocale,
): TvDisplaySettings {
  const base = createDefaultTvDisplay(fallbackLocale, false);
  if (!raw) return base;
  return {
    cleanMode: typeof raw.cleanMode === 'boolean' ? raw.cleanMode : base.cleanMode,
    theme: raw.theme && VALID_TV_THEMES.has(raw.theme) ? raw.theme : base.theme,
    locale: raw.locale ? normalizeLocale(raw.locale) : base.locale,
    itemScale:
      typeof raw.itemScale === 'number' && Number.isFinite(raw.itemScale)
        ? clampScale(raw.itemScale, 0.75, 2.0)
        : base.itemScale,
    textScale:
      typeof raw.textScale === 'number' && Number.isFinite(raw.textScale)
        ? clampScale(raw.textScale, 0.85, 1.6)
        : base.textScale,
    fourColorSuits:
      typeof raw.fourColorSuits === 'boolean' ? raw.fourColorSuits : base.fourColorSuits,
    flatTableRotate:
      typeof raw.flatTableRotate === 'boolean' ? raw.flatTableRotate : base.flatTableRotate,
    muted: typeof raw.muted === 'boolean' ? raw.muted : base.muted,
    activeOverlay:
      raw.activeOverlay && VALID_TV_OVERLAYS.has(raw.activeOverlay)
        ? raw.activeOverlay
        : base.activeOverlay,
    revision:
      typeof raw.revision === 'number' && Number.isInteger(raw.revision) && raw.revision >= 0
        ? raw.revision
        : base.revision,
  };
}

function sanitizePlayerName(raw?: string): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketBindings = new Map<string, SocketBinding>();
  private readonly tvPairCodeToRoomCode = new Map<string, string>();

  constructor(private readonly database: ZarkDatabase) {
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
      tabletop: new TabletopEngine(),
      tvDisplay: createDefaultTvDisplay(locale, passiveTv),
      tvPairCode: null,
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
    if (phase === 'tabletop' && !room.tabletop.hasCards()) {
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
    room.tabletop.setupGame(gameId, seatedPlayerIds, { resetMatchState: true });
    this.syncTvPairCode(room);
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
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

    ctx.room.tabletop.newRound(this.getSeatedPlayerIds(ctx.room));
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

  moveLudoPawn(socketId: string, pawnId: string): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.moveLudoPawn(pawnId, this.getSeatedPlayerIds(ctx.room));
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
  }

  dragLudoPawn(
    socketId: string,
    pawnId: string,
    target: LudoPosition,
  ): { code?: string; result: TabletopActionResponse } {
    const ctx = this.resolveRoom(socketId);
    if (!ctx) return { result: { ok: false, error: 'NOT_IN_ROOM' } };

    const result = ctx.room.tabletop.dragLudoPawn(pawnId, target, ctx.binding.playerId ?? null);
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
    );
    if (result.ok) {
      ctx.room.updatedAt = Date.now();
      this.persistRoom(ctx.room);
    }
    return { code: ctx.room.code, result };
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

  private serializePublicRoom(room: InternalRoom): RoomState {
    const players: RoomPlayer[] = Array.from(room.players.values())
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((p) => ({
        id: p.id,
        name: p.name,
        initials: p.initials,
        accentId: p.accentId,
        avatarId: p.avatarId ?? 'fox',
        seat: p.seat ? { ...p.seat } : null,
        presence: p.presence,
        joinedAt: p.joinedAt,
      }));

    return {
      code: room.code,
      locale: room.locale,
      phase: room.phase,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      players,
      tableScreenCount: room.tableSocketIds.size,
      tvDisplay: { ...room.tvDisplay },
      tvPairCode: room.tvPairCode,
    };
  }

  private persistRoom(room: InternalRoom): void {
    const payload: PersistedRoomPayload = {
      code: room.code,
      locale: room.locale,
      phase: room.phase,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        token: p.token,
        name: p.name,
        initials: p.initials,
        accentId: p.accentId,
        avatarId: p.avatarId,
        seat: p.seat,
        joinedAt: p.joinedAt,
      })),
      tabletop: room.tabletop.serialize(),
      tvDisplay: { ...room.tvDisplay },
    };
    this.database.saveRoomSnapshot(room.code, JSON.stringify(payload), room.updatedAt);
  }

  private restoreFromDatabase(): void {
    const snapshots = this.database.loadAllRoomSnapshots();
    for (const snap of snapshots) {
      try {
        const parsed = JSON.parse(snap.stateJson) as PersistedRoomPayload;
        const locale = normalizeLocale(parsed.locale);
        const players = new Map<string, InternalPlayer>();
        for (const p of parsed.players) {
          players.set(p.id, {
            id: p.id,
            token: p.token,
            name: p.name,
            initials: p.initials,
            accentId: p.accentId,
            avatarId: normalizeAvatarId(p.avatarId),
            seat: p.seat,
            presence: 'away',
            joinedAt: p.joinedAt,
            socketIds: new Set(),
          });
        }
        this.rooms.set(parsed.code, {
          code: parsed.code,
          locale,
          phase: parsed.phase,
          createdAt: parsed.createdAt,
          updatedAt: parsed.updatedAt,
          players,
          tableSocketIds: new Set(),
          tabletop: new TabletopEngine(parsed.tabletop),
          tvDisplay: sanitizeTvDisplay(parsed.tvDisplay, locale),
          tvPairCode: null,
        });
      } catch {
        // Ignore corrupted snapshot rows rather than crashing boot
      }
    }
  }
}

export { TABLE_EDGES };
