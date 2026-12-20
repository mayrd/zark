import { describe, expect, it } from 'vitest';
import { SUPPORTED_LOCALE_CODES } from '@zark/shared';
import { initDatabase } from '../src/db.js';
import { RoomManager } from '../src/roomManager.js';

describe('Phase 4 — Word Agents Party Game Engine & Zero-Trust Privacy', () => {
  it('deals 25 distinct localized words per locale with exact 9/8/7/1 secret roles', () => {
    for (const locale of SUPPORTED_LOCALE_CODES) {
      const db = initDatabase(':memory:');
      try {
        const manager = new RoomManager(db);
        const created = manager.createRoom('t1', { role: 'table', locale });
        if (!created.ok) throw new Error('create failed');
        const code = created.room.code;

        const pSpy = manager.joinRoom('spy', { code, role: 'player', playerName: 'Spy' });
        const pOp = manager.joinRoom('op', { code, role: 'player', playerName: 'Op' });
        if (!pSpy.ok || !pOp.ok || !pSpy.playerId || !pOp.playerId) throw new Error('join failed');

        manager.launchGame('t1', 'word-agents');
        manager.setWordAgentsRole('spy', 'red', 'spymaster');
        manager.setWordAgentsRole('op', 'red', 'operative');

        const tvView = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
        const opView = manager.getTabletopStateForClient(code, 'player', pOp.playerId)!.wordAgents!;
        const spyView = manager.getTabletopStateForClient(code, 'player', pSpy.playerId)!.wordAgents!;

        expect(tvView.cards).toHaveLength(25);
        expect(new Set(tvView.cards.map((c) => c.word)).size).toBe(25);

        // STRICT ZERO-TRUST: TV & Operative never receive unrevealed card roles!
        expect(tvView.viewerIsSpymaster).toBe(false);
        expect(tvView.cards.every((c) => c.role === undefined)).toBe(true);
        expect(opView.viewerIsSpymaster).toBe(false);
        expect(opView.cards.every((c) => c.role === undefined)).toBe(true);

        // Spymaster receives all 25 roles
        expect(spyView.viewerIsSpymaster).toBe(true);
        const counts = { red: 0, blue: 0, neutral: 0, assassin: 0 };
        for (const card of spyView.cards) {
          expect(card.role).toBeDefined();
          counts[card.role!] += 1;
        }
        const starting = spyView.activeTeam;
        const other = starting === 'red' ? 'blue' : 'red';
        expect(counts[starting]).toBe(9);
        expect(counts[other]).toBe(8);
        expect(counts.neutral).toBe(7);
        expect(counts.assassin).toBe(1);
      } finally {
        db.close();
      }
    }
  });

  it('supports clue submission, wrong-guess turn switch, assassin loss, and all-found win with auto-history & persistence', () => {
    const db = initDatabase(':memory:');
    try {
      const manager = new RoomManager(db);
      const created = manager.createRoom('t1', { role: 'table', locale: 'en' });
      if (!created.ok) throw new Error('create failed');
      const code = created.room.code;

      const p1 = manager.joinRoom('p1', { code, role: 'player', playerName: 'Alice' });
      const p2 = manager.joinRoom('p2', { code, role: 'player', playerName: 'Bob' });
      if (!p1.ok || !p2.ok || !p1.playerId || !p2.playerId) throw new Error('join failed');

      manager.launchGame('t1', 'word-agents');
      manager.setWordAgentsRole('p1', 'red', 'spymaster');
      manager.setWordAgentsRole('p2', 'red', 'operative');

      let spyState = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.wordAgents!;
      const startTeam = spyState.activeTeam;
      manager.setWordAgentsRole('p1', startTeam, 'spymaster');
      manager.setWordAgentsRole('p2', startTeam, 'operative');

      // Clue submission sets guessesRemaining = count + 1
      expect(manager.giveWordAgentsClue('p1', 'WATER', 2).result.ok).toBe(true);
      spyState = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.wordAgents!;
      expect(spyState.currentClue).toMatchObject({ word: 'WATER', count: 2, team: startTeam });
      expect(spyState.guessesRemaining).toBe(3);

      // Reveal a neutral card -> ends turn immediately and reveals role publicly on TV
      const neutralCard = spyState.cards.find((c) => c.role === 'neutral')!;
      expect(manager.revealWordAgentsCard('p2', neutralCard.id).result.ok).toBe(true);
      const tvAfterNeutral = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(tvAfterNeutral.activeTeam).toBe(startTeam === 'red' ? 'blue' : 'red');
      expect(tvAfterNeutral.cards.find((c) => c.id === neutralCard.id)?.role).toBe('neutral');
      expect(
        tvAfterNeutral.cards.filter((c) => !c.revealed).every((c) => c.role === undefined),
      ).toBe(true);

      // Reveal assassin -> instant loss for active team + auto-history
      const activeTeamBeforeAssassin = tvAfterNeutral.activeTeam;
      const assassinCard = spyState.cards.find((c) => c.role === 'assassin')!;
      const hitAssassin = manager.revealWordAgentsCard('p2', assassinCard.id);
      expect(hitAssassin.result.ok).toBe(true);
      expect(hitAssassin.roomChanged).toBe(true);

      const tvAfterEnd = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(tvAfterEnd.winnerTeam).toBe(activeTeamBeforeAssassin === 'red' ? 'blue' : 'red');
      expect(tvAfterEnd.endReason).toBe('assassin');
      // After game ends, all roles are revealed to TV
      expect(tvAfterEnd.cards.every((c) => c.role !== undefined)).toBe(true);
      expect(
        manager.getPublicState(code)!.gameNightHistory?.some((h) => h.gameId === 'word-agents'),
      ).toBe(true);

      // Start new round & win by revealing all cards of the starting team
      manager.newRound('t1');
      manager.setWordAgentsRole('p1', 'red', 'spymaster');
      manager.setWordAgentsRole('p2', 'red', 'operative');
      spyState = manager.getTabletopStateForClient(code, 'player', p1.playerId)!.wordAgents!;
      const winTeam = spyState.activeTeam;
      const winCards = spyState.cards.filter((c) => c.role === winTeam);
      for (const card of winCards) {
        expect(manager.revealWordAgentsCard('p2', card.id).result.ok).toBe(true);
      }

      const reloaded = new RoomManager(db);
      const afterReload = reloaded.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(afterReload.winnerTeam).toBe(winTeam);
      expect(afterReload.endReason).toBe('all_found');

      // Free table: out-of-turn / non-spymaster can submit a clue anytime (updates activeTeam)
      const otherTeam = winTeam === 'red' ? 'blue' : 'red';
      manager.setWordAgentsRole('p2', otherTeam, 'operative');
      expect(manager.giveWordAgentsClue('p2', 'HOUSE', 1).result.ok).toBe(true);
      const afterFreeClue = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(afterFreeClue.currentClue).toMatchObject({ word: 'HOUSE', count: 1, team: otherTeam });
      expect(afterFreeClue.activeTeam).toBe(otherTeam);

      // Free table: toggling an already-revealed card hides it back down and recomputes counts/win
      const revealedWinCard = winCards[0]!;
      expect(manager.revealWordAgentsCard('p2', revealedWinCard.id).result.ok).toBe(true);
      const afterHide = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(afterHide.cards.find((c) => c.id === revealedWinCard.id)?.revealed).toBe(false);
      expect(afterHide.winnerTeam).toBeNull();
      expect(afterHide.endReason).toBeNull();
      expect(winTeam === 'red' ? afterHide.redRemaining : afterHide.blueRemaining).toBe(1);

      // Toggling accidental assassin back down clears assassin win cleanly
      const assassin2 = spyState.cards.find((c) => c.role === 'assassin')!;
      expect(manager.revealWordAgentsCard('p2', assassin2.id).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.wordAgents!.endReason).toBe('assassin');
      expect(manager.revealWordAgentsCard('p2', assassin2.id).result.ok).toBe(true);
      const afterUndoAssassin = manager.getTabletopStateForClient(code, 'table')!.wordAgents!;
      expect(afterUndoAssassin.winnerTeam).toBeNull();
      expect(afterUndoAssassin.endReason).toBeNull();
      expect(manager.revealWordAgentsCard('p2', assassin2.id).result.ok).toBe(true);
      expect(manager.getTabletopStateForClient(code, 'table')!.wordAgents!.endReason).toBe('assassin');
    } finally {
      db.close();
    }
  });
});
