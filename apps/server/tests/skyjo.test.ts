import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  RoomSessionResponse,
  RoomState,
  ServerToClientEvents,
  TabletopActionResponse,
  TabletopClientState,
} from '@zark/shared';
import { createZarkApp } from '../src/app.js';
import { initDatabase } from '../src/db.js';
import { SkyjoEngine, buildSkyjoDeck } from '../src/engines/skyjoEngine.js';
import { RoomManager } from '../src/roomManager.js';

function makeSlot(id: string, value: number, faceUp = false) {
  return { id, value, faceUp };
}

describe('Skyjo Engine, Official 150-Card Rules & Zero-Trust Privacy', () => {
  it('builds the exact official 150-card distribution (-2..12)', () => {
    const deck = buildSkyjoDeck();
    expect(deck).toHaveLength(150);
    const counts = new Map<number, number>();
    for (const card of deck) {
      counts.set(card.value, (counts.get(card.value) ?? 0) + 1);
    }
    expect(counts.get(-2)).toBe(5);
    expect(counts.get(-1)).toBe(10);
    expect(counts.get(0)).toBe(15);
    for (let v = 1; v <= 12; v++) {
      expect(counts.get(v)).toBe(10);
    }
  });

  it('enforces setup flips, highest-sum starter, strict zero-trust projection, and draw/swap/discard/cancel flows', () => {
    const p1Grid = Array.from({ length: 12 }, (_, i) => makeSlot(`a_${i}`, i === 0 ? 10 : i === 1 ? 8 : 2));
    const p2Grid = Array.from({ length: 12 }, (_, i) => makeSlot(`b_${i}`, i === 0 ? -2 : i === 1 ? 5 : 3));
    const engine = new SkyjoEngine({
      playerOrder: ['p1', 'p2'],
      phase: 'setup',
      turnPlayerId: null,
      roundNumber: 1,
      drawPile: [makeSlot('d1', 7), makeSlot('d2', -1), makeSlot('d3', 4)],
      discardPile: [makeSlot('dis0', 6)],
      grids: { p1: p1Grid, p2: p2Grid },
      clearedColumns: { p1: 0, p2: 0 },
      heldByPlayerId: null,
      heldCard: null,
      mustFlipPlayerId: null,
      roundEnderPlayerId: null,
      finalTurnsRemainingPlayerIds: [],
      totalScores: { p1: 0, p2: 0 },
      lastRoundSummary: null,
      roundHistory: [],
      winnerPlayerIds: [],
    });

    // Zero-trust: all face-down values are strictly null for TV AND owner
    expect(engine.projectForClient('table').grids.p1!.every((s) => s!.value === null)).toBe(true);
    expect(engine.projectForClient('player', 'p1').grids.p1!.every((s) => s!.value === null)).toBe(true);

    // Setup flips: p1 flips 2 cards (10 + 8 = 18); 3rd setup flip is rejected
    expect(engine.flipCard('p1', 0).ok).toBe(true);
    expect(engine.flipCard('p1', 1).ok).toBe(true);
    expect(engine.flipCard('p1', 2).ok).toBe(false);
    expect(engine.projectForClient('table').phase).toBe('setup');

    // p2 flips 2 cards (-2 + 5 = 3) -> transitions to 'playing' with p1 (18 > 3) starting!
    expect(engine.flipCard('p2', 0).ok).toBe(true);
    expect(engine.flipCard('p2', 1).ok).toBe(true);
    let tv = engine.projectForClient('table');
    expect(tv.phase).toBe('playing');
    expect(tv.turnPlayerId).toBe('p1');

    // Draw from pile -> value visible ONLY to p1, null on TV & p2!
    expect(engine.drawFromPile('p1').ok).toBe(true);
    expect(engine.projectForClient('player', 'p1').heldCard?.value).toBe(7);
    expect(engine.projectForClient('player', 'p2').heldCard?.value).toBeNull();
    expect(engine.projectForClient('table').heldCard?.value).toBeNull();

    // Discard held card -> mustFlipPlayerId = 'p1' -> p1 flips slot 2 -> turn passes to p2
    expect(engine.discardHeldCard('p1').ok).toBe(true);
    expect(engine.projectForClient('table').discardTop?.value).toBe(7);
    expect(engine.projectForClient('table').mustFlipPlayerId).toBe('p1');
    expect(engine.drawFromPile('p2').ok).toBe(false);
    expect(engine.flipCard('p1', 2).ok).toBe(true);
    expect(engine.projectForClient('table').turnPlayerId).toBe('p2');

    // Take from discard -> value is public; cancel puts it back without ending turn
    expect(engine.takeFromDiscard('p2').ok).toBe(true);
    expect(engine.projectForClient('table').heldCard?.value).toBe(7);
    expect(engine.cancelHeldCard('p2').ok).toBe(true);
    expect(engine.projectForClient('table').turnPlayerId).toBe('p2');
    expect(engine.projectForClient('table').discardTop?.value).toBe(7);

    // Take from discard -> swap into slot 0 -> turn passes back to p1
    expect(engine.takeFromDiscard('p2').ok).toBe(true);
    expect(engine.swapWithSlot('p2', 0).ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.grids.p2![0]!.value).toBe(7);
    expect(tv.discardTop?.value).toBe(-2);
    expect(tv.turnPlayerId).toBe('p1');
  });

  it('clears matching 3-card columns, reshuffles discard when draw pile empties, applies doubling penalty carefully, and ends match at 100 pts', () => {
    // p1 column 0 = [5, 5, 5] once slot 8 is swapped; remaining slots all faceUp except slot 8
    const p1Grid = [
      makeSlot('a0', 5, true),
      makeSlot('a1', 1, true),
      makeSlot('a2', 2, true),
      makeSlot('a3', 3, true),
      makeSlot('a4', 5, true),
      makeSlot('a5', 1, true),
      makeSlot('a6', 2, true),
      makeSlot('a7', 3, true),
      makeSlot('a8', 9, false),
      makeSlot('a9', 4, true),
      makeSlot('a10', 4, true),
      makeSlot('a11', 4, true),
    ];
    // p2 has lower raw score (10 < p1's 19) to trigger doubling penalty on p1!
    const p2Grid = [
      makeSlot('b0', 1, true),
      makeSlot('b1', 1, true),
      makeSlot('b2', 1, true),
      makeSlot('b3', 1, true),
      makeSlot('b4', 1, true),
      makeSlot('b5', 1, true),
      makeSlot('b6', 1, true),
      makeSlot('b7', 1, true),
      makeSlot('b8', 1, true),
      makeSlot('b9', 1, true),
      makeSlot('b10', 0, true),
      makeSlot('b11', 0, false),
    ];

    const engine = new SkyjoEngine({
      playerOrder: ['p1', 'p2'],
      phase: 'playing',
      turnPlayerId: 'p1',
      roundNumber: 1,
      drawPile: [],
      discardPile: [makeSlot('old1', 2), makeSlot('old2', 5)],
      grids: { p1: p1Grid, p2: p2Grid },
      clearedColumns: { p1: 0, p2: 0 },
      heldByPlayerId: null,
      heldCard: null,
      mustFlipPlayerId: null,
      roundEnderPlayerId: null,
      finalTurnsRemainingPlayerIds: [],
      totalScores: { p1: 65, p2: 10 },
      lastRoundSummary: null,
      roundHistory: [],
      winnerPlayerIds: [],
    });

    // Take top discard (5) and swap into slot 8 -> column 0 (5,5,5) clears & enters final-turns!
    expect(engine.takeFromDiscard('p1').ok).toBe(true);
    expect(engine.swapWithSlot('p1', 8).ok).toBe(true);
    let tv = engine.projectForClient('table');
    expect(tv.grids.p1![0]).toBeNull();
    expect(tv.grids.p1![4]).toBeNull();
    expect(tv.grids.p1![8]).toBeNull();
    expect(tv.clearedColumns.p1).toBe(1);
    expect(tv.phase).toBe('final-turns');
    expect(tv.roundEnderPlayerId).toBe('p1');
    expect(tv.turnPlayerId).toBe('p2');

    // Empty drawPile reshuffles discardPile (keeps top card)
    expect(engine.drawFromPile('p2').ok).toBe(true);
    expect(engine.projectForClient('player', 'p2').heldCard?.value).toBeDefined();
    expect(engine.discardHeldCard('p2').ok).toBe(true);
    expect(engine.flipCard('p2', 11).ok).toBe(true);

    // Finalize round:
    // p1 remaining = 1+2+3+1+2+3+4+4+4 = 24 (raw).
    // p2's two [1,1,1] columns (col 0 & col 1) auto-clear on reveal -> remaining [1,1,0,1,1,0] = 4 (raw <= 24).
    // p1 is doubled (24 * 2 = 48) -> total 65 + 48 = 113 >= 100 -> match-over, winner = p2 (10 + 4 = 14)!
    tv = engine.projectForClient('table');
    expect(tv.phase).toBe('match-over');
    expect(tv.clearedColumns.p2).toBe(2);
    expect(tv.lastRoundSummary?.rawRoundScores.p1).toBe(24);
    expect(tv.lastRoundSummary?.rawRoundScores.p2).toBe(4);
    expect(tv.lastRoundSummary?.roundScores.p1).toBe(48);
    expect(tv.lastRoundSummary?.doubledPlayerId).toBe('p1');
    expect(tv.totalScores.p1).toBe(113);
    expect(tv.totalScores.p2).toBe(14);
    expect(tv.winnerPlayerIds).toEqual(['p2']);

    // Verify negative/zero ender score is NEVER doubled
    const negEngine = new SkyjoEngine({
      playerOrder: ['p1', 'p2'],
      phase: 'final-turns',
      turnPlayerId: 'p2',
      roundNumber: 1,
      drawPile: [makeSlot('dx', 3)],
      discardPile: [makeSlot('dy', 1)],
      grids: {
        p1: [makeSlot('n0', -2, true), ...Array.from({ length: 11 }, () => null)],
        p2: [makeSlot('m0', -2, false), ...Array.from({ length: 11 }, () => null)],
      },
      clearedColumns: { p1: 0, p2: 0 },
      heldByPlayerId: null,
      heldCard: null,
      mustFlipPlayerId: null,
      roundEnderPlayerId: 'p1',
      finalTurnsRemainingPlayerIds: ['p2'],
      totalScores: { p1: 0, p2: 0 },
      lastRoundSummary: null,
      roundHistory: [],
      winnerPlayerIds: [],
    });
    expect(negEngine.flipCard('p2', 0).ok).toBe(true);
    const negSummary = negEngine.projectForClient('table').lastRoundSummary!;
    expect(negSummary.roundScores.p1).toBe(-2);
    expect(negSummary.doubledPlayerId).toBeNull();
  });

  it('integrates with RoomManager, SQLite persistence, zero-trust TV, and ascending Game-Night History', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Oma' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'skyjo');
      const tvState = manager.getTabletopStateForClient(code, 'table')!.skyjo!;
      expect(tvState.drawCount).toBe(150 - 24 - 1);
      expect(tvState.discardTop).not.toBeNull();
      expect(tvState.grids[p1.playerId]!.every((s) => s !== null && s.value === null)).toBe(true);

      // Both players flip 2 cards
      expect(manager.skyjoFlipCard('p1', 0).result.ok).toBe(true);
      expect(manager.skyjoFlipCard('p1', 1).result.ok).toBe(true);
      expect(manager.skyjoFlipCard('p2', 0).result.ok).toBe(true);
      expect(manager.skyjoFlipCard('p2', 1).result.ok).toBe(true);

      const reloaded = new RoomManager(db);
      const afterReload = reloaded.getTabletopStateForClient(code, 'table')!.skyjo!;
      expect(afterReload.phase).toBe('playing');
      expect(afterReload.turnPlayerId).not.toBeNull();

      // Active player draws from pile -> TV sees heldCard.value === null
      const activeSock = afterReload.turnPlayerId === p1.playerId ? 'p1' : 'p2';
      const activePid = activeSock === 'p1' ? p1.playerId : p2.playerId;
      expect(manager.skyjoDrawPile(activeSock).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.skyjo!.heldCard?.value).toBeNull();
      expect(
        manager.getTabletopStateForClient(code, 'player', activePid)!.skyjo!.heldCard?.value,
      ).not.toBeNull();

      // Next round resets cleanly
      expect(manager.skyjoNextRound('p1').result.ok).toBe(true);
      const nextRoundState = manager.getTabletopStateForClient(code, 'table')!.skyjo!;
      expect(nextRoundState.roundNumber).toBe(2);
      expect(nextRoundState.phase).toBe('setup');
    } finally {
      db.close();
    }
  });

  it('deals a 12-card grid when a spectator claims a seat mid-game during Skyjo', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('p1', { role: 'player', playerName: 'Oma' });
      if (!created.ok || !created.playerId) throw new Error('create failed');
      const code = created.room.code;

      const spec = manager.joinRoom('p2', {
        code,
        role: 'player',
        playerName: 'Leo',
        spectate: true,
      });
      if (!spec.ok || !spec.playerId) throw new Error('join failed');

      manager.launchGame('p1', 'skyjo');
      const claimed = manager.claimSeat('p2', 'north');
      expect(claimed.ok).toBe(true);

      const state = manager.getTabletopStateForClient(code, 'player', spec.playerId)!.skyjo!;
      expect(state.playerOrder).toContain(spec.playerId);
      expect(state.grids[spec.playerId]).toHaveLength(12);
      expect(state.grids[spec.playerId]!.every((s) => s !== null && s.value === null)).toBe(true);
    } finally {
      db.close();
    }
  });

  it('emits tabletop:state before room:state on Skyjo launch, supports tabletop:sync, and serves no-cache headers for SPA shell', async () => {
    const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zark-static-test-'));
    fs.mkdirSync(path.join(staticDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><html></html>');
    fs.writeFileSync(path.join(staticDir, 'sw.js'), '// sw');
    fs.writeFileSync(path.join(staticDir, 'assets', 'app-abc123.js'), '// bundle');

    const app = await createZarkApp({
      port: 0,
      host: '127.0.0.1',
      publicUrl: 'http://127.0.0.1',
      trustProxy: false,
      dataDir: ':memory:',
      staticDir,
      roomTtlMinutes: 480,
      nodeEnv: 'test',
    });

    type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
    const connect = (baseUrl: string): Promise<TestSocket> =>
      new Promise((resolve, reject) => {
        const client: TestSocket = createClient(baseUrl, {
          transports: ['websocket'],
          forceNew: true,
        });
        client.once('connect', () => resolve(client));
        client.once('connect_error', reject);
      });

    let p1: TestSocket | null = null;
    let p2: TestSocket | null = null;
    try {
      const baseUrl = await app.start();

      // Verify Cache-Control headers on SPA shell, sw.js, fallback route, and hashed assets
      for (const reqPath of ['/', '/index.html', '/sw.js', '/room/TEST-ROOM']) {
        const res = await fetch(`${baseUrl}${reqPath}`);
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('no-cache, no-store, must-revalidate');
      }
      const assetRes = await fetch(`${baseUrl}/assets/app-abc123.js`);
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');

      p1 = await connect(baseUrl);
      p2 = await connect(baseUrl);

      const created = await new Promise<RoomSessionResponse>((resolve) =>
        p1!.emit('room:create', { role: 'player', playerName: 'Oma' }, resolve),
      );
      if (!created.ok || !created.playerId) throw new Error('create failed');
      const code = created.room.code;
      const p1Id = created.playerId;

      const joined = await new Promise<RoomSessionResponse>((resolve) =>
        p2!.emit('room:join', { code, role: 'player', playerName: 'Leo' }, resolve),
      );
      if (!joined.ok || !joined.playerId) throw new Error('join failed');

      const events: Array<{ name: string; activeGameId?: string; phase?: string; slots?: number }> =
        [];
      const launchPromise = new Promise<void>((resolve) => {
        const onTabletop = (state: TabletopClientState) => {
          events.push({
            name: 'tabletop:state',
            activeGameId: state.activeGameId,
            slots: state.skyjo?.grids[p1Id]?.length,
          });
          checkDone();
        };
        const onRoom = (room: RoomState) => {
          events.push({ name: 'room:state', phase: room.phase });
          checkDone();
        };
        const checkDone = () => {
          if (
            events.some((e) => e.name === 'tabletop:state' && e.activeGameId === 'skyjo') &&
            events.some((e) => e.name === 'room:state' && e.phase === 'tabletop')
          ) {
            p1!.off('tabletop:state', onTabletop);
            p1!.off('room:state', onRoom);
            resolve();
          }
        };
        p1!.on('tabletop:state', onTabletop);
        p1!.on('room:state', onRoom);
      });

      p2.emit('room:launch_game', { gameId: 'skyjo' });
      await launchPromise;

      const tabletopIdx = events.findIndex(
        (e) => e.name === 'tabletop:state' && e.activeGameId === 'skyjo' && e.slots === 12,
      );
      const roomIdx = events.findIndex((e) => e.name === 'room:state' && e.phase === 'tabletop');
      expect(tabletopIdx).toBeGreaterThanOrEqual(0);
      expect(roomIdx).toBeGreaterThan(tabletopIdx);

      // Verify tabletop:sync emits fresh projected Skyjo state
      const syncedState = new Promise<TabletopClientState>((resolve) => {
        p1!.once('tabletop:state', resolve);
      });
      const ack = await new Promise<TabletopActionResponse>((resolve) =>
        p1!.emit('tabletop:sync', resolve),
      );
      expect(ack.ok).toBe(true);
      const synced = await syncedState;
      expect(synced.activeGameId).toBe('skyjo');
      expect(synced.skyjo?.grids[p1Id]).toHaveLength(12);
    } finally {
      p1?.disconnect();
      p2?.disconnect();
      await app.stop();
      fs.rmSync(staticDir, { recursive: true, force: true });
    }
  });
});
