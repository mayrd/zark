import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import {
  SUPPORTED_LOCALE_CODES,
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
});
