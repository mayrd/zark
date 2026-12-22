import { useEffect, useRef, type MutableRefObject } from 'react';
import type { DeviceRole, GamePackId, TabletopClientState } from '@zark/shared';
import type { SoundEffectName } from './useSound';

interface FoleySnapshot {
  gameId: GamePackId;
  roundNumber: number;
  turnPlayerId: string | null;
  turnDirection: 1 | -1;
  communityCount: number;
  communityFaceUpMap: Record<string, boolean>;
  totalHandCount: number;
  drawPileCount: number;
  pot: number;
  totalBets: number;
  chips: Record<string, number>;
  diceRollNonce: number;
  ludoLastCaptureAt: number | null;
  ludoPawnPositions: Record<string, string>;
  yahtzeeFilledCount: number;
  yahtzeeFinished: boolean;
  wordAgentsRevealedCount: number;
  wordAgentsWinnerTeam: string | null;
  tileRummyMeldTiles: number;
  tileRummyWinnerId: string | null;
  skyjoRevealedCount: number;
  skyjoClearedCols: number;
  skyjoPhase: string | null;
  ttrScoreSum: number;
  ttrDiscardCount: number;
  ttrDrawCount: number;
  ttrHandTotal: number;
  ttrTurnPlayerId: string | null;
}

function buildFoleySnapshot(tabletop: TabletopClientState): FoleySnapshot {
  const communityFaceUpMap: Record<string, boolean> = {};
  for (const card of tabletop.communityCards) {
    communityFaceUpMap[card.id] = card.faceUp;
  }

  let totalHandCount = 0;
  for (const count of Object.values(tabletop.handCounts)) {
    totalHandCount += count;
  }

  let totalBets = 0;
  for (const bet of Object.values(tabletop.playerBets)) {
    totalBets += bet;
  }

  const ludoPawnPositions: Record<string, string> = {};
  if (tabletop.ludo) {
    for (const pawn of tabletop.ludo.pawns) {
      ludoPawnPositions[pawn.id] =
        pawn.pos.kind === 'track'
          ? `track:${pawn.pos.index}`
          : `${pawn.pos.kind}:${pawn.pos.slot}`;
    }
  }

  let yahtzeeFilledCount = 0;
  if (tabletop.yahtzee) {
    for (const sheet of Object.values(tabletop.yahtzee.sheets)) {
      yahtzeeFilledCount += Object.keys(sheet).length;
    }
  }

  const wordAgentsRevealedCount = tabletop.wordAgents
    ? tabletop.wordAgents.cards.filter((c) => c.revealed).length
    : 0;

  const tileRummyMeldTiles = tabletop.tileRummy
    ? tabletop.tileRummy.melds.reduce((sum, meld) => sum + meld.tiles.length, 0)
    : 0;

  let skyjoRevealedCount = 0;
  let skyjoClearedCols = 0;
  if (tabletop.skyjo) {
    for (const grid of Object.values(tabletop.skyjo.grids)) {
      for (const slot of grid) {
        if (slot && slot.faceUp) skyjoRevealedCount += 1;
      }
    }
    for (const count of Object.values(tabletop.skyjo.clearedColumns)) {
      skyjoClearedCols += count;
    }
  }

  let ttrScoreSum = 0;
  let ttrHandTotal = 0;
  if (tabletop.ticketToRide) {
    for (const score of Object.values(tabletop.ticketToRide.scores)) {
      ttrScoreSum += score;
    }
    for (const count of Object.values(tabletop.ticketToRide.handCounts)) {
      ttrHandTotal += count;
    }
  }

  return {
    gameId: tabletop.activeGameId,
    roundNumber: tabletop.roundNumber,
    turnPlayerId: tabletop.turnPlayerId,
    turnDirection: tabletop.turnDirection,
    communityCount: tabletop.communityCards.length,
    communityFaceUpMap,
    totalHandCount,
    drawPileCount: tabletop.drawPileCount,
    pot: tabletop.pot,
    totalBets,
    chips: { ...tabletop.chips },
    diceRollNonce: tabletop.dice.rollNonce,
    ludoLastCaptureAt: tabletop.ludo?.lastCapture?.at ?? null,
    ludoPawnPositions,
    yahtzeeFilledCount,
    yahtzeeFinished: Boolean(tabletop.yahtzee?.finished),
    wordAgentsRevealedCount,
    wordAgentsWinnerTeam: tabletop.wordAgents?.winnerTeam ?? null,
    tileRummyMeldTiles,
    tileRummyWinnerId: tabletop.tileRummy?.winnerPlayerId ?? null,
    skyjoRevealedCount,
    skyjoClearedCols,
    skyjoPhase: tabletop.skyjo?.phase ?? null,
    ttrScoreSum,
    ttrDiscardCount: tabletop.ticketToRide?.discardCount ?? 0,
    ttrDrawCount: tabletop.ticketToRide?.drawCount ?? 0,
    ttrHandTotal,
    ttrTurnPlayerId: tabletop.ticketToRide?.turnPlayerId ?? null,
  };
}

/**
 * Remote-driven Foley audio diff hook for the Center Screen.
 * Plays procedural WebAudio cues when remote phones perform tabletop mutations
 * while suppressing duplicate echoes right after local table actions.
 */
export function useTabletopFoley(
  role: DeviceRole,
  tabletop: TabletopClientState | null,
  isLudoMode: boolean,
  play: (effect: SoundEffectName) => void,
  lastLocalTableActionAtRef: MutableRefObject<number>,
): void {
  const prevFoleyTabletopRef = useRef<TabletopClientState | null>(null);
  const prevFoleySnapRef = useRef<FoleySnapshot | null>(null);

  useEffect(() => {
    if (role !== 'table' || !tabletop) {
      prevFoleyTabletopRef.current = null;
      prevFoleySnapRef.current = null;
      return;
    }

    if (tabletop === prevFoleyTabletopRef.current) return;
    prevFoleyTabletopRef.current = tabletop;

    const snap = buildFoleySnapshot(tabletop);
    const prev = prevFoleySnapRef.current;
    prevFoleySnapRef.current = snap;

    // Skip initial mount & game-pack transitions
    if (!prev || prev.gameId !== snap.gameId) return;

    // Suppress duplicate echo right after a TV-initiated local interaction
    if (Date.now() - lastLocalTableActionAtRef.current < 350) return;

    // Priority 0: Yahtzee / Word Agents / Tile Rummy / Skyjo wins & actions
    if (
      (!prev.yahtzeeFinished && snap.yahtzeeFinished) ||
      (!prev.wordAgentsWinnerTeam && snap.wordAgentsWinnerTeam) ||
      (!prev.tileRummyWinnerId && snap.tileRummyWinnerId) ||
      (prev.skyjoPhase !== 'round-over' &&
        prev.skyjoPhase !== 'match-over' &&
        (snap.skyjoPhase === 'round-over' || snap.skyjoPhase === 'match-over'))
    ) {
      play('win');
      return;
    }
    if (snap.skyjoClearedCols > prev.skyjoClearedCols) {
      play('chip');
      return;
    }
    if (snap.skyjoRevealedCount > prev.skyjoRevealedCount) {
      play('flip');
      return;
    }
    if (snap.yahtzeeFilledCount > prev.yahtzeeFilledCount) {
      play('chip');
      return;
    }
    if (snap.wordAgentsRevealedCount > prev.wordAgentsRevealedCount) {
      play('flip');
      return;
    }
    if (snap.tileRummyMeldTiles > prev.tileRummyMeldTiles) {
      play('card');
      return;
    }
    if (snap.tileRummyMeldTiles < prev.tileRummyMeldTiles) {
      play('undo');
      return;
    }
    if (snap.gameId === 'ticket-to-ride') {
      if (
        prev.ttrDiscardCount > 0 &&
        snap.ttrDiscardCount === 0 &&
        snap.ttrDrawCount > prev.ttrDrawCount
      ) {
        play('shuffle');
        return;
      }
      if (snap.ttrScoreSum !== prev.ttrScoreSum) {
        play('chip');
        return;
      }
      if (
        snap.ttrHandTotal !== prev.ttrHandTotal ||
        snap.ttrDiscardCount !== prev.ttrDiscardCount ||
        snap.ttrDrawCount !== prev.ttrDrawCount
      ) {
        play('card');
        return;
      }
      if (
        snap.ttrTurnPlayerId &&
        prev.ttrTurnPlayerId &&
        snap.ttrTurnPlayerId !== prev.ttrTurnPlayerId
      ) {
        play('turn');
        return;
      }
    }

    // Priority 1: Remote Poker pot award -> 'win'
    if (prev.pot > 0 && snap.pot === 0) {
      let winnerCount = 0;
      let matchedPotDelta = false;
      for (const [playerId, currChips] of Object.entries(snap.chips)) {
        const delta = currChips - (prev.chips[playerId] ?? 0);
        if (delta > 0) {
          winnerCount += 1;
          if (delta === prev.pot) {
            matchedPotDelta = true;
          }
        }
      }
      if (winnerCount === 1 && matchedPotDelta) {
        play('win');
        return;
      }
    }

    // Priority 2: Ludo Capture
    if (snap.ludoLastCaptureAt !== null && snap.ludoLastCaptureAt !== prev.ludoLastCaptureAt) {
      play('capture');
      return;
    }

    // Priority 3: Dice Roll (via rollNonce)
    if (snap.diceRollNonce > prev.diceRollNonce) {
      play('dice');
      return;
    }

    // Priority 4: Round reset on card games
    if (snap.roundNumber !== prev.roundNumber && !isLudoMode) {
      play('shuffle');
      return;
    }

    // Priority 5: Ludo pawn hop/drag (1-2 pawns moved; excludes 16-pawn board reset)
    let movedPawns = 0;
    for (const [pawnId, posStr] of Object.entries(snap.ludoPawnPositions)) {
      if (prev.ludoPawnPositions[pawnId] && prev.ludoPawnPositions[pawnId] !== posStr) {
        movedPawns += 1;
      }
    }
    if (movedPawns > 0 && movedPawns <= 2) {
      play('pawn');
      return;
    }

    // Priority 6: Chips bet
    if (snap.pot > prev.pot || snap.totalBets > prev.totalBets) {
      play('chip');
      return;
    }

    // Priority 7: Card flip on community table
    for (const [cardId, faceUp] of Object.entries(snap.communityFaceUpMap)) {
      if (cardId in prev.communityFaceUpMap && prev.communityFaceUpMap[cardId] !== faceUp) {
        play('flip');
        return;
      }
    }

    // Priority 8: Card deal / swipe / draw
    const commDelta = Math.abs(snap.communityCount - prev.communityCount);
    const handDelta = Math.abs(snap.totalHandCount - prev.totalHandCount);
    const drawDelta = Math.abs(snap.drawPileCount - prev.drawPileCount);
    if (commDelta >= 8 || handDelta >= 4) {
      play('shuffle');
    } else if (commDelta > 0 || handDelta > 0 || drawDelta > 0) {
      play('card');
    } else if (snap.turnDirection !== prev.turnDirection) {
      play('flip');
    } else if (snap.turnPlayerId && prev.turnPlayerId && snap.turnPlayerId !== prev.turnPlayerId) {
      play('turn');
    }
  }, [role, tabletop, isLudoMode, play, lastLocalTableActionAtRef]);
}
