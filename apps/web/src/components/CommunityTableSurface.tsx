import { useCallback, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ChevronRight,
  Coins,
  Dices,
  Layers,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Shuffle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  getGamePack,
  getSeatAccent,
  type DeckPreset,
  type PublicCommunityCard,
  type RoomPlayer,
  type TabletopClientState,
} from '@zark/shared';
import { QuickItemScaleButtons, useDisplayScale } from '../hooks/useDisplayScale';
import { useSound } from '../hooks/useSound';
import { useI18n } from '../i18n';
import { DiceTrayWidget } from './DiceTrayWidget';
import { PlayingCard } from './PlayingCard';
import { PlayerAvatarIcon } from './art/PlayerAvatarIcon';
import { PokerChipSvg } from './art/PokerChipSvg';

interface CommunityTableSurfaceProps {
  tabletop: TabletopClientState | null;
  seatedPlayers: RoomPlayer[];
  compact?: boolean;
  fourColorSuits: boolean;
  currentPlayerId: string | null;
  flatTableRotate: boolean;
  onToggleFlatTableRotate?: () => void;
  onHighlightSeatPlayer: (playerId: string | null) => void;
  onSpawnDeck: (preset: DeckPreset) => void;
  onNewRound: () => void;
  onDealCards: (countPerPlayer: number) => void;
  onShuffleDeck: () => void;
  onRecallAll: () => void;
  onStartCardDrag: (cardId: string) => Promise<boolean>;
  onMoveCardDrag: (cardId: string, x: number, y: number) => void;
  onEndCardDrag: (cardId: string, x: number, y: number) => void;
  onFlipCard: (cardId: string) => void;
  onPullToHand: (opts: { cardId?: string; targetPlayerId?: string }) => void;
  onAdvanceTurn: () => void;
  onReverseDirection: () => void;
  onDealHoldemStage: () => void;
  onAwardPot: (winnerPlayerId: string) => void;
  onResetChips: () => void;
  onClaimTrick: (winnerPlayerId: string) => void;
  onRollDice?: () => void;
  onToggleDieLock?: (dieId: string) => void;
  onSetDiceCount?: (count: number) => void;
}

interface ActivePointerDrag {
  pointerId: number;
  cardId: string;
  startClientX: number;
  startClientY: number;
  startNormX: number;
  startNormY: number;
  currentNormX: number;
  currentNormY: number;
  moved: boolean;
  locked: boolean;
  pullBelowActive: boolean;
  hoveredSeatPlayerId: string | null;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function findSeatPlayerAtPoint(clientX: number, clientY: number): string | null {
  const elements = document.elementsFromPoint(clientX, clientY);
  for (const el of elements) {
    const seatEl = el.closest?.('[data-seat-player-id]');
    if (seatEl) {
      const id = seatEl.getAttribute('data-seat-player-id');
      if (id) return id;
    }
  }
  return null;
}

export function CommunityTableSurface({
  tabletop,
  seatedPlayers,
  compact = false,
  fourColorSuits,
  currentPlayerId,
  flatTableRotate,
  onToggleFlatTableRotate,
  onHighlightSeatPlayer,
  onSpawnDeck,
  onNewRound,
  onDealCards,
  onShuffleDeck,
  onRecallAll,
  onStartCardDrag,
  onMoveCardDrag,
  onEndCardDrag,
  onFlipCard,
  onPullToHand,
  onAdvanceTurn,
  onReverseDirection,
  onDealHoldemStage,
  onAwardPot,
  onResetChips,
  onClaimTrick,
  onRollDice,
  onToggleDieLock,
  onSetDiceCount,
}: CommunityTableSurfaceProps) {
  const { t } = useI18n();
  const { itemScale } = useDisplayScale();
  const { play } = useSound();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragsRef = useRef<Map<number, ActivePointerDrag>>(new Map());
  const lastTapRef = useRef<{ cardId: string; time: number } | null>(null);

  const [localOverrides, setLocalOverrides] = useState<
    Record<string, { x: number; y: number; pullBelow: boolean }>
  >({});
  const [pickerMode, setPickerMode] = useState<'none' | 'award_pot' | 'claim_trick'>('none');
  const [diceTrayOpen, setDiceTrayOpen] = useState(false);

  const activePack = getGamePack(tabletop?.activeGameId ?? 'sandbox');
  const communityCards = tabletop?.communityCards ?? [];
  const drawPileCount = tabletop?.drawPileCount ?? 0;
  const hasSeatedPlayers = seatedPlayers.length > 0;

  const drawZone = activePack.zones.find((z) => z.kind === 'draw');
  const drawX = drawZone?.x ?? 0.24;
  const drawY = drawZone?.y ?? 0.5;

  const topDrawCardId = useMemo(() => {
    if (drawPileCount <= 1) return null;
    for (let i = communityCards.length - 1; i >= 0; i--) {
      const card = communityCards[i]!;
      if (!card.faceUp && Math.hypot(card.x - drawX, card.y - drawY) <= 0.14) {
        return card.id;
      }
    }
    return null;
  }, [communityCards, drawPileCount, drawX, drawY]);

  const visibleCards = useMemo(() => {
    const drawStack: PublicCommunityCard[] = [];
    const others: PublicCommunityCard[] = [];

    for (const card of communityCards) {
      if (
        !card.faceUp &&
        !localOverrides[card.id] &&
        !card.lockedBy &&
        Math.hypot(card.x - drawX, card.y - drawY) <= 0.04
      ) {
        drawStack.push(card);
      } else {
        others.push(card);
      }
    }

    const trimmedStack = drawStack.length > 5 ? drawStack.slice(-5) : drawStack;
    return [...trimmedStack, ...others].sort((a, b) => a.zIndex - b.zIndex);
  }, [communityCards, localOverrides, drawX, drawY]);

  const anyPullBelow = useMemo(
    () => Object.values(localOverrides).some((o) => o.pullBelow),
    [localOverrides],
  );

  const syncLocalOverride = useCallback(
    (cardId: string, data: { x: number; y: number; pullBelow: boolean } | null) => {
      setLocalOverrides((prev) => {
        if (!data) {
          if (!(cardId in prev)) return prev;
          const next = { ...prev };
          delete next[cardId];
          return next;
        }
        return { ...prev, [cardId]: data };
      });
    },
    [],
  );

  const handleCardPointerDown = (e: PointerEvent<HTMLDivElement>, card: PublicCommunityCard) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.stopPropagation();

    const surface = surfaceRef.current;
    if (!surface) return;

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }

    const drag: ActivePointerDrag = {
      pointerId: e.pointerId,
      cardId: card.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startNormX: card.x,
      startNormY: card.y,
      currentNormX: card.x,
      currentNormY: card.y,
      moved: false,
      locked: false,
      pullBelowActive: false,
      hoveredSeatPlayerId: null,
    };

    dragsRef.current.set(e.pointerId, drag);

    void onStartCardDrag(card.id).then((ok) => {
      const active = dragsRef.current.get(e.pointerId);
      if (!active) return;
      if (ok) {
        active.locked = true;
      } else {
        dragsRef.current.delete(e.pointerId);
        syncLocalOverride(card.id, null);
      }
    });
  };

  const handleCardPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = dragsRef.current.get(e.pointerId);
    const surface = surfaceRef.current;
    if (!drag || !surface) return;

    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) > 7) {
      drag.moved = true;
    }
    if (!drag.moved) return;

    const rect = surface.getBoundingClientRect();
    const normX = clamp(drag.startNormX + dxPx / Math.max(rect.width, 1), 0.06, 0.94);
    const normY = clamp(drag.startNormY + dyPx / Math.max(rect.height, 1), 0.08, 0.92);

    drag.currentNormX = normX;
    drag.currentNormY = normY;

    const seatPlayerId = findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (seatPlayerId !== drag.hoveredSeatPlayerId) {
      drag.hoveredSeatPlayerId = seatPlayerId;
      onHighlightSeatPlayer(seatPlayerId);
    }

    const pullBelow = Boolean(currentPlayerId && !seatPlayerId && e.clientY > rect.bottom + 12);
    drag.pullBelowActive = pullBelow;

    syncLocalOverride(drag.cardId, { x: normX, y: normY, pullBelow });
    onMoveCardDrag(drag.cardId, normX, normY);
  };

  const finishCardPointer = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const drag = dragsRef.current.get(e.pointerId);
    if (!drag) return;

    dragsRef.current.delete(e.pointerId);
    if (drag.hoveredSeatPlayerId) {
      onHighlightSeatPlayer(null);
    }
    syncLocalOverride(drag.cardId, null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }

    if (cancelled) {
      onEndCardDrag(drag.cardId, drag.startNormX, drag.startNormY);
      return;
    }

    if (!drag.moved) {
      onEndCardDrag(drag.cardId, drag.startNormX, drag.startNormY);

      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (prevTap && prevTap.cardId === drag.cardId && now - prevTap.time < 320) {
        lastTapRef.current = null;
        if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          navigator.vibrate?.(12);
        }
        onFlipCard(drag.cardId);
      } else {
        lastTapRef.current = { cardId: drag.cardId, time: now };
      }
      return;
    }

    const dropSeatPlayerId = drag.hoveredSeatPlayerId ?? findSeatPlayerAtPoint(e.clientX, e.clientY);
    if (dropSeatPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: dropSeatPlayerId });
      return;
    }

    if (drag.pullBelowActive && currentPlayerId) {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        navigator.vibrate?.(18);
      }
      onPullToHand({ cardId: drag.cardId, targetPlayerId: currentPlayerId });
      return;
    }

    onEndCardDrag(drag.cardId, drag.currentNormX, drag.currentNormY);
  };

  const holdemStageLabel =
    tabletop?.holdemStage === 'preflop'
      ? t.assisted.dealFlop
      : tabletop?.holdemStage === 'flop'
        ? t.assisted.dealTurn
        : tabletop?.holdemStage === 'turn'
          ? t.assisted.dealRiver
          : t.assisted.boardComplete;

  return (
    <div className="flex h-full min-h-0 w-full flex-1 flex-col">
      {/* Democratic Game-Aware Tabletop Toolbar (works on Center Screen AND Phones per REQ-001) */}
      <div className="zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 px-3 py-2.5 backdrop-blur-md">
        {/* Left Controls: Game Actions + Deal */}
        <div className="flex flex-wrap items-center gap-2">
          {activePack.id === 'sandbox' || activePack.id === 'mau-mau' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  play('shuffle');
                  onSpawnDeck('standard-52');
                }}
                className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                  tabletop?.deckPreset === 'standard-52' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                <Layers className="h-4 w-4" />
                {t.tabletop.deck52}
              </button>
              <button
                type="button"
                onClick={() => {
                  play('shuffle');
                  onSpawnDeck('skat-32');
                }}
                className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                  tabletop?.deckPreset === 'skat-32' ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                <Layers className="h-4 w-4" />
                {t.tabletop.deck32}
              </button>
            </>
          ) : null}

          {activePack.id !== 'sandbox' && (
            <button
              type="button"
              onClick={() => {
                play('shuffle');
                onNewRound();
              }}
              className="btn-tactile btn-tactile-gold inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <RefreshCw className="h-4 w-4" />
              {t.assisted.newRound}
            </button>
          )}

          {activePack.modules.holdemBoard && (
            <button
              type="button"
              disabled={tabletop?.holdemStage === 'river'}
              onClick={() => {
                play('card');
                onDealHoldemStage();
              }}
              className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40"
            >
              <Sparkles className="h-4 w-4" />
              {holdemStageLabel}
            </button>
          )}

          {activePack.modules.chipsPot && (
            <button
              type="button"
              disabled={!hasSeatedPlayers}
              onClick={() => {
                play('tap');
                setPickerMode((m) => (m === 'award_pot' ? 'none' : 'award_pot'));
              }}
              className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40 ${
                pickerMode === 'award_pot' ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <Coins className="h-4 w-4 text-[var(--zark-accent)]" />
              {t.assisted.awardPot}
            </button>
          )}

          {activePack.modules.trickSweeper && (
            <button
              type="button"
              disabled={!hasSeatedPlayers}
              onClick={() => {
                play('tap');
                setPickerMode((m) => (m === 'claim_trick' ? 'none' : 'claim_trick'));
              }}
              className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold disabled:opacity-40 ${
                pickerMode === 'claim_trick' ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <Trophy className="h-4 w-4 text-[var(--zark-accent)]" />
              {t.assisted.claimTrick}
            </button>
          )}

          <div className="inline-flex min-h-[48px] items-center overflow-hidden rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]">
            <span className="px-3 text-sm font-bold text-[var(--zark-text-muted)]">
              {t.tabletop.dealLabel}
            </span>
            {[1, 5].map((count) => (
              <button
                key={count}
                type="button"
                disabled={!hasSeatedPlayers || communityCards.length === 0}
                onClick={() => {
                  play('card');
                  onDealCards(count);
                }}
                className="flex h-11 min-w-[44px] items-center justify-center border-l border-[var(--zark-border)] px-3 font-mono text-sm font-extrabold text-[var(--zark-secondary)] transition hover:bg-black/15 disabled:opacity-35"
              >
                +{count}
              </button>
            ))}
          </div>
        </div>

        {/* Right Controls: Turn + Reverse + Shuffle + Recall + Dice + Item Zoom */}
        <div className="flex flex-wrap items-center gap-2">
          {activePack.modules.turnTracker && hasSeatedPlayers && (
            <button
              type="button"
              onClick={() => {
                play('tap');
                onAdvanceTurn();
              }}
              className="btn-tactile btn-tactile-emerald inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold"
            >
              <span>{t.assisted.nextTurn}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          )}

          {activePack.modules.reverseDirection && (
            <button
              type="button"
              onClick={() => {
                play('tap');
                onReverseDirection();
              }}
              className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold"
              title={t.assisted.reverse}
            >
              <ArrowLeftRight className="h-4 w-4 text-rose-400" />
              <span className="font-mono text-base font-extrabold">
                {tabletop?.turnDirection === -1 ? '↺' : '↻'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onShuffleDeck();
            }}
            disabled={communityCards.length === 0}
            className="btn-tactile btn-tactile-surface inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-bold disabled:opacity-35"
          >
            <Shuffle className="h-4 w-4 text-[var(--zark-accent)]" />
            <span className="hidden sm:inline">{t.tabletop.shuffle}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              play('shuffle');
              onRecallAll();
            }}
            className="btn-tactile btn-tactile-surface flex h-12 w-12 items-center justify-center rounded-2xl"
            title={t.tabletop.recallAll}
          >
            <RotateCcw className="h-5 w-5 text-[var(--zark-accent)]" />
          </button>

          {activePack.modules.diceTray && onRollDice && (
            <button
              type="button"
              onClick={() => {
                play('tap');
                setDiceTrayOpen((v) => !v);
              }}
              className={`btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-3.5 py-2 text-sm font-extrabold ${
                diceTrayOpen ? 'btn-tactile-gold' : 'btn-tactile-surface'
              }`}
            >
              <Dices className="h-5 w-5" />
              {t.board.diceTray}
            </button>
          )}

          <QuickItemScaleButtons />

          {onToggleFlatTableRotate && (
            <button
              type="button"
              onClick={onToggleFlatTableRotate}
              className={`btn-tactile flex h-12 w-12 items-center justify-center rounded-2xl ${
                flatTableRotate ? 'btn-tactile-emerald' : 'btn-tactile-surface'
              }`}
              title={t.tabletop.flatTableMode}
            >
              <RotateCw className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Quick Player Picker Bar for Award Pot or Claim Trick */}
      {pickerMode !== 'none' && (
        <div className="zark-panel relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b-2 px-4 py-3 text-sm">
          <span className="font-display text-base font-bold text-[var(--zark-text)]">
            {pickerMode === 'award_pot' ? t.assisted.awardPotTo : t.assisted.claimTrickFor}:
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {seatedPlayers.map((p) => {
              const accent = getSeatAccent(p.accentId);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    play('win');
                    if (pickerMode === 'award_pot') onAwardPot(p.id);
                    if (pickerMode === 'claim_trick') onClaimTrick(p.id);
                    setPickerMode('none');
                  }}
                  className="btn-tactile inline-flex min-h-[46px] items-center gap-2 rounded-2xl border-2 bg-[var(--zark-panel-alt)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--zark-text)] hover:scale-105"
                  style={{ borderColor: accent.hex }}
                >
                  <PlayerAvatarIcon avatarId={p.avatarId} className="h-6 w-6" />
                  {p.name}
                </button>
              );
            })}
            {pickerMode === 'award_pot' && (
              <button
                type="button"
                onClick={() => {
                  onResetChips();
                  setPickerMode('none');
                }}
                className="btn-tactile btn-tactile-surface min-h-[46px] rounded-2xl px-3.5 py-1.5 text-sm font-bold"
              >
                {t.assisted.resetChips}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Reusable 1-6 Dice Tray Widget (Freeplay Sandbox) */}
      {diceTrayOpen && activePack.modules.diceTray && tabletop && onRollDice && onToggleDieLock && onSetDiceCount && (
        <DiceTrayWidget
          diceState={tabletop.dice}
          onRoll={onRollDice}
          onToggleLock={onToggleDieLock}
          onSetCount={onSetDiceCount}
          onClose={() => setDiceTrayOpen(false)}
        />
      )}

      {/* Interactive Multi-Touch Card Felt Surface */}
      <div
        ref={surfaceRef}
        className={`relative min-h-0 flex-1 touch-none select-none overflow-visible ${
          compact ? 'min-h-[240px]' : ''
        }`}
      >
        {/* Declarative Gold-Trimmed Felt Mat Zones */}
        {activePack.zones.map((zone) => {
          const isPot = zone.kind === 'pot';
          return (
            <div
              key={zone.id}
              className={`pointer-events-none absolute flex flex-col items-center rounded-2xl border-2 border-dashed ${
                isPot
                  ? 'justify-center border-amber-300/75 bg-amber-400/15 shadow-[inset_0_0_24px_rgba(251,191,36,0.2)]'
                  : zone.kind === 'trump' || zone.kind === 'blind'
                    ? 'justify-start border-amber-200/50 bg-black/15 pt-1.5'
                    : 'justify-start border-white/25 bg-black/15 pt-1.5'
              }`}
              style={{
                left: `${zone.x * 100}%`,
                top: `${zone.y * 100}%`,
                width: `${zone.w * 100}%`,
                height: `${zone.h * 100}%`,
                transform: 'translate(-50%, -50%)',
              }}
            >
              {isPot ? (
                <div className="flex items-center gap-2.5 text-amber-100">
                  <PokerChipSvg label="$" color="amber" size={34} />
                  <div className="text-left">
                    <div className="text-xs font-extrabold uppercase tracking-widest text-amber-200">
                      {t.zones.pot}
                    </div>
                    <div className="font-display text-xl font-bold leading-none text-white">
                      {(tabletop?.pot ?? 0).toLocaleString()}
                    </div>
                  </div>
                </div>
              ) : (
                <span className="font-display text-xs font-bold uppercase tracking-widest text-white/65">
                  {t.zones[zone.kind]}
                </span>
              )}
            </div>
          );
        })}

        {/* Empty table prompt */}
        {communityCards.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <Sparkles className="h-7 w-7 text-amber-300/80" />
            <p className="mt-2 max-w-sm text-base font-bold text-white/80">
              {t.tabletop.emptyTableHint}
            </p>
          </div>
        )}

        {/* Rendered Handcrafted Community Cards */}
        {visibleCards.map((card) => {
          const override = localOverrides[card.id];
          const x = override ? override.x : card.x;
          const y = override ? override.y : card.y;
          const isLocalDrag = Boolean(override);
          const isRemoteDrag = Boolean(card.lockedBy);

          return (
            <div
              key={card.id}
              onPointerDown={(e) => handleCardPointerDown(e, card)}
              onPointerMove={handleCardPointerMove}
              onPointerUp={(e) => finishCardPointer(e, false)}
              onPointerCancel={(e) => finishCardPointer(e, true)}
              className={`card-enter absolute touch-none ${
                isLocalDrag ? 'cursor-grabbing' : 'cursor-grab'
              }`}
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                zIndex: isLocalDrag ? 9999 : card.zIndex,
                transform: `translate(-50%, -50%) rotate(${card.rotation}deg) scale(${
                  (isLocalDrag ? 1.08 : 1) * itemScale
                })`,
                transition: isLocalDrag
                  ? 'none'
                  : 'left 140ms cubic-bezier(0.22, 1, 0.36, 1), top 140ms cubic-bezier(0.22, 1, 0.36, 1), transform 160ms ease-out',
              }}
            >
              <PlayingCard
                face={card.face}
                faceUp={card.faceUp}
                backStyle={card.backStyle}
                fourColorSuits={fourColorSuits}
                size={compact ? 'sm' : 'md'}
                dragging={isLocalDrag || isRemoteDrag}
                dragAccentId={card.lockedBy?.accentId ?? (isLocalDrag ? 'amber' : undefined)}
                stackBadge={card.id === topDrawCardId ? drawPileCount : undefined}
              />
            </div>
          );
        })}

        {/* Split-Mode Pull-Down Target Banner (Phones-Only REQ-001) */}
        {anyPullBelow && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-50 flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-300 bg-amber-500/90 px-4 py-2.5 text-sm font-extrabold text-[#1f1408] shadow-xl">
            <ArrowDown className="h-5 w-5 animate-bounce" />
            {t.tabletop.dropToPullHand}
          </div>
        )}
      </div>
    </div>
  );
}
