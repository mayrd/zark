import { describe, expect, it } from 'vitest';
import type { LudoBoardState } from '@zark/shared';
import { DiceEngine, LudoEngine } from '../src/boardEngine.js';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';
import { TabletopEngine } from '../src/tabletopEngine.js';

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
    expect(state.activeCorner).toBe(0);
    expect(state.winnerCorner).toBeNull();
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
    const wonState = ludo.project('alice', null);
    expect(wonState.winnerPlayerId).toBe('alice');
    expect(wonState.winnerCorner).toBe(0);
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
      const state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.activeGameId).toBe('ludo');
      expect(state.ludo).not.toBeNull();
      expect(state.ludo!.pawns).toHaveLength(8);
      expect(state.ludo!.activeCorner).toBe(0);
      expect(state.ludo!.winnerCorner).toBeNull();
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
      expect(restored.ludo!.activeCorner).toBe(0);
      expect(restored.dice.rollNonce).toBe(1);
    } finally {
      db.close();
    }
  });

  it('cycles 0-player Ludo activeCorner sequentially, restricts validMoves to activeCorner, handles no-move rolls, bonus rolls, and victory', () => {
    const engine = new TabletopEngine();
    engine.setupGame('ludo', []);

    let state = engine.projectForClient('table');
    expect(state.turnPlayerId).toBeNull();
    expect(state.ludo).not.toBeNull();
    expect(state.ludo!.pawns).toHaveLength(16);
    expect(state.ludo!.activeCorner).toBe(0);
    expect(state.ludo!.winnerCorner).toBeNull();
    expect(state.ludo!.winnerPlayerId).toBeNull();

    // Rolling a non-6 while Corner 0 has all pawns in home -> auto-advances activeCorner 0 -> 1 and marks roll used
    expect(engine.rollDice(null, [3]).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.dice.dice[0]!.value).toBe(3);
    expect(state.dice.rollUsed).toBe(true);
    expect(state.ludo!.activeCorner).toBe(1);
    expect(state.ludo!.validMoves).toHaveLength(0);

    // Rolling a 6 for Corner 1 -> ONLY Corner 1's 4 pawns are valid moves
    expect(engine.rollDice(null, [6]).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.activeCorner).toBe(1);
    expect(state.ludo!.validMoves).toHaveLength(4);
    expect(state.ludo!.validMoves.every((m) => m.pawnId.startsWith('ludo_c1_'))).toBe(true);

    // Free table: moving Corner 0's pawn while Corner 1 is active succeeds without stealing Corner 1's turn or roll
    const freeMove = engine.moveLudoPawn('ludo_c0_p0', []);
    expect(freeMove.ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.activeCorner).toBe(1);
    expect(state.dice.activeRollValue).toBe(6);
    expect(state.ludo!.pawns.find((p) => p.id === 'ludo_c0_p0')!.pos).toEqual({
      kind: 'track',
      index: 0,
    });
    expect(state.ludo!.validMoves).toHaveLength(4);
    expect(state.ludo!.validMoves.every((m) => m.pawnId.startsWith('ludo_c1_'))).toBe(true);

    // Moving Corner 1's pawn on a 6 preserves activeCorner === 1 for the bonus roll
    expect(engine.moveLudoPawn('ludo_c1_p0', []).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.activeCorner).toBe(1);
    expect(state.ludo!.pawns.find((p) => p.id === 'ludo_c1_p0')!.pos).toEqual({
      kind: 'track',
      index: 10,
    });

    // Bonus roll of 4 moves Corner 1's pawn forward and auto-advances activeCorner 1 -> 2
    expect(engine.rollDice(null, [4]).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.activeCorner).toBe(1);
    expect(state.ludo!.validMoves).toHaveLength(1);
    expect(state.ludo!.validMoves[0]!.pawnId).toBe('ludo_c1_p0');

    expect(engine.moveLudoPawn('ludo_c1_p0', []).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.activeCorner).toBe(2);
    expect(state.dice.activeRollValue).toBeNull();

    // Manual advanceTurn works without NO_SEATED_PLAYERS deadlock and wraps 2 -> 3 -> 0 -> 1
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(3);
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(0);
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(1);

    // Reversed turnDirection cycles counter-clockwise (1 -> 0 -> 3 -> 2)
    engine.reverseDirection();
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(0);
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(3);
    expect(engine.advanceTurn([])).toEqual({ ok: true });
    expect(engine.projectForClient('table').ludo!.activeCorner).toBe(2);

    // Victory via assisted move sets BOTH winnerCorner and winnerPlayerId ('corner-2')
    engine.dragLudoPawn('ludo_c2_p0', { kind: 'finish', slot: 0 }, null);
    engine.dragLudoPawn('ludo_c2_p1', { kind: 'finish', slot: 1 }, null);
    engine.dragLudoPawn('ludo_c2_p2', { kind: 'finish', slot: 2 }, null);
    // Corner 2 starts at track 20, so track 18 is step 38; rolling 5 -> step 43 (finish slot 3)!
    engine.dragLudoPawn('ludo_c2_p3', { kind: 'track', index: 18 }, null);
    expect(engine.rollDice(null, [5]).ok).toBe(true);
    expect(engine.moveLudoPawn('ludo_c2_p3', []).ok).toBe(true);

    state = engine.projectForClient('table');
    expect(state.ludo!.winnerCorner).toBe(2);
    expect(state.ludo!.winnerPlayerId).toBe('corner-2');
    expect(state.ludo!.activeCorner).toBe(2);

    // Dragging a winning pawn back out of finish clears victory cleanly
    expect(engine.dragLudoPawn('ludo_c2_p3', { kind: 'track', index: 18 }, null).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.winnerCorner).toBeNull();
    expect(state.ludo!.winnerPlayerId).toBeNull();

    // Victory via dragPawnToSlot also sets both winnerCorner and winnerPlayerId
    expect(engine.dragLudoPawn('ludo_c2_p3', { kind: 'finish', slot: 3 }, null).ok).toBe(true);
    state = engine.projectForClient('table');
    expect(state.ludo!.winnerCorner).toBe(2);
    expect(state.ludo!.winnerPlayerId).toBe('corner-2');
  });

  it('syncs activeCorner and winnerCorner across 1p, 2p diagonal, 3p, and 4p seated Ludo matches', () => {
    // 1 player -> Corner 0
    const l1 = new LudoEngine();
    l1.setup(['p1']);
    expect(l1.project('p1', null).activeCorner).toBe(0);
    expect(l1.project(null, null).activeCorner).toBeNull();

    // 2 players -> Corners 0 and 2 (diagonal)
    const l2 = new LudoEngine();
    l2.setup(['p1', 'p2']);
    expect(l2.project('p1', null).activeCorner).toBe(0);
    expect(l2.project('p2', null).activeCorner).toBe(2);

    // 3 players -> Corners 0, 1, 2
    const l3 = new LudoEngine();
    l3.setup(['p1', 'p2', 'p3']);
    expect(l3.project('p1', null).activeCorner).toBe(0);
    expect(l3.project('p2', null).activeCorner).toBe(1);
    expect(l3.project('p3', null).activeCorner).toBe(2);

    // 4 players -> Corners 0, 1, 2, 3
    const l4 = new LudoEngine();
    l4.setup(['p1', 'p2', 'p3', 'p4']);
    expect(l4.project('p4', null).activeCorner).toBe(3);
    for (let s = 0; s < 4; s++) {
      l4.dragPawnToSlot(`ludo_c3_p${s}`, { kind: 'finish', slot: s }, 'p4');
    }
    const p4Win = l4.project('p4', null);
    expect(p4Win.winnerCorner).toBe(3);
    expect(p4Win.winnerPlayerId).toBe('p4');
  });

  it('persists 0-player activeCorner/winnerCorner in SQLite and migrates legacy snapshots missing those fields', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      // Launch 0-player Ludo and advance activeCorner from 0 -> 2
      manager.launchGame('t1', 'ludo');
      expect(manager.advanceTurn('t1').result.ok).toBe(true);
      expect(manager.advanceTurn('t1').result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.ludo!.activeCorner).toBe(2);

      // Reload from SQLite -> activeCorner === 2 preserved
      const reloaded = new RoomManager(db);
      expect(reloaded.getTabletopStateForClient(code, 'table')!.ludo!.activeCorner).toBe(2);
    } finally {
      db.close();
    }

    // Legacy snapshot backwards-compatibility: missing activeCorner & winnerCorner
    const baseLudo = new LudoEngine();
    baseLudo.setup([]);
    const projected = baseLudo.project(null, null);

    // 1. Legacy 0-player snapshot with winnerPlayerId = 'corner-2' and no activeCorner/winnerCorner
    const legacyZeroPlayer = {
      corners: projected.corners,
      pawns: projected.pawns,
      validMoves: [],
      winnerPlayerId: 'corner-2',
    } as unknown as LudoBoardState;
    const restoredZero = new LudoEngine(legacyZeroPlayer).project(null, null);
    expect(restoredZero.activeCorner).toBe(0);
    expect(restoredZero.winnerCorner).toBe(2);
    expect(restoredZero.winnerPlayerId).toBe('corner-2');

    // 2. Legacy seated snapshot with winnerPlayerId owned by corner 2
    const seatedLudo = new LudoEngine();
    seatedLudo.setup(['alice', 'bob']);
    const seatedProj = seatedLudo.project('bob', null);
    const legacySeated = {
      corners: seatedProj.corners,
      pawns: seatedProj.pawns,
      validMoves: [],
      winnerPlayerId: 'bob',
    } as unknown as LudoBoardState;
    const restoredSeated = new LudoEngine(legacySeated).project('bob', null);
    expect(restoredSeated.activeCorner).toBe(2);
    expect(restoredSeated.winnerCorner).toBe(2);

    // 3. Legacy snapshot with unmapped winnerPlayerId falls back to scanning finished pawns
    const finishPawns = projected.pawns.map((p) =>
      p.corner === 3 ? { ...p, pos: { kind: 'finish' as const, slot: p.pawnIndex } } : p,
    );
    const legacyFallback = {
      corners: projected.corners,
      pawns: finishPawns,
      validMoves: [],
      winnerPlayerId: 'departed-player',
    } as unknown as LudoBoardState;
    const restoredFallback = new LudoEngine(legacyFallback).project(null, null);
    expect(restoredFallback.winnerCorner).toBe(3);
  });
});
