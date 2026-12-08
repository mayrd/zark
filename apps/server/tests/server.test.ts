import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, HealthResponse, ServerToClientEvents } from '@zark/shared';
import { createZarkApp, type ZarkApp } from '../src/app.js';

describe('Zark Milestone 0 server', () => {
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

  it('returns healthy status, SQLite metadata, and proxy config from GET /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`, {
      headers: {
        'x-forwarded-proto': 'https',
        'x-forwarded-host': 'zark.example.com',
      },
    });

    expect(res.status).toBe(200);
    const body = (await res.json()) as HealthResponse;

    expect(body.status).toBe('ok');
    expect(body.service).toBe('zark');
    expect(body.db.status).toBe('connected');
    expect(body.db.schemaVersion).toBe(2);
    expect(body.proxy.trustProxy).toBe(true);
    expect(body.proxy.publicUrl).toBe('https://zark.example.com');
    expect(body.proxy.detectedOrigin).toBe('https://zark.example.com');
  });

  it('upgrades Socket.IO to websocket and echoes diagnostics:ping with latency metadata', async () => {
    const client: Socket<ServerToClientEvents, ClientToServerEvents> = createClient(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
    });

    try {
      await new Promise<void>((resolve, reject) => {
        client.once('connect', () => resolve());
        client.once('connect_error', reject);
      });

      expect(client.io.engine.transport.name).toBe('websocket');

      const sentAt = Date.now();
      const pong = await new Promise<{
        seq: number;
        message?: string;
        clientTimestamp: number;
        serverTimestamp: number;
        connectedClients: number;
      }>((resolve) => {
        client.emit(
          'diagnostics:ping',
          { clientTimestamp: sentAt, seq: 42, message: 'hello-npm' },
          (response) => resolve(response),
        );
      });

      expect(pong.seq).toBe(42);
      expect(pong.message).toBe('hello-npm');
      expect(pong.clientTimestamp).toBe(sentAt);
      expect(pong.serverTimestamp).toBeGreaterThanOrEqual(sentAt - 1000);
      expect(pong.connectedClients).toBeGreaterThanOrEqual(1);
    } finally {
      client.disconnect();
    }
  });
});
