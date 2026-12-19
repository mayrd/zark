import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface StoredRoomSnapshot {
  code: string;
  stateJson: string;
  updatedAt: number;
}

export interface StoredSavedGameRow {
  id: string;
  roomCode: string;
  label: string;
  gameId: string;
  playerNamesJson: string;
  stateJson: string;
  createdAt: number;
}

export interface StoredSessionHistoryRow {
  id: string;
  roomCode: string;
  gameId: string;
  winnerName: string | null;
  standingsJson: string;
  playedAt: number;
}

export interface ZarkDatabase {
  db: Database.Database;
  dbPath: string;
  getSchemaVersion: () => number;
  saveRoomSnapshot: (code: string, stateJson: string, updatedAt: number) => void;
  deleteRoomSnapshot: (code: string) => void;
  loadAllRoomSnapshots: () => StoredRoomSnapshot[];
  saveGameSnapshot: (row: StoredSavedGameRow) => void;
  listSavedGames: (roomCode?: string) => StoredSavedGameRow[];
  getSavedGame: (id: string) => StoredSavedGameRow | null;
  deleteSavedGame: (id: string) => boolean;
  appendSessionHistory: (row: StoredSessionHistoryRow) => void;
  listSessionHistory: (roomCode: string) => StoredSessionHistoryRow[];
  close: () => void;
}

const CURRENT_SCHEMA_VERSION = 3;

export function initDatabase(dataDir: string): ZarkDatabase {
  const isMemory = dataDir === ':memory:';
  let dbPath = ':memory:';

  if (!isMemory) {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(path.join(dataDir, 'packs'), { recursive: true });
    dbPath = path.join(dataDir, 'zark.db');
  }

  const db = new Database(dbPath);
  if (!isMemory) {
    db.pragma('journal_mode = WAL');
  }
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS zark_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      state_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS saved_games (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      label TEXT NOT NULL,
      game_id TEXT NOT NULL,
      player_names_json TEXT NOT NULL,
      state_json TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_saved_games_room_created
      ON saved_games (room_code, created_at DESC);

    CREATE TABLE IF NOT EXISTS session_history (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      game_id TEXT NOT NULL,
      winner_name TEXT,
      standings_json TEXT NOT NULL,
      played_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_session_history_room_played
      ON session_history (room_code, played_at DESC);
  `);

  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO zark_meta (key, value, updated_at)
     VALUES ('schema_version', ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(String(CURRENT_SCHEMA_VERSION), now);

  const upsertRoomStmt = db.prepare(
    `INSERT INTO rooms (code, state_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(code) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`,
  );
  const deleteRoomStmt = db.prepare(`DELETE FROM rooms WHERE code = ?`);
  const selectRoomsStmt = db.prepare(`SELECT code, state_json, updated_at FROM rooms`);

  const insertSavedGameStmt = db.prepare(
    `INSERT INTO saved_games (id, room_code, label, game_id, player_names_json, state_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       label = excluded.label,
       game_id = excluded.game_id,
       player_names_json = excluded.player_names_json,
       state_json = excluded.state_json,
       created_at = excluded.created_at`,
  );
  const selectAllSavedGamesStmt = db.prepare(
    `SELECT id, room_code, label, game_id, player_names_json, state_json, created_at
     FROM saved_games
     ORDER BY created_at DESC
     LIMIT 50`,
  );
  const selectSavedGamesByRoomStmt = db.prepare(
    `SELECT id, room_code, label, game_id, player_names_json, state_json, created_at
     FROM saved_games
     WHERE room_code = ?
     ORDER BY created_at DESC
     LIMIT 20`,
  );
  const selectSavedGameByIdStmt = db.prepare(
    `SELECT id, room_code, label, game_id, player_names_json, state_json, created_at
     FROM saved_games
     WHERE id = ?`,
  );
  const deleteSavedGameStmt = db.prepare(`DELETE FROM saved_games WHERE id = ?`);

  const insertHistoryStmt = db.prepare(
    `INSERT INTO session_history (id, room_code, game_id, winner_name, standings_json, played_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const selectHistoryByRoomStmt = db.prepare(
    `SELECT id, room_code, game_id, winner_name, standings_json, played_at
     FROM session_history
     WHERE room_code = ?
     ORDER BY played_at DESC
     LIMIT 20`,
  );

  const mapSavedRow = (row: {
    id: string;
    room_code: string;
    label: string;
    game_id: string;
    player_names_json: string;
    state_json: string;
    created_at: number;
  }): StoredSavedGameRow => ({
    id: row.id,
    roomCode: row.room_code,
    label: row.label,
    gameId: row.game_id,
    playerNamesJson: row.player_names_json,
    stateJson: row.state_json,
    createdAt: row.created_at,
  });

  return {
    db,
    dbPath,
    getSchemaVersion: () => {
      const row = db
        .prepare(`SELECT value FROM zark_meta WHERE key = 'schema_version'`)
        .get() as { value: string } | undefined;
      return row ? Number.parseInt(row.value, 10) : 0;
    },
    saveRoomSnapshot: (code, stateJson, updatedAt) => {
      upsertRoomStmt.run(code, stateJson, updatedAt);
    },
    deleteRoomSnapshot: (code) => {
      deleteRoomStmt.run(code);
    },
    loadAllRoomSnapshots: () => {
      const rows = selectRoomsStmt.all() as Array<{
        code: string;
        state_json: string;
        updated_at: number;
      }>;
      return rows.map((row) => ({
        code: row.code,
        stateJson: row.state_json,
        updatedAt: row.updated_at,
      }));
    },
    saveGameSnapshot: (row) => {
      insertSavedGameStmt.run(
        row.id,
        row.roomCode,
        row.label,
        row.gameId,
        row.playerNamesJson,
        row.stateJson,
        row.createdAt,
      );
    },
    listSavedGames: (roomCode) => {
      const rows = (roomCode
        ? selectSavedGamesByRoomStmt.all(roomCode)
        : selectAllSavedGamesStmt.all()) as Array<{
        id: string;
        room_code: string;
        label: string;
        game_id: string;
        player_names_json: string;
        state_json: string;
        created_at: number;
      }>;
      return rows.map(mapSavedRow);
    },
    getSavedGame: (id) => {
      const row = selectSavedGameByIdStmt.get(id) as
        | {
            id: string;
            room_code: string;
            label: string;
            game_id: string;
            player_names_json: string;
            state_json: string;
            created_at: number;
          }
        | undefined;
      return row ? mapSavedRow(row) : null;
    },
    deleteSavedGame: (id) => {
      const info = deleteSavedGameStmt.run(id);
      return info.changes > 0;
    },
    appendSessionHistory: (row) => {
      insertHistoryStmt.run(
        row.id,
        row.roomCode,
        row.gameId,
        row.winnerName,
        row.standingsJson,
        row.playedAt,
      );
    },
    listSessionHistory: (roomCode) => {
      const rows = selectHistoryByRoomStmt.all(roomCode) as Array<{
        id: string;
        room_code: string;
        game_id: string;
        winner_name: string | null;
        standings_json: string;
        played_at: number;
      }>;
      return rows.map((row) => ({
        id: row.id,
        roomCode: row.room_code,
        gameId: row.game_id,
        winnerName: row.winner_name,
        standingsJson: row.standings_json,
        playedAt: row.played_at,
      }));
    },
    close: () => {
      db.close();
    },
  };
}
