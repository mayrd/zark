import crypto from 'node:crypto';
import {
  EDGE_CAPACITY,
  MAX_SEATED_PLAYERS,
  SEAT_ACCENTS,
  TABLE_EDGES,
  extractInitials,
  normalizeRoomCode,
  type DeviceRole,
  type RoomActionResponse,
  type RoomCreatePayload,
  type RoomJoinPayload,
  type RoomLookupResponse,
  type RoomPhase,
  type RoomPlayer,
  type RoomSessionResponse,
  type RoomState,
  type SeatPosition,
  type TableEdge,
} from '@zark/shared';
import type { ZarkDatabase } from './db.js';
import { generateWordPairCode } from './wordCodes.js';

interface InternalPlayer extends RoomPlayer {
  token: string;
  socketIds: Set<string>;
}

interface InternalRoom {
  code: string;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  players: Map<string, InternalPlayer>;
  tableSocketIds: Set<string>;
}

interface PersistedRoomPayload {
  code: string;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  players: Array<{
    id: string;
    token: string;
    name: string;
    initials: string;
    accentId: string;
    seat: SeatPosition | null;
    joinedAt: number;
  }>;
}

export interface SocketBinding {
  code: string;
  role: DeviceRole;
  playerId?: string;
}

const VALID_ACCENT_IDS = new Set(SEAT_ACCENTS.map((a) => a.id));

function sanitizePlayerName(raw?: string): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly socketBindings = new Map<string, SocketBinding>();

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

  createRoom(socketId: string, payload: RoomCreatePayload): RoomSessionResponse {
    // Detach socket from any prior room first
    this.detachSocket(socketId);

    const existingCodes = new Set(this.rooms.keys());
    const code = generateWordPairCode(existingCodes);
    const now = Date.now();

    const room: InternalRoom = {
      code,
      phase: 'lobby',
      createdAt: now,
      updatedAt: now,
      players: new Map(),
      tableSocketIds: new Set(),
    };

    if (payload.role === 'player') {
      const name = sanitizePlayerName(payload.playerName);
      if (!name) {
        return { ok: false, error: 'INVALID_NAME' };
      }

      const player = this.createPlayerRecord(room, name, payload.accentId, false, now);
      player.socketIds.add(socketId);
      room.players.set(player.id, player);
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

    // Center Table Screen creating a room
    room.tableSocketIds.add(socketId);
    this.rooms.set(code, room);
    this.socketBindings.set(socketId, { code, role: 'table' });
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

    // Detach socket from any previous room before binding to the new one
    this.detachSocket(socketId);

    const now = Date.now();
    room.updatedAt = now;

    if (payload.role === 'table') {
      room.tableSocketIds.add(socketId);
      this.socketBindings.set(socketId, { code: room.code, role: 'table' });
      this.persistRoom(room);
      return {
        ok: true,
        room: this.serializePublicRoom(room),
        role: 'table',
      };
    }

    // Player joining: first check if reconnecting with an existing persistent playerToken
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

        this.socketBindings.set(socketId, {
          code: room.code,
          role: 'player',
          playerId: existing.id,
        });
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

    // New player joining
    const name = sanitizePlayerName(payload.playerName);
    if (!name) {
      return { ok: false, error: 'INVALID_NAME' };
    }

    const player = this.createPlayerRecord(
      room,
      name,
      payload.accentId,
      Boolean(payload.spectate),
      now,
    );
    player.socketIds.add(socketId);
    room.players.set(player.id, player);

    this.socketBindings.set(socketId, {
      code: room.code,
      role: 'player',
      playerId: player.id,
    });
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

    // Already on that edge? No-op success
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

  leaveSeat(socketId: string, targetPlayerId?: string): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const playerId = targetPlayerId ?? binding.playerId;
    if (!playerId) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const player = room.players.get(playerId);
    if (!player) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const previousEdge = player.seat?.edge ?? null;
    player.seat = null;
    if (previousEdge) {
      this.repackEdgeSlots(room, previousEdge);
    }

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  updateProfile(
    socketId: string,
    updates: { name?: string; accentId?: string },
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

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  removePlayer(socketId: string, targetPlayerId: string): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    const target = room.players.get(targetPlayerId);
    if (!target) return { ok: false, error: 'PLAYER_NOT_FOUND' };

    const previousEdge = target.seat?.edge ?? null;
    for (const sockId of target.socketIds) {
      this.socketBindings.delete(sockId);
    }
    room.players.delete(targetPlayerId);
    if (previousEdge) {
      this.repackEdgeSlots(room, previousEdge);
    }

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  setPhase(socketId: string, phase: RoomPhase): RoomActionResponse {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return { ok: false, error: 'NOT_IN_ROOM' };

    const room = this.rooms.get(binding.code);
    if (!room) return { ok: false, error: 'ROOM_NOT_FOUND' };

    room.phase = phase;
    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { ok: true, room: this.serializePublicRoom(room) };
  }

  /**
   * Explicitly leaves the room (user tapped Leave Room).
   * Unlike a transient disconnect, leaving removes the player from the room.
   */
  leaveRoom(socketId: string): { code: string; room: RoomState } | null {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return null;

    this.socketBindings.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room) return null;

    if (binding.role === 'table') {
      room.tableSocketIds.delete(socketId);
    } else if (binding.playerId) {
      const player = room.players.get(binding.playerId);
      if (player) {
        const previousEdge = player.seat?.edge ?? null;
        player.socketIds.delete(socketId);
        if (player.socketIds.size === 0) {
          room.players.delete(binding.playerId);
          if (previousEdge) {
            this.repackEdgeSlots(room, previousEdge);
          }
        }
      }
    }

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { code: room.code, room: this.serializePublicRoom(room) };
  }

  /**
   * Transient socket disconnect (phone sleep, network drop, refresh).
   * Preserves player seat and marks player 'away' for seamless auto-reconnect.
   */
  detachSocket(socketId: string): { code: string; room: RoomState } | null {
    const binding = this.socketBindings.get(socketId);
    if (!binding) return null;

    this.socketBindings.delete(socketId);
    const room = this.rooms.get(binding.code);
    if (!room) return null;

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

    room.updatedAt = Date.now();
    this.persistRoom(room);
    return { code: room.code, room: this.serializePublicRoom(room) };
  }

  sweepExpiredRooms(ttlMs: number, now: number = Date.now()): string[] {
    const expiredCodes: string[] = [];
    for (const [code, room] of this.rooms.entries()) {
      const hasOnlinePlayer = Array.from(room.players.values()).some(
        (p) => p.presence === 'online',
      );
      const isIdle = room.tableSocketIds.size === 0 && !hasOnlinePlayer;
      if (isIdle && now - room.updatedAt > ttlMs) {
        this.rooms.delete(code);
        this.database.deleteRoomSnapshot(code);
        expiredCodes.push(code);
      }
    }
    return expiredCodes;
  }

  private createPlayerRecord(
    room: InternalRoom,
    name: string,
    requestedAccentId: string | undefined,
    spectate: boolean,
    now: number,
  ): InternalPlayer {
    const id = crypto.randomUUID();
    const token = crypto.randomBytes(16).toString('hex');
    const accentId = this.pickAccentId(room, requestedAccentId);
    const seat = spectate ? null : this.findAutoSeat(room);

    return {
      id,
      token,
      name,
      initials: extractInitials(name),
      accentId,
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

  /**
   * Auto-seats a joining player onto the least-crowded edge (balancing South -> North -> West -> East).
   * Returns null (spectator) if all 8 seats are already occupied.
   */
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
      .sort((a, b) => (a.seat!.slot - b.seat!.slot) || (a.joinedAt - b.joinedAt));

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
        seat: p.seat ? { ...p.seat } : null,
        presence: p.presence,
        joinedAt: p.joinedAt,
      }));

    return {
      code: room.code,
      phase: room.phase,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      players,
      tableScreenCount: room.tableSocketIds.size,
    };
  }

  private persistRoom(room: InternalRoom): void {
    const payload: PersistedRoomPayload = {
      code: room.code,
      phase: room.phase,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
      players: Array.from(room.players.values()).map((p) => ({
        id: p.id,
        token: p.token,
        name: p.name,
        initials: p.initials,
        accentId: p.accentId,
        seat: p.seat,
        joinedAt: p.joinedAt,
      })),
    };
    this.database.saveRoomSnapshot(room.code, JSON.stringify(payload), room.updatedAt);
  }

  private restoreFromDatabase(): void {
    const snapshots = this.database.loadAllRoomSnapshots();
    for (const snap of snapshots) {
      try {
        const parsed = JSON.parse(snap.stateJson) as PersistedRoomPayload;
        const players = new Map<string, InternalPlayer>();
        for (const p of parsed.players) {
          players.set(p.id, {
            id: p.id,
            token: p.token,
            name: p.name,
            initials: p.initials,
            accentId: p.accentId,
            seat: p.seat,
            presence: 'away',
            joinedAt: p.joinedAt,
            socketIds: new Set(),
          });
        }
        this.rooms.set(parsed.code, {
          code: parsed.code,
          phase: parsed.phase,
          createdAt: parsed.createdAt,
          updatedAt: parsed.updatedAt,
          players,
          tableSocketIds: new Set(),
        });
      } catch {
        // Ignore corrupted snapshot rows rather than crashing boot
      }
    }
  }
}

export { TABLE_EDGES };
