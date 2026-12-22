import type { BuiltInGamePackId } from '@zark/shared';

export interface GameRulesCopy {
  summary: string;
  steps: string[];
  controlsPhone: string;
  controlsTable: string;
  controlsTv: string;
}

export const rulesEn: Record<BuiltInGamePackId, GameRulesCopy> = {
  ludo: {
    summary: 'Race all 4 of your wooden pawns from Home Base around the cross track into your Finish lane.',
    steps: [
      'Roll a 6 to move a pawn out of Home Base onto your starting square.',
      'Choose a pawn to move forward or drag any pawn freely by your house rules.',
      'Landing on an opponent bumps their pawn back to Home Base.',
      'First player to land all 4 pawns inside their Finish lane wins!',
    ],
    controlsPhone: 'Tap Roll Die, then tap any pawn button or switch to Board view to drag freely.',
    controlsTable: 'Tap the shared die and any pawn directly on the wooden board, or drag pawns freely.',
    controlsTv: 'The TV shows the full-screen board cleanly while players roll and move from their phones.',
  },
  yahtzee: {
    summary: 'Roll 5 dice and fill all 13 scoring boxes for the highest grand total.',
    steps: [
      'Tap Roll Dice and tap any die between rolls to Hold it (3 rolls is standard, free extra rolls anytime).',
      'Pick any category box to score your dice (points are calculated after you commit).',
      'Scoring 63 or more points in the Upper Section earns a +35 Bonus!',
      'Once every box is filled, the highest Grand Total wins.',
    ],
    controlsPhone: 'Roll, hold dice, and tap any category box to record your score (2-tap confirm to overwrite a filled box).',
    controlsTable: 'Tap dice to hold and pick a category on the shared scorecard for pass-and-play or solo runs.',
    controlsTv: 'TV shows jumbo dice and the live scorecard while players roll and score on their phones.',
  },
  'word-agents': {
    summary: 'Two teams compete to find all their secret word agents before the other team—without tapping the Assassin!',
    steps: [
      'One player on each team is the Spymaster (sees the color keycard on their phone).',
      'The active Spymaster gives a 1-word clue and a number (e.g. OCEAN · 2).',
      'Operatives tap matching word tiles on the board (up to Clue + 1 guesses).',
      'Finding the Assassin ends the game immediately for your team. Neutral/enemy words end your turn.',
    ],
    controlsPhone: 'Choose Team & Role. Spymasters toggle Privacy Shield and send clues; Operatives use 2-tap reveal.',
    controlsTable: 'Interactive tablets show the public 5×5 grid with 2-tap reveal; unrevealed colors stay hidden.',
    controlsTv: 'TV displays the giant 5×5 word board & live clue while Spymasters read the secret keycard on phones.',
  },
  'tile-rummy': {
    summary: 'Arrange numbered colored tiles into Runs and Groups and be the first player to empty your rack.',
    steps: [
      'A Group has 3–4 tiles of the same number in distinct colors; full 4-color groups clear automatically off the table.',
      'A Run has 3–13 consecutive numbers of the same color (Jokers fill gaps automatically) and stays sorted in ascending order.',
      'Draw from the Bag (without skipping your turn!) or take the top Discard tile, play or tap any meld directly to add selected tiles, and optionally Discard a tile to end your turn.',
      'Changed your mind mid-turn? Tap Undo to restore the bag, discard pile, melds, and cleared sets cleanly.',
    ],
    controlsPhone: 'Scroll the visual table melds carousel directly to add selected tiles, toggle 2-Row rack, sort by Color/Number, draw, discard, or undo.',
    controlsTable: 'Shows auto-sorted table melds, bag count, discard pile, and cleared 4-sets for open tabletop play.',
    controlsTv: 'TV displays all melds, discard pile, and cleared 4-sets cleanly—private player racks stay strictly secret on each phone.',
  },
  skyjo: {
    summary: 'Flip, draw, and swap cards in your 4×3 grid (150-card deck, values −2 to 12) to finish with the lowest score.',
    steps: [
      'Each player starts with 12 face-down cards. Flip any 2 cards to start—the highest revealed sum goes first.',
      'On your turn, take the top Discard card (swap with any grid card) or draw from the Draw pile (swap, or discard it and flip 1 face-down card).',
      'Three identical face-up cards in one vertical column clear out immediately to the discard pile!',
      'When someone flips their last card, everyone else gets 1 final turn. If the round ender does not have the strictly lowest positive sum, their round points are doubled (×2).',
      'Play rounds until any player reaches 100 points—the player with the lowest total wins!',
    ],
    controlsPhone: 'Tap 2 cards to start, tap Draw or Discard, then tap any slot on your 4×3 grid to swap (or Discard & Flip).',
    controlsTable: 'Shows the shared Draw & Discard piles and every player’s 4×3 grid live.',
    controlsTv: 'TV displays all grids and totals clearly; face-down cards and drawn cards stay strictly secret until placed.',
  },
  'ticket-to-ride': {
    summary: 'Ticket to Ride card table (110 train cards, 8 colors + 14 Jokers) with 5-card display, anytime discard reshuffle & 0–99 perimeter score track.',
    steps: [
      'Each player starts with 4 train cards and picks one of the 5 colors: Blue, Yellow, Red, Green, or Black.',
      'On your turn draw 2 cards from the Draw Pile, the 5-Card Display, or mixed (taken slots refill immediately).',
      'Discard cards face-up onto the Discard Pile — freely, or together with a route score (1–7 trains: 1→1, 2→2, 3→4, 4→7, 5→10, 6→15, 7→18 points).',
      'Anytime during play, use “Shuffle Discard into Draw” to turn all discarded cards face-down and shuffle them back into the Draw Pile.',
      'Scores move live around the 0–99 perimeter track (+100 lap badge past 100); use ± buttons for destination tickets or corrections.',
    ],
    controlsPhone: 'Pick your color, draw from the pile or 5-card display, select cards to discard or score a route, and reshuffle discard anytime.',
    controlsTable: 'Shows the Draw Pile, 5-Card Display, Discard Pile, hand counts, and the 0–99 outer score track with live controls.',
    controlsTv: 'TV shows the full 0–99 score track, Draw Pile, 5-Card Display, Discard Pile, and hand counts while hands stay secret.',
  },
  'color-match': {
    summary: 'Be the first player to empty your hand by matching the top card by color, number, or action symbol.',
    steps: [
      'Start with 7 cards each and 1 face-up starter card in the Discard zone.',
      'On your turn, play a matching card or draw from the Draw pile.',
      'Use Skip, Reverse, +2, Wild, and +4 according to your family house rules.',
    ],
    controlsPhone: 'Swipe a card up (or tap Play) to send it to the table. Use TV & Dealer for Reverse/Next Turn.',
    controlsTable: 'Drag cards freely, tap Draw pile, or sweep rounds with the Scoreboard.',
    controlsTv: 'Shows the shared draw/discard piles and giant Turn Spotlight while phones hold private hands.',
  },
  'texas-holdem': {
    summary: 'Combine your 2 secret hole cards (no drawing) with 5 community board cards to win the chip pot.',
    steps: [
      'Each player receives exactly 2 hole cards and 1,000 chips — drawing extra cards is disabled.',
      'Stage chips on your phone, remove individual chips before placing, and confirm to put the bet on the table.',
      'Live bets and the remaining amount to call appear on every phone and around the table.',
      'Deal Flop (3), Turn (1), and River (1) (street bets reset while the pot grows), then lay your cards face-up or face-down in the center for showdown.',
    ],
    controlsPhone: 'Stage or remove chips before placing bets, lay cards face-up or face-down on the table, and reveal face-down cards with one tap.',
    controlsTable: 'Displays Flop/Turn/River, pot, high bet, per-player call amounts, and owner-tagged showdown cards.',
    controlsTv: 'Clean felt table with community cards, live bets, pot, and showdown hands.',
  },
  'mau-mau': {
    summary: 'Fast-paced 32-card shedding classic—match suit or rank and empty your hand first.',
    steps: [
      'Each player receives 5 cards; flip the starter card onto Discard.',
      'Match suit or rank on your turn, or draw from the Draw pile.',
      'Play house rules for 7 (+2), 8 (skip), and Jack (suit choice).',
    ],
    controlsPhone: 'Swipe up or tap Play to discard, pull down to draw, and double-tap to flip.',
    controlsTable: 'Drag cards freely or toggle Reverse/Next Turn from the table HUD.',
    controlsTv: 'Clean living-room view showing the Discard card and active turn spotlight.',
  },
  rummy: {
    summary: 'Build sets and runs from a 110-card double deck with 6 Jokers in the spacious open melds zone.',
    steps: [
      'Draw from the Draw pile or take the top Discard card.',
      'Send sets (3–4 same rank) or runs (3+ same suit) onto the Open Melds area.',
      'Discard one card at the end of your turn.',
    ],
    controlsPhone: 'Sort your 13-card hand, select multiple cards to play a meld together, or toggle 2-Row view.',
    controlsTable: 'Spacious table surface lets you organize and slide open melds freely.',
    controlsTv: 'Easy-to-read 10-foot table showing melds and piles while players sort hands privately.',
  },
  canasta: {
    summary: 'Free-table Canasta (108 cards: 2×52 + 4 Jokers) with secret hands, open table melds, and free team choice.',
    steps: [
      'Variable deal: 15 cards for 2 players, 13 for 3, 11 for 4+, plus 1 starter card in Discard.',
      'Freely form teams (Solo or Team A–D) anytime in the Scoreboard to see live combined totals.',
      'Play cards into the wide open Melds area or take the entire Discard pile in 1 tap—just like a real table.',
    ],
    controlsPhone: 'Select cards to send up to the open Melds zone, or tap Take Discard to scoop the whole pile.',
    controlsTable: 'Open Melds zone lets everyone lay down sets face-up and rearrange freely alongside Draw and Discard.',
    controlsTv: 'Shows team badges, hand counts, Discard pile, and every open meld clearly from the couch.',
  },
  skat: {
    summary: 'Traditional 32-card German trick-taking game with 10-card hands and a 2-card Skat blind.',
    steps: [
      'Players receive 10 cards each; 2 face-down cards stay in the Skat Blind.',
      'Play one card per turn into the center Trick zone.',
      'After the trick finishes, tap Claim Trick to sweep cards to the winner.',
    ],
    controlsPhone: 'Hold private cards securely, swipe to play into the center trick, and track points in Scoreboard.',
    controlsTable: 'Shows the Skat Blind, Trick zone, and quick Claim Trick winner picker.',
    controlsTv: 'Shows the played trick and trick counts clearly from across the couch.',
  },
  doppelkopf: {
    summary: 'Four-player 40-card trick-taking classic using double 10–Ace decks.',
    steps: [
      'Each of the 4 seated players receives 10 cards.',
      'Play into the Center Trick zone following trick-taking rules.',
      'Sweep each completed trick and log round points in the Scoreboard.',
    ],
    controlsPhone: 'Select and play cards from your private hand; use TV & Dealer tab to sweep tricks.',
    controlsTable: 'Central trick zone with quick Claim Trick and round Scoreboard.',
    controlsTv: 'Giant crisp view of every card played into the current trick.',
  },
  wizard: {
    summary: 'Predict exactly how many tricks you will win each round with 4 Wizards, 4 Jesters, and a Trump card.',
    steps: [
      'Round 1 deals 1 card each, Round 2 deals 2 cards, and so on.',
      'Before playing, set your exact Trick Bid inside the Scoreboard or hand pill.',
      'Exact bid earns +20 + 10/trick; missing loses 10 points per trick off.',
    ],
    controlsPhone: 'Set your Bid right on the hand pill, swipe cards to play, and track tricks taken.',
    controlsTable: 'Shows Trump card, center trick, Claim Trick, and automatic Wizard round scoring.',
    controlsTv: 'Open the live read-only Scoreboard on TV remotely from any phone to check bids & totals.',
  },
  sandbox: {
    summary: 'Open tabletop sandbox with 52/32-card decks, free dragging, scorekeeper, and dice tray.',
    steps: [
      'Spawn a 52-card or 32-card deck anytime from the Dealer tab.',
      'Deal cards to seated players, flip face-up/face-down, or drag freely.',
      'Use the built-in Dice Tray and Scoreboard for any custom family game.',
    ],
    controlsPhone: 'Play cards face-up or face-down, undo accidental plays, and open TV & Dealer tools.',
    controlsTable: 'Full freeform card dragging, dealing, shuffling, dice rolling, and scoring.',
    controlsTv: 'Big clean table surface controlled smoothly from everyone’s phones.',
  },
};
