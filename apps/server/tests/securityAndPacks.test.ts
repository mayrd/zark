import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type {
  ClientToServerEvents,
  CustomGamePackDef,
  RoomActionResponse,
  RoomSessionResponse,
  ServerPublicConfig,
  ServerToClientEvents,
  TabletopClientState,
} from '@zark/shared';
import { createZarkApp, type ZarkApp } from '../src/app.js';

function connectSocket(baseUrl: string): Promise<Socket<ServerToClientEvents, ClientToServerEvents>> {
  const socket: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(baseUrl, {
    transports: ['websocket'],
    forceNew: true,
  });
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

describe('Phase 3 — LOBBY_PIN, Security Headers & Drop-in Custom Game Packs', () => {
  let tempDir: string;
  let app: ZarkApp;
  let baseUrl: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zark-sec-packs-'));
    const packsDir = path.join(tempDir, 'packs');
    fs.mkdirSync(packsDir, { recursive: true });

    // Valid custom pack
    fs.writeFileSync(
      path.join(packsDir, '01-family-hearts.json'),
      JSON.stringify({
        id: 'custom:family-hearts',
        title: 'Family Hearts',
        description: 'Classic hearts with our house rules.',
        category: 'classic',
        accentId: 'rose',
        minPlayers: 2,
        maxPlayers: 4,
        durationMinutes: '20–30',
        deckPreset: 'skat-32',
        initialDealCount: 4,
        zones: [{ id: 'draw', kind: 'draw', x: 0.3, y: 0.5, w: 0.16, h: 0.36 }],
        modules: { turnTracker: true, scoreSheet: 'standard' },
        localized: {
          de: { title: 'Familien-Herz', description: 'Klassisches Herz nach Hausregeln.' },
        },
        rulesSummary: 'Avoid hearts and play the highest card of the led suit.',
        rulesSteps: ['Deal 4 cards each.', 'Follow suit when possible.'],
      }),
    );

    // Malformed JSON file (must be skipped safely)
    fs.writeFileSync(path.join(packsDir, '02-broken.json'), '{not valid json');

    // Invalid schema file (missing custom: prefix)
    fs.writeFileSync(
      path.join(packsDir, '03-invalid-schema.json'),
      JSON.stringify({
        id: 'bad-id-without-prefix',
        title: 'Bad Pack',
        description: 'Should be skipped.',
        category: 'classic',
        minPlayers: 2,
        maxPlayers: 4,
        deckPreset: 'standard-52',
      }),
    );

    app = await createZarkApp({
      port: 0,
      host: '127.0.0.1',
      publicUrl: 'http://127.0.0.1',
      trustProxy: false,
      dataDir: tempDir,
      staticDir: '/nonexistent-static-dir',
      roomTtlMinutes: 60,
      nodeEnv: 'test',
      lobbyPin: '2468',
    });
    baseUrl = await app.start();
  });

  afterAll(async () => {
    await app.stop();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('sets hardened security headers and exposes pinRequired + valid customPacks on /api/config and /api/packs', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(healthRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(healthRes.headers.get('referrer-policy')).toBe('same-origin');
    expect(healthRes.headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(healthRes.headers.get('permissions-policy')).toContain('camera=()');

    const cfgRes = await fetch(`${baseUrl}/api/config`);
    expect(cfgRes.status).toBe(200);
    expect(cfgRes.headers.get('x-content-type-options')).toBe('nosniff');
    const cfg = (await cfgRes.json()) as ServerPublicConfig;
    expect(cfg.pinRequired).toBe(true);
    expect(cfg.customPacks).toHaveLength(1);
    expect(cfg.customPacks[0]?.id).toBe('custom:family-hearts');
    expect(cfg.customPacks[0]?.localized?.de?.title).toBe('Familien-Herz');

    const packsRes = await fetch(`${baseUrl}/api/packs`);
    expect(packsRes.status).toBe(200);
    const packsBody = (await packsRes.json()) as {
      builtIn: Array<{ id: string }>;
      custom: CustomGamePackDef[];
    };
    expect(packsBody.builtIn.length).toBeGreaterThanOrEqual(9);
    expect(packsBody.custom).toHaveLength(1);
    expect(packsBody.custom[0]?.id).toBe('custom:family-hearts');
  });

  it('enforces LOBBY_PIN on room:create while allowing room:join without PIN and launching custom packs', async () => {
    const host = await connectSocket(baseUrl);
    const guest = await connectSocket(baseUrl);
    try {
      const missingPin = await new Promise<RoomSessionResponse>((resolve) => {
        host.emit('room:create', { role: 'table' }, resolve);
      });
      expect(missingPin).toEqual({ ok: false, error: 'INVALID_LOBBY_PIN' });

      const wrongPin = await new Promise<RoomSessionResponse>((resolve) => {
        host.emit('room:create', { role: 'table', lobbyPin: '9999' }, resolve);
      });
      expect(wrongPin).toEqual({ ok: false, error: 'INVALID_LOBBY_PIN' });

      const created = await new Promise<RoomSessionResponse>((resolve) => {
        host.emit('room:create', { role: 'table', lobbyPin: '2468' }, resolve);
      });
      if (!created.ok) throw new Error(`Expected create to succeed, got ${created.error}`);
      const code = created.room.code;

      const joined = await new Promise<RoomSessionResponse>((resolve) => {
        guest.emit('room:join', { code, role: 'player', playerName: 'Nora' }, resolve);
      });
      if (!joined.ok || !joined.playerId) throw new Error('Expected guest join without PIN');

      const tabletopPromise = new Promise<TabletopClientState>((resolve) => {
        const onState = (state: TabletopClientState) => {
          if (state.activeGameId === 'custom:family-hearts') {
            host.off('tabletop:state', onState);
            resolve(state);
          }
        };
        host.on('tabletop:state', onState);
      });

      const launched = await new Promise<RoomActionResponse>((resolve) => {
        host.emit('room:launch_game', { gameId: 'custom:family-hearts' }, resolve);
      });
      expect(launched.ok).toBe(true);

      const tabletop = await tabletopPromise;
      expect(tabletop.activeGameId).toBe('custom:family-hearts');
      expect(tabletop.deckPreset).toBe('skat-32');
      expect(tabletop.handCounts[joined.playerId]).toBe(4);
      expect(tabletop.communityCards).toHaveLength(28);
    } finally {
      host.disconnect();
      guest.disconnect();
    }
  });
});
