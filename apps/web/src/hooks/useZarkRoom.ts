import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SEAT_ACCENTS,
  normalizeAvatarId,
  normalizeRoomCode,
  type CardBackStyle,
  type ClientToServerEvents,
  type DeckPreset,
  type DeviceRole,
  type GamePackId,
  type HealthResponse,
  type LudoPosition,
  type PlayerAvatarId,
  type RoomErrorCode,
  type RoomPhase,
  type RoomState,
  type ServerToClientEvents,
  type SupportedLocale,
  type TableEdge,
  type TabletopClientState,
} from '@zark/shared';

export interface PingSample {
  seq: number;
  rttMs: number;
  transport: string;
  at: string;
}

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';
export type UiErrorCode = RoomErrorCode | 'CONNECTION_LOST' | 'ROOM_EXPIRED';

interface StoredSession {
  code: string;
  role: DeviceRole;
  playerId?: string;
  playerToken?: string;
}

const PROFILE_NAME_KEY = 'zark.profile.name';
const PROFILE_ACCENT_KEY = 'zark.profile.accent';
const PROFILE_AVATAR_KEY = 'zark.profile.avatar';
const SESSION_KEY_PREFIX = 'zark.session.';

function saveRoomSession(session: StoredSession): void {
  try {
    window.localStorage.setItem(`${SESSION_KEY_PREFIX}${session.code}`, JSON.stringify(session));
  } catch {
    // Ignore storage failures
  }
}

function loadRoomSession(code: string): StoredSession | null {
  try {
    const raw = window.localStorage.getItem(`${SESSION_KEY_PREFIX}${normalizeRoomCode(code)}`);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

function clearRoomSession(code: string): void {
  try {
    window.localStorage.removeItem(`${SESSION_KEY_PREFIX}${normalizeRoomCode(code)}`);
  } catch {
    // Ignore storage failures
  }
}

export function loadSavedNickname(): string {
  try {
    return window.localStorage.getItem(PROFILE_NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveNickname(name: string): void {
  try {
    window.localStorage.setItem(PROFILE_NAME_KEY, name.trim());
  } catch {
    // Ignore storage failures
  }
}

export function loadSavedAccent(): string {
  try {
    const saved = window.localStorage.getItem(PROFILE_ACCENT_KEY);
    if (saved && SEAT_ACCENTS.some((a) => a.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore storage failures
  }
  return SEAT_ACCENTS[0]!.id;
}

export function saveAccent(accentId: string): void {
  try {
    window.localStorage.setItem(PROFILE_ACCENT_KEY, accentId);
  } catch {
    // Ignore storage failures
  }
}

export function loadSavedAvatar(): PlayerAvatarId {
  try {
    return normalizeAvatarId(window.localStorage.getItem(PROFILE_AVATAR_KEY));
  } catch {
    return 'fox';
  }
}

export function saveAvatar(avatarId: PlayerAvatarId): void {
  try {
    window.localStorage.setItem(PROFILE_AVATAR_KEY, avatarId);
  } catch {
    // Ignore storage failures
  }
}

export interface ParsedRoute {
  mode: 'start' | 'join' | 'room';
  code: string;
}

export function parseInitialRoute(): ParsedRoute {
  const pathname = window.location.pathname;
  const joinMatch = pathname.match(/^\/join\/([^/]+)\/?$/i);
  if (joinMatch?.[1]) {
    return { mode: 'join', code: normalizeRoomCode(decodeURIComponent(joinMatch[1])) };
  }
  const roomMatch = pathname.match(/^\/room\/([^/]+)\/?$/i);
  if (roomMatch?.[1]) {
    return { mode: 'room', code: normalizeRoomCode(decodeURIComponent(roomMatch[1])) };
  }
  return { mode: 'start', code: '' };
}

export function useZarkRoom() {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const seqRef = useRef(0);
  const activeSessionRef = useRef<StoredSession | null>(null);
  const lastDragEmitRef = useRef<Map<string, number>>(new Map());

  const [initialRoute] = useState<ParsedRoute>(() => parseInitialRoute());
  const [connState, setConnState] = useState<ConnectionState>('connecting');
  const [transport, setTransport] = useState<string>('unknown');
  const [socketId, setSocketId] = useState<string | null>(null);
  const [connectedClients, setConnectedClients] = useState<number>(0);
  const [samples, setSamples] = useState<PingSample[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [isBursting, setIsBursting] = useState(false);

  const [room, setRoom] = useState<RoomState | null>(null);
  const [tabletop, setTabletop] = useState<TabletopClientState | null>(null);
  const [role, setRole] = useState<DeviceRole>('player');
  const [playerId, setPlayerId] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<UiErrorCode | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [isAutoReconnecting, setIsAutoReconnecting] = useState(() => {
    if (initialRoute.mode === 'room' || initialRoute.mode === 'join') {
      return Boolean(initialRoute.code && loadRoomSession(initialRoute.code));
    }
    return false;
  });

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const sendPing = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return Promise.resolve();

    const seq = ++seqRef.current;
    const sentAt = performance.now();
    const clientTimestamp = Date.now();

    return new Promise<void>((resolve) => {
      socket.emit('diagnostics:ping', { clientTimestamp, seq }, (pong) => {
        const rttMs = Math.max(0.1, Number((performance.now() - sentAt).toFixed(1)));
        const currentTransport = socket.io.engine?.transport?.name ?? 'unknown';
        setTransport(currentTransport);
        setConnectedClients(pong.connectedClients);
        setSamples((prev) => [
          ...prev.slice(-19),
          {
            seq: pong.seq,
            rttMs,
            transport: currentTransport,
            at: new Date().toLocaleTimeString(),
          },
        ]);
        resolve();
      });
    });
  }, []);

  const runBurstPing = useCallback(async () => {
    if (isBursting) return;
    setIsBursting(true);
    try {
      for (let i = 0; i < 5; i++) {
        await sendPing();
        await new Promise((r) => setTimeout(r, 120));
      }
      await fetchHealth();
    } finally {
      setIsBursting(false);
    }
  }, [fetchHealth, isBursting, sendPing]);

  const applySessionSuccess = useCallback(
    (nextRoom: RoomState, nextRole: DeviceRole, nextPlayerId?: string, nextToken?: string) => {
      const session: StoredSession = {
        code: nextRoom.code,
        role: nextRole,
        playerId: nextPlayerId,
        playerToken: nextToken,
      };
      activeSessionRef.current = session;
      saveRoomSession(session);
      setRoom(nextRoom);
      setRole(nextRole);
      setPlayerId(nextPlayerId ?? null);
      setErrorCode(null);
      window.history.replaceState(null, '', `/room/${encodeURIComponent(nextRoom.code)}`);
    },
    [],
  );

  const attemptSessionResume = useCallback(
    (socket: Socket<ServerToClientEvents, ClientToServerEvents>, session: StoredSession) => {
      setIsAutoReconnecting(true);
      socket.emit(
        'room:join',
        {
          code: session.code,
          role: session.role,
          playerToken: session.playerToken,
        },
        (res) => {
          setIsAutoReconnecting(false);
          if (res.ok) {
            applySessionSuccess(res.room, res.role, res.playerId, res.playerToken);
          } else {
            clearRoomSession(session.code);
            activeSessionRef.current = null;
            setRoom(null);
            setTabletop(null);
            setPlayerId(null);
            if (res.error === 'ROOM_NOT_FOUND') {
              setErrorCode('ROOM_NOT_FOUND');
              window.history.replaceState(null, '', '/');
            }
          }
        },
      );
    },
    [applySessionSuccess],
  );

  useEffect(() => {
    void fetchHealth();

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    const syncTransport = () => {
      const name = socket.io.engine?.transport?.name ?? 'unknown';
      setTransport(name);
    };

    socket.on('connect', () => {
      setConnState('connected');
      setSocketId(socket.id ?? null);
      syncTransport();
      socket.io.engine.on('upgrade', syncTransport);
      void sendPing();
      void fetchHealth();

      if (activeSessionRef.current) {
        attemptSessionResume(socket, activeSessionRef.current);
        return;
      }

      if (initialRoute.code) {
        const saved = loadRoomSession(initialRoute.code);
        if (saved) {
          attemptSessionResume(socket, saved);
        } else {
          setIsAutoReconnecting(false);
        }
      }
    });

    socket.on('disconnect', () => {
      setConnState('disconnected');
      setSocketId(null);
    });

    socket.on('diagnostics:clients', (count) => {
      setConnectedClients(count);
    });

    socket.on('room:state', (nextRoom) => {
      setRoom((prev) => {
        if (prev && prev.code !== nextRoom.code) return prev;
        return nextRoom;
      });
    });

    socket.on('tabletop:state', (nextTabletop) => {
      setTabletop(nextTabletop);
    });

    socket.on('tabletop:card_moved', (event) => {
      setTabletop((prev) => {
        if (!prev) return prev;
        let found = false;
        const updated = prev.communityCards.map((card) => {
          if (card.id !== event.cardId) return card;
          found = true;
          return {
            ...card,
            x: event.x,
            y: event.y,
            zIndex: event.zIndex,
            lockedBy: event.lockedBy,
          };
        });
        if (!found) return prev;
        updated.sort((a, b) => a.zIndex - b.zIndex);
        return { ...prev, communityCards: updated };
      });
    });

    socket.on('room:closed', ({ code }) => {
      if (activeSessionRef.current?.code === code) {
        clearRoomSession(code);
        activeSessionRef.current = null;
        setRoom(null);
        setTabletop(null);
        setPlayerId(null);
        setErrorCode('ROOM_EXPIRED');
        window.history.replaceState(null, '', '/');
      }
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [attemptSessionResume, fetchHealth, initialRoute.code, sendPing]);

  const createRoom = useCallback(
    (opts: {
      role: DeviceRole;
      playerName?: string;
      accentId?: string;
      avatarId?: PlayerAvatarId;
      locale?: SupportedLocale;
    }) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        setErrorCode('CONNECTION_LOST');
        return;
      }
      if (opts.role === 'player' && opts.playerName) {
        saveNickname(opts.playerName);
      }
      if (opts.accentId) {
        saveAccent(opts.accentId);
      }
      if (opts.avatarId) {
        saveAvatar(opts.avatarId);
      }

      setIsBusy(true);
      setErrorCode(null);
      socket.emit('room:create', opts, (res) => {
        setIsBusy(false);
        if (res.ok) {
          applySessionSuccess(res.room, res.role, res.playerId, res.playerToken);
          void fetchHealth();
        } else {
          setErrorCode(res.error);
        }
      });
    },
    [applySessionSuccess, fetchHealth],
  );

  const joinRoom = useCallback(
    (opts: {
      code: string;
      role: DeviceRole;
      playerName?: string;
      accentId?: string;
      avatarId?: PlayerAvatarId;
      spectate?: boolean;
    }) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) {
        setErrorCode('CONNECTION_LOST');
        return;
      }
      const normalized = normalizeRoomCode(opts.code);
      if (!normalized) {
        setErrorCode('INVALID_CODE');
        return;
      }
      if (opts.role === 'player' && opts.playerName) {
        saveNickname(opts.playerName);
      }
      if (opts.accentId) {
        saveAccent(opts.accentId);
      }
      if (opts.avatarId) {
        saveAvatar(opts.avatarId);
      }

      const saved = loadRoomSession(normalized);
      setIsBusy(true);
      setErrorCode(null);
      socket.emit(
        'room:join',
        {
          code: normalized,
          role: opts.role,
          playerName: opts.playerName,
          accentId: opts.accentId,
          avatarId: opts.avatarId,
          spectate: opts.spectate,
          playerToken: opts.role === 'player' ? saved?.playerToken : undefined,
        },
        (res) => {
          setIsBusy(false);
          if (res.ok) {
            applySessionSuccess(res.room, res.role, res.playerId, res.playerToken);
          } else {
            setErrorCode(res.error);
          }
        },
      );
    },
    [applySessionSuccess],
  );

  const claimSeat = useCallback((edge: TableEdge, targetPlayerId?: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:claim_seat', { edge, playerId: targetPlayerId }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      } else {
        setErrorCode(res.error);
      }
    });
  }, []);

  const leaveSeat = useCallback((targetPlayerId?: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:leave_seat', { playerId: targetPlayerId }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      } else {
        setErrorCode(res.error);
      }
    });
  }, []);

  const updateProfile = useCallback(
    (updates: { name?: string; accentId?: string; avatarId?: PlayerAvatarId }) => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return;
      if (updates.name) saveNickname(updates.name);
      if (updates.accentId) saveAccent(updates.accentId);
      if (updates.avatarId) saveAvatar(updates.avatarId);
      socket.emit('room:update_profile', updates, (res) => {
        if (res.ok) {
          setRoom(res.room);
          setErrorCode(null);
        } else {
          setErrorCode(res.error);
        }
      });
    },
    [],
  );

  const removePlayer = useCallback((targetPlayerId: string) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:remove_player', { playerId: targetPlayerId }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      }
    });
  }, []);

  const setPhase = useCallback((phase: RoomPhase) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:set_phase', { phase }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      }
    });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current;
    const currentCode = activeSessionRef.current?.code ?? room?.code;
    if (currentCode) {
      clearRoomSession(currentCode);
    }
    activeSessionRef.current = null;
    setRoom(null);
    setTabletop(null);
    setPlayerId(null);
    setErrorCode(null);
    window.history.replaceState(null, '', '/');

    if (socket && socket.connected) {
      socket.emit('room:leave');
    }
  }, [room?.code]);

  // --- Milestone 2 Tabletop Actions ---

  const spawnDeck = useCallback((preset: DeckPreset, backStyle?: CardBackStyle) => {
    socketRef.current?.emit('tabletop:spawn_deck', { preset, backStyle });
  }, []);

  const dealCards = useCallback((countPerPlayer: number) => {
    socketRef.current?.emit('tabletop:deal', { countPerPlayer });
  }, []);

  const shuffleDeck = useCallback(() => {
    socketRef.current?.emit('tabletop:shuffle');
  }, []);

  const recallAllCards = useCallback(() => {
    socketRef.current?.emit('tabletop:recall_all');
  }, []);

  const startCardDrag = useCallback((cardId: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return Promise.resolve(false);
    return new Promise((resolve) => {
      socket.emit('tabletop:drag_start', { cardId }, (res) => {
        resolve(res.ok);
      });
    });
  }, []);

  const moveCardDrag = useCallback((cardId: string, x: number, y: number) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    const now = performance.now();
    const last = lastDragEmitRef.current.get(cardId) ?? 0;
    // Throttle volatile position broadcasts to ~30Hz per card
    if (now - last < 33) return;
    lastDragEmitRef.current.set(cardId, now);
    socket.emit('tabletop:drag_move', { cardId, x, y });
  }, []);

  const endCardDrag = useCallback((cardId: string, x: number, y: number, rotation?: number) => {
    lastDragEmitRef.current.delete(cardId);
    socketRef.current?.emit('tabletop:drag_end', { cardId, x, y, rotation });
  }, []);

  const flipCard = useCallback((cardId: string) => {
    socketRef.current?.emit('tabletop:flip_card', { cardId });
  }, []);

  const sendToCommunity = useCallback(
    (cardIds: string[], opts?: { xHint?: number; yHint?: number; rotateToSeat?: boolean }) => {
      if (cardIds.length === 0) return;
      socketRef.current?.emit('tabletop:send_to_community', {
        cardIds,
        xHint: opts?.xHint,
        yHint: opts?.yHint,
        rotateToSeat: opts?.rotateToSeat,
      });
    },
    [],
  );

  const pullToHand = useCallback((opts?: { cardId?: string; targetPlayerId?: string }) => {
    socketRef.current?.emit('tabletop:pull_to_hand', {
      cardId: opts?.cardId,
      targetPlayerId: opts?.targetPlayerId,
    });
  }, []);

  const reorderHand = useCallback((orderedCardIds: string[]) => {
    socketRef.current?.emit('tabletop:reorder_hand', { orderedCardIds });
  }, []);

  const sortHand = useCallback(() => {
    socketRef.current?.emit('tabletop:sort_hand');
  }, []);

  // --- Milestone 3 Game Pack & Assisted Tabletop Actions ---

  const launchGame = useCallback((gameId: GamePackId) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:launch_game', { gameId }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      }
    });
  }, []);

  const newRound = useCallback(() => {
    socketRef.current?.emit('tabletop:new_round');
  }, []);

  const advanceTurn = useCallback((targetPlayerId?: string) => {
    socketRef.current?.emit('tabletop:advance_turn', { playerId: targetPlayerId });
  }, []);

  const reverseDirection = useCallback(() => {
    socketRef.current?.emit('tabletop:reverse_direction');
  }, []);

  const betChips = useCallback((amount: number, allIn?: boolean) => {
    socketRef.current?.emit('tabletop:bet_chips', { amount, allIn });
  }, []);

  const awardPot = useCallback((winnerPlayerId: string) => {
    socketRef.current?.emit('tabletop:award_pot', { winnerPlayerId });
  }, []);

  const resetChips = useCallback((startingChips?: number) => {
    socketRef.current?.emit('tabletop:reset_chips', { startingChips });
  }, []);

  const dealHoldemStage = useCallback(() => {
    socketRef.current?.emit('tabletop:deal_holdem_stage');
  }, []);

  const claimTrick = useCallback((winnerPlayerId: string) => {
    socketRef.current?.emit('tabletop:claim_trick', { winnerPlayerId });
  }, []);

  const setBid = useCallback((targetPlayerId: string, bid: number | null) => {
    socketRef.current?.emit('tabletop:set_bid', { playerId: targetPlayerId, bid });
  }, []);

  const adjustScore = useCallback((targetPlayerId: string, delta: number) => {
    socketRef.current?.emit('tabletop:adjust_score', { playerId: targetPlayerId, delta });
  }, []);

  const commitWizardRound = useCallback(() => {
    socketRef.current?.emit('tabletop:commit_wizard_round');
  }, []);

  // --- Milestone 4 Dice & Ludo Board Actions ---

  const rollDice = useCallback(() => {
    socketRef.current?.emit('tabletop:roll_dice');
  }, []);

  const toggleDieLock = useCallback((dieId: string) => {
    socketRef.current?.emit('tabletop:toggle_die_lock', { dieId });
  }, []);

  const setDiceCount = useCallback((count: number) => {
    socketRef.current?.emit('tabletop:set_dice_count', { count });
  }, []);

  const moveLudoPawn = useCallback((pawnId: string) => {
    socketRef.current?.emit('board:move_pawn', { pawnId });
  }, []);

  const dragLudoPawn = useCallback((pawnId: string, target: LudoPosition) => {
    socketRef.current?.emit('board:drag_pawn', { pawnId, target });
  }, []);

  const getJoinUrl = useCallback(
    (code: string): string => {
      const origin = window.location.origin;
      const isLocal =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      const base = !isLocal
        ? origin
        : health?.proxy.publicUrl && !health.proxy.publicUrl.includes('yourdomain.com')
          ? health.proxy.publicUrl
          : origin;
      return `${base.replace(/\/+$/, '')}/join/${encodeURIComponent(code)}`;
    },
    [health?.proxy.publicUrl],
  );

  return {
    initialRoute,
    connState,
    transport,
    socketId,
    connectedClients,
    samples,
    health,
    isBursting,
    room,
    tabletop,
    role,
    playerId,
    errorCode,
    isBusy,
    isAutoReconnecting,
    clearError: () => setErrorCode(null),
    fetchHealth,
    sendPing,
    runBurstPing,
    createRoom,
    joinRoom,
    claimSeat,
    leaveSeat,
    updateProfile,
    removePlayer,
    setPhase,
    launchGame,
    leaveRoom,
    spawnDeck,
    newRound,
    dealCards,
    shuffleDeck,
    recallAllCards,
    startCardDrag,
    moveCardDrag,
    endCardDrag,
    flipCard,
    sendToCommunity,
    pullToHand,
    reorderHand,
    sortHand,
    advanceTurn,
    reverseDirection,
    betChips,
    awardPot,
    resetChips,
    dealHoldemStage,
    claimTrick,
    setBid,
    adjustScore,
    commitWizardRound,
    rollDice,
    toggleDieLock,
    setDiceCount,
    moveLudoPawn,
    dragLudoPawn,
    getJoinUrl,
  };
}
