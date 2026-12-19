import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Phase 3 — SQLite v3 Saved Games & Game-Night History', () => {
  it('saves, lists, persists across SQLite reload, loads, and deletes saved game snapshots', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zark-saves-'));
    const dbPath = path.join(tempDir, 'zark.sqlite');
    let db = initDatabase(dbPath);
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Mia' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Ben' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'color-match');
      manager.adjustScore('t1', p1.playerId, 45);
      manager.adjustScore('t1', p2.playerId, 20);

      const savedRes = manager.saveGame('t1', 'Dinner Break');
      expect(savedRes.ok).toBe(true);
      if (!savedRes.ok) throw new Error('save failed');
      expect(savedRes.room.savedGames).toHaveLength(1);
      const saveId = savedRes.room.savedGames![0]!.id;
      expect(savedRes.room.savedGames![0]!.label).toBe('Dinner Break');
      expect(savedRes.room.savedGames![0]!.gameId).toBe('color-match');

      // Switch away to Ludo
      manager.launchGame('t1', 'ludo');
      expect(manager.getTabletopStateForClient(code, 'table')!.activeGameId).toBe('ludo');

      // Reopen SQLite from disk to verify persistence across server restarts
      db.close();
      db = initDatabase(dbPath);
      const reloaded = new RoomManager(db);
      const tableAfterReload = reloaded.joinRoom('t2', { code, role: 'table' });
      if (!tableAfterReload.ok) throw new Error('rejoin failed');
      expect(tableAfterReload.room.savedGames).toHaveLength(1);
      expect(tableAfterReload.room.savedGames![0]!.id).toBe(saveId);

      // Load saved snapshot and confirm color-match + scores restored
      const loaded = reloaded.loadSavedGame('t2', saveId);
      expect(loaded.ok).toBe(true);
      const restoredTable = reloaded.getTabletopStateForClient(code, 'table')!;
      expect(restoredTable.activeGameId).toBe('color-match');
      expect(restoredTable.scores[p1.playerId]).toBe(45);
      expect(restoredTable.scores[p2.playerId]).toBe(20);

      // Delete snapshot and confirm gone
      const deleted = reloaded.deleteSavedGame('t2', saveId);
      expect(deleted.ok).toBe(true);
      if (!deleted.ok) throw new Error('delete failed');
      expect(deleted.room.savedGames).toHaveLength(0);

      // Deleting unknown ID returns SAVE_NOT_FOUND
      expect(reloaded.deleteSavedGame('t2', 'save_missing')).toEqual({
        ok: false,
        error: 'SAVE_NOT_FOUND',
      });
    } finally {
      db.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('records manual standings across reload and auto-records Ludo winners once', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zark-history-'));
    const dbPath = path.join(tempDir, 'zark.sqlite');
    let db = initDatabase(dbPath);
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Lea' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Opa' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      // Manual history entry
      manager.launchGame('t1', 'color-match');
      manager.adjustScore('t1', p1.playerId, 120);
      manager.adjustScore('t1', p2.playerId, 80);
      const manual = manager.recordSessionHistory('t1');
      expect(manual.ok).toBe(true);
      if (!manual.ok) throw new Error('record history failed');
      expect(manual.room.gameNightHistory).toHaveLength(1);
      expect(manual.room.gameNightHistory![0]!.winnerName).toBe('Lea');
      expect(manual.room.gameNightHistory![0]!.standings[0]?.score).toBe(120);

      // Ludo auto-history on win (deduplicated)
      manager.launchGame('t1', 'ludo');
      const ludoState = manager.getTabletopStateForClient(code, 'table')!;
      const opaPawns = ludoState.ludo!.pawns.filter((p) => p.playerId === p2.playerId);
      opaPawns.forEach((pawn, idx) => {
        const res = manager.dragLudoPawn('t1', pawn.id, { kind: 'finish', slot: idx });
        expect(res.result.ok).toBe(true);
      });

      // Second no-op drag of the winning pawn must NOT create a duplicate history entry
      const dupRes = manager.dragLudoPawn('t1', opaPawns[0]!.id, { kind: 'finish', slot: 0 });
      expect(dupRes.result.ok).toBe(true);

      // Reload from disk and verify exactly 2 entries (manual + single auto Ludo win)
      db.close();
      db = initDatabase(dbPath);
      const reloaded = new RoomManager(db);
      const publicRoom = reloaded.getPublicState(code);
      expect(publicRoom).not.toBeNull();
      expect(publicRoom!.gameNightHistory).toHaveLength(2);
      expect(publicRoom!.gameNightHistory!.some((e) => e.gameId === 'ludo' && e.winnerName === 'Opa')).toBe(true);
      expect(
        publicRoom!.gameNightHistory!.filter((e) => e.gameId === 'ludo'),
      ).toHaveLength(1);
    } finally {
      db.close();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
