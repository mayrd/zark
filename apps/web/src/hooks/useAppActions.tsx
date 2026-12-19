import { createContext, useContext, type ReactNode } from 'react';
import type {
  CustomGamePackDef,
  GamePackId,
  RoomActionResponse,
  TableEdge,
  TvDisplayUpdatePayload,
} from '@zark/shared';
import type { ConnectionState, ParsedRoute } from './useZarkRoom';

export type ToastTone = 'info' | 'success' | 'warning' | 'error';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface NotifyOptions {
  tone?: ToastTone;
  action?: ToastAction;
  durationMs?: number;
  replaceKey?: string;
}

export interface AppActionsContextValue {
  openQr: () => void;
  openOptions: () => void;
  openDiagnostics: () => void;
  openHistory: () => void;
  openRules: (gameId?: GamePackId) => void;
  notify: (message: string, toneOrOpts?: ToastTone | NotifyOptions, action?: ToastAction) => void;
  connState: ConnectionState;
  initialRoute: ParsedRoute;
  pinRequired: boolean;
  customPacks: readonly CustomGamePackDef[];
  canResumeActiveGame: boolean;
  activeGameId: GamePackId | null;
  resumeActiveGame: () => void;
  claimSeat: (edge: TableEdge, targetPlayerId?: string) => void;
  leaveSeat: (targetPlayerId?: string) => void;
  removePlayer: (targetPlayerId: string) => void;
  createCenterTableQuick: () => void;
  createPassiveTvQuick: () => void;
  isPassiveTv: boolean;
  updateTvDisplay: (patch: TvDisplayUpdatePayload) => void;
  claimTv: (pairCode: string) => Promise<RoomActionResponse>;
  fourColorSuits: boolean;
  toggleFourColor: () => void;
}

const AppActionsContext = createContext<AppActionsContextValue | null>(null);

export function AppActionsProvider({
  value,
  children,
}: {
  value: AppActionsContextValue;
  children: ReactNode;
}) {
  return <AppActionsContext.Provider value={value}>{children}</AppActionsContext.Provider>;
}

export function useAppActions(): AppActionsContextValue {
  const ctx = useContext(AppActionsContext);
  if (!ctx) {
    throw new Error('useAppActions must be used inside AppActionsProvider');
  }
  return ctx;
}

export function useOptionalAppActions(): AppActionsContextValue | null {
  return useContext(AppActionsContext);
}
