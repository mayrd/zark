import { describe, expect, it } from 'vitest';
import {
  isCompleteFourColorGroup,
  sortMeldTiles,
  validateTileMeld,
  type TileItem,
} from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { TileRummyEngine } from '../src/engines/tileRummyEngine.js';
import { RoomManager } from '../src/roomManager.js';

function t(id: string, color: TileItem['color'], value: number, isJoker = false): TileItem {
  return { id, color, value, isJoker };
}

function countAllTiles(engine: TileRummyEngine): number {
  const s = engine.serialize();
  let total = s.bag.length + (s.discardPile?.length ?? 0);
  for (const m of s.melds) total += m.tiles.length;
  for (const m of s.clearedMelds ?? []) total += m.tiles.length;
  for (const rack of Object.values(s.racks)) total += rack.length;
  return total;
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

  it('sorts runs and groups canonically and detects complete 4-color groups', () => {
    // [4,5,6,7,3,2,1] -> [1,2,3,4,5,6,7]
    const sortedRun = sortMeldTiles([
      t('4', 'blue', 4),
      t('5', 'blue', 5),
      t('6', 'blue', 6),
      t('7', 'blue', 7),
      t('3', 'blue', 3),
      t('2', 'blue', 2),
      t('1', 'blue', 1),
    ]);
    expect(sortedRun.map((x) => x.value)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    // Joker fills internal gap: [6,4,★] -> [4,★,6]
    expect(
      sortMeldTiles([t('6', 'red', 6), t('4', 'red', 4), t('j1', 'joker', 0, true)]).map((x) =>
        x.isJoker ? '★' : x.value,
      ),
    ).toEqual([4, '★', 6]);

    // High end capped at 13: [12,13,★] -> [★,12,13]
    expect(
      sortMeldTiles([t('12', 'amber', 12), t('13', 'amber', 13), t('j1', 'joker', 0, true)]).map(
        (x) => (x.isJoker ? '★' : x.value),
      ),
    ).toEqual(['★', 12, 13]);

    // Low end prefers high end when both open: [1,2,★] -> [1,2,★]
    expect(
      sortMeldTiles([t('1', 'black', 1), t('2', 'black', 2), t('j1', 'joker', 0, true)]).map((x) =>
        x.isJoker ? '★' : x.value,
      ),
    ).toEqual([1, 2, '★']);

    // 4-color group sorted canonically: red, blue, amber, black
    const fullGroup = sortMeldTiles([
      t('a', 'black', 9),
      t('b', 'amber', 9),
      t('c', 'blue', 9),
      t('d', 'red', 9),
    ]);
    expect(fullGroup.map((x) => x.color)).toEqual(['red', 'blue', 'amber', 'black']);
    expect(isCompleteFourColorGroup(fullGroup)).toBe(true);

    // Group with joker sorted red, blue, amber, joker and NOT complete 4-color
    const jokerGroup = sortMeldTiles([
      t('j1', 'joker', 0, true),
      t('b', 'amber', 9),
      t('c', 'blue', 9),
      t('d', 'red', 9),
    ]);
    expect(jokerGroup.map((x) => x.color)).toEqual(['red', 'blue', 'amber', 'joker']);
    expect(isCompleteFourColorGroup(jokerGroup)).toBe(false);

    // 3 tiles or duplicate color are NOT complete 4-color groups
    expect(isCompleteFourColorGroup([t('1', 'red', 7), t('2', 'blue', 7), t('3', 'amber', 7)])).toBe(
      false,
    );
    expect(
      isCompleteFourColorGroup([
        t('1', 'red', 7),
        t('2', 'red', 7),
        t('3', 'amber', 7),
        t('4', 'black', 7),
      ]),
    ).toBe(false);
  });

  it('auto-sorts multi-tile additions, auto-clears 4-color groups, reshuffles discard, and preserves 106 tiles on undo', () => {
    const p1Rack = [
      t('r4', 'red', 4),
      t('r5', 'red', 5),
      t('r6', 'red', 6),
      t('r7', 'red', 7),
      t('r3', 'red', 3),
      t('r2', 'red', 2),
      t('r1', 'red', 1),
      t('g_r', 'red', 10),
      t('g_b', 'blue', 10),
      t('g_a', 'amber', 10),
      t('g_k', 'black', 10),
      t('k1', 'black', 1),
      t('k2', 'black', 2),
      t('k3', 'black', 3),
    ];
    const p2Rack = [t('p2_1', 'blue', 1), t('p2_2', 'blue', 2)];
    const bag = [t('bag_1', 'amber', 1), t('bag_2', 'amber', 2)];

    const engine = new TileRummyEngine({
      playerOrder: ['p1', 'p2'],
      turnPlayerId: 'p1',
      bag,
      discardPile: [],
      melds: [],
      clearedMelds: [],
      racks: { p1: p1Rack, p2: p2Rack },
      turnSnapshot: {
        bag: [...bag],
        discardPile: [],
        melds: [],
        clearedMelds: [],
        racks: { p1: [...p1Rack], p2: [...p2Rack] },
      },
      hasActedThisTurn: false,
      roundNumber: 1,
      winnerPlayerId: null,
      scores: { p1: 0, p2: 0 },
      nextMeldSeq: 1,
    });

    const initialTotal = countAllTiles(engine);

    // Draw does NOT end turn
    expect(engine.drawTile('p1').ok).toBe(true);
    let state = engine.projectForClient('player', 'p1');
    expect(state.turnPlayerId).toBe('p1');
    expect(state.myRack).toHaveLength(15);
    expect(state.bagCount).toBe(1);

    // Play 4,5,6,7 then add [3,2,1] in one call -> auto-sorted 1..7
    expect(engine.playMeld('p1', ['r6', 'r4', 'r7', 'r5']).ok).toBe(true);
    const runMeldId = engine.projectForClient('table').melds[0]!.id;
    expect(engine.addToMeld('p1', ['r3', 'r2', 'r1'], runMeldId, 'end').ok).toBe(true);
    state = engine.projectForClient('player', 'p1');
    expect(state.melds[0]!.tiles.map((x) => x.value)).toEqual([1, 2, 3, 4, 5, 6, 7]);

    // Playing 3-color group stays on table; adding 4th color auto-clears it & increments clearedMeldsCount
    expect(engine.playMeld('p1', ['g_k', 'g_a', 'g_b']).ok).toBe(true);
    state = engine.projectForClient('player', 'p1');
    expect(state.melds).toHaveLength(2);
    expect(state.melds[1]!.tiles.map((x) => x.color)).toEqual(['blue', 'amber', 'black']);
    const groupMeldId = state.melds[1]!.id;
    expect(engine.addToMeld('p1', 'g_r', groupMeldId, 'end').ok).toBe(true);
    state = engine.projectForClient('player', 'p1');
    expect(state.melds).toHaveLength(1);
    expect(state.clearedMeldsCount).toBe(1);

    // Discard tile puts it on discardPile, drawDiscard takes it back
    expect(engine.discardTile('p1', 'k1').ok).toBe(true);
    expect(engine.projectForClient('table').discardPile.map((x) => x.id)).toEqual(['k1']);
    expect(engine.drawDiscard('p1').ok).toBe(true);
    expect(engine.projectForClient('table').discardPile).toEqual([]);

    // Undo restores exact bag, discardPile, melds, clearedMeldsCount, and racks!
    expect(engine.discardTile('p1', 'k2').ok).toBe(true);
    expect(engine.undoTurn('p1').ok).toBe(true);
    state = engine.projectForClient('player', 'p1');
    expect(state.bagCount).toBe(2);
    expect(state.discardPile).toEqual([]);
    expect(state.melds).toEqual([]);
    expect(state.clearedMeldsCount).toBe(0);
    expect(state.myRack).toHaveLength(14);
    expect(countAllTiles(engine)).toBe(initialTotal);

    // Direct 4-color playMelds auto-clears immediately
    expect(engine.playMeld('p1', ['g_b', 'g_r', 'g_k', 'g_a']).ok).toBe(true);
    expect(engine.projectForClient('table').melds).toHaveLength(0);
    expect(engine.projectForClient('table').clearedMeldsCount).toBe(1);
    expect(countAllTiles(engine)).toBe(initialTotal);

    // Empty bag auto-reshuffles discardPile (keeping top tile)
    expect(engine.drawTile('p1').ok).toBe(true);
    expect(engine.drawTile('p1').ok).toBe(true);
    expect(engine.projectForClient('table').bagCount).toBe(0);
    expect(engine.discardTile('p1', 'k1').ok).toBe(true);
    expect(engine.discardTile('p1', 'k2').ok).toBe(true);
    expect(engine.discardTile('p1', 'k3').ok).toBe(true);
    expect(engine.drawTile('p1').ok).toBe(true);
    const afterReshuffle = engine.projectForClient('table');
    expect(afterReshuffle.bagCount).toBe(1);
    expect(afterReshuffle.discardPile.map((x) => x.id)).toEqual(['k3']);
    expect(countAllTiles(engine)).toBe(initialTotal);
  });

  it('deals 14 tiles each from 106-tile bag, enforces strict zero-trust racks, and supports melds/return/sort/undo/discard/win', () => {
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
      expect(tvState.discardPile).toEqual([]);
      expect(tvState.clearedMeldsCount).toBe(0);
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
      const otherPid = otherSock === 'p1' ? p1.playerId : p2.playerId;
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

      // Draw tile gives 15 tiles and KEEPS turn with activePid!
      expect(manager.drawTileRummyTile(activeSock).result.ok).toBe(true);
      const afterDraw = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterDraw.myRack).toHaveLength(15);
      expect(afterDraw.bagCount).toBe(106 - 29);
      expect(afterDraw.turnPlayerId).toBe(activePid);

      // Discard a tile and verify SQLite persistence retains discardPile
      const discardId = afterDraw.myRack[0]!.id;
      expect(manager.discardTileRummyTile(activeSock, discardId).result.ok).toBe(true);
      const reloadedMid = new RoomManager(db);
      const midTv = reloadedMid.getTabletopStateForClient(code, 'table')!.tileRummy!;
      expect(midTv.discardPile.map((tile) => tile.id)).toEqual([discardId]);
      expect(midTv.myRack).toEqual([]);

      // Draw back from discard pile and explicitly end turn
      expect(manager.drawTileRummyDiscard(activeSock).result.ok).toBe(true);
      expect(manager.endTileRummyTurn(activeSock).result.ok).toBe(true);
      const afterEndTurn = manager.getTabletopStateForClient(code, 'player', activePid)!.tileRummy!;
      expect(afterEndTurn.turnPlayerId).toBe(otherPid);

      // activeSock (off-turn) draws freely WITHOUT stealing turnPlayerId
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
      expect(tvSolo.discardPile).toEqual([]);
      expect(tvSolo.clearedMeldsCount).toBe(0);
    } finally {
      db.close();
    }
  });
});
