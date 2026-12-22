import { describe, expect, it } from 'vitest';
import {
  TICKET_TO_RIDE_INITIAL_HAND,
  TICKET_TO_RIDE_MARKET_SIZE,
  TICKET_TO_RIDE_MAX_PLAYERS,
  TRAIN_PLAYER_COLORS,
  TRAIN_ROUTE_LENGTHS,
  TRAIN_ROUTE_POINTS,
  type TrainCard,
  type TrainCardColor,
} from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { TicketToRideEngine, buildTicketToRideDeck } from '../src/engines/ticketToRideEngine.js';
import { RoomManager } from '../src/roomManager.js';

function makeCard(id: string, color: TrainCardColor): TrainCard {
  return { id, color };
}

describe('Ticket to Ride (Zug um Zug) Engine, 110-Card Deck & Zero-Trust Privacy', () => {
  it('builds the exact official 110-card train deck distribution', () => {
    const deck = buildTicketToRideDeck();
    expect(deck).toHaveLength(110);

    const counts = new Map<TrainCardColor, number>();
    for (const card of deck) {
      counts.set(card.color, (counts.get(card.color) ?? 0) + 1);
    }

    const wagonColors: TrainCardColor[] = [
      'orange',
      'white',
      'green',
      'violet',
      'black',
      'yellow',
      'blue',
      'red',
    ];
    for (const color of wagonColors) {
      expect(counts.get(color)).toBe(12);
    }
    expect(counts.get('joker')).toBe(14);
  });

  it('deals 4 cards per player, 5 market cards, unique classic colors, caps at 5 players, and enforces zero-trust projection', () => {
    const engine = new TicketToRideEngine();
    engine.setup(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);

    const tv = engine.projectForClient('table');
    expect(tv.playerOrder).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);
    expect(tv.playerOrder).toHaveLength(TICKET_TO_RIDE_MAX_PLAYERS);
    expect(tv.market).toHaveLength(TICKET_TO_RIDE_MARKET_SIZE);
    expect(tv.market.every((c) => c !== null)).toBe(true);
    expect(tv.drawCount).toBe(110 - 5 * TICKET_TO_RIDE_INITIAL_HAND - TICKET_TO_RIDE_MARKET_SIZE);
    expect(tv.discardCount).toBe(0);
    expect(tv.discardTop).toBeNull();
    expect(tv.myHand).toEqual([]);
    expect('drawPile' in tv).toBe(false);

    // Distinct colors strictly from the 5 classic colors
    const assignedColors = tv.playerOrder.map((pid) => tv.playerColors[pid]);
    expect(new Set(assignedColors).size).toBe(5);
    for (const color of assignedColors) {
      expect(TRAIN_PLAYER_COLORS).toContain(color);
    }

    // 6th player ignored on ensurePlayer
    engine.ensurePlayer('p6');
    expect(engine.projectForClient('table').playerOrder).toHaveLength(5);

    // Player projection exposes ONLY own hand + public hand counts
    const p1View = engine.projectForClient('player', 'p1');
    expect(p1View.myHand).toHaveLength(4);
    expect(p1View.handCounts.p1).toBe(4);
    expect(p1View.handCounts.p2).toBe(4);
    expect('drawPile' in p1View).toBe(false);
    expect('hands' in p1View).toBe(false);
  });

  it('supports guided draw pile, market auto-refill, mixed draws, joker flag, discard, combo claim+discard, take top discard, and refresh market', () => {
    const engine = new TicketToRideEngine({
      playerOrder: ['p1', 'p2'],
      turnPlayerId: 'p1',
      roundNumber: 1,
      drawPile: [
        makeCard('d1', 'red'),
        makeCard('d2', 'blue'),
        makeCard('d3', 'green'),
        makeCard('d4', 'orange'),
        makeCard('d5', 'yellow'),
        makeCard('d6', 'white'),
        makeCard('d7', 'black'),
        makeCard('d8', 'violet'),
      ],
      market: [
        makeCard('m0', 'joker'),
        makeCard('m1', 'blue'),
        makeCard('m2', 'red'),
        makeCard('m3', 'green'),
        makeCard('m4', 'orange'),
      ],
      discardPile: [],
      hands: {
        p1: [
          makeCard('h1', 'blue'),
          makeCard('h2', 'blue'),
          makeCard('h3', 'blue'),
          makeCard('h4', 'blue'),
        ],
        p2: [makeCard('k1', 'red'), makeCard('k2', 'red')],
      },
      playerColors: { p1: 'blue', p2: 'yellow' },
      scores: { p1: 0, p2: 0 },
      drawnThisTurn: 0,
      tookFaceUpJokerThisTurn: false,
      scoreLog: [],
    });

    // Mixed draw: take non-joker market card (auto-refills slot 1 with d1) + draw pile card (d2)
    expect(engine.takeMarketCard('p1', 1).ok).toBe(true);
    let tv = engine.projectForClient('table');
    expect(tv.market[1]?.id).toBe('d1');
    expect(tv.drawnThisTurn).toBe(1);
    expect(tv.tookFaceUpJokerThisTurn).toBe(false);

    expect(engine.drawFromPile('p1').ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.drawnThisTurn).toBe(2);
    expect(engine.projectForClient('player', 'p1').myHand.map((c) => c.id)).toContain('d2');

    // End turn resets counters and rotates to p2
    expect(engine.endTurn().ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.turnPlayerId).toBe('p2');
    expect(tv.drawnThisTurn).toBe(0);
    expect(tv.tookFaceUpJokerThisTurn).toBe(false);

    // Taking face-up joker sets tookFaceUpJokerThisTurn
    expect(engine.takeMarketCard('p2', 0).ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.market[0]?.id).toBe('d3');
    expect(tv.tookFaceUpJokerThisTurn).toBe(true);
    expect(tv.drawnThisTurn).toBe(1);

    // Plain discard (no score) updates discardTop, discardCount, and recentDiscards
    expect(engine.discardCards('p1', ['h1', 'h2']).ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.discardCount).toBe(2);
    expect(tv.discardTop?.id).toBe('h2');
    expect(tv.recentDiscards.map((c) => c.id)).toEqual(['h1', 'h2']);
    expect(tv.scores.p1).toBe(0);

    // Combo claim & discard with routeLength 4 adds +7 points and logs routeLength
    expect(engine.discardCards('p1', ['h3', 'h4', 'm1', 'd2'], 4).ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.scores.p1).toBe(7);
    expect(tv.discardCount).toBe(6);
    expect(tv.scoreLog[tv.scoreLog.length - 1]?.routeLength).toBe(4);
    expect(tv.scoreLog[tv.scoreLog.length - 1]?.delta).toBe(7);

    // Take top discard back to hand
    const prevTopId = tv.discardTop!.id;
    expect(engine.takeTopDiscard('p2').ok).toBe(true);
    expect(engine.projectForClient('player', 'p2').myHand.some((c) => c.id === prevTopId)).toBe(
      true,
    );
    expect(engine.projectForClient('table').discardCount).toBe(5);

    // Refresh market discards current 5 market cards and refills from remaining draw pile
    expect(engine.refreshMarket().ok).toBe(true);
    tv = engine.projectForClient('table');
    expect(tv.discardCount).toBe(10);
    expect(tv.drawCount).toBe(0);
    expect(tv.market.every((c) => c !== null)).toBe(true);
  });

  it('reshuffles ALL discard cards back into draw pile anytime and refills empty market slots', () => {
    const emptyEngine = new TicketToRideEngine();
    emptyEngine.setup(['p1', 'p2']);
    expect(emptyEngine.shuffleDiscardIntoDraw()).toEqual({
      ok: false,
      error: 'NO_CARDS_AVAILABLE',
    });

    const engine = new TicketToRideEngine({
      playerOrder: ['p1', 'p2'],
      turnPlayerId: 'p1',
      roundNumber: 1,
      drawPile: [],
      market: [makeCard('m0', 'blue'), null, makeCard('m2', 'red'), null, makeCard('m4', 'orange')],
      discardPile: [
        makeCard('x1', 'white'),
        makeCard('x2', 'black'),
        makeCard('x3', 'green'),
        makeCard('x4', 'violet'),
        makeCard('x5', 'yellow'),
      ],
      hands: { p1: [], p2: [] },
      playerColors: { p1: 'blue', p2: 'red' },
      scores: { p1: 0, p2: 0 },
      drawnThisTurn: 0,
      tookFaceUpJokerThisTurn: false,
      scoreLog: [],
    });

    expect(engine.shuffleDiscardIntoDraw().ok).toBe(true);
    const tv = engine.projectForClient('table');
    expect(tv.discardCount).toBe(0);
    expect(tv.discardTop).toBeNull();
    // 2 cards refilled the null market slots, leaving 3 in the draw pile
    expect(tv.market.every((c) => c !== null)).toBe(true);
    expect(tv.drawCount).toBe(3);
  });

  it('scores routes 1-7 with the official table, supports manual adjust, undo, color swap, and new round', () => {
    const engine = new TicketToRideEngine();
    engine.setup(['p1', 'p2']);

    const expectedPoints: Record<number, number> = {
      1: 1,
      2: 2,
      3: 4,
      4: 7,
      5: 10,
      6: 15,
      7: 18,
    };

    let running = 0;
    for (const len of TRAIN_ROUTE_LENGTHS) {
      expect(TRAIN_ROUTE_POINTS[len]).toBe(expectedPoints[len]);
      expect(engine.scoreRoute('p1', len).ok).toBe(true);
      running += expectedPoints[len]!;
      expect(engine.projectForClient('table').scores.p1).toBe(running);
    }

    // Manual adjust +10 / -5 and undo (per-player and overall)
    expect(engine.adjustScore('p2', 10).ok).toBe(true);
    expect(engine.adjustScore('p1', -5).ok).toBe(true);
    expect(engine.projectForClient('table').scores.p1).toBe(running - 5);
    expect(engine.projectForClient('table').scores.p2).toBe(10);

    expect(engine.undoLastScore('p1', 'p2').ok).toBe(true);
    expect(engine.projectForClient('table').scores.p2).toBe(0);
    expect(engine.projectForClient('table').scores.p1).toBe(running - 5);

    expect(engine.undoLastScore('p1').ok).toBe(true);
    expect(engine.projectForClient('table').scores.p1).toBe(running);

    // Color switching swaps cleanly if chosen color is held by another player
    const before = engine.projectForClient('table').playerColors;
    expect(before.p1).toBe('blue');
    expect(before.p2).toBe('yellow');
    expect(engine.setPlayerColor('p1', 'yellow').ok).toBe(true);
    const afterSwap = engine.projectForClient('table').playerColors;
    expect(afterSwap.p1).toBe('yellow');
    expect(afterSwap.p2).toBe('blue');

    // Free switch to unused color
    expect(engine.setPlayerColor('p1', 'black').ok).toBe(true);
    expect(engine.projectForClient('table').playerColors.p1).toBe('black');

    // New game preserves colors, resets scores/deck, advances round, and rotates starter
    engine.startNewGame();
    const round2 = engine.projectForClient('table');
    expect(round2.roundNumber).toBe(2);
    expect(round2.scores.p1).toBe(0);
    expect(round2.scores.p2).toBe(0);
    expect(round2.playerColors.p1).toBe('black');
    expect(round2.playerColors.p2).toBe('blue');
    expect(round2.turnPlayerId).toBe('p2');
    expect(round2.drawCount).toBe(110 - 8 - 5);
  });

  it('persists cleanly through RoomManager SQLite reload and enforces SEAT_REQUIRED for spectators', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Oma' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      const spec = manager.joinRoom('spec', { code, role: 'player', playerName: 'Gast' });
      if (!p1.ok || !p2.ok || !spec.ok || !p1.playerId || !p2.playerId || !spec.playerId) {
        throw new Error('join failed');
      }
      expect(manager.leaveSeat('spec').ok).toBe(true);

      manager.launchGame('t1', 'ticket-to-ride');

      // Unseated spectator with a playerId cannot perform player actions
      expect(manager.ttrDrawPile('spec').result).toEqual({ ok: false, error: 'SEAT_REQUIRED' });
      expect(manager.ttrTakeMarket('spec', 0).result).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      // Perform player actions
      expect(manager.ttrSetPlayerColor('p1', 'black').result.ok).toBe(true);
      expect(manager.ttrDrawPile('p1').result.ok).toBe(true);
      expect(manager.ttrScoreRoute('p1', 4).result.ok).toBe(true);
      const p1Hand = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.ticketToRide!
        .myHand;
      expect(manager.ttrDiscardCards('p1', [p1Hand[0]!.id]).result.ok).toBe(true);

      // Reload RoomManager from SQLite and verify exact persisted state & zero-trust TV view
      const reloaded = new RoomManager(db);
      const tvState = reloaded.getTabletopStateForClient(code, 'table')!.ticketToRide!;
      expect(tvState.myHand).toEqual([]);
      expect('drawPile' in tvState).toBe(false);
      expect(tvState.playerColors[p1.playerId]).toBe('black');
      expect(tvState.scores[p1.playerId]).toBe(7);
      expect(tvState.discardCount).toBe(1);
      expect(tvState.handCounts[p1.playerId]).toBe(4);

      // Anytime reshuffle via RoomManager
      expect(manager.ttrShuffleDiscard('p2').result.ok).toBe(true);
      const afterReshuffle = manager.getTabletopStateForClient(code, 'table')!.ticketToRide!;
      expect(afterReshuffle.discardCount).toBe(0);
      expect(afterReshuffle.drawCount).toBe(110 - 8 - 5);
    } finally {
      db.close();
    }
  });
});
