import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  SUPPORTED_LOCALE_CODES,
  compactRoomCode,
  normalizeLocale,
  normalizeRoomCode,
  type ClientToServerEvents,
  type RoomActionResponse,
  type RoomLookupResponse,
  type RoomSessionResponse,
  type RoomState,
  type ServerToClientEvents,
  type SupportedLocale,
} from '@zark/shared';
import { createZarkApp, type ZarkApp } from '../src/app.js';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';
import { WORD_LISTS } from '../src/wordCodes.js';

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

describe('Zark Milestone 1 — Rooms, Seating, Reconnect & Hybrid Sync', () => {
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

  it('creates a room with spoken word-pair code, supports forgiving join lookup, and syncs democratic phase switches', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const phoneSocket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('expected ok');

      const code = created.room.code;
      expect(code).toMatch(/^[A-Z]+-[A-Z]+$/);
      expect(created.room.tableScreenCount).toBe(1);
      expect(created.room.phase).toBe('lobby');

      // Forgiving lowercase + space code input works via REST lookup & Socket join
      const forgivingCode = code.toLowerCase().replace('-', ' ');
      expect(normalizeRoomCode(forgivingCode)).toBe(code);

      const lookupRes = await fetch(`${baseUrl}/api/rooms/${encodeURIComponent(forgivingCode)}`);
      const lookup = (await lookupRes.json()) as RoomLookupResponse;
      expect(lookup.exists).toBe(true);
      expect(lookup.code).toBe(code);

      const joined = await emitWithAck<RoomSessionResponse>((cb) =>
        phoneSocket.emit(
          'room:join',
          { code: forgivingCode, role: 'player', playerName: 'Anna Maria' },
          cb,
        ),
      );
      expect(joined.ok).toBe(true);
      if (!joined.ok) throw new Error('expected ok');

      expect(joined.playerId).toBeTruthy();
      expect(joined.playerToken).toBeTruthy();
      expect(joined.room.players).toHaveLength(1);
      expect(joined.room.players[0]!.initials).toBe('AM');
      expect(joined.room.players[0]!.seat?.edge).toBe('south');

      // Democratic control: player phone launches tabletop immediately and table receives broadcast
      const tableUpdatePromise = new Promise<RoomState>((resolve) => {
        tableSocket.once('room:state', resolve);
      });

      const phaseRes = await emitWithAck<RoomActionResponse>((cb) =>
        phoneSocket.emit('room:set_phase', { phase: 'tabletop' }, cb),
      );
      expect(phaseRes.ok).toBe(true);

      const tableState = await tableUpdatePromise;
      expect(tableState.phase).toBe('tabletop');
    } finally {
      tableSocket.disconnect();
      phoneSocket.disconnect();
    }
  });

  it('preserves player seat as away on disconnect and restores exact seat on token reconnect', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const phone1 = await connectSocket(baseUrl);
    let phone1Reconnect: TestSocket | null = null;

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');

      const joined = await emitWithAck<RoomSessionResponse>((cb) =>
        phone1.emit(
          'room:join',
          { code: created.room.code, role: 'player', playerName: 'Lukas', accentId: 'emerald' },
          cb,
        ),
      );
      if (!joined.ok || !joined.playerToken || !joined.playerId) throw new Error('join failed');

      // Move Lukas to north edge
      const moved = await emitWithAck<RoomActionResponse>((cb) =>
        phone1.emit('room:claim_seat', { edge: 'north' }, cb),
      );
      expect(moved.ok).toBe(true);
      if (moved.ok) {
        expect(moved.room.players[0]!.seat?.edge).toBe('north');
      }

      // Simulate phone sleep / disconnect
      const awayPromise = new Promise<RoomState>((resolve) => {
        tableSocket.once('room:state', resolve);
      });
      phone1.disconnect();

      const awayState = await awayPromise;
      expect(awayState.players[0]!.presence).toBe('away');
      expect(awayState.players[0]!.seat?.edge).toBe('north');

      // Reconnect with saved token -> back online in the exact same seat
      phone1Reconnect = await connectSocket(baseUrl);
      const rejoined = await emitWithAck<RoomSessionResponse>((cb) =>
        phone1Reconnect!.emit(
          'room:join',
          {
            code: created.room.code,
            role: 'player',
            playerToken: joined.playerToken,
          },
          cb,
        ),
      );
      expect(rejoined.ok).toBe(true);
      if (rejoined.ok) {
        expect(rejoined.playerId).toBe(joined.playerId);
        expect(rejoined.room.players).toHaveLength(1);
        expect(rejoined.room.players[0]!.presence).toBe('online');
        expect(rejoined.room.players[0]!.seat?.edge).toBe('north');
        expect(rejoined.room.players[0]!.accentId).toBe('emerald');
      }
    } finally {
      tableSocket.disconnect();
      phone1.disconnect();
      phone1Reconnect?.disconnect();
    }
  });

  it('tracks hybrid tableScreenCount transitions (0 -> 1 -> 0) seamlessly', async () => {
    const phone = await connectSocket(baseUrl);
    const tablet = await connectSocket(baseUrl);

    try {
      // Create room directly from a phone (Phones-Only start: tableScreenCount === 0)
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        phone.emit('room:create', { role: 'player', playerName: 'Clara' }, cb),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('create failed');
      expect(created.room.tableScreenCount).toBe(0);

      // Center tablet joins mid-session -> tableScreenCount becomes 1
      const joinPromise = new Promise<RoomState>((resolve) => {
        phone.once('room:state', resolve);
      });
      const tableJoined = await emitWithAck<RoomSessionResponse>((cb) =>
        tablet.emit('room:join', { code: created.room.code, role: 'table' }, cb),
      );
      expect(tableJoined.ok).toBe(true);
      const afterJoin = await joinPromise;
      expect(afterJoin.tableScreenCount).toBe(1);

      // Tablet disconnects -> tableScreenCount returns to 0
      const leavePromise = new Promise<RoomState>((resolve) => {
        phone.once('room:state', resolve);
      });
      tablet.disconnect();
      const afterLeave = await leavePromise;
      expect(afterLeave.tableScreenCount).toBe(0);
    } finally {
      phone.disconnect();
      tablet.disconnect();
    }
  });

  it('enforces 4-edge capacities (N/S max 3, E/W max 2, total max 8) and SQLite room persistence', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('sock-table', { role: 'table' });
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('expected ok');
      const code = created.room.code;

      // Join 9 players -> first 8 auto-seated across edges, 9th becomes spectator
      const ids: string[] = [];
      for (let i = 1; i <= 9; i++) {
        const res = manager.joinRoom(`sock-p${i}`, {
          code,
          role: 'player',
          playerName: `Player ${i}`,
        });
        expect(res.ok).toBe(true);
        if (res.ok && res.playerId) ids.push(res.playerId);
      }

      const state = manager.getPublicState(code)!;
      const seated = state.players.filter((p) => p.seat !== null);
      const spectators = state.players.filter((p) => p.seat === null);
      expect(seated).toHaveLength(8);
      expect(spectators).toHaveLength(1);

      // 9th player cannot claim a seat while 8 are seated
      const fullAttempt = manager.claimSeat('sock-p9', 'north');
      expect(fullAttempt.ok).toBe(false);
      if (!fullAttempt.ok) expect(fullAttempt.error).toBe('ROOM_FULL');

      // Edge capacity check: east already has 2 players, moving a seated player there fails with EDGE_FULL
      const southPlayer = seated.find((p) => p.seat?.edge === 'south')!;
      const eastCount = seated.filter((p) => p.seat?.edge === 'east').length;
      expect(eastCount).toBe(2);
      const edgeFull = manager.claimSeat('sock-table', 'east', southPlayer.id);
      expect(edgeFull.ok).toBe(false);
      if (!edgeFull.ok) expect(edgeFull.error).toBe('EDGE_FULL');

      // Reloading a fresh RoomManager against the same DB restores persisted room & players (as away)
      const reloaded = new RoomManager(db);
      const restored = reloaded.getPublicState(code);
      expect(restored).toBeDefined();
      expect(restored!.players).toHaveLength(9);
      expect(restored!.players.every((p) => p.presence === 'away')).toBe(true);
    } finally {
      db.close();
    }
  });

  it('validates ASCII-clean, deduplicated multilingual word lists and forgiving diacritic normalization (REQ-002)', () => {
    for (const locale of SUPPORTED_LOCALE_CODES) {
      const list = WORD_LISTS[locale];
      expect(list.adjectives.length).toBeGreaterThanOrEqual(80);
      expect(list.nouns.length).toBeGreaterThanOrEqual(80);

      expect(new Set(list.adjectives).size).toBe(list.adjectives.length);
      expect(new Set(list.nouns).size).toBe(list.nouns.length);

      for (const word of [...list.adjectives, ...list.nouns]) {
        expect(word).toMatch(/^[A-Z]+$/);
      }
    }

    expect(normalizeLocale('de')).toBe('de');
    expect(normalizeLocale('de-AT')).toBe('de');
    expect(normalizeLocale('FR_CA')).toBe('fr');
    expect(normalizeLocale('es-MX')).toBe('es');
    expect(normalizeLocale('ja')).toBe('en');
    expect(normalizeLocale(undefined)).toBe('en');

    expect(normalizeRoomCode('  göld  fuchs ')).toBe('GOLD-FUCHS');
    expect(normalizeRoomCode('groß_bär')).toBe('GROSS-BAR');
    expect(normalizeRoomCode('renard--bléu')).toBe('RENARD-BLEU');
    expect(normalizeRoomCode(' --zorro azul-- ')).toBe('ZORRO-AZUL');

    expect(compactRoomCode('GOLD-FUCHS')).toBe('GOLDFUCHS');
    expect(compactRoomCode('  göld  fuchs ')).toBe('GOLDFUCHS');
    expect(compactRoomCode('goldfuchs')).toBe('GOLDFUCHS');
    expect(compactRoomCode('groß_bär')).toBe('GROSSBAR');
    expect(compactRoomCode('renard--bléu')).toBe('RENARDBLEU');
  });

  it('supports looking up, joining, and reconnecting with hyphenless room codes', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const guestSocket = await connectSocket(baseUrl);
    const reconnectSocket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table', locale: 'de' }, cb),
      );
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('expected ok');

      const canonicalCode = created.room.code;
      const hyphenlessLower = canonicalCode.replace('-', '').toLowerCase();
      const hyphenlessPaddedUpper = `  ${canonicalCode.replace('-', '')}  `;

      const lowerLookupRes = await fetch(
        `${baseUrl}/api/rooms/${encodeURIComponent(hyphenlessLower)}`,
      );
      const lowerLookup = (await lowerLookupRes.json()) as RoomLookupResponse;
      expect(lowerLookup.exists).toBe(true);
      expect(lowerLookup.code).toBe(canonicalCode);

      const paddedLookupRes = await fetch(
        `${baseUrl}/api/rooms/${encodeURIComponent(hyphenlessPaddedUpper)}`,
      );
      const paddedLookup = (await paddedLookupRes.json()) as RoomLookupResponse;
      expect(paddedLookup.exists).toBe(true);
      expect(paddedLookup.code).toBe(canonicalCode);

      const tableUpdatePromise = new Promise<RoomState>((resolve) => {
        tableSocket.once('room:state', resolve);
      });

      const joined = await emitWithAck<RoomSessionResponse>((cb) =>
        guestSocket.emit(
          'room:join',
          { code: hyphenlessLower, role: 'player', playerName: 'Ohne Bindestrich' },
          cb,
        ),
      );
      expect(joined.ok).toBe(true);
      if (!joined.ok) throw new Error('expected ok');
      expect(joined.room.code).toBe(canonicalCode);
      expect(joined.room.players).toHaveLength(1);

      const tableState = await tableUpdatePromise;
      expect(tableState.code).toBe(canonicalCode);
      expect(tableState.players).toHaveLength(1);

      const reconnected = await emitWithAck<RoomSessionResponse>((cb) =>
        reconnectSocket.emit(
          'room:join',
          {
            code: hyphenlessPaddedUpper,
            role: 'player',
            playerToken: joined.playerToken,
          },
          cb,
        ),
      );
      expect(reconnected.ok).toBe(true);
      if (!reconnected.ok) throw new Error('expected ok');
      expect(reconnected.room.code).toBe(canonicalCode);
      expect(reconnected.playerId).toBe(joined.playerId);
      expect(reconnected.room.players).toHaveLength(1);

      for (const badCode of ['a-b', '---']) {
        const invalidRes = await emitWithAck<RoomSessionResponse>((cb) =>
          guestSocket.emit('room:join', { code: badCode, role: 'player', playerName: 'Bad' }, cb),
        );
        expect(invalidRes.ok).toBe(false);
        if (!invalidRes.ok) expect(invalidRes.error).toBe('INVALID_CODE');
      }

      const missingLookupRes = await fetch(`${baseUrl}/api/rooms/nonexistentcode`);
      const missingLookup = (await missingLookupRes.json()) as RoomLookupResponse;
      expect(missingLookup.exists).toBe(false);
      expect(missingLookup.code).toBe('NONEXISTENTCODE');

      const missingJoin = await emitWithAck<RoomSessionResponse>((cb) =>
        guestSocket.emit(
          'room:join',
          { code: 'nonexistentcode', role: 'player', playerName: 'Ghost' },
          cb,
        ),
      );
      expect(missingJoin.ok).toBe(false);
      if (!missingJoin.ok) expect(missingJoin.error).toBe('ROOM_NOT_FOUND');
    } finally {
      tableSocket.disconnect();
      guestSocket.disconnect();
      reconnectSocket.disconnect();
    }
  });

  it('generates room codes in the creator selected language, supports cross-language joins, and persists locale (REQ-002)', async () => {
    const creatorSocket = await connectSocket(baseUrl);
    const joinerSocket = await connectSocket(baseUrl);

    try {
      for (const locale of SUPPORTED_LOCALE_CODES) {
        const created = await emitWithAck<RoomSessionResponse>((cb) =>
          creatorSocket.emit('room:create', { role: 'table', locale }, cb),
        );
        expect(created.ok).toBe(true);
        if (!created.ok) throw new Error('expected ok');

        expect(created.room.locale).toBe(locale);
        const parts = created.room.code.split('-');
        expect(parts).toHaveLength(2);

        const list = WORD_LISTS[locale];
        if (list.order === 'adj-noun') {
          expect(list.adjectives).toContain(parts[0]);
          expect(list.nouns).toContain(parts[1]);
        } else {
          expect(list.nouns).toContain(parts[0]);
          expect(list.adjectives).toContain(parts[1]);
        }

        // Cross-language guest joins via REST lookup + Socket with forgiving input
        const forgiving = created.room.code.toLowerCase().replace('-', ' ');
        const lookupRes = await fetch(`${baseUrl}/api/rooms/${encodeURIComponent(forgiving)}`);
        const lookup = (await lookupRes.json()) as RoomLookupResponse;
        expect(lookup.exists).toBe(true);
        expect(lookup.code).toBe(created.room.code);

        const joined = await emitWithAck<RoomSessionResponse>((cb) =>
          joinerSocket.emit(
            'room:join',
            { code: forgiving, role: 'player', playerName: `Guest-${locale}` },
            cb,
          ),
        );
        expect(joined.ok).toBe(true);
        if (joined.ok) {
          expect(joined.room.code).toBe(created.room.code);
          expect(joined.room.locale).toBe(locale);
        }
      }

      // Unsupported locale falls back cleanly to English
      const fallback = await emitWithAck<RoomSessionResponse>((cb) =>
        creatorSocket.emit(
          'room:create',
          { role: 'table', locale: 'ja' as SupportedLocale },
          cb,
        ),
      );
      expect(fallback.ok).toBe(true);
      if (fallback.ok) {
        expect(fallback.room.locale).toBe('en');
        const [adj, noun] = fallback.room.code.split('-');
        expect(WORD_LISTS.en.adjectives).toContain(adj);
        expect(WORD_LISTS.en.nouns).toContain(noun);
      }
    } finally {
      creatorSocket.disconnect();
      joinerSocket.disconnect();
    }

    // Verify room.locale survives SQLite snapshot persistence & reload
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('sock-de', { role: 'table', locale: 'de' });
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('expected ok');

      const reloaded = new RoomManager(db);
      const restored = reloaded.getPublicState(created.room.code);
      expect(restored?.locale).toBe('de');
    } finally {
      db.close();
    }
  });

  it('assigns, updates, and persists family player avatars across SQLite reloads', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('sock-p1', {
        role: 'player',
        playerName: 'Oma',
        accentId: 'emerald',
        avatarId: 'owl',
      });
      expect(created.ok).toBe(true);
      if (!created.ok) throw new Error('expected ok');
      expect(created.room.players[0]!.avatarId).toBe('owl');

      const joined = manager.joinRoom('sock-p2', {
        code: created.room.code,
        role: 'player',
        playerName: 'Leo',
      });
      expect(joined.ok).toBe(true);
      if (!joined.ok) throw new Error('expected ok');
      // Auto-picks an unused avatar distinct from 'owl'
      expect(joined.room.players[1]!.avatarId).not.toBe('owl');

      const updated = manager.updateProfile('sock-p2', { avatarId: 'rocket' });
      expect(updated.ok).toBe(true);
      if (updated.ok) {
        const leo = updated.room.players.find((p) => p.name === 'Leo');
        expect(leo?.avatarId).toBe('rocket');
      }

      const reloaded = new RoomManager(db);
      const restored = reloaded.getPublicState(created.room.code);
      expect(restored?.players.find((p) => p.name === 'Oma')?.avatarId).toBe('owl');
      expect(restored?.players.find((p) => p.name === 'Leo')?.avatarId).toBe('rocket');
    } finally {
      db.close();
    }
  });

  it('emits room:removed to all evicted sockets, detaches them from broadcasts, blocks further mutations, and keeps acks clean', async () => {
    const tableSocket = await connectSocket(baseUrl);
    const p1SocketA = await connectSocket(baseUrl);
    const p1SocketB = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);

    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1JoinA = await emitWithAck<RoomSessionResponse>((cb) =>
        p1SocketA.emit('room:join', { code, role: 'player', playerName: 'EvictMe' }, cb),
      );
      if (!p1JoinA.ok || !p1JoinA.playerId || !p1JoinA.playerToken) throw new Error('p1 join failed');

      // Second concurrent socket for the same player using their playerToken
      const p1JoinB = await emitWithAck<RoomSessionResponse>((cb) =>
        p1SocketB.emit(
          'room:join',
          { code, role: 'player', playerToken: p1JoinA.playerToken },
          cb,
        ),
      );
      expect(p1JoinB.ok).toBe(true);

      const p2Join = await emitWithAck<RoomSessionResponse>((cb) =>
        p2Socket.emit('room:join', { code, role: 'player', playerName: 'Stays' }, cb),
      );
      if (!p2Join.ok || !p2Join.playerId) throw new Error('p2 join failed');

      const p2InitialTabletopP = new Promise<{ turnPlayerId: string | null }>((resolve) => {
        p2Socket.once('tabletop:state', resolve);
      });
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'color-match' }, cb));
      const p2InitialTabletop = await p2InitialTabletopP;
      expect(p2InitialTabletop.turnPlayerId).toBe(p1JoinA.playerId);

      // Listen for room:removed on BOTH of EvictMe's sockets
      const removedAP = new Promise<{ code: string; reason: 'removed_by_table' }>((resolve) => {
        p1SocketA.once('room:removed', resolve);
      });
      const removedBP = new Promise<{ code: string; reason: 'removed_by_table' }>((resolve) => {
        p1SocketB.once('room:removed', resolve);
      });
      const p2TurnUpdateP = new Promise<{ turnPlayerId: string | null }>((resolve) => {
        p2Socket.once('tabletop:state', resolve);
      });

      const removeAck = await emitWithAck<RoomActionResponse>((cb) =>
        tableSocket.emit('room:remove_player', { playerId: p1JoinA.playerId! }, cb),
      );
      expect(removeAck.ok).toBe(true);
      // Verify internal fields (tabletopChanged / evictedSocketIds) are NOT leaked in ack
      expect(Object.keys(removeAck).sort()).toEqual(['ok', 'room']);

      const [removedA, removedB, p2Tabletop] = await Promise.all([
        removedAP,
        removedBP,
        p2TurnUpdateP,
      ]);
      expect(removedA).toEqual({ code, reason: 'removed_by_table' });
      expect(removedB).toEqual({ code, reason: 'removed_by_table' });
      // Orphaned turnPlayerId automatically advanced from EvictMe to Stays
      expect(p2Tabletop.turnPlayerId).toBe(p2Join.playerId);

      // Evicted sockets must NOT receive subsequent room:state / tabletop:state broadcasts
      let receivedAfterEviction = false;
      p1SocketA.on('room:state', () => {
        receivedAfterEviction = true;
      });
      p1SocketA.on('tabletop:state', () => {
        receivedAfterEviction = true;
      });
      p1SocketB.on('room:state', () => {
        receivedAfterEviction = true;
      });
      p1SocketB.on('tabletop:state', () => {
        receivedAfterEviction = true;
      });

      await emitWithAck((cb) => tableSocket.emit('tabletop:advance_turn', {}, cb));
      await emitWithAck((cb) => p2Socket.emit('room:update_profile', { name: 'Stays Updated' }, cb));
      await new Promise((r) => setTimeout(r, 80));
      expect(receivedAfterEviction).toBe(false);

      // Further mutating emits from evicted sockets are rejected with NOT_IN_ROOM
      const evictedClaim = await emitWithAck<RoomActionResponse>((cb) =>
        p1SocketA.emit('room:claim_seat', { edge: 'south' }, cb),
      );
      expect(evictedClaim).toEqual({ ok: false, error: 'NOT_IN_ROOM' });

      const evictedPull = await emitWithAck((cb) =>
        p1SocketA.emit('tabletop:pull_to_hand', {}, cb),
      );
      expect(evictedPull).toEqual({ ok: false, error: 'NOT_IN_ROOM' });

      const evictedBet = await emitWithAck((cb) =>
        p1SocketB.emit('tabletop:bet_chips', { amount: 50 }, cb),
      );
      expect(evictedBet).toEqual({ ok: false, error: 'NOT_IN_ROOM' });
    } finally {
      tableSocket.disconnect();
      p1SocketA.disconnect();
      p1SocketB.disconnect();
      p2Socket.disconnect();
    }
  });

  it('auto-advances orphaned turnPlayerId on leaveSeat, leaveRoom (clockwise, reversed, last player, SQLite), and releases Ludo corners cleanly', async () => {
    // 1. Socket.IO integration for room:leave_seat (advances turn & broadcasts tabletop:state, clean ack)
    const tableSocket = await connectSocket(baseUrl);
    const p1Socket = await connectSocket(baseUrl);
    const p2Socket = await connectSocket(baseUrl);
    try {
      const created = await emitWithAck<RoomSessionResponse>((cb) =>
        tableSocket.emit('room:create', { role: 'table' }, cb),
      );
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = await emitWithAck<RoomSessionResponse>((cb) =>
        p1Socket.emit('room:join', { code, role: 'player', playerName: 'Alpha' }, cb),
      );
      const p2 = await emitWithAck<RoomSessionResponse>((cb) =>
        p2Socket.emit('room:join', { code, role: 'player', playerName: 'Beta' }, cb),
      );
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      const initialTabletopP = new Promise<{ turnPlayerId: string | null }>((resolve) => {
        tableSocket.once('tabletop:state', resolve);
      });
      await emitWithAck((cb) => tableSocket.emit('room:launch_game', { gameId: 'color-match' }, cb));
      const initialTabletop = await initialTabletopP;
      expect(initialTabletop.turnPlayerId).toBe(p1.playerId);

      // Alpha leaves their seat -> turn auto-advances to Beta and tabletop:state is broadcast
      const afterLeaveSeatP = new Promise<{ turnPlayerId: string | null }>((resolve) => {
        tableSocket.once('tabletop:state', resolve);
      });
      const leaveSeatAck = await emitWithAck<RoomActionResponse>((cb) =>
        p1Socket.emit('room:leave_seat', {}, cb),
      );
      expect(leaveSeatAck.ok).toBe(true);
      expect(Object.keys(leaveSeatAck).sort()).toEqual(['ok', 'room']);

      const afterLeaveSeat = await afterLeaveSeatP;
      expect(afterLeaveSeat.turnPlayerId).toBe(p2.playerId);
    } finally {
      tableSocket.disconnect();
      p1Socket.disconnect();
      p2Socket.disconnect();
    }

    // 2. RoomManager unit checks: clockwise, counter-clockwise, last seated player -> null, SQLite reload
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      // Seat 3 players in clockwise order: south (p1), west (p2), north (p3)
      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'One' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Two' });
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'Three' });
      if (!p1.ok || !p2.ok || !p3.ok || !p1.playerId || !p2.playerId || !p3.playerId) {
        throw new Error('join failed');
      }
      manager.claimSeat('p1', 'south');
      manager.claimSeat('p2', 'west');
      manager.claimSeat('p3', 'north');

      manager.launchGame('t1', 'color-match');
      // Advance turn to Two (west), then reverse direction (-1) -> leaving Two should pass turn to One (south)
      manager.advanceTurn('t1', p2.playerId);
      manager.reverseDirection('t1');
      const leftTwo = manager.leaveRoom('p2');
      expect(leftTwo?.tabletopChanged).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.turnPlayerId).toBe(p1.playerId);

      // Restore clockwise (+1) and leave One -> passes turn to Three
      manager.reverseDirection('t1');
      const leftOne = manager.leaveRoom('p1');
      expect(leftOne?.tabletopChanged).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.turnPlayerId).toBe(p3.playerId);

      // Verify persistence in SQLite
      const reloadedMid = new RoomManager(db);
      expect(reloadedMid.getTabletopStateForClient(code, 'table')!.turnPlayerId).toBe(p3.playerId);

      // Last seated player leaves -> turnPlayerId becomes null
      const leftThree = manager.leaveRoom('p3');
      expect(leftThree?.tabletopChanged).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.turnPlayerId).toBeNull();

      // 3. Seated Ludo -> departing players release corners and last departure transitions cleanly to 0-player cycling
      const lp1 = manager.joinRoom('lp1', { code, role: 'player', playerName: 'LudoA' });
      const lp2 = manager.joinRoom('lp2', { code, role: 'player', playerName: 'LudoB' });
      if (!lp1.ok || !lp2.ok || !lp1.playerId || !lp2.playerId) throw new Error('join failed');
      manager.launchGame('t1', 'ludo');

      let ludoState = manager.getTabletopStateForClient(code, 'table')!;
      expect(ludoState.turnPlayerId).toBe(lp1.playerId);
      expect(ludoState.ludo!.corners[0]).toBe(lp1.playerId);
      expect(ludoState.ludo!.corners[2]).toBe(lp2.playerId);
      expect(ludoState.ludo!.activeCorner).toBe(0);

      // LudoA leaves seat -> corner 0 released, turn advances to LudoB (corner 2)
      const ludoLeave1 = manager.leaveSeat('lp1');
      expect(ludoLeave1.ok).toBe(true);
      expect(ludoLeave1.tabletopChanged).toBe(true);
      ludoState = manager.getTabletopStateForClient(code, 'table')!;
      expect(ludoState.turnPlayerId).toBe(lp2.playerId);
      expect(ludoState.ludo!.corners[0]).toBeNull();
      expect(ludoState.ludo!.corners[2]).toBe(lp2.playerId);
      expect(ludoState.ludo!.activeCorner).toBe(2);

      // LudoB removed -> corner 2 released, falls back to 0-player cycling populated corners [0, 2]
      const ludoRemove2 = manager.removePlayer('t1', lp2.playerId);
      expect(ludoRemove2.ok).toBe(true);
      expect(ludoRemove2.tabletopChanged).toBe(true);
      ludoState = manager.getTabletopStateForClient(code, 'table')!;
      expect(ludoState.turnPlayerId).toBeNull();
      expect(ludoState.ludo!.corners[2]).toBeNull();
      expect(ludoState.ludo!.activeCorner).toBe(0);

      // Next turn in 0-player fallback cycles only populated corners: 0 -> 2 -> 0
      expect(manager.advanceTurn('t1').result).toEqual({ ok: true });
      expect(manager.getTabletopStateForClient(code, 'table')!.ludo!.activeCorner).toBe(2);
      expect(manager.advanceTurn('t1').result).toEqual({ ok: true });
      expect(manager.getTabletopStateForClient(code, 'table')!.ludo!.activeCorner).toBe(0);
    } finally {
      db.close();
    }
  });

  it('supports passive TV defaults, remote tvDisplay updates, persistence, and overlay reset on launch', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('tv-passive', {
        role: 'table',
        locale: 'de',
        passiveTv: true,
      });
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      expect(created.room.tvDisplay.cleanMode).toBe(true);
      expect(created.room.tvDisplay.locale).toBe('de');
      expect(created.room.tvDisplay.itemScale).toBe(1.25);
      expect(created.room.tvDisplay.textScale).toBe(1.15);
      expect(created.room.tvPairCode).toMatch(/^\d{4}$/);

      // Joining as a player clears the standby TV pair code
      const p1 = manager.joinRoom('p1', {
        code: created.room.code,
        role: 'player',
        playerName: 'Oma',
      });
      expect(p1.ok).toBe(true);
      if (!p1.ok) return;
      expect(p1.room.tvPairCode).toBeNull();

      // Any player can remotely update TV display settings with clamping
      const updated = manager.updateTvDisplay('p1', {
        theme: 'midnight',
        locale: 'en',
        itemScale: 9.9,
        textScale: 0.2,
        fourColorSuits: true,
        flatTableRotate: true,
        muted: true,
        activeOverlay: 'qr',
      });
      expect(updated.ok).toBe(true);
      if (!updated.ok) return;
      expect(updated.room.tvDisplay).toMatchObject({
        cleanMode: true,
        theme: 'midnight',
        locale: 'en',
        itemScale: 2.0,
        textScale: 0.85,
        fourColorSuits: true,
        flatTableRotate: true,
        muted: true,
        activeOverlay: 'qr',
        revision: 1,
      });

      // Launching a game automatically clears activeOverlay back to 'none'
      const launched = manager.launchGame('p1', 'color-match');
      expect(launched.ok).toBe(true);
      if (!launched.ok) return;
      expect(launched.room.tvDisplay.activeOverlay).toBe('none');

      // Reloading from SQLite restores persisted tvDisplay settings
      const reloaded = new RoomManager(db);
      const restored = reloaded.getPublicState(created.room.code);
      expect(restored?.tvDisplay).toMatchObject({
        cleanMode: true,
        theme: 'midnight',
        locale: 'en',
        itemScale: 2.0,
        textScale: 0.85,
        fourColorSuits: true,
        flatTableRotate: true,
        muted: true,
        activeOverlay: 'none',
        revision: 1,
      });
    } finally {
      db.close();
    }
  });

  it('links an empty standby TV room to an existing Phones-Only room via 4-digit pair code and rejects occupied TVs', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);

      // 1. Phone starts a Phones-Only room and launches Ludo
      const phoneRoom = manager.createRoom('p1', {
        role: 'player',
        playerName: 'Maya',
        locale: 'en',
      });
      expect(phoneRoom.ok).toBe(true);
      if (!phoneRoom.ok) return;
      expect(phoneRoom.room.tableScreenCount).toBe(0);
      manager.launchGame('p1', 'ludo');

      // 2. Passive TV opens /tv on standby
      const standbyTv = manager.createRoom('tv-standby', {
        role: 'table',
        passiveTv: true,
      });
      expect(standbyTv.ok).toBe(true);
      if (!standbyTv.ok) return;
      const pairCode = standbyTv.room.tvPairCode;
      expect(pairCode).toMatch(/^\d{4}$/);

      // 3. Invalid pair code fails cleanly
      expect(manager.claimTvByPairCode('p1', '999999')).toEqual({
        ok: false,
        error: 'TV_PAIR_CODE_NOT_FOUND',
      });

      // 4. Valid pair code moves the TV socket into Maya's active room & cleans up standby room
      const claimed = manager.claimTvByPairCode('p1', ` ${pairCode} `);
      expect(claimed.ok).toBe(true);
      if (!claimed.ok) return;
      expect(claimed.room.code).toBe(phoneRoom.room.code);
      expect(claimed.room.tableScreenCount).toBe(1);
      expect(claimed.room.tvDisplay.cleanMode).toBe(true);
      expect(claimed.movedSocketIds).toEqual(['tv-standby']);
      expect(claimed.oldRoomCode).toBe(standbyTv.room.code);
      expect(manager.getPublicState(standbyTv.room.code)).toBeUndefined();
      expect(manager.getSocketBinding('tv-standby')).toEqual({
        code: phoneRoom.room.code,
        role: 'table',
      });

      // 5. Re-using the consumed pair code fails
      expect(manager.claimTvByPairCode('p1', pairCode!)).toEqual({
        ok: false,
        error: 'TV_PAIR_CODE_NOT_FOUND',
      });

      // 6. An occupied TV room cannot be claimed
      const occupiedTv = manager.createRoom('tv-busy', { role: 'table', passiveTv: true });
      if (!occupiedTv.ok) return;
      const busyCode = occupiedTv.room.tvPairCode!;
      manager.joinRoom('p2', { code: occupiedTv.room.code, role: 'player', playerName: 'Leo' });
      expect(manager.claimTvByPairCode('p1', busyCode)).toEqual({
        ok: false,
        error: 'TV_PAIR_CODE_NOT_FOUND',
      });
    } finally {
      db.close();
    }
  });
});
