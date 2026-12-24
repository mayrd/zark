import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import {
  GAME_PACKS,
  ZARK_VERSION,
  type ClientToServerEvents,
  type DiagnosticsPongPayload,
  type HealthResponse,
  type RoomLookupResponse,
  type ServerPublicConfig,
  type ServerToClientEvents,
  type ThrowAimUpdatedEvent,
} from '@zark/shared';
import type { ServerConfig } from './config.js';
import { loadCustomGamePacks } from './customPacks.js';
import { initDatabase, type ZarkDatabase } from './db.js';
import { SlidingWindowRateLimiter } from './rateLimiter.js';
import { RoomManager } from './roomManager.js';

function verifyLobbyPin(expectedPin: string, providedPin: string | undefined): boolean {
  const expectedDigest = crypto.createHash('sha256').update(expectedPin, 'utf8').digest();
  const providedDigest = crypto.createHash('sha256').update((providedPin ?? '').trim(), 'utf8').digest();
  return crypto.timingSafeEqual(expectedDigest, providedDigest);
}

export interface ZarkApp {
  fastify: FastifyInstance;
  io: SocketIOServer<ClientToServerEvents, ServerToClientEvents>;
  database: ZarkDatabase;
  roomManager: RoomManager;
  start: () => Promise<string>;
  stop: () => Promise<void>;
}

export async function createZarkApp(config: ServerConfig): Promise<ZarkApp> {
  const database = initDatabase(config.dataDir);
  const customPacks = loadCustomGamePacks(config.dataDir);
  const roomManager = new RoomManager(database, customPacks);
  const roomRateLimiter = new SlidingWindowRateLimiter(30, 60_000);
  const httpRateLimiter = new SlidingWindowRateLimiter(60, 60_000);
  const normalizedLobbyPin = config.lobbyPin?.trim() || null;
  const startedAt = Date.now();

  const fastify = Fastify({
    logger: config.nodeEnv !== 'test',
    trustProxy: config.trustProxy,
  });

  fastify.addHook('onSend', async (_request, reply, payload) => {
    reply.header('X-Content-Type-Options', 'nosniff');
    reply.header('Referrer-Policy', 'same-origin');
    reply.header('X-Frame-Options', 'SAMEORIGIN');
    reply.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    return payload;
  });

  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(fastify.server, {
    path: '/socket.io',
    cors:
      config.nodeEnv === 'development'
        ? { origin: true, credentials: true }
        : undefined,
    pingInterval: 20_000,
    pingTimeout: 25_000,
  });

  const broadcastTabletop = (roomCode: string): void => {
    const targetIds = new Set<string>(roomManager.getRoomSocketIds(roomCode));
    const roomSockets = io.sockets.adapter.rooms.get(roomCode);
    if (roomSockets) {
      for (const sockId of roomSockets) {
        targetIds.add(sockId);
      }
    }
    for (const sockId of targetIds) {
      const targetSocket = io.sockets.sockets.get(sockId);
      if (!targetSocket) continue;
      const projected = roomManager.getTabletopStateForSocket(sockId);
      if (projected) {
        targetSocket.emit('tabletop:state', projected);
      }
    }
  };

  const emitTabletopToSocket = (socketId: string): void => {
    const targetSocket = io.sockets.sockets.get(socketId);
    if (!targetSocket) return;
    const projected = roomManager.getTabletopStateForSocket(socketId);
    if (projected) {
      targetSocket.emit('tabletop:state', projected);
    }
  };

  const activeAimBySocket = new Map<string, { code: string; event: ThrowAimUpdatedEvent }>();

  const clearSocketAim = (socketId: string): void => {
    const entry = activeAimBySocket.get(socketId);
    if (!entry) return;
    activeAimBySocket.delete(socketId);
    io.to(entry.code).emit('tabletop:aim_updated', { ...entry.event, active: false });
  };

  const clearRoomAims = (roomCode: string): void => {
    for (const [sockId, entry] of activeAimBySocket.entries()) {
      if (entry.code === roomCode) {
        activeAimBySocket.delete(sockId);
        io.to(entry.code).emit('tabletop:aim_updated', { ...entry.event, active: false });
      }
    }
  };

  const ttlMs = config.roomTtlMinutes * 60_000;
  const sweepTimer = setInterval(() => {
    const expired = roomManager.sweepExpiredRooms(ttlMs);
    for (const code of expired) {
      io.to(code).emit('room:closed', { code, reason: 'expired' });
    }
    roomRateLimiter.prune();
    httpRateLimiter.prune();
  }, 60_000);
  sweepTimer.unref();

  const getClientIp = (socket: {
    handshake: { headers: Record<string, string | string[] | undefined>; address: string };
  }): string => {
    if (config.trustProxy) {
      const forwarded = socket.handshake.headers['x-forwarded-for'];
      if (typeof forwarded === 'string' && forwarded.length > 0) {
        return forwarded.split(',')[0]!.trim();
      }
    }
    return socket.handshake.address;
  };

  io.on('connection', (socket) => {
    const broadcastCount = () => {
      io.emit('diagnostics:clients', io.engine.clientsCount);
    };

    broadcastCount();

    socket.on('diagnostics:ping', (payload, ack) => {
      const response: DiagnosticsPongPayload = {
        clientTimestamp: payload.clientTimestamp,
        serverTimestamp: Date.now(),
        seq: payload.seq,
        message: payload.message,
        socketId: socket.id,
        connectedClients: io.engine.clientsCount,
      };
      if (typeof ack === 'function') {
        ack(response);
      }
      socket.emit('diagnostics:pong', response);
    });

    socket.on('room:create', (payload, ack) => {
      const ip = getClientIp(socket);
      if (config.nodeEnv !== 'test' && !roomRateLimiter.allow(`create:${ip}`)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }

      if (normalizedLobbyPin && !verifyLobbyPin(normalizedLobbyPin, payload.lobbyPin)) {
        ack?.({ ok: false, error: 'INVALID_LOBBY_PIN' });
        return;
      }

      const previousBinding = roomManager.getSocketBinding(socket.id);
      const result = roomManager.createRoom(socket.id, payload);

      if (previousBinding && previousBinding.code !== (result.ok ? result.room.code : '')) {
        void socket.leave(previousBinding.code);
        const prevRoom = roomManager.getPublicState(previousBinding.code);
        if (prevRoom) {
          io.to(previousBinding.code).emit('room:state', prevRoom);
          broadcastTabletop(previousBinding.code);
        }
      }

      if (result.ok) {
        void socket.join(result.room.code);
        emitTabletopToSocket(socket.id);
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:join', (payload, ack) => {
      const ip = getClientIp(socket);
      if (config.nodeEnv !== 'test' && !roomRateLimiter.allow(`join:${ip}`)) {
        ack?.({ ok: false, error: 'RATE_LIMITED' });
        return;
      }

      const previousBinding = roomManager.getSocketBinding(socket.id);
      const result = roomManager.joinRoom(socket.id, payload);

      if (previousBinding && previousBinding.code !== (result.ok ? result.room.code : '')) {
        void socket.leave(previousBinding.code);
        const prevRoom = roomManager.getPublicState(previousBinding.code);
        if (prevRoom) {
          io.to(previousBinding.code).emit('room:state', prevRoom);
          broadcastTabletop(previousBinding.code);
        }
      }

      if (result.ok) {
        void socket.join(result.room.code);
        broadcastTabletop(result.room.code);
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:claim_seat', (payload, ack) => {
      const result = roomManager.claimSeat(socket.id, payload.edge, payload.playerId);
      if (result.ok) {
        if (result.room.phase === 'tabletop') {
          broadcastTabletop(result.room.code);
        }
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:leave_seat', (payload, ack) => {
      const result = roomManager.leaveSeat(socket.id, payload.playerId);
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
        if (result.tabletopChanged) {
          broadcastTabletop(result.room.code);
        }
        ack?.({ ok: true, room: result.room });
        return;
      }
      ack?.(result);
    });

    socket.on('room:update_profile', (payload, ack) => {
      const result = roomManager.updateProfile(socket.id, payload);
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:remove_player', (payload, ack) => {
      const result = roomManager.removePlayer(socket.id, payload.playerId);
      if (result.ok) {
        for (const evictedSocketId of result.evictedSocketIds ?? []) {
          const evictedSocket = io.sockets.sockets.get(evictedSocketId);
          if (evictedSocket) {
            evictedSocket.emit('room:removed', {
              code: result.room.code,
              reason: 'removed_by_table',
            });
            void evictedSocket.leave(result.room.code);
          }
        }
        io.to(result.room.code).emit('room:state', result.room);
        if (result.tabletopChanged) {
          broadcastTabletop(result.room.code);
        }
        ack?.({ ok: true, room: result.room });
        return;
      }
      ack?.(result);
    });

    socket.on('room:set_phase', (payload, ack) => {
      const result = roomManager.setPhase(socket.id, payload.phase);
      if (result.ok) {
        broadcastTabletop(result.room.code);
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:launch_game', (payload, ack) => {
      const result = roomManager.launchGame(socket.id, payload.gameId);
      if (result.ok) {
        broadcastTabletop(result.room.code);
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:update_tv_display', (payload, ack) => {
      const result = roomManager.updateTvDisplay(socket.id, payload);
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('tv:claim', (payload, ack) => {
      const result = roomManager.claimTvByPairCode(socket.id, payload.pairCode);
      if (result.ok) {
        for (const movedSocketId of result.movedSocketIds ?? []) {
          const tvSocket = io.sockets.sockets.get(movedSocketId);
          if (tvSocket) {
            if (result.oldRoomCode) {
              void tvSocket.leave(result.oldRoomCode);
            }
            void tvSocket.join(result.room.code);
            tvSocket.emit('tv:linked', { room: result.room, role: 'table' });
            emitTabletopToSocket(movedSocketId);
          }
        }
        io.to(result.room.code).emit('room:state', result.room);
        ack?.({ ok: true, room: result.room });
        return;
      }
      ack?.(result);
    });

    socket.on('room:save_game', (payload, ack) => {
      const result = roomManager.saveGame(socket.id, payload?.label ?? '');
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:load_saved_game', (payload, ack) => {
      const result = roomManager.loadSavedGame(socket.id, payload?.saveId ?? '');
      if (result.ok) {
        broadcastTabletop(result.room.code);
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:delete_saved_game', (payload, ack) => {
      const result = roomManager.deleteSavedGame(socket.id, payload?.saveId ?? '');
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:record_history', (payload, ack) => {
      const result = roomManager.recordSessionHistory(socket.id, payload?.winnerName);
      if (result.ok) {
        io.to(result.room.code).emit('room:state', result.room);
      }
      ack?.(result);
    });

    socket.on('room:leave', (ack) => {
      clearSocketAim(socket.id);
      const left = roomManager.leaveRoom(socket.id);
      if (left) {
        void socket.leave(left.code);
        io.to(left.code).emit('room:state', left.room);
        if (left.tabletopChanged) {
          broadcastTabletop(left.code);
        }
      }
      ack?.({ ok: true });
    });

    // --- Milestone 2 & 3 Tabletop Socket.IO Events ---

    socket.on('tabletop:sync', (ack) => {
      const projected = roomManager.getTabletopStateForSocket(socket.id);
      if (!projected) {
        ack?.({ ok: false, error: 'NOT_IN_ROOM' });
        return;
      }
      socket.emit('tabletop:state', projected);
      ack?.({ ok: true });
    });

    socket.on('tabletop:spawn_deck', (payload, ack) => {
      const { code, result } = roomManager.spawnDeck(socket.id, payload.preset, payload.backStyle);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:new_round', (ack) => {
      const { code, result } = roomManager.newRound(socket.id);
      if (result.ok && code) {
        clearRoomAims(code);
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('tabletop:deal', (payload, ack) => {
      const { code, result } = roomManager.dealCards(socket.id, payload.countPerPlayer);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:shuffle', (ack) => {
      const { code, result } = roomManager.shuffleDeck(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:recall_all', (ack) => {
      const { code, result } = roomManager.recallAllCards(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:drag_start', (payload, ack) => {
      const { code, event, result } = roomManager.startCardDrag(socket.id, payload.cardId);
      if (result.ok && code && event) {
        socket.to(code).emit('tabletop:card_moved', event);
      }
      ack?.(result);
    });

    socket.on('tabletop:drag_move', (payload) => {
      const moved = roomManager.moveCardDrag(socket.id, payload.cardId, payload.x, payload.y);
      if (moved) {
        socket.to(moved.code).volatile.emit('tabletop:card_moved', moved.event);
      }
    });

    socket.on('tabletop:drag_end', (payload, ack) => {
      const { code, result } = roomManager.endCardDrag(
        socket.id,
        payload.cardId,
        payload.x,
        payload.y,
        payload.rotation,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:flip_card', (payload, ack) => {
      const { code, result } = roomManager.flipCard(socket.id, payload.cardId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:send_to_community', (payload, ack) => {
      clearSocketAim(socket.id);
      const { code, result } = roomManager.sendToCommunity(
        socket.id,
        payload.cardIds,
        payload.xHint,
        payload.yHint,
        payload.rotateToSeat,
        {
          x: payload.targetX,
          y: payload.targetY,
          zoneId: payload.targetZoneId,
        },
        payload.faceUp,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:aim_preview', (payload) => {
      const built = roomManager.buildThrowAimEvent(socket.id, payload);
      if (!built) return;
      if (built.event.active) {
        activeAimBySocket.set(socket.id, built);
        socket.to(built.code).volatile.emit('tabletop:aim_updated', built.event);
      } else {
        activeAimBySocket.delete(socket.id);
        socket.to(built.code).emit('tabletop:aim_updated', built.event);
      }
    });

    socket.on('tabletop:pull_to_hand', (payload, ack) => {
      const { code, result } = roomManager.pullToHand(
        socket.id,
        payload.cardId,
        payload.targetPlayerId,
        payload.cardIds,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:pull_discard_pile', (payload, ack) => {
      const { code, result } = roomManager.pullDiscardPile(socket.id, payload?.targetPlayerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:reorder_hand', (payload, ack) => {
      const { result } = roomManager.reorderHand(socket.id, payload.orderedCardIds);
      if (result.ok) emitTabletopToSocket(socket.id);
      ack?.(result);
    });

    socket.on('tabletop:sort_hand', (ack) => {
      const { result } = roomManager.sortHand(socket.id);
      if (result.ok) emitTabletopToSocket(socket.id);
      ack?.(result);
    });

    socket.on('tabletop:advance_turn', (payload, ack) => {
      const { code, result } = roomManager.advanceTurn(socket.id, payload.playerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:reverse_direction', (ack) => {
      const { code, result } = roomManager.reverseDirection(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:bet_chips', (payload, ack) => {
      const { code, result } = roomManager.betChips(socket.id, payload.amount, payload.allIn);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:fold_hand', (ack) => {
      const { code, result } = roomManager.foldHand(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:check_turn', (ack) => {
      const { code, result } = roomManager.checkTurn(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:award_pot', (payload, ack) => {
      const { code, result } = roomManager.awardPot(socket.id, payload.winnerPlayerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:reset_chips', (payload, ack) => {
      const { code, result } = roomManager.resetChips(socket.id, payload.startingChips);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:deal_holdem_stage', (ack) => {
      const { code, result } = roomManager.dealHoldemStage(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:claim_trick', (payload, ack) => {
      const { code, result } = roomManager.claimTrick(socket.id, payload.winnerPlayerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:set_bid', (payload, ack) => {
      const { code, result } = roomManager.setBid(socket.id, payload.bid, payload.playerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:adjust_score', (payload, ack) => {
      const { code, result } = roomManager.adjustScore(
        socket.id,
        payload.playerId,
        payload.delta,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:set_team', (payload, ack) => {
      const { code, result } = roomManager.setPlayerTeam(
        socket.id,
        payload.playerId,
        payload.team,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:commit_wizard_round', (ack) => {
      const { code, result } = roomManager.commitWizardRound(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:roll_dice', (ack) => {
      const { code, result } = roomManager.rollDice(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:toggle_die_lock', (payload, ack) => {
      const { code, result } = roomManager.toggleDieLock(socket.id, payload.dieId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tabletop:set_dice_count', (payload, ack) => {
      const { code, result } = roomManager.setDiceCount(socket.id, payload.count);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('board:move_pawn', (payload, ack) => {
      const { code, result, roomChanged } = roomManager.moveLudoPawn(socket.id, payload.pawnId);
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('board:drag_pawn', (payload, ack) => {
      const { code, result, roomChanged } = roomManager.dragLudoPawn(
        socket.id,
        payload.pawnId,
        payload.target,
      );
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('yahtzee:score_category', (payload, ack) => {
      const { code, result, roomChanged } = roomManager.scoreYahtzeeCategory(
        socket.id,
        payload.category,
        payload.playerId,
      );
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('tile_rummy:draw_tile', (ack) => {
      const { code, result } = roomManager.drawTileRummyTile(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:discard_tile', (payload, ack) => {
      const { code, result } = roomManager.discardTileRummyTile(socket.id, payload.tileId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:draw_discard', (ack) => {
      const { code, result } = roomManager.drawTileRummyDiscard(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:play_meld', (payload, ack) => {
      const { code, result } = roomManager.playTileRummyMeld(socket.id, payload.tileIds);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:add_to_meld', (payload, ack) => {
      const tileIds =
        payload.tileIds && payload.tileIds.length > 0 ? payload.tileIds : (payload.tileId ?? '');
      const { code, result } = roomManager.addTileRummyToMeld(
        socket.id,
        tileIds,
        payload.meldId,
        payload.position,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:move_tile', (payload, ack) => {
      const { code, result } = roomManager.moveTileRummyTile(
        socket.id,
        payload.tileId,
        payload.fromMeldId,
        payload.toMeldId,
        payload.position,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:return_tile', (payload, ack) => {
      const { code, result } = roomManager.returnTileRummyTile(
        socket.id,
        payload.tileId,
        payload.fromMeldId,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:sort_rack', (payload, ack) => {
      const { code, result } = roomManager.sortTileRummyRack(socket.id, payload.mode);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:undo_turn', (ack) => {
      const { code, result } = roomManager.undoTileRummyTurn(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('tile_rummy:end_turn', (ack) => {
      const { code, result, roomChanged } = roomManager.endTileRummyTurn(socket.id);
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('skyjo:flip_card', (payload, ack) => {
      const { code, result, roomChanged } = roomManager.skyjoFlipCard(
        socket.id,
        payload.slotIndex,
      );
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('skyjo:draw_pile', (ack) => {
      const { code, result } = roomManager.skyjoDrawPile(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('skyjo:take_discard', (ack) => {
      const { code, result } = roomManager.skyjoTakeDiscard(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('skyjo:swap_slot', (payload, ack) => {
      const { code, result, roomChanged } = roomManager.skyjoSwapSlot(
        socket.id,
        payload.slotIndex,
      );
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('skyjo:discard_held', (ack) => {
      const { code, result, roomChanged } = roomManager.skyjoDiscardHeld(socket.id);
      if (result.ok && code) {
        if (roomChanged) {
          const room = roomManager.getPublicState(code);
          if (room) io.to(code).emit('room:state', room);
        }
        broadcastTabletop(code);
      }
      ack?.(result);
    });

    socket.on('skyjo:cancel_held', (ack) => {
      const { code, result } = roomManager.skyjoCancelHeld(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('skyjo:next_round', (ack) => {
      const { code, result } = roomManager.skyjoNextRound(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:draw_pile', (ack) => {
      const { code, result } = roomManager.ttrDrawPile(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:take_market', (payload, ack) => {
      const { code, result } = roomManager.ttrTakeMarket(socket.id, payload.slotIndex);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:discard_cards', (payload, ack) => {
      const { code, result } = roomManager.ttrDiscardCards(
        socket.id,
        payload.cardIds,
        payload.routeLength,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:take_discard', (ack) => {
      const { code, result } = roomManager.ttrTakeDiscard(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:shuffle_discard', (ack) => {
      const { code, result } = roomManager.ttrShuffleDiscard(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:refresh_market', (ack) => {
      const { code, result } = roomManager.ttrRefreshMarket(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:sort_hand', (ack) => {
      const { code, result } = roomManager.ttrSortHand(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:set_player_color', (payload, ack) => {
      const { code, result } = roomManager.ttrSetPlayerColor(
        socket.id,
        payload.color,
        payload.playerId,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:score_route', (payload, ack) => {
      const { code, result } = roomManager.ttrScoreRoute(
        socket.id,
        payload.routeLength,
        payload.playerId,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:adjust_score', (payload, ack) => {
      const { code, result } = roomManager.ttrAdjustScore(
        socket.id,
        payload.delta,
        payload.playerId,
      );
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:undo_score', (payload, ack) => {
      const { code, result } = roomManager.ttrUndoScore(socket.id, payload?.playerId);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('ttr:end_turn', (ack) => {
      const { code, result } = roomManager.ttrEndTurn(socket.id);
      if (result.ok && code) broadcastTabletop(code);
      ack?.(result);
    });

    socket.on('disconnect', () => {
      clearSocketAim(socket.id);
      const detached = roomManager.detachSocket(socket.id);
      if (detached) {
        io.to(detached.code).emit('room:state', detached.room);
        if (detached.tabletopChanged) {
          broadcastTabletop(detached.code);
        }
      }
      broadcastCount();
    });
  });

  fastify.get('/api/health', async (request): Promise<HealthResponse> => {
    const host =
      request.headers['x-forwarded-host'] ?? request.headers.host ?? `localhost:${config.port}`;
    const proto = request.protocol;
    const detectedOrigin = `${proto}://${Array.isArray(host) ? host[0] : host}`;

    return {
      status: 'ok',
      service: 'zark',
      version: ZARK_VERSION,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
      db: {
        status: 'connected',
        path: database.dbPath,
        schemaVersion: database.getSchemaVersion(),
      },
      proxy: {
        trustProxy: config.trustProxy,
        publicUrl: config.publicUrl,
        detectedOrigin,
      },
      connectedClients: io.engine.clientsCount,
      activeRooms: roomManager.getActiveRoomCount(),
    };
  });

  fastify.get('/api/config', async (): Promise<ServerPublicConfig> => {
    return {
      pinRequired: Boolean(normalizedLobbyPin),
      customPacks,
    };
  });

  fastify.get('/api/packs', async () => {
    return {
      builtIn: GAME_PACKS,
      custom: customPacks,
    };
  });

  fastify.get<{ Params: { code: string } }>(
    '/api/rooms/:code',
    async (request, reply): Promise<RoomLookupResponse | { error: string }> => {
      if (config.nodeEnv !== 'test' && !httpRateLimiter.allow(`lookup:${request.ip}`)) {
        reply.code(429);
        return { error: 'RATE_LIMITED' };
      }
      return roomManager.lookupRoom(request.params.code);
    },
  );

  const indexHtmlPath = path.join(config.staticDir, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const noCacheHeader = 'no-cache, no-store, must-revalidate';
    await fastify.register(fastifyStatic, {
      root: config.staticDir,
      prefix: '/',
      wildcard: false,
      cacheControl: false,
      setHeaders(res, filePath) {
        const normalized = filePath.replace(/\\/g, '/');
        const base = path.posix.basename(normalized);
        if (
          base === 'index.html' ||
          base === 'sw.js' ||
          base === 'registerSW.js' ||
          base === 'manifest.webmanifest'
        ) {
          res.setHeader('Cache-Control', noCacheHeader);
        } else if (normalized.includes('/assets/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });

    fastify.setNotFoundHandler((request, reply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/socket.io/')) {
        reply.code(404).send({ error: 'Not Found' });
        return;
      }
      reply.header('Cache-Control', noCacheHeader);
      return reply.sendFile('index.html');
    });
  }

  return {
    fastify,
    io,
    database,
    roomManager,
    start: async () => {
      const address = await fastify.listen({ port: config.port, host: config.host });
      return address;
    },
    stop: async () => {
      clearInterval(sweepTimer);
      await io.close();
      await fastify.close();
      database.close();
    },
  };
}
