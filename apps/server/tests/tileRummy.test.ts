import { describe, expect, it } from 'vitest';
import { validateTileMeld, type TileItem } from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

function t(id: string, color: TileItem['color'], value: number, isJoker = false): TileItem {
  return { id, color, value, isJoker };
}

describe('Phase 4 — Tile Rummy Engine, Validator & Zero-Trust Privacy', () => {
  it('validates runs, groups, jokers, and rejects invalid melds', () => {
    expect(validateTileMeld([t('1', 'red', 7), t('2', 'blue', 7), t('3', 'amber', 7)])).toEqual({
      valid: true,
      kind: 'group',
    });
    expect(
      validateTileMeld([
        t('1', 'red', 7),
        t('2', 'blue', 7),
        t('3', 'amber', 7),
        t('4', 'black', 7),
      ]),
    ).toEqual({ valid: true, kind: 'group' });
    // Duplicate color fails group
    expect(validateTileMeld([t('1', 'red', 7), t('2', 'red', 7), t('3', 'blue', 7)]).valid).toBe(
      false,
    );
    // Valid run & run with joker filling gap
    expect(validateTileMeld([t('1', 'blue', 4), t('2', 'blue', 5), t('3', 'blue', 6)])).toEqual({
      valid: true,
      kind: 'run',
    });
    expect(
      validateTileMeld([t('1', 'blue', 4), t('j1', 'joker', 0, true), t('3', 'blue', 6)]),
    ).toEqual({ valid: true, kind: 'run' });
    // Too short
    expect(validateTileMeld([t('1', 'blue', 4), t('2', 'blue', 5)]).valid).toBe(false);
    // Gap too large for 1 joker
    expect(
      validateTileMeld([t('1', 'blue', 1), t('j1', 'joker', 0, true), t('3', 'blue', 5)]).valid,
    ).toBe(false);
    // Three jokers form valid group
    expect(
      validateTileMeld([
        t('j1', 'joker', 0, true),
        t('j2', 'joker', 0, true),
        t('j3', 'joker', 0, true),
      ]),
    ).toEqual({ valid: true, kind: 'group' });
  });

  it('deals 14 tiles each from 106-tile bag, enforces strict zero-trust racks, and supports melds/return/sort/undo/win', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Clara' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Ben' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'tile-rummy');

      // STRICT ZERO-TRUST: TV always receives empty myRack!
      const tvState = manager.getTabletopStateForClient(code, 'table')!.tileRummy!;
      expect(tvState.myRack).toEqual([]);
      expect(tvState.bagCount).toBe(106 - 28);
      expect(tvState.rackCounts[p1.playerId]).toBe(14);
      expect(tvState.rackCounts[p2.playerId]).toBe(14);

      const p1State = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.tileRummy!;
      const p2State = manager.getTabletopStateForClient(code, 'player', p2.playerId)!.tileRummy!;
      expect(p1State.myRack).toHaveLength(14);
      expect(p2State.myRack).toHaveLength(14);
      const p1Ids = new Set(p1State.myRack.map((tile) => tile.id));
      expect(p2State.myRack.every((tile) => !p1Ids.has(tile.id))).toBe(true);

      // Sort rack by number then color
      expect(manager.sortTileRummyRack('p1', 'number').result.ok).toBe(true);
      expect(manager.sortTileRummyRack('p1', 'color').result.ok).toBe(true);

      // Active player plays first 3 tiles as a meld, adds a 4th, returns 1, then undoes turn
      const activeSock = p1State.turnPlayerId === p1.playerId ? 'p1' : 'p2';
      const activePid = activeSock === 'p1' ? p1.playerId : p2.playerId;
      const otherSock = activeSock === 'p1' ? 'p2' : 'p1';
      const rack = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!.myRack;
      const meldIds = rack.slice(0, 3).map((tile) => tile.id);
      const extraId = rack[3]!.id;

      expect(manager.playTileRummyMeld(activeSock, meldIds).result.ok).toBe(true);
      let afterMeld = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterMeld.melds).toHaveLength(1);
      expect(afterMeld.myRack).toHaveLength(11);
      expect(afterMeld.canUndoTurn).toBe(true);

      const meldId = afterMeld.melds[0]!.id;
      expect(manager.addTileRummyToMeld(activeSock, extraId, meldId, 'end').result.ok).toBe(true);
      afterMeld = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterMeld.melds[0]!.tiles).toHaveLength(4);
      expect(afterMeld.myRack).toHaveLength(10);

      // Return tile to rack
      expect(manager.returnTileRummyTile(activeSock, extraId, meldId).result.ok).toBe(true);
      expect(
        manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!.myRack,
      ).toHaveLength(11);

      // Undo turn restores exact 14 tiles & 0 melds
      expect(manager.undoTileRummyTurn(activeSock).result.ok).toBe(true);
      afterMeld = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterMeld.melds).toHaveLength(0);
      expect(afterMeld.myRack).toHaveLength(14);
      expect(afterMeld.canUndoTurn).toBe(false);

      // Draw tile gives 15 tiles and passes turn to the other player
      expect(manager.drawTileRummyTile(activeSock).result.ok).toBe(true);
      const afterDraw = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterDraw.myRack).toHaveLength(15);
      expect(afterDraw.bagCount).toBe(106 - 29);

      // Now otherSock is active; activeSock (off-turn) draws freely WITHOUT stealing turnPlayerId
      const otherPid = otherSock === 'p1' ? p1.playerId : p2.playerId;
      expect(afterDraw.turnPlayerId).toBe(otherPid);
      expect(manager.drawTileRummyTile(activeSock).result.ok).toBe(true);
      const afterOffTurnDraw = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterOffTurnDraw.myRack).toHaveLength(16);
      expect(afterOffTurnDraw.turnPlayerId).toBe(otherPid);

      // Off-turn player plays a meld freely, and active player returns a tile from that meld
      const offTurnMeldIds = afterOffTurnDraw.myRack.slice(0, 3).map((tile) => tile.id);
      expect(manager.playTileRummyMeld(activeSock, offTurnMeldIds).result.ok).toBe(true);
      const afterOffTurnMeld = manager.getTabletopStateForClient(code, 'table')!.tileRummy!;
      expect(afterOffTurnMeld.melds).toHaveLength(1);
      const crossMeldId = afterOffTurnMeld.melds[0]!.id;
      const crossTileId = offTurnMeldIds[0]!;
      expect(manager.returnTileRummyTile(otherSock, crossTileId, crossMeldId).result.ok).toBe(true);
      expect(
        manager.getTabletopStateForClient(code, 'player', otherPid)!.tileRummy!.myRack,
      ).toHaveLength(15);

      // Other player empties their entire rack -> endTurn declares winner & records history
      const otherRack = manager
        .getTabletopStateForClient(code, 'player', otherPid)!
        .tileRummy!.myRack.map((tile) => tile.id);
      expect(manager.playTileRummyMeld(otherSock, otherRack).result.ok).toBe(true);
      const winRes = manager.endTileRummyTurn(otherSock);
      expect(winRes.result.ok).toBe(true);
      expect(winRes.roomChanged).toBe(true);

      const reloaded = new RoomManager(db);
      const winState = reloaded.getTabletopStateForClient(code, 'table')!.tileRummy!;
      expect(winState.winnerPlayerId).toBe(otherPid);
      expect(winState.myRack).toEqual([]);
      expect(
        reloaded.getPublicState(code)!.gameNightHistory?.some((h) => h.gameId === 'tile-rummy'),
      ).toBe(true);
    } finally {
      db.close();
    }
  });

  it('enforces empty myRack on TV even in solo mode', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      manager.launchGame('t1', 'tile-rummy');
      const tvSolo = manager.getTabletopStateForClient(code, 'table')!.tileRummy!;
      expect(tvSolo.myRack).toEqual([]);
      expect(tvSolo.rackCounts.solo).toBe(14);
    } finally {
      db.close();
    }
  });
});
