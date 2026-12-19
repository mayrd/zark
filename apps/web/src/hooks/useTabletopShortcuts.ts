import { useEffect } from 'react';
import type { DeviceRole, GamePackDef, TabletopClientState } from '@zark/shared';
import type { SoundEffectName } from './useSound';

interface UseTabletopShortcutsOptions {
  role: DeviceRole;
  scoreboardOpen: boolean;
  setScoreboardOpen: (next: boolean | ((prev: boolean) => boolean)) => void;
  zenMode: boolean;
  setZenMode: (next: boolean | ((prev: boolean) => boolean)) => void;
  fullscreenSupported: boolean;
  toggleFullscreen: () => Promise<void>;
  activePack: GamePackDef;
  isLudoMode: boolean;
  tabletop: TabletopClientState | null;
  seatedPlayerCount: number;
  stepItemScale: (direction: 1 | -1) => void;
  play: (effect: SoundEffectName) => void;
  onOpenQr: () => void;
  onRollDice: () => void;
  onAdvanceTurn: () => void;
  markLocalTableAction: () => void;
}

/**
 * Center Screen keyboard & TV-remote shortcuts (F / Q / S / + / - / H / Space / Escape).
 */
export function useTabletopShortcuts({
  role,
  scoreboardOpen,
  setScoreboardOpen,
  zenMode,
  setZenMode,
  fullscreenSupported,
  toggleFullscreen,
  activePack,
  isLudoMode,
  tabletop,
  seatedPlayerCount,
  stepItemScale,
  play,
  onOpenQr,
  onRollDice,
  onAdvanceTurn,
  markLocalTableAction,
}: UseTabletopShortcutsOptions): void {
  useEffect(() => {
    if (role !== 'table') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = event.key.toLowerCase();
      const openDialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');

      // Modal guard: only allow 's' to close ScoreboardDrawer when it's the sole open dialog
      if (openDialogs.length > 0) {
        if (key === 's' && !event.repeat && scoreboardOpen && openDialogs.length === 1) {
          event.preventDefault();
          play('tap');
          setScoreboardOpen(false);
        }
        return;
      }

      // Escape exits Clean/Zen mode when no dialog is open
      if (event.key === 'Escape') {
        if (zenMode) {
          event.preventDefault();
          setZenMode(false);
        }
        return;
      }

      // Item scale quick zoom (+/-)
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        stepItemScale(1);
        return;
      }
      if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        stepItemScale(-1);
        return;
      }

      if (event.repeat) return;

      if (key === 'f' && fullscreenSupported) {
        event.preventDefault();
        void toggleFullscreen();
        return;
      }
      if (key === 'q') {
        event.preventDefault();
        play('tap');
        onOpenQr();
        return;
      }
      if (key === 's' && activePack.modules.scoreSheet) {
        event.preventDefault();
        play('tap');
        setScoreboardOpen((v) => !v);
        return;
      }
      if (key === 'h') {
        event.preventDefault();
        play('tap');
        setZenMode((v) => !v);
        return;
      }

      // Spacebar: Roll Ludo die / Advance Turn (never hijack focused buttons/links)
      if (event.code === 'Space' || event.key === ' ') {
        if (target?.closest('button, a, [role="button"]')) return;
        event.preventDefault();

        if (isLudoMode && tabletop?.ludo) {
          if (tabletop.ludo.winnerCorner !== null || Boolean(tabletop.ludo.winnerPlayerId)) {
            return;
          }
          const hasUnusedRoll = !tabletop.dice.rollUsed && tabletop.dice.activeRollValue !== null;
          if (!hasUnusedRoll) {
            markLocalTableAction();
            play('dice');
            onRollDice();
          } else if (tabletop.ludo.validMoves.length === 0) {
            markLocalTableAction();
            play('tap');
            onAdvanceTurn();
          }
          return;
        }

        if (activePack.modules.turnTracker && seatedPlayerCount > 0) {
          markLocalTableAction();
          play('tap');
          onAdvanceTurn();
        } else if (activePack.modules.diceTray) {
          markLocalTableAction();
          play('dice');
          onRollDice();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    role,
    scoreboardOpen,
    setScoreboardOpen,
    zenMode,
    setZenMode,
    fullscreenSupported,
    toggleFullscreen,
    activePack.modules.scoreSheet,
    activePack.modules.turnTracker,
    activePack.modules.diceTray,
    isLudoMode,
    tabletop,
    seatedPlayerCount,
    stepItemScale,
    play,
    onOpenQr,
    onRollDice,
    onAdvanceTurn,
    markLocalTableAction,
  ]);
}
