import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  RoomSessionResponse,
  ServerToClientEvents,
  TabletopActionResponse,
  TabletopClientState,
  ThrowAimUpdatedEvent,
} from '@zark/shared';
import { createZarkApp, type ZarkApp } from '../src/app.js';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(baseUrl: string): Promise<TestSocket> {
  const client: TestSocket = createClient(baseUrl, {
    transports: ['websocket'],
    forceNew: true,
  });
  return new Promise((resolve, reject) => {
    client.once('connect', () => resolve(client));
    client.once('connect_error', reject);
  });
}

function emitWithAck<T>(fn: (cb: (res: T) => void) => void): Promise<T> {
  return new Promise((resolve) => fn(resolve));
}

function nextTabletopState(socket: TestSocket): Promise<TabletopClientState> {
  return new Promise((resolve) => {
    socket.once('tabletop:state', resolve);
  });
}

function waitForTabletopState(
  socket: TestSocket,
  predicate: (state: TabletopClientState) => boolean,
  timeoutMs: number = 3000,
): Promise<TabletopClientState> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('tabletop:state', onState);
      reject(new Error('Timed out waiting for matching tabletop:state'));
    }, timeoutMs);

    const onState = (state: TabletopClientState) => {
      if (predicate(state)) {
        clearTimeout(timer);
        socket.off('tabletop:state', onState);
        resolve(state);
      }
    };

    socket.on('tabletop:state', onState);
  });
}

describe('Zark Milestone 2 — Tabletop Engine, Zero-Trust Projection & Gestures', () => {
  let app: ZarkApp;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createZarkApp({
      port: 0,
      host: '127.0.0.1',
      publicUrl: 'https://zark.example.com',
      trustProxy: true,
      dataDir: ':memory:',
      staticDir: '/nonexistent-static-dir',
      roomTtlMinutes: 480,
      nodeEnv: 'test',
    });
    baseUrl = await app.start();
  });

  afterAll(async () => {
    await app.stop();
  });

  it('enforces zero-trust visibility on deal, supports swipe-up (normal & face-down), double-tap flip, and swipe-down pull', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const p1Socket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1Joined = await emitWithAck<RoomSessionResponse>((cb) =>
        p1Socket.emit('room:join', { code, role: 'player', playerName: 'Alice' }, cb),
      );
      const p2Joined = await emitWithAck<RoomSessionResponse>((cb) =>
        p2Socket.emit('room:join', { code, role: 'player', playerName: 'Bob' }, cb),
      );
      if (!p1Joined.ok || !p2Joined.ok || !p1Joined.playerId || !p2Joined.playerId) {
        throw new Error('join failed');
      }

      // Launch tabletop -> auto-spawns 52 face-down cards and broadcasts to all 3 sockets
      const tableAfterLaunchP = nextTabletopState(tableSocket);
      const p1AfterLaunchP = nextTabletopState(p1Socket);
      const p2AfterLaunchP = nextTabletopState(p2Socket);
      await emitWithAck((cb) => tableSocket.emit('room:set_phase', { phase: 'tabletop' }, cb));
      const [tableAfterLaunch, p1AfterLaunch, p2AfterLaunch] = await Promise.all([
        tableAfterLaunchP,
        p1AfterLaunchP,
        p2AfterLaunchP,
      ]);

      expect(tableAfterLaunch.communityCards).toHaveLength(52);
      expect(tableAfterLaunch.drawPileCount).toBe(52);
      expect(p1AfterLaunch.myHand).toHaveLength(0);
      expect(p2AfterLaunch.myHand).toHaveLength(0);
      // Zero-trust: NO face data leaked for face-down cards
      expect(tableAfterLaunch.communityCards.every((c) => c.face === undefined)).toBe(true);

      // Deal 5 cards to each seated player
      const tDealP = nextTabletopState(tableSocket);
      const p1DealP = nextTabletopState(p1Socket);
      const p2DealP = nextTabletopState(p2Socket);

      const dealRes = await emitWithAck<TabletopActionResponse>((cb) =>
        tableSocket.emit('tabletop:deal', { countPerPlayer: 5 }, cb),
      );
      expect(dealRes.ok).toBe(true);

      const [tDeal, p1Deal, p2Deal] = await Promise.all([tDealP, p1DealP, p2DealP]);
      expect(tDeal.communityCards).toHaveLength(42);
      expect(tDeal.myHand).toHaveLength(0);
      expect(tDeal.handCounts[p1Joined.playerId]).toBe(5);
      expect(tDeal.handCounts[p2Joined.playerId]).toBe(5);

      expect(p1Deal.myHand).toHaveLength(5);
      expect(p2Deal.myHand).toHaveLength(5);

      // Zero-trust: Player 1 and Player 2 hold completely disjoint cards
      const p1Ids = new Set(p1Deal.myHand.map((c) => c.id));
      const p2Ids = new Set(p2Deal.myHand.map((c) => c.id));
      for (const id of p1Ids) {
        expect(p2Ids.has(id)).toBe(false);
      }

      // Ownership check: Player 2 cannot swipe up Player 1's card
      const p1FirstCard = p1Deal.myHand[0]!;
      const cheatRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p2Socket.emit('tabletop:send_to_community', { cardIds: [p1FirstCard.id] }, cb),
      );
      expect(cheatRes.ok).toBe(false);
      if (!cheatRes.ok) expect(cheatRes.error).toBe('NOT_CARD_OWNER');

      // Player 1 swipes up their first card face-up -> Table sees its exact suit & rank!
      const tableAfterPlayP = waitForTabletopState(tableSocket, (s) =>
        s.communityCards.some((c) => c.id === p1FirstCard.id),
      );
      const playRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p1Socket.emit('tabletop:send_to_community', { cardIds: [p1FirstCard.id], xHint: 0.2 }, cb),
      );
      expect(playRes.ok).toBe(true);

      const tableAfterPlay = await tableAfterPlayP;
      const playedCardOnTable = tableAfterPlay.communityCards.find((c) => c.id === p1FirstCard.id);
      expect(playedCardOnTable).toBeDefined();
      expect(playedCardOnTable!.faceUp).toBe(true);
      expect(playedCardOnTable!.face).toEqual(p1FirstCard.face);

      // Double-tap flip on Community Table hides the card face again!
      const tableAfterFlipP = waitForTabletopState(tableSocket, (s) => {
        const c = s.communityCards.find((card) => card.id === p1FirstCard.id);
        return Boolean(c && !c.faceUp);
      });
      const flipRes = await emitWithAck<TabletopActionResponse>((cb) =>
        tableSocket.emit('tabletop:flip_card', { cardId: p1FirstCard.id }, cb),
      );
      expect(flipRes.ok).toBe(true);
      const tableAfterFlip = await tableAfterFlipP;
      const flippedCard = tableAfterFlip.communityCards.find((c) => c.id === p1FirstCard.id);
      expect(flippedCard!.faceUp).toBe(false);
      expect(flippedCard!.face).toBeUndefined();

      // Player 2 double-taps a hand card to mark it face-down, then swipes it up -> lands face-down on table!
      const p2SecretCard = p2Deal.myHand[0]!;
      await emitWithAck((cb) => p2Socket.emit('tabletop:flip_card', { cardId: p2SecretCard.id }, cb));
      const tableAfterHiddenPlayP = waitForTabletopState(tableSocket, (s) =>
        s.communityCards.some((c) => c.id === p2SecretCard.id),
      );
      await emitWithAck((cb) =>
        p2Socket.emit('tabletop:send_to_community', { cardIds: [p2SecretCard.id] }, cb),
      );
      const tableAfterHiddenPlay = await tableAfterHiddenPlayP;
      const hiddenOnTable = tableAfterHiddenPlay.communityCards.find(
        (c) => c.id === p2SecretCard.id,
      );
      expect(hiddenOnTable!.faceUp).toBe(false);
      expect(hiddenOnTable!.face).toBeUndefined();

      // Swipe Down (Draw from top of draw pile with omitted cardId) -> lands face-up in Player 1's hand
      const p1AfterDrawP = waitForTabletopState(p1Socket, (s) => s.myHand.length === 5);
      const drawRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p1Socket.emit('tabletop:pull_to_hand', {}, cb),
      );
      expect(drawRes.ok).toBe(true);
      const p1AfterDraw = await p1AfterDrawP;
      expect(p1AfterDraw.myHand).toHaveLength(5); // 5 - 1 played + 1 drawn

      // Targeted Swipe Down from Center Table onto Player 2's dock -> transfers specific community card
      const p2AfterPullP = waitForTabletopState(p2Socket, (s) =>
        s.myHand.some((c) => c.id === p1FirstCard.id),
      );
      const pullSpecificRes = await emitWithAck<TabletopActionResponse>((cb) =>
        tableSocket.emit(
          'tabletop:pull_to_hand',
          { cardId: p1FirstCard.id, targetPlayerId: p2Joined.playerId },
          cb,
        ),
      );
      expect(pullSpecificRes.ok).toBe(true);
      const p2AfterPull = await p2AfterPullP;
      expect(p2AfterPull.myHand.some((c) => c.id === p1FirstCard.id)).toBe(true);
    } finally {
      tableSocket.disconnect();
      p1Socket.disconnect();
      p2Socket.disconnect();
    }
  });

  it('supports concurrent multi-pointer locks, rejects conflicting locks, and releases on disconnect', async () => {
    const s1 = await connectSocket(baseUrl);
    const s2 = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        s1.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      await emitWithAck((cb) => s2.emit('room:join', { code, role: 'table' }, cb));

      const stateP = nextTabletopState(s1);
      await emitWithAck((cb) => s1.emit('room:set_phase', { phase: 'tabletop' }, cb));
      const state = await stateP;

      const cardA = state.communityCards[0]!.id;
      const cardB = state.communityCards[1]!.id;

      // Both sockets lock two DIFFERENT cards simultaneously -> both succeed
      const lockA = await emitWithAck<TabletopActionResponse>((cb) =>
        s1.emit('tabletop:drag_start', { cardId: cardA }, cb),
      );
      const lockB = await emitWithAck<TabletopActionResponse>((cb) =>
        s2.emit('tabletop:drag_start', { cardId: cardB }, cb),
      );
      expect(lockA.ok).toBe(true);
      expect(lockB.ok).toBe(true);

      // s2 tries to lock cardA while s1 holds it -> CARD_LOCKED
      const conflict = await emitWithAck<TabletopActionResponse>((cb) =>
        s2.emit('tabletop:drag_start', { cardId: cardA }, cb),
      );
      expect(conflict.ok).toBe(false);
      if (!conflict.ok) expect(conflict.error).toBe('CARD_LOCKED');

      // s1 disconnects -> lock on cardA is released automatically so s2 can grab it!
      const disconnectNoticeP = nextTabletopState(s2);
      s1.disconnect();
      await disconnectNoticeP;

      const lockAfterDisconnect = await emitWithAck<TabletopActionResponse>((cb) =>
        s2.emit('tabletop:drag_start', { cardId: cardA }, cb),
      );
      expect(lockAfterDisconnect.ok).toBe(true);
    } finally {
      s1.disconnect();
      s2.disconnect();
    }
  });

  it('spawns skat-32 deck, sorts hand, and persists full tabletop state across SQLite restarts', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('sock-t', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const joined = manager.joinRoom('sock-p1', {
        code,
        role: 'player',
        playerName: 'Oma',
      });
      if (!joined.ok || !joined.playerId) throw new Error('join failed');

      manager.spawnDeck('sock-t', 'skat-32');
      const afterSpawn = manager.getTabletopStateForClient(code, 'table')!;
      expect(afterSpawn.deckPreset).toBe('skat-32');
      expect(afterSpawn.communityCards).toHaveLength(32);

      manager.dealCards('sock-t', 10);
      manager.sortHand('sock-p1');

      const handBefore = manager.getTabletopStateForClient(code, 'player', joined.playerId)!;
      expect(handBefore.myHand).toHaveLength(10);
      expect(handBefore.communityCards).toHaveLength(22);

      // Simulate container restart with a fresh RoomManager reading SQLite
      const restarted = new RoomManager(db);
      const handAfter = restarted.getTabletopStateForClient(code, 'player', joined.playerId)!;
      expect(handAfter.deckPreset).toBe('skat-32');
      expect(handAfter.myHand).toHaveLength(10);
      expect(handAfter.communityCards).toHaveLength(22);
      expect(handAfter.myHand.map((c) => c.id)).toEqual(handBefore.myHand.map((c) => c.id));
    } finally {
      db.close();
    }
  });

  it('rejects spectator pull_to_hand and bet_chips with SEAT_REQUIRED without state mutation, and unlocks once seated', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const seatedSocket = await connectSocket(baseUrl);
    const spectatorSocket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const seatedJoin = await emitWithAck<RoomSessionResponse>((cb) =>
        seatedSocket.emit('room:join', { code, role: 'player', playerName: 'SeatedSam' }, cb),
      );
      const spectatorJoin = await emitWithAck<RoomSessionResponse>((cb) =>
        spectatorSocket.emit(
          'room:join',
          { code, role: 'player', playerName: 'Watcher', spectate: true },
          cb,
        ),
      );
      if (
        !seatedJoin.ok ||
        !spectatorJoin.ok ||
        !seatedJoin.playerId ||
        !spectatorJoin.playerId
      ) {
        throw new Error('join failed');
      }

      const launchedP = nextTabletopState(tableSocket);
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'texas-holdem' }, cb));
      const before = await launchedP;
      const sampleCardId = before.communityCards[0]!.id;

      // 1. Spectator pull_to_hand (default, specific cardId, and targeting seated player) -> SEAT_REQUIRED
      const pullDefault = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:pull_to_hand', {}, cb),
      );
      expect(pullDefault).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      const pullSpecific = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:pull_to_hand', { cardId: sampleCardId }, cb),
      );
      expect(pullSpecific).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      const pullForSeated = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit(
          'tabletop:pull_to_hand',
          { cardId: sampleCardId, targetPlayerId: seatedJoin.playerId! },
          cb,
        ),
      );
      expect(pullForSeated).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      // 2. Spectator bet_chips (fixed amount and allIn) -> SEAT_REQUIRED
      const betFixed = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:bet_chips', { amount: 100 }, cb),
      );
      expect(betFixed).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      const betAllIn = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:bet_chips', { amount: 0, allIn: true }, cb),
      );
      expect(betAllIn).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      // 3. Center Table pulling to spectator -> SEAT_REQUIRED
      const tablePullToSpectator = await emitWithAck<TabletopActionResponse>((cb) =>
        tableSocket.emit(
          'tabletop:pull_to_hand',
          { cardId: sampleCardId, targetPlayerId: spectatorJoin.playerId! },
          cb,
        ),
      );
      expect(tablePullToSpectator).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      // Verify ZERO state mutation after all rejected attempts
      const mid = app.roomManager.getTabletopStateForClient(code, 'table')!;
      expect(mid.communityCards).toHaveLength(before.communityCards.length);
      expect(mid.drawPileCount).toBe(before.drawPileCount);
      expect(mid.handCounts[spectatorJoin.playerId]).toBeUndefined();
      expect(mid.handCounts[seatedJoin.playerId]).toBe(2);
      expect(mid.pot).toBe(0);
      expect(mid.chips[spectatorJoin.playerId]).toBeUndefined();

      // 4. Non-finite chip bet from seated player is rejected cleanly
      const nanBet = await emitWithAck<TabletopActionResponse>((cb) =>
        seatedSocket.emit('tabletop:bet_chips', { amount: Number.NaN }, cb),
      );
      expect(nanBet).toEqual({ ok: false, error: 'INSUFFICIENT_CHIPS' });

      // 5. Once spectator claims a seat in Texas Hold'em, bet_chips succeeds while drawing is blocked
      const claimed = await emitWithAck((cb) =>
        spectatorSocket.emit('room:claim_seat', { edge: 'north' }, cb),
      );
      expect(claimed).toMatchObject({ ok: true });

      const pullInHoldem = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:pull_to_hand', {}, cb),
      );
      expect(pullInHoldem).toEqual({ ok: false, error: 'INVALID_MOVE' });

      const betAfterSeat = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:bet_chips', { amount: 100 }, cb),
      );
      expect(betAfterSeat).toEqual({ ok: true });

      const holdemFinal = app.roomManager.getTabletopStateForClient(code, 'table')!;
      expect(holdemFinal.handCounts[spectatorJoin.playerId]).toBeUndefined();
      expect(holdemFinal.pot).toBe(100);
      expect(holdemFinal.chips[spectatorJoin.playerId]).toBe(900);

      // 6. Switch to Mau-Mau (draw enabled) and verify table-to-seated and seated self pulls succeed
      const mauLaunchedP = nextTabletopState(tableSocket);
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'mau-mau' }, cb));
      const mauBefore = await mauLaunchedP;
      const mauCardId = mauBefore.communityCards.find((c) => !c.faceUp)!.id;

      const tablePullToSeated = await emitWithAck<TabletopActionResponse>((cb) =>
        tableSocket.emit(
          'tabletop:pull_to_hand',
          { cardId: mauCardId, targetPlayerId: seatedJoin.playerId! },
          cb,
        ),
      );
      expect(tablePullToSeated).toEqual({ ok: true });

      const pullAfterSeat = await emitWithAck<TabletopActionResponse>((cb) =>
        spectatorSocket.emit('tabletop:pull_to_hand', {}, cb),
      );
      expect(pullAfterSeat).toEqual({ ok: true });

      const mauFinal = app.roomManager.getTabletopStateForClient(code, 'table')!;
      expect(mauFinal.handCounts[seatedJoin.playerId]).toBe(6);
      expect(mauFinal.handCounts[spectatorJoin.playerId]).toBe(6);
    } finally {
      tableSocket.disconnect();
      seatedSocket.disconnect();
      spectatorSocket.disconnect();
    }
  });

  it('recalls multiple unlocked community cards atomically via pull_to_hand cardIds and skips locked cards', async () => {
    const p1Socket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        p1Socket.emit('room:create', { role: 'player', playerName: 'Alice' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p2Joined = await emitWithAck<RoomSessionResponse>((cb) =>
        p2Socket.emit('room:join', { code, role: 'player', playerName: 'Bob' }, cb),
      );
      if (!p2Joined.ok) throw new Error('join failed');

      const launchedP = nextTabletopState(p1Socket);
      await emitWithAck((cb) => p1Socket.emit('room:launch_game', { gameId: 'canasta' }, cb));
      const launched = await launchedP;
      expect(launched.myHand).toHaveLength(15);

      // Send 3 cards together as a meld
      const sentIds = launched.myHand.slice(0, 3).map((c) => c.id);
      const afterSendP = waitForTabletopState(
        p1Socket,
        (s) => s.myHand.length === 12 && sentIds.every((id) => s.communityCards.some((c) => c.id === id)),
      );
      const sendRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p1Socket.emit('tabletop:send_to_community', { cardIds: sentIds }, cb),
      );
      expect(sendRes).toEqual({ ok: true });
      await afterSendP;

      // Player 2 grabs/locks card #2 while Alice recalls all 3 -> only cards #1 & #3 return cleanly!
      const lockRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p2Socket.emit('tabletop:drag_start', { cardId: sentIds[1]! }, cb),
      );
      expect(lockRes).toEqual({ ok: true });

      const afterPartialRecallP = waitForTabletopState(
        p1Socket,
        (s) =>
          s.myHand.some((c) => c.id === sentIds[0]) && s.myHand.some((c) => c.id === sentIds[2]),
      );
      const partialRecallRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p1Socket.emit('tabletop:pull_to_hand', { cardIds: [...sentIds, sentIds[0]!] }, cb),
      );
      expect(partialRecallRes).toEqual({ ok: true });
      const afterPartialRecall = await afterPartialRecallP;
      expect(afterPartialRecall.myHand).toHaveLength(14);
      expect(afterPartialRecall.myHand.some((c) => c.id === sentIds[1])).toBe(false);

      // Trying to recall cardIds when all remaining candidates are locked or absent returns CARD_NOT_FOUND
      const emptyRecallRes = await emitWithAck<TabletopActionResponse>((cb) =>
        p1Socket.emit('tabletop:pull_to_hand', { cardIds: [sentIds[1]!, 'nonexistent-card'] }, cb),
      );
      expect(emptyRecallRes).toEqual({ ok: false, error: 'CARD_NOT_FOUND' });
    } finally {
      p1Socket.disconnect();
      p2Socket.disconnect();
    }
  });

  it('places cards at explicit targetX/targetY regardless of seat edge and supports targetZoneId', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const p1Socket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('table create failed');
      const code = created.room.code;

      const p1Join = await emitWithAck<RoomSessionResponse>((cb) =>
        p1Socket.emit('room:join', { code, role: 'player', playerName: 'SouthAlice' }, cb),
      );
      const p2Join = await emitWithAck<RoomSessionResponse>((cb) =>
        p2Socket.emit('room:join', { code, role: 'player', playerName: 'NorthBob' }, cb),
      );
      if (!p1Join.ok || !p2Join.ok) throw new Error('join failed');

      // Ensure SouthAlice is south and NorthBob is north
      await emitWithAck((cb) => p1Socket.emit('room:claim_seat', { edge: 'south' }, cb));
      await emitWithAck((cb) => p2Socket.emit('room:claim_seat', { edge: 'north' }, cb));

      const canastaStartP1 = nextTabletopState(p1Socket);
      const canastaStartP2 = nextTabletopState(p2Socket);
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'canasta' }, cb));
      const p1Canasta = await canastaStartP1;
      const p2Canasta = await canastaStartP2;

      const p1CardId = p1Canasta.myHand[0]!.id;
      const p2CardId = p2Canasta.myHand[0]!.id;

      // Explicit targetX/targetY land directly on left and right of Canasta melds regardless of seat edge
      const afterP1Send = waitForTabletopState(tableSocket, (s) =>
        s.communityCards.some((c) => c.id === p1CardId),
      );
      await emitWithAck((cb) =>
        p1Socket.emit(
          'tabletop:send_to_community',
          { cardIds: [p1CardId], targetX: 0.24, targetY: 0.74 },
          cb,
        ),
      );
      const stateAfterP1 = await afterP1Send;
      const card1 = stateAfterP1.communityCards.find((c) => c.id === p1CardId)!;
      expect(card1.x).toBeCloseTo(0.24, 3);
      expect(card1.y).toBeCloseTo(0.74, 3);

      const afterP2Send = waitForTabletopState(tableSocket, (s) =>
        s.communityCards.some((c) => c.id === p2CardId),
      );
      await emitWithAck((cb) =>
        p2Socket.emit(
          'tabletop:send_to_community',
          { cardIds: [p2CardId], targetX: 0.76, targetY: 0.74 },
          cb,
        ),
      );
      const stateAfterP2 = await afterP2Send;
      const card2 = stateAfterP2.communityCards.find((c) => c.id === p2CardId)!;
      expect(card2.x).toBeCloseTo(0.76, 3);
      expect(card2.y).toBeCloseTo(0.74, 3);

      // Explicit targetZoneId in Mau-Mau places card at the 'discard' zone center (0.66, 0.5)
      const mauStartP1 = waitForTabletopState(
        p1Socket,
        (s) => s.activeGameId === 'mau-mau' && s.myHand.length > 0,
      );
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'mau-mau' }, cb));
      const p1Mau = await mauStartP1;
      const mauCardId = p1Mau.myHand[0]!.id;

      const afterDiscardSend = waitForTabletopState(tableSocket, (s) =>
        s.communityCards.some((c) => c.id === mauCardId),
      );
      await emitWithAck((cb) =>
        p1Socket.emit(
          'tabletop:send_to_community',
          { cardIds: [mauCardId], targetZoneId: 'discard' },
          cb,
        ),
      );
      const stateAfterDiscard = await afterDiscardSend;
      const discardCard = stateAfterDiscard.communityCards.find((c) => c.id === mauCardId)!;
      expect(discardCard.x).toBeCloseTo(0.66, 3);
      expect(discardCard.y).toBeCloseTo(0.5, 3);
    } finally {
      tableSocket.disconnect();
      p1Socket.disconnect();
      p2Socket.disconnect();
    }
  });

  it('broadcasts clamped tabletop:aim_updated events and clears them on send and disconnect', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const p1Socket = await connectSocket(baseUrl);

    const waitForAim = (predicate: (evt: ThrowAimUpdatedEvent) => boolean) =>
      new Promise<ThrowAimUpdatedEvent>((resolve, reject) => {
        const timer = setTimeout(() => {
          tableSocket.off('tabletop:aim_updated', onAim);
          reject(new Error('Timed out waiting for tabletop:aim_updated'));
        }, 3000);
        const onAim = (evt: ThrowAimUpdatedEvent) => {
          if (predicate(evt)) {
            clearTimeout(timer);
            tableSocket.off('tabletop:aim_updated', onAim);
            resolve(evt);
          }
        };
        tableSocket.on('tabletop:aim_updated', onAim);
      });

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('table create failed');
      const code = created.room.code;

      const p1Join = await emitWithAck<RoomSessionResponse>((cb) =>
        p1Socket.emit('room:join', { code, role: 'player', playerName: 'AimAlice' }, cb),
      );
      if (!p1Join.ok) throw new Error('join failed');

      const startedP1 = nextTabletopState(p1Socket);
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'canasta' }, cb));
      const p1State = await startedP1;

      // Out-of-bounds aim coords get clamped into [0.12..0.88] x [0.14..0.86]
      const clampedAimP = waitForAim((e) => e.active === true);
      p1Socket.emit('tabletop:aim_preview', {
        active: true,
        x: 1.5,
        y: -0.4,
        zoneId: 'melds',
        cardCount: 2,
      });
      const clampedAim = await clampedAimP;
      expect(clampedAim.playerName).toBe('AimAlice');
      expect(clampedAim.x).toBe(0.88);
      expect(clampedAim.y).toBe(0.14);
      expect(clampedAim.zoneId).toBe('melds');
      expect(clampedAim.cardCount).toBe(2);

      // Sending a card automatically clears active aim on the table
      const clearedOnSendP = waitForAim((e) => e.active === false);
      await emitWithAck((cb) =>
        p1Socket.emit(
          'tabletop:send_to_community',
          { cardIds: [p1State.myHand[0]!.id], targetX: 0.5, targetY: 0.72 },
          cb,
        ),
      );
      const clearedOnSend = await clearedOnSendP;
      expect(clearedOnSend.playerId).toBe(clampedAim.playerId);
      expect(clearedOnSend.active).toBe(false);

      // Disconnecting while aiming automatically clears active aim on the table
      const activeAgainP = waitForAim((e) => e.active === true);
      p1Socket.emit('tabletop:aim_preview', { active: true, x: 0.4, y: 0.5, cardCount: 1 });
      await activeAgainP;

      const clearedOnDisconnectP = waitForAim((e) => e.active === false);
      p1Socket.disconnect();
      const clearedOnDisconnect = await clearedOnDisconnectP;
      expect(clearedOnDisconnect.playerId).toBe(clampedAim.playerId);
      expect(clearedOnDisconnect.active).toBe(false);
    } finally {
      tableSocket.disconnect();
      p1Socket.disconnect();
    }
  });
});
