import { describe, expect, it } from 'vitest';
import { DiceEngine, LudoEngine } from '../src/boardEngine.js';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Zark Milestone 4 — Reusable Dice Primitive & Ludo / Mensch ärgere dich nicht', () => {
  it('supports 1-6 dice with tap-to-hold lock preservation in DiceEngine', () => {
    const dice = new DiceEngine();
    dice.setCount(5);
    let state = dice.serialize();
    expect(state.dice).toHaveLength(5);

    dice.roll('p1', [6, 6, 2, 3, 4]);
    dice.toggleLock('die_1');
    dice.toggleLock('die_2');

    // Rolling again keeps locked dice at 6 while re-rolling unlocked dice
    dice.roll('p1', [1, 1, 5, 5, 5]);
    state = dice.serialize();
    expect(state.dice[0]!.value).toBe(6);
    expect(state.dice[1]!.value).toBe(6);
    expect(state.dice[2]!.value).toBe(5);
    expect(state.rollNonce).toBe(2);
  });

  it('places 2 players diagonally opposite, highlights exit-home on 6, auto-captures opponent, enters finish, and detects win', () => {
    const ludo = new LudoEngine();
    ludo.setup(['alice', 'bob']);

    let state = ludo.project('alice', null);
    // 2 players -> Corner 0 (alice) and Corner 2 (bob), diagonally opposite!
    expect(state.corners[0]).toBe('alice');
    expect(state.corners[1]).toBeNull();
    expect(state.corners[2]).toBe('bob');
    expect(state.corners[3]).toBeNull();
    expect(state.pawns).toHaveLength(8);

    // Roll 4 while all pawns are in home -> 0 valid moves
    expect(ludo.computeValidMoves('alice', 4)).toHaveLength(0);

    // Roll 6 -> all 4 home pawns can exit to start square (track index 0)
    const movesOnSix = ludo.computeValidMoves('alice', 6);
    expect(movesOnSix).toHaveLength(4);
    expect(movesOnSix[0]!.isExitHome).toBe(true);
    expect(movesOnSix[0]!.target).toEqual({ kind: 'track', index: 0 });

    const alicePawn0 = movesOnSix[0]!.pawnId;
    const exitRes = ludo.movePawnAssisted(alicePawn0, 'alice', 6);
    expect(exitRes.ok).toBe(true);
    if (exitRes.ok) expect(exitRes.bonusRoll).toBe(true);

    // Place Bob's first pawn onto track index 4 so Alice rolling a 4 captures Bob!
    const bobPawn0 = state.pawns.find((p) => p.playerId === 'bob')!.id;
    ludo.dragPawnToSlot(bobPawn0, { kind: 'track', index: 4 }, 'bob');

    const captureMoves = ludo.computeValidMoves('alice', 4);
    expect(captureMoves).toHaveLength(1);
    expect(captureMoves[0]!.willCapture).toBe(true);

    const hopRes = ludo.movePawnAssisted(alicePawn0, 'alice', 4);
    expect(hopRes.ok).toBe(true);
    if (hopRes.ok) expect(hopRes.bonusRoll).toBe(false);

    // Verify Bob's pawn was bumped back to Bob's Home Base!
    state = ludo.project('alice', null);
    const bobAfterBump = state.pawns.find((p) => p.id === bobPawn0)!;
    expect(bobAfterBump.pos.kind).toBe('home');
    expect(state.lastCapture?.capturedPawnId).toBe(bobPawn0);

    // Test entering finish lane at step 40..43 without overshooting
    ludo.dragPawnToSlot(alicePawn0, { kind: 'track', index: 38 }, 'alice'); // step 38 from start 0
    const finishMoves = ludo.computeValidMoves('alice', 3); // 38 + 3 = 41 -> finish slot 1!
    expect(finishMoves).toHaveLength(1);
    expect(finishMoves[0]!.isEnterFinish).toBe(true);
    expect(finishMoves[0]!.target).toEqual({ kind: 'finish', slot: 1 });

    // Overshoot check: 38 + 6 = 44 > 43 -> cannot move that pawn (home pawns can exit on 6 though)
    const overshootCheck = ludo.computeValidMoves('alice', 6).find((m) => m.pawnId === alicePawn0);
    expect(overshootCheck).toBeUndefined();

    // Place all 4 Alice pawns in finish lane -> Alice wins!
    const alicePawns = state.pawns.filter((p) => p.playerId === 'alice');
    alicePawns.forEach((p, idx) => {
      ludo.dragPawnToSlot(p.id, { kind: 'finish', slot: idx }, 'alice');
    });
    expect(ludo.project('alice', null).winnerPlayerId).toBe('alice');
  });

  it('launches Ludo through RoomManager, syncs dice rolls & pawn moves, and persists state in SQLite', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Anna' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Tom' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'ludo');
      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.activeGameId).toBe('ludo');
      expect(state.ludo).not.toBeNull();
      expect(state.ludo!.pawns).toHaveLength(8);
      expect(state.dice.dice).toHaveLength(1);

      // Roll die and drag a pawn (house-rules freeform)
      expect(manager.rollDice('p1').result.ok).toBe(true);
      const pawnId = state.ludo!.pawns[0]!.id;
      expect(manager.dragLudoPawn('t1', pawnId, { kind: 'track', index: 12 }).result.ok).toBe(true);

      // Persist & reload RoomManager from SQLite
      const reloaded = new RoomManager(db);
      const restored = reloaded.getTabletopStateForClient(code, 'table')!;
      expect(restored.activeGameId).toBe('ludo');
      expect(restored.ludo!.pawns.find((p) => p.id === pawnId)!.pos).toEqual({
        kind: 'track',
        index: 12,
      });
      expect(restored.dice.rollNonce).toBe(1);
    } finally {
      db.close();
    }
  });
});
