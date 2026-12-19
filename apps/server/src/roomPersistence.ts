import {
  normalizeAvatarId,
  normalizeLocale,
  type GamePackDef,
  type PlayerAvatarId,
  type RoomPhase,
  type RoomPlayer,
  type RoomState,
  type SavedGameSummary,
  type SeatPosition,
  type SessionHistoryEntry,
  type SupportedLocale,
  type TvDisplaySettings,
} from '@zark/shared';
import { sanitizeTvDisplay } from './roomSanitizers.js';
import { TabletopEngine, type PersistedTabletopState } from './tabletopEngine.js';

export interface InternalPlayer extends RoomPlayer {
  token: string;
  socketIds: Set<string>;
}

export interface InternalRoom {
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
  lastRecordedOutcomeKey: string | null;
}

export interface PersistedRoomPayload {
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

export function serializePublicRoom(
  room: InternalRoom,
  savedGames: SavedGameSummary[] = [],
  gameNightHistory: SessionHistoryEntry[] = [],
): RoomState {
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
    savedGames,
    gameNightHistory,
  };
}

export function serializePersistedRoom(room: InternalRoom): PersistedRoomPayload {
  return {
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
}

export function hydratePersistedRoom(
  stateJson: string,
  extraPacks: readonly GamePackDef[] = [],
): InternalRoom {
  const parsed = JSON.parse(stateJson) as PersistedRoomPayload;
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
  return {
    code: parsed.code,
    locale,
    phase: parsed.phase,
    createdAt: parsed.createdAt,
    updatedAt: parsed.updatedAt,
    players,
    tableSocketIds: new Set(),
    tabletop: new TabletopEngine(parsed.tabletop, extraPacks),
    tvDisplay: sanitizeTvDisplay(parsed.tvDisplay, locale),
    tvPairCode: null,
    lastRecordedOutcomeKey: null,
  };
}
