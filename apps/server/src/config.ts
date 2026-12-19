import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ServerConfig {
  port: number;
  host: string;
  publicUrl: string;
  trustProxy: boolean;
  dataDir: string;
  staticDir: string;
  roomTtlMinutes: number;
  nodeEnv: string;
  lobbyPin?: string | null;
}

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const defaultStaticDir = path.resolve(currentDir, '../../web/dist');

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ServerConfig {
  const port = Number.parseInt(env.PORT ?? '3000', 10);
  const roomTtlMinutes = Number.parseInt(env.ROOM_TTL_MINUTES ?? '480', 10);
  const lobbyPin = env.LOBBY_PIN?.trim() || null;

  return {
    port: Number.isNaN(port) ? 3000 : port,
    host: env.HOST ?? '0.0.0.0',
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${Number.isNaN(port) ? 3000 : port}`).replace(/\/+$/, ''),
    trustProxy: env.TRUST_PROXY === 'true' || env.TRUST_PROXY === '1',
    dataDir: path.resolve(env.DATA_DIR ?? './data'),
    staticDir: path.resolve(env.STATIC_DIR ?? defaultStaticDir),
    roomTtlMinutes: Number.isNaN(roomTtlMinutes) ? 480 : roomTtlMinutes,
    nodeEnv: env.NODE_ENV ?? 'development',
    lobbyPin,
  };
}
