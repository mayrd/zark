import { describe, expect, it } from 'vitest';
import {
  YAHTZEE_CATEGORIES,
  YAHTZEE_UPPER_BONUS_POINTS,
  YAHTZEE_UPPER_BONUS_THRESHOLD,
  calculateYahtzeeScore,
  calculateYahtzeeTotals,
} from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Phase 4 — Yahtzee / Kniffel Engine & Scoring', () => {
  it('scores all 13 categories accurately and awards +35 upper bonus at 63+', () => {
    expect(calculateYahtzeeScore('ones', [1, 1, 2, 3, 1])).toBe(3);
    expect(calculateYahtzeeScore('twos', [2, 2, 2, 5, 6])).toBe(6);
    expect(calculateYahtzeeScore('threes', [3, 3, 3, 3, 1])).toBe(12);
    expect(calculateYahtzeeScore('fours', [4, 4, 1, 2, 3])).toBe(8);
    expect(calculateYahtzeeScore('fives', [5, 5, 5, 2, 1])).toBe(15);
    expect(calculateYahtzeeScore('sixes', [6, 6, 6, 6, 6])).toBe(30);

    expect(calculateYahtzeeScore('threeOfAKind', [4, 4, 4, 2, 5])).toBe(19);
    expect(calculateYahtzeeScore('threeOfAKind', [1, 2, 3, 4, 4])).toBe(0);
    expect(calculateYahtzeeScore('fourOfAKind', [5, 5, 5, 5, 2])).toBe(22);
    expect(calculateYahtzeeScore('fourOfAKind', [5, 5, 5, 2, 2])).toBe(0);
    expect(calculateYahtzeeScore('fullHouse', [3, 3, 3, 6, 6])).toBe(25);
    expect(calculateYahtzeeScore('fullHouse', [3, 3, 3, 3, 3])).toBe(0);
    expect(calculateYahtzeeScore('smallStraight', [2, 3, 4, 5, 5])).toBe(30);
    expect(calculateYahtzeeScore('smallStraight', [1, 2, 4, 5, 6])).toBe(0);
    expect(calculateYahtzeeScore('largeStraight', [2, 3, 4, 5, 6])).toBe(40);
    expect(calculateYahtzeeScore('largeStraight', [1, 2, 3, 4, 4])).toBe(0);
    expect(calculateYahtzeeScore('yahtzee', [6, 6, 6, 6, 6])).toBe(50);
    expect(calculateYahtzeeScore('yahtzee', [6, 6, 6, 6, 5])).toBe(0);
    expect(calculateYahtzeeScore('chance', [1, 2, 3, 4, 6])).toBe(16);

    const exact63 = calculateYahtzeeTotals({
      ones: 3,
      twos: 6,
      threes: 9,
      fours: 12,
      fives: 15,
      sixes: 18,
    });
    expect(exact63.upperSubtotal).toBe(YAHTZEE_UPPER_BONUS_THRESHOLD);
    expect(exact63.upperBonus).toBe(YAHTZEE_UPPER_BONUS_POINTS);
    expect(exact63.grandTotal).toBe(63 + 35);

    const below63 = calculateYahtzeeTotals({
      ones: 2,
      twos: 6,
      threes: 9,
      fours: 12,
      fives: 15,
      sixes: 18,
    });
    expect(below63.upperSubtotal).toBe(62);
    expect(below63.upperBonus).toBe(0);
    expect(below63.grandTotal).toBe(62);
  });

  it('allows free-table rolling, pre-roll locks, out-of-turn scoring & overwrites, completes a 2-player game, records history once, and persists to SQLite', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Oma' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'yahtzee');
      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.yahtzee).toBeTruthy();
      expect(state.dice.dice).toHaveLength(5);
      expect(state.yahtzee!.rollsUsed).toBe(0);

      // Free table: locking a die before roll 1 succeeds and pre-roll lock is preserved on roll 1
      const firstDieId = state.dice.dice[0]!.id;
      const preRollFirstDieVal = state.dice.dice[0]!.value;
      expect(manager.toggleDieLock('p1', firstDieId).result.ok).toBe(true);
      expect(manager.rollDice('p1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.dice.dice[0]!.locked).toBe(true);
      expect(state.dice.dice[0]!.value).toBe(preRollFirstDieVal);
      expect(state.yahtzee!.rollsUsed).toBe(1);

      // Free table: changing dice count succeeds (then reset to 5 for full Yahtzee match)
      expect(manager.setDiceCount('p1', 2).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.dice.dice).toHaveLength(2);
      expect(manager.setDiceCount('p1', 5).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.dice.dice).toHaveLength(5);

      // Free table: rolling past 3 succeeds with uncapped rollsUsed counter
      expect(manager.rollDice('p1').result.ok).toBe(true);
      expect(manager.rollDice('p1').result.ok).toBe(true);
      expect(manager.rollDice('p1').result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.yahtzee!.rollsUsed).toBe(4);

      // Free table: out-of-turn scoring and overwriting an already-filled box both succeed
      const initialTurnPid = manager.getTabletopStateForClient(code, 'table')!.yahtzee!.currentPlayerId!;
      const offTurnSock = initialTurnPid === p1.playerId ? 'p2' : 'p1';
      const offTurnPid = offTurnSock === 'p1' ? p1.playerId : p2.playerId;
      expect(manager.scoreYahtzeeCategory(offTurnSock, 'ones', offTurnPid).result.ok).toBe(true);
      expect(
        manager.getTabletopStateForClient(code, 'table')!.yahtzee!.sheets[offTurnPid]!.ones,
      ).toBeTypeOf('number');
      // Overwriting the same box succeeds and does not steal the active player's turn
      expect(manager.scoreYahtzeeCategory(offTurnSock, 'ones', offTurnPid).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.yahtzee!.currentPlayerId).toBe(
        initialTurnPid,
      );

      // Score all 13 categories for both players
      let lastRoomChanged = false;
      for (const cat of YAHTZEE_CATEGORIES) {
        const y1 = manager.getTabletopStateForClient(code, 'table')!.yahtzee!;
        const actor1 = y1.currentPlayerId === p1.playerId ? 'p1' : 'p2';
        if (y1.rollsUsed === 0) {
          expect(manager.rollDice(actor1).result.ok).toBe(true);
        }
        const s1 = manager.scoreYahtzeeCategory(actor1, cat, y1.currentPlayerId ?? undefined);
        expect(s1.result.ok).toBe(true);
        lastRoomChanged = Boolean(s1.roomChanged) || lastRoomChanged;

        const y2 = manager.getTabletopStateForClient(code, 'table')!.yahtzee!;
        if (y2.finished) break;
        const actor2 = y2.currentPlayerId === p1.playerId ? 'p1' : 'p2';
        if (y2.rollsUsed === 0) {
          expect(manager.rollDice(actor2).result.ok).toBe(true);
        }
        const s2 = manager.scoreYahtzeeCategory(actor2, cat, y2.currentPlayerId ?? undefined);
        expect(s2.result.ok).toBe(true);
        lastRoomChanged = Boolean(s2.roomChanged) || lastRoomChanged;
      }

      // Ensure both players have all 13 categories filled in case out-of-turn pre-fill shifted loop parity
      for (const [sock, pid] of [
        ['p1', p1.playerId],
        ['p2', p2.playerId],
      ] as const) {
        const sheets = manager.getTabletopStateForClient(code, 'table')!.yahtzee!.sheets;
        for (const cat of YAHTZEE_CATEGORIES) {
          if (typeof sheets[pid]?.[cat] !== 'number') {
            const res = manager.scoreYahtzeeCategory(sock, cat, pid);
            expect(res.result.ok).toBe(true);
            lastRoomChanged = Boolean(res.roomChanged) || lastRoomChanged;
          }
        }
      }

      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.yahtzee!.finished).toBe(true);
      expect(state.yahtzee!.winnerPlayerIds.length).toBeGreaterThanOrEqual(1);
      expect(lastRoomChanged).toBe(true);

      const roomState = manager.getPublicState(code)!;
      expect(roomState.gameNightHistory?.filter((h) => h.gameId === 'yahtzee')).toHaveLength(1);

      // Overwriting a category after finish still succeeds and does NOT create duplicate history
      expect(manager.rollDice('p1').result.ok).toBe(true);
      expect(manager.scoreYahtzeeCategory('p1', 'chance', p1.playerId).result.ok).toBe(true);
      expect(
        manager.getPublicState(code)!.gameNightHistory?.filter((h) => h.gameId === 'yahtzee'),
      ).toHaveLength(1);

      // Reload from SQLite and verify state survived intact
      const reloaded = new RoomManager(db);
      const reloadedState = reloaded.getTabletopStateForClient(code, 'table')!;
      const updatedState = manager.getTabletopStateForClient(code, 'table')!;
      expect(reloadedState.yahtzee!.finished).toBe(true);
      expect(reloadedState.yahtzee!.totals[p1.playerId]!.grandTotal).toBe(
        updatedState.yahtzee!.totals[p1.playerId]!.grandTotal,
      );
      expect(
        reloaded.getPublicState(code)!.gameNightHistory?.filter((h) => h.gameId === 'yahtzee'),
      ).toHaveLength(1);
    } finally {
      db.close();
    }
  });
});
