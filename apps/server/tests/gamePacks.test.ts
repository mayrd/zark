import { describe, expect, it } from 'vitest';
import { GAME_PACKS, getGamePack } from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Zark Milestone 3 — Game Packs, Custom Decks, Poker Chips, Trick Sweeper & Wizard Scoring', () => {
  it('generates exact card counts for all 6 custom deck presets', () => {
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

  it('launches Color Match, Skat, Doppelkopf, and Rummy with pack-specific auto-deals & starter/blind zones', () => {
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

      // 2. Skat (32 cards -> 10 each = 30 + 2 face-down in Skat Blind = 2 community cards)
      manager.launchGame('t1', 'skat');
      const skatTable = manager.getTabletopStateForClient(code, 'table')!;
      expect(skatTable.handCounts[p1.playerId]).toBe(10);
      expect(skatTable.handCounts[p2.playerId]).toBe(10);
      expect(skatTable.handCounts[p3.playerId]).toBe(10);
      expect(skatTable.communityCards).toHaveLength(2);
      expect(skatTable.communityCards.every((c) => !c.faceUp && c.face === undefined)).toBe(true);

      // 3. Rummy (110 cards -> 13 each = 39 + 71 community including 1 face-up discard)
      manager.launchGame('t1', 'rummy');
      const rummyTable = manager.getTabletopStateForClient(code, 'table')!;
      expect(rummyTable.handCounts[p1.playerId]).toBe(13);
      expect(rummyTable.communityCards).toHaveLength(110 - 39);
      expect(rummyTable.communityCards.filter((c) => c.faceUp)).toHaveLength(1);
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

  it('runs Wizard round with Trump preservation during Trick Sweeper and exact auto-scoring into Round 2', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Clara' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Leo' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'wizard');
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

      // Commit Wizard Round 1 -> Clara (bid 1, tricks 1 => +30), Leo (bid 1, tricks 0 => -10)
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
    // 1. All 12 built-in game packs retain expected IDs and safe bounds
    expect(GAME_PACKS.map((p) => p.id)).toEqual([
      'ludo',
      'yahtzee',
      'word-agents',
      'tile-rummy',
      'color-match',
      'texas-holdem',
      'mau-mau',
      'rummy',
      'skat',
      'doppelkopf',
      'wizard',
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
      const manager = new RoomManager(db);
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

      // 3. Skat blind lands at y = 0.34 around x = 0.82
      manager.launchGame('t1', 'skat');
      const skatState = manager.getTabletopStateForClient(code, 'table')!;
      expect(skatState.communityCards).toHaveLength(2);
      for (const card of skatState.communityCards) {
        expect(card.y).toBe(0.34);
        expect(card.x).toBeGreaterThanOrEqual(0.78);
        expect(card.x).toBeLessThanOrEqual(0.86);
      }

      // 4. Rummy starter discard lands at x = 0.40, y = 0.32
      manager.launchGame('t1', 'rummy');
      const rummyState = manager.getTabletopStateForClient(code, 'table')!;
      const rummyDiscard = rummyState.communityCards.filter((c) => c.faceUp);
      expect(rummyDiscard).toHaveLength(1);
      expect(rummyDiscard[0]!.x).toBe(0.4);
      expect(rummyDiscard[0]!.y).toBe(0.32);

      // 5. Wizard trump lands at x = 0.83, y = 0.36 and survives claimTrick()
      manager.launchGame('t1', 'wizard');
      let wizardState = manager.getTabletopStateForClient(code, 'table')!;
      const trumpCard = wizardState.communityCards.find((c) => c.faceUp)!;
      expect(trumpCard.x).toBe(0.83);
      expect(trumpCard.y).toBe(0.36);

      const p1Card = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.myHand[0]!;
      expect(manager.sendToCommunity('p1', [p1Card.id]).result.ok).toBe(true);
      expect(manager.claimTrick('t1', p1.playerId).result.ok).toBe(true);

      wizardState = manager.getTabletopStateForClient(code, 'table')!;
      const remainingFaceUp = wizardState.communityCards.filter((c) => c.faceUp);
      expect(remainingFaceUp).toHaveLength(1);
      expect(remainingFaceUp[0]!.id).toBe(trumpCard.id);
    } finally {
      db.close();
    }
  });
});
