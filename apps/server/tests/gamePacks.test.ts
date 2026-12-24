import { describe, expect, it } from 'vitest';
import {
  GAME_PACKS,
  buildPlayerMeldZones,
  getCanastaCardPoints,
  getGamePack,
  getPlayerMeldZoneId,
  summarizeCanastaSelection,
} from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Zark Milestone 3 — Game Packs, Custom Decks, Poker Chips, Trick Sweeper & Wizard Scoring', () => {
  it('generates exact card counts for all 7 custom deck presets', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const presets = [
        ['standard-52', 52],
        ['skat-32', 32],
        ['doppelkopf-40', 40],
        ['rummy-110', 110],
        ['canasta-108', 108],
        ['color-match-108', 108],
        ['wizard-60', 60],
      ] as const;

      for (const [preset, expectedCount] of presets) {
        manager.spawnDeck('t1', preset);
        const state = manager.getTabletopStateForClient(code, 'table')!;
        expect(state.deckPreset).toBe(preset);
        expect(state.communityCards).toHaveLength(expectedCount);
        // Zero-trust: all spawned face-down cards omit face data
        expect(state.communityCards.every((c) => c.face === undefined)).toBe(true);
      }
    } finally {
      db.close();
    }
  });

  it('launches Color Match, Mau-Mau, and Canasta with pack-specific auto-deals & starter zones', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Mia' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Ben' });
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'Opa' });
      if (!p1.ok || !p2.ok || !p3.ok || !p1.playerId || !p2.playerId || !p3.playerId) {
        throw new Error('join failed');
      }

      // 1. Color Match (108 cards -> 7 each = 21 + 1 face-up starter = 87 community cards)
      manager.launchGame('t1', 'color-match');
      const unoTable = manager.getTabletopStateForClient(code, 'table')!;
      expect(unoTable.activeGameId).toBe('color-match');
      expect(unoTable.handCounts[p1.playerId]).toBe(7);
      expect(unoTable.handCounts[p2.playerId]).toBe(7);
      expect(unoTable.handCounts[p3.playerId]).toBe(7);
      const unoFaceUp = unoTable.communityCards.filter((c) => c.faceUp);
      expect(unoFaceUp).toHaveLength(1);
      expect(unoFaceUp[0]!.face?.kind).toBe('color');

      // Turn spotlight & Reverse Direction
      expect(unoTable.turnPlayerId).toBeTruthy();
      expect(unoTable.turnDirection).toBe(1);
      manager.reverseDirection('p1');
      manager.advanceTurn('p1');
      const afterReverse = manager.getTabletopStateForClient(code, 'table')!;
      expect(afterReverse.turnDirection).toBe(-1);
      expect(afterReverse.turnPlayerId).not.toBe(unoTable.turnPlayerId);

      // 2. Mau-Mau (32 cards -> 5 each = 15 + 17 community incl. 1 face-up starter)
      manager.launchGame('t1', 'mau-mau');
      const mauTable = manager.getTabletopStateForClient(code, 'table')!;
      expect(mauTable.handCounts[p1.playerId]).toBe(5);
      expect(mauTable.handCounts[p2.playerId]).toBe(5);
      expect(mauTable.handCounts[p3.playerId]).toBe(5);
      expect(mauTable.communityCards).toHaveLength(32 - 15);
      expect(mauTable.communityCards.filter((c) => c.faceUp)).toHaveLength(1);

      // 3. Canasta (108 cards -> 13 each for 3 players = 39 + 69 community incl. 1 face-up discard)
      manager.launchGame('t1', 'canasta');
      const canastaTable = manager.getTabletopStateForClient(code, 'table')!;
      expect(canastaTable.handCounts[p1.playerId]).toBe(13);
      expect(canastaTable.communityCards).toHaveLength(108 - 39);
      expect(canastaTable.communityCards.filter((c) => c.faceUp)).toHaveLength(1);
    } finally {
      db.close();
    }
  });

  it('runs full Texas Holdem Poker cycle: chips, bets, All-In, Deal Flop/Turn/River, and Award Pot', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Elena' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Max' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'texas-holdem');
      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.handCounts[p1.playerId]).toBe(2);
      expect(state.handCounts[p2.playerId]).toBe(2);
      expect(state.chips[p1.playerId]).toBe(1000);
      expect(state.chips[p2.playerId]).toBe(1000);
      expect(state.pot).toBe(0);
      expect(state.holdemStage).toBe('preflop');

      // Betting chips & All-In
      expect(manager.betChips('p1', 150).result.ok).toBe(true);
      expect(manager.betChips('p2', 0, true).result.ok).toBe(true); // All-In 1000
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.chips[p1.playerId]).toBe(850);
      expect(state.chips[p2.playerId]).toBe(0);
      expect(state.pot).toBe(1150);

      // Deal Flop (3 face-up), Turn (+1), River (+1)
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('flop');
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(3);

      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('turn');
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(4);

      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('river');
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(5);

      // Award Pot to Elena
      expect(manager.awardPot('t1', p1.playerId).result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.pot).toBe(0);
      expect(state.chips[p1.playerId]).toBe(2000);
    } finally {
      db.close();
    }
  });

  it('enforces Holdem no-draw, resets street bets while keeping pot, supports face-down/face-up showdown cards with owner tags and zero-trust', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Elena' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Max' });
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'Nora' });
      const p4 = manager.joinRoom('p4', { code, role: 'player', playerName: 'Lukas' });
      if (
        !p1.ok || !p1.playerId ||
        !p2.ok || !p2.playerId ||
        !p3.ok || !p3.playerId ||
        !p4.ok || !p4.playerId
      ) {
        throw new Error('join failed');
      }

      const holdemPack = getGamePack('texas-holdem');
      expect(holdemPack.modules.disablePlayerDraw).toBe(true);

      manager.launchGame('t1', 'texas-holdem');
      const initialTable = manager.getTabletopStateForClient(code, 'table')!;
      const initialDrawCount = initialTable.drawPileCount;
      const drawPileCardId = initialTable.communityCards.find((c) => !c.faceUp)!.id;

      // Seated players cannot draw, manually deal, lock or flip draw-pile cards
      expect(manager.pullToHand('p1').result).toEqual({ ok: false, error: 'INVALID_MOVE' });
      expect(manager.pullToHand('p1', drawPileCardId).result).toEqual({ ok: false, error: 'INVALID_MOVE' });
      expect(manager.dealCards('t1', 1).result).toEqual({ ok: false, error: 'INVALID_MOVE' });
      expect(manager.startCardDrag('p1', drawPileCardId).result).toEqual({ ok: false, error: 'CARD_LOCKED' });
      expect(manager.flipCard('p1', drawPileCardId).result).toEqual({ ok: false, error: 'INVALID_MOVE' });

      // Bets accumulate in playerBets & pot, then reset playerBets on Flop/Turn/River while pot stays
      expect(manager.betChips('p1', 50).result.ok).toBe(true);
      expect(manager.betChips('p2', 25).result.ok).toBe(true);
      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.pot).toBe(75);
      expect(state.playerBets[p1.playerId]).toBe(50);
      expect(state.playerBets[p2.playerId]).toBe(25);

      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('flop');
      expect(state.pot).toBe(75);
      expect(state.playerBets[p1.playerId]).toBe(0);
      expect(state.playerBets[p2.playerId]).toBe(0);

      // Cannot pull Flop board card into hand
      const flopCardId = state.communityCards.find((c) => c.faceUp)!.id;
      expect(manager.pullToHand('p1', flopCardId).result).toEqual({ ok: false, error: 'INVALID_MOVE' });

      // P1 lays both hole cards face-down onto table (zero-trust: face undefined for table & P2)
      const p1HandIds = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand.map((c) => c.id);
      expect(p1HandIds).toHaveLength(2);
      expect(manager.sendToCommunity('p1', p1HandIds, 0, 0, false, undefined, false).result.ok).toBe(true);

      const tableAfterP1Down = manager.getTabletopStateForClient(code, 'table')!;
      const p2AfterP1Down = manager.getTabletopStateForClient(code, 'player', p2.playerId)!;
      const p1PlayedTable = tableAfterP1Down.communityCards.filter((c) => c.playedByPlayerId === p1.playerId);
      expect(p1PlayedTable).toHaveLength(2);
      expect(p1PlayedTable.every((c) => !c.faceUp && c.face === undefined)).toBe(true);
      expect(
        p2AfterP1Down.communityCards
          .filter((c) => c.playedByPlayerId === p1.playerId)
          .every((c) => !c.faceUp && c.face === undefined),
      ).toBe(true);
      // Excluded from drawPileCount (initial - 3 flop cards, NOT counting p1's 2 face-down cards)
      expect(tableAfterP1Down.drawPileCount).toBe(initialDrawCount - 3);

      // Other player cannot recall P1's played cards; P1 owner CAN recall via Undo cardIds
      expect(manager.pullToHand('p2', undefined, undefined, p1HandIds).result).toEqual({
        ok: false,
        error: 'INVALID_MOVE',
      });
      expect(manager.pullToHand('p1', undefined, undefined, p1HandIds).result).toEqual({ ok: true });
      expect(manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand).toHaveLength(2);

      // P1 lays cards face-down again, Deal Turn & River do NOT consume P1's face-down cards
      expect(manager.sendToCommunity('p1', p1HandIds, 0, 0, false, undefined, false).result.ok).toBe(true);
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('river');
      expect(state.communityCards.filter((c) => c.playedByPlayerId === p1.playerId)).toHaveLength(2);

      // P1 flips their face-down table cards face-up -> faces now visible on table
      for (const cid of p1HandIds) {
        expect(manager.flipCard('p1', cid).result.ok).toBe(true);
      }
      state = manager.getTabletopStateForClient(code, 'table')!;
      const p1Revealed = state.communityCards.filter((c) => c.playedByPlayerId === p1.playerId);
      expect(p1Revealed.every((c) => c.faceUp && c.face !== undefined)).toBe(true);

      // P2, P3, P4 lay cards face-up -> all 4 players in distinct non-overlapping showdown slots between board (0.39) & pot (0.86)
      for (const [sock, pid] of [
        ['p2', p2.playerId],
        ['p3', p3.playerId],
        ['p4', p4.playerId],
      ] as const) {
        const ids = manager.getTabletopStateForClient(code, 'player', pid)!.myHand.map((c) => c.id);
        expect(manager.sendToCommunity(sock, ids, 0, 0, false, undefined, true).result.ok).toBe(true);
      }

      state = manager.getTabletopStateForClient(code, 'table')!;
      const slotCenters = [p1.playerId, p2.playerId, p3.playerId, p4.playerId].map((pid) => {
        const cards = state.communityCards.filter((c) => c.playedByPlayerId === pid);
        expect(cards).toHaveLength(2);
        expect(cards.every((c) => c.faceUp && c.face !== undefined)).toBe(true);
        for (const c of cards) {
          expect(c.y).toBeGreaterThanOrEqual(0.58);
          expect(c.y).toBeLessThanOrEqual(0.75);
        }
        return cards.reduce((sum, c) => sum + c.x, 0) / cards.length;
      });
      for (let i = 0; i < slotCenters.length; i++) {
        for (let j = i + 1; j < slotCenters.length; j++) {
          expect(Math.abs(slotCenters[i]! - slotCenters[j]!)).toBeGreaterThan(0.15);
        }
      }
    } finally {
      db.close();
    }
  });

  it('supports Holdem checkTurn, auto-advancing betChips, zero-trust foldHand muck, 3-player skip, 2-player auto pot award, and round resets', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Anna' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Ben' });
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'Clara' });
      if (!p1.ok || !p1.playerId || !p2.ok || !p2.playerId || !p3.ok || !p3.playerId) {
        throw new Error('join failed');
      }

      const launched = manager.launchGame('t1', 'texas-holdem');
      if (!launched.ok) throw new Error('launch failed');
      const roomAfterJoin = launched.room;
      const edgeRank = { south: 0, west: 1, north: 2, east: 3 } as const;
      const byId = new Map([
        [p1.playerId, 'p1'],
        [p2.playerId, 'p2'],
        [p3.playerId, 'p3'],
      ]);
      const seated = roomAfterJoin.players
        .filter((p) => p.seat !== null)
        .sort((a, b) => edgeRank[a.seat!.edge] - edgeRank[b.seat!.edge] || a.seat!.slot - b.seat!.slot);
      expect(seated).toHaveLength(3);
      const [s0, s1, s2] = seated as [(typeof seated)[0], (typeof seated)[0], (typeof seated)[0]];
      const sock0 = byId.get(s0.id)!;
      const sock1 = byId.get(s1.id)!;
      const sock2 = byId.get(s2.id)!;

      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.turnPlayerId).toBe(s0.id);
      expect(state.foldedPlayerIds).toEqual([]);
      expect(state.checkedPlayerIds).toEqual([]);
      expect(state.potAwardedWinnerId).toBeNull();

      // Seat 0 checks -> auto-advances clockwise to Seat 1 and records Seat 0 in checkedPlayerIds
      expect(manager.checkTurn(sock0).result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.turnPlayerId).toBe(s1.id);
      expect(state.checkedPlayerIds).toContain(s0.id);

      // Seat 1 raises to 50 -> checkedPlayerIds resets to [s1], turn auto-advances clockwise to Seat 2
      expect(manager.betChips(sock1, 50).result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.pot).toBe(50);
      expect(state.checkedPlayerIds).toEqual([s1.id]);
      expect(state.turnPlayerId).toBe(s2.id);

      // Seat 2 cannot check while facing a 50 bet
      expect(manager.checkTurn(sock2).result).toEqual({ ok: false, error: 'INVALID_MOVE' });

      // Seat 2 folds -> zero-trust muck (0 hand cards, NOT in communityCards for any viewer), turn wraps to Seat 0
      const s2BeforeFoldIds = manager
        .getTabletopStateForClient(code, 'player', s2.id)!
        .myHand.map((c) => c.id);
      expect(s2BeforeFoldIds).toHaveLength(2);
      expect(manager.foldHand(sock2).result).toEqual({ ok: true });

      const tableAfterFold = manager.getTabletopStateForClient(code, 'table')!;
      const s0AfterFold = manager.getTabletopStateForClient(code, 'player', s0.id)!;
      const s2AfterFold = manager.getTabletopStateForClient(code, 'player', s2.id)!;
      expect(tableAfterFold.foldedPlayerIds).toEqual([s2.id]);
      expect(s2AfterFold.myHand).toHaveLength(0);
      expect(tableAfterFold.handCounts[s2.id] ?? 0).toBe(0);
      expect(
        tableAfterFold.communityCards.some((c) => s2BeforeFoldIds.includes(c.id)),
      ).toBe(false);
      expect(
        s0AfterFold.communityCards.some((c) => s2BeforeFoldIds.includes(c.id)),
      ).toBe(false);
      expect(tableAfterFold.turnPlayerId).toBe(s0.id);
      expect(tableAfterFold.potAwardedWinnerId).toBeNull();

      // Folded player cannot bet or check
      expect(manager.betChips(sock2, 50).result).toEqual({ ok: false, error: 'INVALID_MOVE' });
      expect(manager.checkTurn(sock2).result).toEqual({ ok: false, error: 'INVALID_MOVE' });

      // Advance turn skips folded Seat 2
      expect(manager.advanceTurn('t1').result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.turnPlayerId).toBe(s1.id);
      expect(manager.advanceTurn('t1').result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.turnPlayerId).toBe(s0.id);

      // Seat 0 calls 50 -> pot 100, turn auto-advances to Seat 1; Deal Flop resets bets & checkedPlayerIds
      expect(manager.betChips(sock0, 50).result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.pot).toBe(100);
      expect(state.turnPlayerId).toBe(s1.id);
      expect(state.checkedPlayerIds).toEqual(expect.arrayContaining([s0.id, s1.id]));

      expect(manager.dealHoldemStage('t1').result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.holdemStage).toBe('flop');
      expect(state.checkedPlayerIds).toEqual([]);
      expect(state.potAwardedWinnerId).toBeNull();
      expect(state.turnPlayerId).toBe(s0.id);

      // Seat 0 folds on Flop -> only Seat 1 remains, pot (100) auto-awarded to Seat 1 & potAwardedWinnerId set
      expect(manager.foldHand(sock0).result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.pot).toBe(0);
      expect(state.chips[s1.id]).toBe(1050);
      expect(state.chips[s0.id]).toBe(950);
      expect(state.potAwardedWinnerId).toBe(s1.id);

      // New Round clears folded, checked, and potAwardedWinnerId and re-deals fresh hole cards
      expect(manager.newRound('t1').result).toEqual({ ok: true });
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.roundNumber).toBe(2);
      expect(state.holdemStage).toBe('preflop');
      expect(state.foldedPlayerIds).toEqual([]);
      expect(state.checkedPlayerIds).toEqual([]);
      expect(state.potAwardedWinnerId).toBeNull();
      expect(manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand).toHaveLength(2);
      expect(manager.getTabletopStateForClient(code, 'player', p2.playerId)!.myHand).toHaveLength(2);
      expect(manager.getTabletopStateForClient(code, 'player', p3.playerId)!.myHand).toHaveLength(2);
    } finally {
      db.close();
    }
  });

  it('runs custom trick-bids round with Trump preservation during Trick Sweeper and exact auto-scoring into Round 2', () => {
    const db = initDatabase(':memory:');
    try {
      const customTrickPack = {
        id: 'custom:trick-bids',
        category: 'trick-taking' as const,
        accentId: 'violet',
        minPlayers: 2,
        maxPlayers: 6,
        durationMinutes: '30–50',
        deckPreset: 'wizard-60' as const,
        initialDealCount: -1,
        flipTrumpCard: true,
        zones: [
          { id: 'draw', kind: 'draw' as const, x: 0.16, y: 0.5, w: 0.14, h: 0.34 },
          { id: 'trick', kind: 'trick' as const, x: 0.5, y: 0.54, w: 0.4, h: 0.56 },
          { id: 'trump', kind: 'trump' as const, x: 0.83, y: 0.36, w: 0.18, h: 0.36 },
        ],
        modules: {
          mode: 'cards' as const,
          turnTracker: true,
          trickSweeper: true,
          scoreSheet: 'wizard-bids' as const,
        },
      };
      const manager = new RoomManager(db, [customTrickPack]);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Clara' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'custom:trick-bids');
      let state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.roundNumber).toBe(1);
      expect(state.handCounts[p1.playerId]).toBe(1);
      expect(state.handCounts[p2.playerId]).toBe(1);
      // 1 face-up Trump card flipped in Trump zone
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(1);

      // Set bids: Clara bids 1, Leo bids 1
      manager.setBid('p1', 1);
      manager.setBid('p2', 1);

      // Both players swipe up their card to center trick
      const p1Hand = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand;
      const p2Hand = manager.getTabletopStateForClient(code, 'player', p2.playerId)!.myHand;
      manager.sendToCommunity('p1', [p1Hand[0]!.id]);
      manager.sendToCommunity('p2', [p2Hand[0]!.id]);

      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(3); // Trump + 2 played cards

      // Clara claims the trick -> 2 trick cards swept away, Trump card remains face-up!
      manager.claimTrick('t1', p1.playerId);
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.tricks[p1.playerId]).toBe(1);
      expect(state.tricks[p2.playerId]).toBe(0);
      expect(state.communityCards.filter((c) => c.faceUp)).toHaveLength(1);

      // Commit round 1 -> Clara (bid 1, tricks 1 => +30), Leo (bid 1, tricks 0 => -10)
      // Automatically advances to Round 2 and deals 2 cards each!
      manager.commitWizardRound('t1');
      state = manager.getTabletopStateForClient(code, 'table')!;
      expect(state.scores[p1.playerId]).toBe(30);
      expect(state.scores[p2.playerId]).toBe(-10);
      expect(state.scoreHistory).toHaveLength(1);
      expect(state.roundNumber).toBe(2);
      expect(state.handCounts[p1.playerId]).toBe(2);
      expect(state.handCounts[p2.playerId]).toBe(2);
    } finally {
      db.close();
    }
  });

  it('maintains 130%-200% card scaling zone invariants and dynamic pack-aligned card placement', () => {
    // 1. All 10 built-in game packs retain expected IDs and safe bounds
    expect(GAME_PACKS.map((p) => p.id)).toEqual([
      'ludo',
      'yahtzee',
      'tile-rummy',
      'skyjo',
      'ticket-to-ride',
      'color-match',
      'texas-holdem',
      'mau-mau',
      'canasta',
      'sandbox',
    ]);

    for (const pack of GAME_PACKS) {
      const drawZone = pack.zones.find((z) => z.kind === 'draw');
      for (const zone of pack.zones) {
        expect(zone.x).toBeGreaterThanOrEqual(0.12);
        expect(zone.x).toBeLessThanOrEqual(0.88);
        if (zone.kind !== 'pot') {
          expect(zone.y).toBeGreaterThanOrEqual(0.32);
        }
        if (drawZone && zone.id !== drawZone.id) {
          const dist = Math.hypot(zone.x - drawZone.x, zone.y - drawZone.y);
          expect(dist).toBeGreaterThan(0.14);
        }
      }
    }

    const db = initDatabase(':memory:');
    try {
      const customTrickPack = {
        id: 'custom:trick-trump',
        category: 'trick-taking' as const,
        accentId: 'violet',
        minPlayers: 2,
        maxPlayers: 6,
        durationMinutes: '30–50',
        deckPreset: 'wizard-60' as const,
        initialDealCount: -1,
        flipTrumpCard: true,
        zones: [
          { id: 'draw', kind: 'draw' as const, x: 0.16, y: 0.5, w: 0.14, h: 0.34 },
          { id: 'trick', kind: 'trick' as const, x: 0.5, y: 0.54, w: 0.4, h: 0.56 },
          { id: 'trump', kind: 'trump' as const, x: 0.83, y: 0.36, w: 0.18, h: 0.36 },
        ],
        modules: {
          mode: 'cards' as const,
          turnTracker: true,
          trickSweeper: true,
          scoreSheet: 'wizard-bids' as const,
        },
      };
      const manager = new RoomManager(db, [customTrickPack]);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'P1' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'P2' });
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'P3' });
      if (!p1.ok || !p2.ok || !p3.ok || !p1.playerId) throw new Error('join failed');

      // 2. Texas Hold'em: 5 board cards at y = 0.39, spacing >= 0.14, matching pack.zones, clear of pot
      const holdemPack = getGamePack('texas-holdem');
      const turnZone = holdemPack.zones.find((z) => z.kind === 'turn')!;
      const riverZone = holdemPack.zones.find((z) => z.kind === 'river')!;
      const potZone = holdemPack.zones.find((z) => z.kind === 'pot')!;

      manager.launchGame('t1', 'texas-holdem');
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);
      expect(manager.dealHoldemStage('t1').result.ok).toBe(true);

      const holdemState = manager.getTabletopStateForClient(code, 'table')!;
      const boardCards = holdemState.communityCards
        .filter((c) => c.faceUp)
        .sort((a, b) => a.x - b.x);
      expect(boardCards).toHaveLength(5);
      expect(boardCards.map((c) => c.x)).toEqual([0.3, 0.44, 0.58, turnZone.x, riverZone.x]);
      for (const card of boardCards) {
        expect(card.y).toBe(0.39);
        expect(potZone.y - card.y).toBeGreaterThanOrEqual(0.4);
      }
      for (let i = 1; i < boardCards.length; i++) {
        expect(boardCards[i]!.x - boardCards[i - 1]!.x).toBeGreaterThanOrEqual(0.1399);
      }

      // 3. Mau-Mau starter discard lands at x = 0.66, y = 0.5
      manager.launchGame('t1', 'mau-mau');
      const mauState = manager.getTabletopStateForClient(code, 'table')!;
      const mauDiscard = mauState.communityCards.filter((c) => c.faceUp);
      expect(mauDiscard).toHaveLength(1);
      expect(mauDiscard[0]!.x).toBe(0.66);
      expect(mauDiscard[0]!.y).toBe(0.5);

      // 4. Canasta starter discard lands at x = 0.58, y = 0.5 (centered)
      manager.launchGame('t1', 'canasta');
      const canastaState = manager.getTabletopStateForClient(code, 'table')!;
      const canastaDiscard = canastaState.communityCards.filter((c) => c.faceUp);
      expect(canastaDiscard).toHaveLength(1);
      expect(canastaDiscard[0]!.x).toBe(0.58);
      expect(canastaDiscard[0]!.y).toBe(0.5);

      // 5. Custom trick-trump card lands at x = 0.83, y = 0.36 and survives claimTrick()
      manager.launchGame('t1', 'custom:trick-trump');
      let trickState = manager.getTabletopStateForClient(code, 'table')!;
      const trumpCard = trickState.communityCards.find((c) => c.faceUp)!;
      expect(trumpCard.x).toBe(0.83);
      expect(trumpCard.y).toBe(0.36);

      const p1Card = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand[0]!;
      expect(manager.sendToCommunity('p1', [p1Card.id]).result.ok).toBe(true);
      expect(manager.claimTrick('t1', p1.playerId).result.ok).toBe(true);

      trickState = manager.getTabletopStateForClient(code, 'table')!;
      const remainingFaceUp = trickState.communityCards.filter((c) => c.faceUp);
      expect(remainingFaceUp).toHaveLength(1);
      expect(remainingFaceUp[0]!.id).toBe(trumpCard.id);
    } finally {
      db.close();
    }
  });

  it('launches Canasta with variable deal (15/13/11), open melds vs discard pickup, free team assignment + SQLite persistence, and Canasta point helpers', () => {
    // Point helper unit checks
    expect(getCanastaCardPoints({ kind: 'joker', copyIndex: 0 })).toBe(50);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'spades', rank: '2' })).toBe(20);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'clubs', rank: 'A' })).toBe(20);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'hearts', rank: '3' })).toBe(100);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'diamonds', rank: '3' })).toBe(100);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'spades', rank: '3' })).toBe(5);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'clubs', rank: '8' })).toBe(10);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'hearts', rank: 'K' })).toBe(10);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'diamonds', rank: '4' })).toBe(5);
    expect(getCanastaCardPoints({ kind: 'standard', suit: 'clubs', rank: '7' })).toBe(5);

    const redThreeSummary = summarizeCanastaSelection([
      { kind: 'standard', suit: 'hearts', rank: '3' },
      { kind: 'standard', suit: 'spades', rank: 'A' },
      { kind: 'standard', suit: 'clubs', rank: 'K' },
    ]);
    expect(redThreeSummary.redThreeCount).toBe(1);
    expect(redThreeSummary.totalPoints).toBe(130);
    expect(redThreeSummary.meldPoints).toBe(30);
    expect(redThreeSummary.isCanastaCandidate).toBe(false);

    const pureSeven = summarizeCanastaSelection(
      Array.from({ length: 7 }, () => ({
        kind: 'standard' as const,
        suit: 'clubs' as const,
        rank: '9' as const,
      })),
    );
    expect(pureSeven.isCanastaCandidate).toBe(true);
    expect(pureSeven.isPureCanasta).toBe(true);
    expect(pureSeven.meldPoints).toBe(70);

    const mixedSeven = summarizeCanastaSelection([
      ...Array.from({ length: 6 }, () => ({
        kind: 'standard' as const,
        suit: 'clubs' as const,
        rank: '9' as const,
      })),
      { kind: 'standard', suit: 'spades', rank: '2' },
    ]);
    expect(mixedSeven.isCanastaCandidate).toBe(true);
    expect(mixedSeven.isPureCanasta).toBe(false);
    expect(mixedSeven.wildCount).toBe(1);
    expect(mixedSeven.meldPoints).toBe(80);

    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Oma' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      // 2 players -> 15 each + 1 starter discard + 77 draw = 78 community
      manager.launchGame('t1', 'canasta');
      let table = manager.getTabletopStateForClient(code, 'table')!;
      expect(table.activeGameId).toBe('canasta');
      expect(table.handCounts[p1.playerId]).toBe(15);
      expect(table.handCounts[p2.playerId]).toBe(15);
      expect(table.drawPileCount).toBe(108 - 30 - 1);
      expect(table.communityCards).toHaveLength(108 - 30);
      expect(table.communityCards.filter((c) => c.faceUp)).toHaveLength(1);

      // 1-card send lands in central discard; 3-card sends land in each player's own edge meld zone
      const p1Hand = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand;
      const p2Hand = manager.getTabletopStateForClient(code, 'player', p2.playerId)!.myHand;
      const discardCardId = p1Hand[0]!.id;
      const p1MeldIds = p1Hand.slice(1, 4).map((c) => c.id);
      const p1Meld2Ids = p1Hand.slice(4, 7).map((c) => c.id);
      const p2MeldIds = p2Hand.slice(0, 3).map((c) => c.id);
      expect(manager.sendToCommunity('p1', [discardCardId]).result.ok).toBe(true);
      expect(manager.sendToCommunity('p1', p1MeldIds).result.ok).toBe(true);
      expect(manager.sendToCommunity('p1', p1Meld2Ids).result.ok).toBe(true);
      expect(manager.sendToCommunity('p2', p2MeldIds).result.ok).toBe(true);

      table = manager.getTabletopStateForClient(code, 'table')!;
      const canastaPack = getGamePack('canasta');
      const discardZone = canastaPack.zones.find((z) => z.kind === 'discard')!;
      const meldZones = buildPlayerMeldZones([
        { id: p1.playerId, seat: { edge: 'south', slot: 0 }, name: 'Oma', accentId: 'amber' },
        { id: p2.playerId, seat: { edge: 'north', slot: 0 }, name: 'Leo', accentId: 'sky' },
      ]);
      const p1Zone = meldZones.find((z) => z.id === getPlayerMeldZoneId(p1.playerId))!;
      const p2Zone = meldZones.find((z) => z.id === getPlayerMeldZoneId(p2.playerId))!;
      const placedDiscard = table.communityCards.find((c) => c.id === discardCardId)!;
      expect(Math.abs(placedDiscard.x - discardZone.x)).toBeLessThanOrEqual(discardZone.w / 2 + 0.03);
      expect(Math.abs(placedDiscard.y - discardZone.y)).toBeLessThanOrEqual(discardZone.h / 2 + 0.015);
      for (const id of [...p1MeldIds, ...p1Meld2Ids]) {
        const card = table.communityCards.find((c) => c.id === id)!;
        expect(Math.abs(card.x - p1Zone.x)).toBeLessThanOrEqual(p1Zone.w / 2 + 0.01);
        expect(Math.abs(card.y - p1Zone.y)).toBeLessThanOrEqual(p1Zone.h / 2 + 0.01);
      }
      for (const id of p2MeldIds) {
        const card = table.communityCards.find((c) => c.id === id)!;
        expect(Math.abs(card.x - p2Zone.x)).toBeLessThanOrEqual(p2Zone.w / 2 + 0.01);
        expect(Math.abs(card.y - p2Zone.y)).toBeLessThanOrEqual(p2Zone.h / 2 + 0.01);
      }
      // P1 and P2 melds live in opposite halves of the table
      const p1AvgY =
        p1MeldIds.reduce((s, id) => s + table.communityCards.find((c) => c.id === id)!.y, 0) /
        p1MeldIds.length;
      const p2AvgY =
        p2MeldIds.reduce((s, id) => s + table.communityCards.find((c) => c.id === id)!.y, 0) /
        p2MeldIds.length;
      expect(Math.abs(p1AvgY - p2AvgY)).toBeGreaterThan(0.45);

      // Unseated spectator receives SEAT_REQUIRED on pullDiscardPile
      const spec = manager.joinRoom('spec', { code, role: 'player', playerName: 'Guest' });
      if (!spec.ok || !spec.playerId) throw new Error('spec join failed');
      manager.leaveSeat('spec');
      expect(manager.pullDiscardPile('spec').result).toEqual({ ok: false, error: 'SEAT_REQUIRED' });

      // Seated player pulls ONLY discard pile (starter + 1 discarded = 2 cards); all open melds stay untouched!
      expect(manager.pullDiscardPile('p2').result.ok).toBe(true);
      table = manager.getTabletopStateForClient(code, 'table')!;
      expect(table.handCounts[p2.playerId]).toBe(14);
      expect(table.communityCards.filter((c) => c.faceUp)).toHaveLength(9);
      for (const id of [...p1MeldIds, ...p1Meld2Ids, ...p2MeldIds]) {
        expect(table.communityCards.some((c) => c.id === id)).toBe(true);
      }

      // Free team assignment persists across SQLite reload
      expect(manager.setPlayerTeam('p1', p1.playerId, 'A').result.ok).toBe(true);
      expect(manager.setPlayerTeam('p2', p2.playerId, 'B').result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.teams).toEqual({
        [p1.playerId]: 'A',
        [p2.playerId]: 'B',
      });
      const reloaded = new RoomManager(db);
      expect(reloaded.getTabletopStateForClient(code, 'table')!.teams).toEqual({
        [p1.playerId]: 'A',
        [p2.playerId]: 'B',
      });
      expect(manager.setPlayerTeam('p2', p2.playerId, null).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.teams[p2.playerId]).toBeUndefined();

      // 3 players -> 13 cards each
      const p3 = manager.joinRoom('p3', { code, role: 'player', playerName: 'Max' });
      if (!p3.ok || !p3.playerId) throw new Error('p3 join failed');
      manager.launchGame('t1', 'canasta');
      table = manager.getTabletopStateForClient(code, 'table')!;
      expect(table.handCounts[p1.playerId]).toBe(13);
      expect(table.handCounts[p2.playerId]).toBe(13);
      expect(table.handCounts[p3.playerId]).toBe(13);

      // 4 players -> 11 cards each
      const p4 = manager.joinRoom('p4', { code, role: 'player', playerName: 'Lena' });
      if (!p4.ok || !p4.playerId) throw new Error('p4 join failed');
      manager.launchGame('t1', 'canasta');
      table = manager.getTabletopStateForClient(code, 'table')!;
      expect(table.handCounts[p1.playerId]).toBe(11);
      expect(table.handCounts[p2.playerId]).toBe(11);
      expect(table.handCounts[p3.playerId]).toBe(11);
      expect(table.handCounts[p4.playerId]).toBe(11);
    } finally {
      db.close();
    }
  });

  it('builds non-overlapping per-player edge meld zones for 2, 4, and 6 seated players', () => {
    const canasta = getGamePack('canasta');
    const scenarios = [
      [
        { id: 'p1', seat: { edge: 'south' as const, slot: 0 }, name: 'P1' },
        { id: 'p2', seat: { edge: 'north' as const, slot: 0 }, name: 'P2' },
      ],
      [
        { id: 'p1', seat: { edge: 'south' as const, slot: 0 }, name: 'P1' },
        { id: 'p2', seat: { edge: 'north' as const, slot: 0 }, name: 'P2' },
        { id: 'p3', seat: { edge: 'west' as const, slot: 0 }, name: 'P3' },
        { id: 'p4', seat: { edge: 'east' as const, slot: 0 }, name: 'P4' },
      ],
      [
        { id: 'p1', seat: { edge: 'south' as const, slot: 0 }, name: 'P1' },
        { id: 'p2', seat: { edge: 'south' as const, slot: 1 }, name: 'P2' },
        { id: 'p3', seat: { edge: 'north' as const, slot: 0 }, name: 'P3' },
        { id: 'p4', seat: { edge: 'north' as const, slot: 1 }, name: 'P4' },
        { id: 'p5', seat: { edge: 'west' as const, slot: 0 }, name: 'P5' },
        { id: 'p6', seat: { edge: 'east' as const, slot: 0 }, name: 'P6' },
      ],
    ];

    for (const players of scenarios) {
      const meldZones = buildPlayerMeldZones(players);
      expect(meldZones).toHaveLength(players.length);
      const allZones = [...canasta.zones, ...meldZones];
      for (let i = 0; i < allZones.length; i++) {
        for (let j = i + 1; j < allZones.length; j++) {
          const a = allZones[i]!;
          const b = allZones[j]!;
          const overlapX = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
          const overlapY = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
          expect(overlapX > 0.001 && overlapY > 0.001).toBe(false);
        }
      }
    }
  });
});
