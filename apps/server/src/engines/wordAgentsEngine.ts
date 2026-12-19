import {
  WORD_AGENTS_BANKS,
  type DeviceRole,
  type SupportedLocale,
  type TabletopActionResponse,
  type WordAgentsCardClient,
  type WordAgentsCardRole,
  type WordAgentsClue,
  type WordAgentsPlayerRole,
  type WordAgentsState,
  type WordAgentsTeam,
} from '@zark/shared';
import { shuffleInPlace } from './deckBuilder.js';

interface InternalWordCard {
  id: string;
  word: string;
  role: WordAgentsCardRole;
  revealed: boolean;
}

export interface PersistedWordAgentsState {
  locale: SupportedLocale;
  cards: InternalWordCard[];
  startingTeam: WordAgentsTeam;
  activeTeam: WordAgentsTeam;
  teams: Record<string, WordAgentsTeam>;
  roles: Record<string, WordAgentsPlayerRole>;
  currentClue: WordAgentsClue | null;
  guessesRemaining: number | null;
  winnerTeam: WordAgentsTeam | null;
  endReason: 'all_found' | 'assassin' | null;
  history: WordAgentsClue[];
}

export class WordAgentsEngine {
  private locale: SupportedLocale = 'en';
  private cards: InternalWordCard[] = [];
  private startingTeam: WordAgentsTeam = 'red';
  private activeTeam: WordAgentsTeam = 'red';
  private teams: Record<string, WordAgentsTeam> = {};
  private roles: Record<string, WordAgentsPlayerRole> = {};
  private currentClue: WordAgentsClue | null = null;
  private guessesRemaining: number | null = null;
  private winnerTeam: WordAgentsTeam | null = null;
  private endReason: 'all_found' | 'assassin' | null = null;
  private history: WordAgentsClue[] = [];

  constructor(persisted?: PersistedWordAgentsState) {
    if (persisted) {
      this.locale = persisted.locale ?? 'en';
      this.cards = (persisted.cards ?? []).map((c) => ({ ...c }));
      this.startingTeam = persisted.startingTeam ?? 'red';
      this.activeTeam = persisted.activeTeam ?? 'red';
      this.teams = { ...(persisted.teams ?? {}) };
      this.roles = { ...(persisted.roles ?? {}) };
      this.currentClue = persisted.currentClue ? { ...persisted.currentClue } : null;
      this.guessesRemaining = persisted.guessesRemaining ?? null;
      this.winnerTeam = persisted.winnerTeam ?? null;
      this.endReason = persisted.endReason ?? null;
      this.history = (persisted.history ?? []).map((h) => ({ ...h }));
    }
  }

  setup(seatedPlayerIds: string[], locale: SupportedLocale = 'en'): void {
    this.locale = locale;
    this.startingTeam = Math.random() < 0.5 ? 'red' : 'blue';
    this.activeTeam = this.startingTeam;
    this.currentClue = null;
    this.guessesRemaining = null;
    this.winnerTeam = null;
    this.endReason = null;
    this.history = [];

    const bank = [...(WORD_AGENTS_BANKS[locale] ?? WORD_AGENTS_BANKS.en)];
    shuffleInPlace(bank);
    const chosenWords = bank.slice(0, 25);

    const otherTeam: WordAgentsTeam = this.startingTeam === 'red' ? 'blue' : 'red';
    const roleDeck: WordAgentsCardRole[] = [
      ...Array<WordAgentsCardRole>(9).fill(this.startingTeam),
      ...Array<WordAgentsCardRole>(8).fill(otherTeam),
      ...Array<WordAgentsCardRole>(7).fill('neutral'),
      'assassin',
    ];
    shuffleInPlace(roleDeck);

    this.cards = chosenWords.map((word, idx) => ({
      id: `wa_${idx + 1}`,
      word,
      role: roleDeck[idx]!,
      revealed: false,
    }));

    // Auto-balance players into red/blue teams and assign first player of each team as Spymaster
    this.teams = {};
    this.roles = {};
    let redSpyAssigned = false;
    let blueSpyAssigned = false;
    seatedPlayerIds.forEach((pid, idx) => {
      const team: WordAgentsTeam = idx % 2 === 0 ? 'red' : 'blue';
      this.teams[pid] = team;
      if (team === 'red' && !redSpyAssigned) {
        this.roles[pid] = 'spymaster';
        redSpyAssigned = true;
      } else if (team === 'blue' && !blueSpyAssigned) {
        this.roles[pid] = 'spymaster';
        blueSpyAssigned = true;
      } else {
        this.roles[pid] = 'operative';
      }
    });
  }

  getWinnerInfo(): { winnerTeam: WordAgentsTeam | null; endReason: 'all_found' | 'assassin' | null; teams: Record<string, WordAgentsTeam> } {
    return {
      winnerTeam: this.winnerTeam,
      endReason: this.endReason,
      teams: { ...this.teams },
    };
  }

  setPlayerRole(
    targetPlayerId: string,
    team?: WordAgentsTeam,
    role?: WordAgentsPlayerRole,
  ): TabletopActionResponse {
    if (!targetPlayerId) return { ok: false, error: 'PLAYER_NOT_FOUND' };
    if (team && team !== 'red' && team !== 'blue') return { ok: false, error: 'INVALID_MOVE' };
    if (role && role !== 'spymaster' && role !== 'operative') {
      return { ok: false, error: 'INVALID_MOVE' };
    }
    const nextTeam = team ?? this.teams[targetPlayerId] ?? 'red';
    const nextRole = role ?? this.roles[targetPlayerId] ?? 'operative';
    this.teams[targetPlayerId] = nextTeam;
    this.roles[targetPlayerId] = nextRole;
    return { ok: true };
  }

  giveClue(actorPlayerId: string | null, rawWord: string, rawCount: number): TabletopActionResponse {
    if (this.winnerTeam !== null) return { ok: false, error: 'INVALID_MOVE' };
    const cleanWord = rawWord.trim().replace(/\s+/g, ' ').slice(0, 28).toUpperCase();
    if (!cleanWord) return { ok: false, error: 'INVALID_MOVE' };

    const count = Math.floor(Number(rawCount));
    if (!Number.isFinite(count) || count < 0 || count > 9) {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    if (actorPlayerId) {
      const actorTeam = this.teams[actorPlayerId];
      const actorRole = this.roles[actorPlayerId];
      if (actorRole !== 'spymaster' || actorTeam !== this.activeTeam) {
        return { ok: false, error: 'INVALID_MOVE' };
      }
    }

    const clue: WordAgentsClue = {
      team: this.activeTeam,
      word: cleanWord,
      count,
      byPlayerId: actorPlayerId,
      at: Date.now(),
    };
    this.currentClue = clue;
    this.history.push(clue);
    // Count 0 gives unlimited guesses (represented by null)
    this.guessesRemaining = count === 0 ? null : count + 1;
    return { ok: true };
  }

  revealCard(cardId: string, actorPlayerId: string | null): TabletopActionResponse {
    if (this.winnerTeam !== null) return { ok: false, error: 'INVALID_MOVE' };
    const card = this.cards.find((c) => c.id === cardId);
    if (!card) return { ok: false, error: 'CARD_NOT_FOUND' };
    if (card.revealed) return { ok: false, error: 'INVALID_MOVE' };

    // Prevent Spymasters from accidentally tapping operative guesses on their phone
    if (actorPlayerId && this.roles[actorPlayerId] === 'spymaster') {
      return { ok: false, error: 'INVALID_MOVE' };
    }

    card.revealed = true;
    const { redRemaining, blueRemaining } = this.countRemaining();

    if (card.role === 'assassin') {
      this.winnerTeam = this.activeTeam === 'red' ? 'blue' : 'red';
      this.endReason = 'assassin';
      this.guessesRemaining = 0;
      return { ok: true };
    }

    if (redRemaining === 0) {
      this.winnerTeam = 'red';
      this.endReason = 'all_found';
      this.guessesRemaining = 0;
      return { ok: true };
    }
    if (blueRemaining === 0) {
      this.winnerTeam = 'blue';
      this.endReason = 'all_found';
      this.guessesRemaining = 0;
      return { ok: true };
    }

    if (card.role !== this.activeTeam) {
      this.switchTurn();
      return { ok: true };
    }

    if (this.guessesRemaining !== null) {
      this.guessesRemaining = Math.max(0, this.guessesRemaining - 1);
      if (this.guessesRemaining === 0) {
        this.switchTurn();
      }
    }
    return { ok: true };
  }

  endTurn(): TabletopActionResponse {
    if (this.winnerTeam !== null) return { ok: false, error: 'INVALID_MOVE' };
    this.switchTurn();
    return { ok: true };
  }

  private switchTurn(): void {
    this.activeTeam = this.activeTeam === 'red' ? 'blue' : 'red';
    this.currentClue = null;
    this.guessesRemaining = null;
  }

  private countRemaining(): { redRemaining: number; blueRemaining: number } {
    let redRemaining = 0;
    let blueRemaining = 0;
    for (const c of this.cards) {
      if (!c.revealed && c.role === 'red') redRemaining += 1;
      if (!c.revealed && c.role === 'blue') blueRemaining += 1;
    }
    return { redRemaining, blueRemaining };
  }

  ensurePlayer(playerId: string): void {
    if (!this.teams[playerId]) {
      const redCount = Object.values(this.teams).filter((t) => t === 'red').length;
      const blueCount = Object.values(this.teams).filter((t) => t === 'blue').length;
      const team: WordAgentsTeam = redCount <= blueCount ? 'red' : 'blue';
      this.teams[playerId] = team;
      const hasSpy = Object.entries(this.teams).some(
        ([pid, t]) => t === team && this.roles[pid] === 'spymaster',
      );
      this.roles[playerId] = hasSpy ? 'operative' : 'spymaster';
    }
  }

  handlePlayerRemoved(playerId: string): void {
    delete this.teams[playerId];
    delete this.roles[playerId];
  }

  /**
   * STRICT ZERO-TRUST PROJECTION:
   * Unrevealed card roles are ONLY attached when:
   * - `role === 'player'` AND `viewerPlayerId` has role `'spymaster'`, OR
   * - `winnerTeam !== null` (game over reveal).
   */
  projectForClient(role: DeviceRole, viewerPlayerId?: string): WordAgentsState {
    const viewerIsSpymaster = Boolean(
      role === 'player' && viewerPlayerId && this.roles[viewerPlayerId] === 'spymaster',
    );
    const revealAll = this.winnerTeam !== null || viewerIsSpymaster;
    const { redRemaining, blueRemaining } = this.countRemaining();

    const cards: WordAgentsCardClient[] = this.cards.map((c) => {
      const projected: WordAgentsCardClient = {
        id: c.id,
        word: c.word,
        revealed: c.revealed,
      };
      if (c.revealed || revealAll) {
        projected.role = c.role;
      }
      return projected;
    });

    return {
      locale: this.locale,
      cards,
      startingTeam: this.startingTeam,
      activeTeam: this.activeTeam,
      teams: { ...this.teams },
      roles: { ...this.roles },
      currentClue: this.currentClue ? { ...this.currentClue } : null,
      guessesRemaining: this.guessesRemaining,
      redRemaining,
      blueRemaining,
      winnerTeam: this.winnerTeam,
      endReason: this.endReason,
      history: this.history.map((h) => ({ ...h })),
      viewerIsSpymaster,
    };
  }

  serialize(): PersistedWordAgentsState {
    return {
      locale: this.locale,
      cards: this.cards.map((c) => ({ ...c })),
      startingTeam: this.startingTeam,
      activeTeam: this.activeTeam,
      teams: { ...this.teams },
      roles: { ...this.roles },
      currentClue: this.currentClue ? { ...this.currentClue } : null,
      guessesRemaining: this.guessesRemaining,
      winnerTeam: this.winnerTeam,
      endReason: this.endReason,
      history: this.history.map((h) => ({ ...h })),
    };
  }
}
