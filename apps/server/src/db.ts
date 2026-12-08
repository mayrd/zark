import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface StoredRoomSnapshot {
  code: string;
  stateJson: string;
  updatedAt: number;
}

export interface ZarkDatabase {
  db: Database.Database;
  dbPath: string;
  getSchemaVersion: () => number;
  saveRoomSnapshot: (code: string, stateJson: string, updatedAt: number) => void;
  deleteRoomSnapshot: (code: string) => void;
  loadAllRoomSnapshots: () => StoredRoomSnapshot[];
  close: () => void;
}

const CURRENT_SCHEMA_VERSION = 2;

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
    close: () => {
      db.close();
    },
  };
}
