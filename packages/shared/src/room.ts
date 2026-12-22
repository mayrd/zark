export const SUPPORTED_LOCALE_CODES = ['en', 'de', 'es', 'fr'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALE_CODES)[number];

/**
 * Normalizes a locale tag (e.g. "de-DE", "FR", "es_ES") to a supported Zark locale,
 * falling back to "en" when omitted or unsupported.
 */
export function normalizeLocale(raw?: string | null): SupportedLocale {
  if (!raw) return 'en';
  const primary = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (primary === 'en' || primary === 'de' || primary === 'es' || primary === 'fr') {
    return primary;
  }
  return 'en';
}

export type TableEdge = 'north' | 'south' | 'east' | 'west';

export const TABLE_EDGES: readonly TableEdge[] = ['north', 'south', 'east', 'west'] as const;

export const EDGE_CAPACITY: Readonly<Record<TableEdge, number>> = {
  north: 3,
  south: 3,
  east: 2,
  west: 2,
};

export const MAX_SEATED_PLAYERS = 8;

export type DeviceRole = 'table' | 'player';
export type RoomPhase = 'lobby' | 'tabletop';
export type PlayerPresence = 'online' | 'away';

export type RoomErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'INVALID_CODE'
  | 'INVALID_NAME'
  | 'INVALID_LOBBY_PIN'
  | 'ROOM_FULL'
  | 'EDGE_FULL'
  | 'PLAYER_NOT_FOUND'
  | 'RATE_LIMITED'
  | 'NOT_IN_ROOM'
  | 'TV_PAIR_CODE_NOT_FOUND'
  | 'TV_ROOM_OCCUPIED'
  | 'SAVE_NOT_FOUND';

export interface SavedGameSummary {
  id: string;
  roomCode: string;
  label: string;
  gameId: string;
  playerNames: string[];
  createdAt: number;
}

export interface SessionStanding {
  playerId: string | null;
  name: string;
  score: number;
  accentId?: string;
}

export interface SessionHistoryEntry {
  id: string;
  roomCode: string;
  gameId: string;
  winnerName: string | null;
  standings: SessionStanding[];
  playedAt: number;
}

export type TvOverlayKind = 'none' | 'qr' | 'scoreboard';
export type TvThemeId = 'walnut' | 'sunlit' | 'midnight';

export interface TvDisplaySettings {
  cleanMode: boolean;
  theme: TvThemeId;
  locale: SupportedLocale;
  itemScale: number;
  textScale: number;
  fourColorSuits: boolean;
  flatTableRotate: boolean;
  muted: boolean;
  activeOverlay: TvOverlayKind;
  revision: number;
}

export type TvDisplayUpdatePayload = Partial<Omit<TvDisplaySettings, 'revision'>>;

export function createDefaultTvDisplay(
  locale: SupportedLocale = 'en',
  passiveTv: boolean = false,
): TvDisplaySettings {
  return {
    cleanMode: passiveTv,
    theme: 'walnut',
    locale,
    itemScale: passiveTv ? 1.25 : 1,
    textScale: passiveTv ? 1.15 : 1,
    fourColorSuits: false,
    flatTableRotate: false,
    muted: false,
    activeOverlay: 'none',
    revision: 0,
  };
}

export interface SeatPosition {
  edge: TableEdge;
  slot: number;
}

export const PLAYER_AVATAR_IDS = [
  'fox',
  'owl',
  'bear',
  'cat',
  'turtle',
  'star',
  'crown',
  'rocket',
] as const;

export type PlayerAvatarId = (typeof PLAYER_AVATAR_IDS)[number];

export interface PlayerAvatarMeta {
  id: PlayerAvatarId;
  label: string;
}

export const PLAYER_AVATARS: readonly PlayerAvatarMeta[] = [
  { id: 'fox', label: 'Fox' },
  { id: 'owl', label: 'Owl' },
  { id: 'bear', label: 'Bear' },
  { id: 'cat', label: 'Cat' },
  { id: 'turtle', label: 'Turtle' },
  { id: 'star', label: 'Star' },
  { id: 'crown', label: 'Crown' },
  { id: 'rocket', label: 'Rocket' },
] as const;

export function normalizeAvatarId(raw?: string | null): PlayerAvatarId {
  if (raw && (PLAYER_AVATAR_IDS as readonly string[]).includes(raw)) {
    return raw as PlayerAvatarId;
  }
  return 'fox';
}

export interface RoomPlayer {
  id: string;
  name: string;
  initials: string;
  accentId: string;
  avatarId?: PlayerAvatarId;
  seat: SeatPosition | null;
  presence: PlayerPresence;
  joinedAt: number;
}

export interface RoomState {
  code: string;
  locale?: SupportedLocale;
  phase: RoomPhase;
  createdAt: number;
  updatedAt: number;
  players: RoomPlayer[];
  tableScreenCount: number;
  tvDisplay: TvDisplaySettings;
  tvPairCode?: string | null;
  savedGames?: SavedGameSummary[];
  gameNightHistory?: SessionHistoryEntry[];
}

export interface RoomCreatePayload {
  role: DeviceRole;
  playerName?: string;
  accentId?: string;
  avatarId?: PlayerAvatarId;
  locale?: SupportedLocale;
  passiveTv?: boolean;
  lobbyPin?: string;
}

export interface RoomJoinPayload {
  code: string;
  role: DeviceRole;
  playerName?: string;
  accentId?: string;
  avatarId?: PlayerAvatarId;
  playerToken?: string;
  spectate?: boolean;
}

export interface RoomCreateResponse {
  ok: true;
  room: RoomState;
  role: DeviceRole;
  playerId?: string;
  playerToken?: string;
}

export interface RoomErrorResponse {
  ok: false;
  error: RoomErrorCode;
}

export type RoomSessionResponse = RoomCreateResponse | RoomErrorResponse;

export interface RoomMutationResponse {
  ok: true;
  room: RoomState;
}

export type RoomActionResponse = RoomMutationResponse | RoomErrorResponse;

export interface ClaimSeatPayload {
  edge: TableEdge;
  playerId?: string;
}

export interface LeaveSeatPayload {
  playerId?: string;
}

export interface UpdateProfilePayload {
  name?: string;
  accentId?: string;
  avatarId?: PlayerAvatarId;
}

export interface RemovePlayerPayload {
  playerId: string;
}

export interface SetPhasePayload {
  phase: RoomPhase;
}

export interface ClaimTvPayload {
  pairCode: string;
}

export interface SaveGamePayload {
  label: string;
}

export interface LoadSavedGamePayload {
  saveId: string;
}

export interface DeleteSavedGamePayload {
  saveId: string;
}

export interface RecordHistoryPayload {
  winnerName?: string | null;
}

export interface TvLinkedEvent {
  room: RoomState;
  role: 'table';
}

export interface RoomLookupResponse {
  exists: boolean;
  code: string;
  phase?: RoomPhase;
  seatedCount?: number;
  maxSeated?: number;
  tableScreenCount?: number;
}

/**
 * Normalizes spoken word-pair codes forgivingly:
 * - "neon fox", "neon_fox", "  NEON--FOX " -> "NEON-FOX"
 * - "göld fuchs", "groß-bär" -> "GOLD-FUCHS", "GROSS-BAR"
 */
export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/[^A-Z0-9-]/g, '');
}

/**
 * Returns a hyphen-free normalized room code for separator-insensitive matching
 * (e.g. "GOLD-FUCHS", "gold fuchs", and "goldfuchs" all yield "GOLDFUCHS").
 */
export function compactRoomCode(raw: string): string {
  return normalizeRoomCode(raw).replace(/-/g, '');
}

/**
 * Computes crisp 1-2 character uppercase initials from a player nickname.
 */
export function extractInitials(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '??';
  const parts = cleaned.split(' ');
  if (parts.length >= 2) {
    const first = parts[0]?.[0] ?? '';
    const second = parts[1]?.[0] ?? '';
    return `${first}${second}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase();
}
