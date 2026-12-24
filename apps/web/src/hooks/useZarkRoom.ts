import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  SEAT_ACCENTS,
  ZARK_VERSION,
  compactRoomCode,
  normalizeAvatarId,
  normalizeRoomCode,
  type CardBackStyle,
  type ClientToServerEvents,
  type CustomGamePackDef,
  type DeckPreset,
  type DeviceRole,
  type GamePackId,
  type HealthResponse,
  type LudoPosition,
  type PlayerAvatarId,
  type RoomActionResponse,
  type RoomErrorCode,
  type RoomPhase,
  type RoomState,
  type ServerPublicConfig,
  type ServerToClientEvents,
  type SupportedLocale,
  type TableEdge,
  type TabletopActionResponse,
  type TabletopClientState,
  type TabletopErrorCode,
  type TeamId,
  type ThrowAimPreviewPayload,
  type ThrowAimUpdatedEvent,
  type TrainPlayerColor,
  type TrainRouteLength,
  type TvDisplayUpdatePayload,
  type YahtzeeCategory,
} from '@zark/shared';

export interface PingSample {
  seq: number;
  rttMs: number;
  transport: string;
  at: string;
}

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';
export type UiErrorCode =
  | RoomErrorCode
  | TabletopErrorCode
  | 'CONNECTION_LOST'
  | 'ROOM_EXPIRED'
  | 'REMOVED_FROM_ROOM';

interface StoredSession {
  code: string;
  role: DeviceRole;
  playerId?: string;
  playerToken?: string;
  passiveTv?: boolean;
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
    const normalized = normalizeRoomCode(code);
    const raw = window.localStorage.getItem(`${SESSION_KEY_PREFIX}${normalized}`);
    if (raw) {
      return JSON.parse(raw) as StoredSession;
    }
    const targetCompact = compactRoomCode(normalized);
    if (targetCompact.length < 3) return null;
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key || !key.startsWith(SESSION_KEY_PREFIX)) continue;
      const storedCode = key.slice(SESSION_KEY_PREFIX.length);
      if (compactRoomCode(storedCode) === targetCompact) {
        const matched = window.localStorage.getItem(key);
        return matched ? (JSON.parse(matched) as StoredSession) : null;
      }
    }
    return null;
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
  mode: 'home' | 'join' | 'room' | 'table' | 'tv';
  code: string;
}

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parseInitialRoute(): ParsedRoute {
  const pathname = window.location.pathname;
  if (/^\/(?:tv|display)\/?$/i.test(pathname)) {
    return { mode: 'tv', code: '' };
  }
  const tvRoomMatch = pathname.match(/^\/(?:tv|display)\/([^/]+)\/?$/i);
  if (tvRoomMatch?.[1]) {
    const code = normalizeRoomCode(safeDecodeSegment(tvRoomMatch[1]));
    return code ? { mode: 'tv', code } : { mode: 'tv', code: '' };
  }
  if (/^\/(?:table|host)\/?$/i.test(pathname)) {
    return { mode: 'table', code: '' };
  }
  const joinMatch = pathname.match(/^\/join\/([^/]+)\/?$/i);
  if (joinMatch?.[1]) {
    const code = normalizeRoomCode(safeDecodeSegment(joinMatch[1]));
    return code ? { mode: 'join', code } : { mode: 'home', code: '' };
  }
  const roomMatch = pathname.match(/^\/room\/([^/]+)\/?$/i);
  if (roomMatch?.[1]) {
    const code = normalizeRoomCode(safeDecodeSegment(roomMatch[1]));
    return code ? { mode: 'room', code } : { mode: 'home', code: '' };
  }
  return { mode: 'home', code: '' };
}

export function useZarkRoom() {
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const seqRef = useRef(0);
  const activeSessionRef = useRef<StoredSession | null>(null);
  const lastDragEmitRef = useRef<Map<string, number>>(new Map());
  const lastAimEmitRef = useRef<number>(0);
  const aimExpiryTimersRef = useRef<Map<string, number>>(new Map());
  const lastTabletopMetaRef = useRef<{ gameId: string; roundNumber: number } | null>(null);

  const [initialRoute] = useState<ParsedRoute>(() => parseInitialRoute());
  const [connState, setConnState] = useState<ConnectionState>('connecting');
  const [transport, setTransport] = useState<string>('unknown');
  const [socketId, setSocketId] = useState<string | null>(null);
  const [connectedClients, setConnectedClients] = useState<number>(0);
  const [samples, setSamples] = useState<PingSample[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [pinRequired, setPinRequired] = useState(false);
  const [customPacks, setCustomPacks] = useState<CustomGamePackDef[]>([]);
  const [isBursting, setIsBursting] = useState(false);

  const [room, setRoom] = useState<RoomState | null>(null);
  const [tabletop, setTabletop] = useState<TabletopClientState | null>(null);
  const [remoteAimsMap, setRemoteAimsMap] = useState<Record<string, ThrowAimUpdatedEvent>>({});
  const [role, setRole] = useState<DeviceRole>('player');
  const [isPassiveTv, setIsPassiveTv] = useState<boolean>(() => {
    if (initialRoute.mode === 'tv') return true;
    if (initialRoute.code) {
      const saved = loadRoomSession(initialRoute.code);
      return Boolean(saved?.role === 'table' && saved.passiveTv);
    }
    return false;
  });
  const isPassiveTvRef = useRef(isPassiveTv);
  isPassiveTvRef.current = isPassiveTv;

  const [playerId, setPlayerId] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<UiErrorCode | null>(null);
  const [removedNotice, setRemovedNotice] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isAutoReconnecting, setIsAutoReconnecting] = useState(() => {
    if (initialRoute.mode === 'tv' && initialRoute.code) {
      return true;
    }
    if (initialRoute.mode === 'room' || initialRoute.mode === 'join') {
      return Boolean(initialRoute.code && loadRoomSession(initialRoute.code));
    }
    return false;
  });

  const clearAllRemoteAims = useCallback(() => {
    for (const timerId of aimExpiryTimersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    aimExpiryTimersRef.current.clear();
    setRemoteAimsMap((prev) => (Object.keys(prev).length === 0 ? prev : {}));
  }, []);

  const clearError = useCallback(() => {
    setErrorCode(null);
  }, []);

  const clearRemovedNotice = useCallback(() => {
    setRemovedNotice(false);
  }, []);

  const handleTabletopAck = useCallback((res?: TabletopActionResponse) => {
    if (res && !res.ok) {
      setErrorCode(res.error);
    }
  }, []);

  const fetchHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
      if (import.meta.env.PROD && data.version && data.version !== ZARK_VERSION) {
        const reloadKey = 'zark.reloadedForVersion';
        try {
          if (window.sessionStorage.getItem(reloadKey) !== data.version) {
            window.sessionStorage.setItem(reloadKey, data.version);
            if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
              void navigator.serviceWorker
                .getRegistrations()
                .then((regs) =>
                  Promise.allSettled(
                    regs.map((reg) => reg.update().then(() => reg.unregister())),
                  ),
                )
                .finally(() => {
                  window.location.reload();
                });
            } else {
              window.location.reload();
            }
          }
        } catch {
          // Ignore storage errors
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  const fetchPublicConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/config');
      if (!res.ok) return;
      const data = (await res.json()) as Partial<ServerPublicConfig>;
      setPinRequired(Boolean(data.pinRequired));
      setCustomPacks(Array.isArray(data.customPacks) ? data.customPacks : []);
    } catch {
      setPinRequired(false);
      setCustomPacks([]);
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
    (
      nextRoom: RoomState,
      nextRole: DeviceRole,
      nextPlayerId?: string,
      nextToken?: string,
      nextPassiveTv?: boolean,
    ) => {
      const resolvedPassiveTv = nextRole === 'table' ? Boolean(nextPassiveTv) : false;
      const session: StoredSession = {
        code: nextRoom.code,
        role: nextRole,
        playerId: nextPlayerId,
        playerToken: nextToken,
        passiveTv: resolvedPassiveTv,
      };
      activeSessionRef.current = session;
      saveRoomSession(session);
      setRoom(nextRoom);
      setRole(nextRole);
      setIsPassiveTv(resolvedPassiveTv);
      isPassiveTvRef.current = resolvedPassiveTv;
      setPlayerId(nextPlayerId ?? null);
      setErrorCode(null);
      setRemovedNotice(false);
      const nextPath = resolvedPassiveTv
        ? `/tv/${encodeURIComponent(nextRoom.code)}`
        : `/room/${encodeURIComponent(nextRoom.code)}`;
      window.history.replaceState(null, '', nextPath);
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
          if (res.ok) {
            setIsAutoReconnecting(false);
            applySessionSuccess(
              res.room,
              res.role,
              res.playerId,
              res.playerToken,
              session.passiveTv,
            );
          } else {
            clearRoomSession(session.code);
            activeSessionRef.current = null;
            if (session.passiveTv && res.error === 'ROOM_NOT_FOUND') {
              // Passive TV auto-recovers into a fresh standby room with zero clicks
              socket.emit('room:create', { role: 'table', passiveTv: true }, (created) => {
                setIsAutoReconnecting(false);
                if (created.ok) {
                  applySessionSuccess(created.room, 'table', undefined, undefined, true);
                } else {
                  setRoom(null);
                  setTabletop(null);
                  setPlayerId(null);
                  setErrorCode(created.error);
                }
              });
              return;
            }
            setIsAutoReconnecting(false);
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
    void fetchPublicConfig();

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

      if (initialRoute.mode === 'tv' && initialRoute.code) {
        attemptSessionResume(socket, {
          code: initialRoute.code,
          role: 'table',
          passiveTv: true,
        });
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

    socket.on('tv:linked', ({ room: linkedRoom }) => {
      const prevCode = activeSessionRef.current?.code;
      if (prevCode && prevCode !== linkedRoom.code) {
        clearRoomSession(prevCode);
      }
      applySessionSuccess(linkedRoom, 'table', undefined, undefined, isPassiveTvRef.current);
    });

    socket.on('tabletop:state', (nextTabletop) => {
      const prevMeta = lastTabletopMetaRef.current;
      if (
        prevMeta &&
        (prevMeta.gameId !== nextTabletop.activeGameId ||
          prevMeta.roundNumber !== nextTabletop.roundNumber)
      ) {
        clearAllRemoteAims();
      }
      lastTabletopMetaRef.current = {
        gameId: nextTabletop.activeGameId,
        roundNumber: nextTabletop.roundNumber,
      };
      setTabletop(nextTabletop);
    });

    socket.on('tabletop:aim_updated', (event) => {
      const existingTimer = aimExpiryTimersRef.current.get(event.playerId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        aimExpiryTimersRef.current.delete(event.playerId);
      }
      if (!event.active) {
        setRemoteAimsMap((prev) => {
          if (!(event.playerId in prev)) return prev;
          const next = { ...prev };
          delete next[event.playerId];
          return next;
        });
        return;
      }
      setRemoteAimsMap((prev) => ({
        ...prev,
        [event.playerId]: event,
      }));
      const timerId = window.setTimeout(() => {
        aimExpiryTimersRef.current.delete(event.playerId);
        setRemoteAimsMap((prev) => {
          if (!(event.playerId in prev)) return prev;
          const next = { ...prev };
          delete next[event.playerId];
          return next;
        });
      }, 4000);
      aimExpiryTimersRef.current.set(event.playerId, timerId);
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
        clearAllRemoteAims();
        if (isPassiveTvRef.current && socket.connected) {
          socket.emit('room:create', { role: 'table', passiveTv: true }, (created) => {
            if (created.ok) {
              applySessionSuccess(created.room, 'table', undefined, undefined, true);
            }
          });
          return;
        }
        setRoom(null);
        setTabletop(null);
        setPlayerId(null);
        setErrorCode('ROOM_EXPIRED');
        window.history.replaceState(null, '', '/');
      }
    });

    socket.on('room:removed', ({ code }) => {
      const activeCode = activeSessionRef.current?.code;
      if (code) clearRoomSession(code);
      if (activeCode && activeCode !== code) clearRoomSession(activeCode);
      activeSessionRef.current = null;
      clearAllRemoteAims();
      setRoom(null);
      setTabletop(null);
      setPlayerId(null);
      setIsPassiveTv(false);
      isPassiveTvRef.current = false;
      setErrorCode(null);
      setIsAutoReconnecting(false);
      setRemovedNotice(true);
      window.history.replaceState(null, '', '/');
    });

    return () => {
      clearAllRemoteAims();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [
    applySessionSuccess,
    attemptSessionResume,
    clearAllRemoteAims,
    fetchHealth,
    fetchPublicConfig,
    initialRoute.code,
    initialRoute.mode,
    sendPing,
  ]);

  const requestTabletopSync = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('tabletop:sync', () => {
      // State arrives on the tabletop:state listener
    });
  }, []);

  useEffect(() => {
    if (connState !== 'connected' || !room) return;

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        requestTabletopSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (room.phase === 'tabletop' && !tabletop) {
      requestTabletopSync();
      const retryId = window.setInterval(requestTabletopSync, 1500);
      return () => {
        window.clearInterval(retryId);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [connState, requestTabletopSync, room, tabletop]);

  const createRoom = useCallback(
    (opts: {
      role: DeviceRole;
      playerName?: string;
      accentId?: string;
      avatarId?: PlayerAvatarId;
      locale?: SupportedLocale;
      passiveTv?: boolean;
      lobbyPin?: string;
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
      setRemovedNotice(false);
      socket.emit('room:create', opts, (res) => {
        setIsBusy(false);
        if (res.ok) {
          applySessionSuccess(
            res.room,
            res.role,
            res.playerId,
            res.playerToken,
            Boolean(opts.role === 'table' && opts.passiveTv),
          );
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
      if (!normalized || compactRoomCode(normalized).length < 3) {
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
      setRemovedNotice(false);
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
      } else {
        setErrorCode(res.error);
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
      } else {
        setErrorCode(res.error);
      }
    });
  }, []);

  const updateTvDisplay = useCallback((patch: TvDisplayUpdatePayload) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:update_tv_display', patch, (res) => {
      if (res.ok) {
        setRoom(res.room);
      } else {
        setErrorCode(res.error);
      }
    });
  }, []);

  const claimTv = useCallback((pairCode: string): Promise<RoomActionResponse> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      return Promise.resolve({ ok: false, error: 'NOT_IN_ROOM' });
    }
    return new Promise((resolve) => {
      socket.emit('tv:claim', { pairCode }, (res) => {
        if (res.ok) {
          setRoom(res.room);
        }
        resolve(res);
      });
    });
  }, []);

  const leaveRoom = useCallback(() => {
    const socket = socketRef.current;
    const currentCode = activeSessionRef.current?.code ?? room?.code;
    if (currentCode) {
      clearRoomSession(currentCode);
    }
    activeSessionRef.current = null;
    lastTabletopMetaRef.current = null;
    clearAllRemoteAims();
    setRoom(null);
    setTabletop(null);
    setPlayerId(null);
    setIsPassiveTv(false);
    isPassiveTvRef.current = false;
    setErrorCode(null);
    window.history.replaceState(null, '', '/');

    if (socket && socket.connected) {
      socket.emit('room:leave');
    }
  }, [clearAllRemoteAims, room?.code]);

  // --- Milestone 2 Tabletop Actions ---

  const spawnDeck = useCallback(
    (preset: DeckPreset, backStyle?: CardBackStyle) => {
      socketRef.current?.emit('tabletop:spawn_deck', { preset, backStyle }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const dealCards = useCallback(
    (countPerPlayer: number) => {
      socketRef.current?.emit('tabletop:deal', { countPerPlayer }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const shuffleDeck = useCallback(() => {
    socketRef.current?.emit('tabletop:shuffle', handleTabletopAck);
  }, [handleTabletopAck]);

  const recallAllCards = useCallback(() => {
    socketRef.current?.emit('tabletop:recall_all', handleTabletopAck);
  }, [handleTabletopAck]);

  const startCardDrag = useCallback(
    (cardId: string): Promise<boolean> => {
      const socket = socketRef.current;
      if (!socket || !socket.connected) return Promise.resolve(false);
      return new Promise((resolve) => {
        socket.emit('tabletop:drag_start', { cardId }, (res) => {
          if (!res.ok) {
            handleTabletopAck(res);
          }
          resolve(res.ok);
        });
      });
    },
    [handleTabletopAck],
  );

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

  const endCardDrag = useCallback(
    (cardId: string, x: number, y: number, rotation?: number) => {
      lastDragEmitRef.current.delete(cardId);
      socketRef.current?.emit('tabletop:drag_end', { cardId, x, y, rotation }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const flipCard = useCallback(
    (cardId: string) => {
      socketRef.current?.emit('tabletop:flip_card', { cardId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const sendToCommunity = useCallback(
    (
      cardIds: string[],
      opts?: {
        xHint?: number;
        yHint?: number;
        rotateToSeat?: boolean;
        targetX?: number;
        targetY?: number;
        targetZoneId?: string;
        faceUp?: boolean;
      },
    ) => {
      if (cardIds.length === 0) return;
      socketRef.current?.emit(
        'tabletop:send_to_community',
        {
          cardIds,
          xHint: opts?.xHint,
          yHint: opts?.yHint,
          rotateToSeat: opts?.rotateToSeat,
          targetX: opts?.targetX,
          targetY: opts?.targetY,
          targetZoneId: opts?.targetZoneId,
          faceUp: opts?.faceUp,
        },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const emitThrowAim = useCallback((payload: ThrowAimPreviewPayload) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    if (payload.active) {
      const now = performance.now();
      if (now - lastAimEmitRef.current < 50) return;
      lastAimEmitRef.current = now;
    } else {
      lastAimEmitRef.current = 0;
    }
    socket.emit('tabletop:aim_preview', payload);
  }, []);

  const pullToHand = useCallback(
    (opts?: { cardId?: string; cardIds?: string[]; targetPlayerId?: string }) => {
      socketRef.current?.emit(
        'tabletop:pull_to_hand',
        {
          cardId: opts?.cardId,
          cardIds: opts?.cardIds,
          targetPlayerId: opts?.targetPlayerId,
        },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const pullDiscardPile = useCallback(
    (targetPlayerId?: string) => {
      socketRef.current?.emit('tabletop:pull_discard_pile', { targetPlayerId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const reorderHand = useCallback(
    (orderedCardIds: string[]) => {
      socketRef.current?.emit('tabletop:reorder_hand', { orderedCardIds }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const sortHand = useCallback(() => {
    socketRef.current?.emit('tabletop:sort_hand', handleTabletopAck);
  }, [handleTabletopAck]);

  // --- Milestone 3 Game Pack & Assisted Tabletop Actions ---

  const launchGame = useCallback((gameId: GamePackId) => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) return;
    socket.emit('room:launch_game', { gameId }, (res) => {
      if (res.ok) {
        setRoom(res.room);
        setErrorCode(null);
      } else {
        setErrorCode(res.error);
      }
    });
  }, []);

  const newRound = useCallback(() => {
    socketRef.current?.emit('tabletop:new_round', handleTabletopAck);
  }, [handleTabletopAck]);

  const advanceTurn = useCallback(
    (targetPlayerId?: string) => {
      socketRef.current?.emit('tabletop:advance_turn', { playerId: targetPlayerId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const reverseDirection = useCallback(() => {
    socketRef.current?.emit('tabletop:reverse_direction', handleTabletopAck);
  }, [handleTabletopAck]);

  const betChips = useCallback(
    (amount: number, allIn?: boolean) => {
      socketRef.current?.emit('tabletop:bet_chips', { amount, allIn }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const foldHand = useCallback(() => {
    socketRef.current?.emit('tabletop:fold_hand', handleTabletopAck);
  }, [handleTabletopAck]);

  const checkTurn = useCallback(() => {
    socketRef.current?.emit('tabletop:check_turn', handleTabletopAck);
  }, [handleTabletopAck]);

  const awardPot = useCallback(
    (winnerPlayerId: string) => {
      socketRef.current?.emit('tabletop:award_pot', { winnerPlayerId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const resetChips = useCallback(
    (startingChips?: number) => {
      socketRef.current?.emit('tabletop:reset_chips', { startingChips }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const dealHoldemStage = useCallback(() => {
    socketRef.current?.emit('tabletop:deal_holdem_stage', handleTabletopAck);
  }, [handleTabletopAck]);

  const claimTrick = useCallback(
    (winnerPlayerId: string) => {
      socketRef.current?.emit('tabletop:claim_trick', { winnerPlayerId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const setBid = useCallback(
    (targetPlayerId: string, bid: number | null) => {
      socketRef.current?.emit('tabletop:set_bid', { playerId: targetPlayerId, bid }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const adjustScore = useCallback(
    (targetPlayerId: string, delta: number) => {
      socketRef.current?.emit(
        'tabletop:adjust_score',
        { playerId: targetPlayerId, delta },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const setPlayerTeam = useCallback(
    (targetPlayerId: string, team: TeamId | null) => {
      socketRef.current?.emit(
        'tabletop:set_team',
        { playerId: targetPlayerId, team },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const commitWizardRound = useCallback(() => {
    socketRef.current?.emit('tabletop:commit_wizard_round', handleTabletopAck);
  }, [handleTabletopAck]);

  // --- Milestone 4 Dice & Ludo Board Actions ---

  const rollDice = useCallback(() => {
    socketRef.current?.emit('tabletop:roll_dice', handleTabletopAck);
  }, [handleTabletopAck]);

  const toggleDieLock = useCallback(
    (dieId: string) => {
      socketRef.current?.emit('tabletop:toggle_die_lock', { dieId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const setDiceCount = useCallback(
    (count: number) => {
      socketRef.current?.emit('tabletop:set_dice_count', { count }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const moveLudoPawn = useCallback(
    (pawnId: string) => {
      socketRef.current?.emit('board:move_pawn', { pawnId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const dragLudoPawn = useCallback(
    (pawnId: string, target: LudoPosition) => {
      socketRef.current?.emit('board:drag_pawn', { pawnId, target }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  // --- Phase 4 Yahtzee / Kniffel, Word Agents & Tile Rummy Actions ---

  const scoreYahtzeeCategory = useCallback(
    (category: YahtzeeCategory, targetPlayerId?: string) => {
      socketRef.current?.emit(
        'yahtzee:score_category',
        { category, playerId: targetPlayerId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const drawTileRummyTile = useCallback(() => {
    socketRef.current?.emit('tile_rummy:draw_tile', handleTabletopAck);
  }, [handleTabletopAck]);

  const discardTileRummyTile = useCallback(
    (tileId: string) => {
      socketRef.current?.emit('tile_rummy:discard_tile', { tileId }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const drawTileRummyDiscard = useCallback(() => {
    socketRef.current?.emit('tile_rummy:draw_discard', handleTabletopAck);
  }, [handleTabletopAck]);

  const playTileRummyMeld = useCallback(
    (tileIds: string[]) => {
      socketRef.current?.emit('tile_rummy:play_meld', { tileIds }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const addTileRummyToMeld = useCallback(
    (tileIds: string | string[], meldId: string, position?: 'start' | 'end') => {
      const normalizedIds = Array.isArray(tileIds) ? tileIds : [tileIds];
      socketRef.current?.emit(
        'tile_rummy:add_to_meld',
        { tileIds: normalizedIds, tileId: normalizedIds[0], meldId, position },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const moveTileRummyTile = useCallback(
    (tileId: string, fromMeldId: string, toMeldId: string, position?: 'start' | 'end') => {
      socketRef.current?.emit(
        'tile_rummy:move_tile',
        { tileId, fromMeldId, toMeldId, position },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const returnTileRummyTile = useCallback(
    (tileId: string, fromMeldId: string) => {
      socketRef.current?.emit(
        'tile_rummy:return_tile',
        { tileId, fromMeldId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const sortTileRummyRack = useCallback(
    (mode: 'color' | 'number') => {
      socketRef.current?.emit('tile_rummy:sort_rack', { mode }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const undoTileRummyTurn = useCallback(() => {
    socketRef.current?.emit('tile_rummy:undo_turn', handleTabletopAck);
  }, [handleTabletopAck]);

  const endTileRummyTurn = useCallback(() => {
    socketRef.current?.emit('tile_rummy:end_turn', handleTabletopAck);
  }, [handleTabletopAck]);

  const skyjoFlipCard = useCallback(
    (slotIndex: number) => {
      socketRef.current?.emit('skyjo:flip_card', { slotIndex }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const skyjoDrawPile = useCallback(() => {
    socketRef.current?.emit('skyjo:draw_pile', handleTabletopAck);
  }, [handleTabletopAck]);

  const skyjoTakeDiscard = useCallback(() => {
    socketRef.current?.emit('skyjo:take_discard', handleTabletopAck);
  }, [handleTabletopAck]);

  const skyjoSwapSlot = useCallback(
    (slotIndex: number) => {
      socketRef.current?.emit('skyjo:swap_slot', { slotIndex }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const skyjoDiscardHeld = useCallback(() => {
    socketRef.current?.emit('skyjo:discard_held', handleTabletopAck);
  }, [handleTabletopAck]);

  const skyjoCancelHeld = useCallback(() => {
    socketRef.current?.emit('skyjo:cancel_held', handleTabletopAck);
  }, [handleTabletopAck]);

  const skyjoNextRound = useCallback(() => {
    socketRef.current?.emit('skyjo:next_round', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrDrawPile = useCallback(() => {
    socketRef.current?.emit('ttr:draw_pile', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrTakeMarket = useCallback(
    (slotIndex: number) => {
      socketRef.current?.emit('ttr:take_market', { slotIndex }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const ttrDiscardCards = useCallback(
    (cardIds: string[], routeLength?: TrainRouteLength) => {
      socketRef.current?.emit('ttr:discard_cards', { cardIds, routeLength }, handleTabletopAck);
    },
    [handleTabletopAck],
  );

  const ttrTakeDiscard = useCallback(() => {
    socketRef.current?.emit('ttr:take_discard', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrShuffleDiscard = useCallback(() => {
    socketRef.current?.emit('ttr:shuffle_discard', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrRefreshMarket = useCallback(() => {
    socketRef.current?.emit('ttr:refresh_market', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrSortHand = useCallback(() => {
    socketRef.current?.emit('ttr:sort_hand', handleTabletopAck);
  }, [handleTabletopAck]);

  const ttrSetPlayerColor = useCallback(
    (color: TrainPlayerColor, targetPlayerId?: string) => {
      socketRef.current?.emit(
        'ttr:set_player_color',
        { color, playerId: targetPlayerId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const ttrScoreRoute = useCallback(
    (routeLength: TrainRouteLength, targetPlayerId?: string) => {
      socketRef.current?.emit(
        'ttr:score_route',
        { routeLength, playerId: targetPlayerId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const ttrAdjustScore = useCallback(
    (delta: number, targetPlayerId?: string) => {
      socketRef.current?.emit(
        'ttr:adjust_score',
        { delta, playerId: targetPlayerId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const ttrUndoScore = useCallback(
    (targetPlayerId?: string) => {
      socketRef.current?.emit(
        'ttr:undo_score',
        { playerId: targetPlayerId },
        handleTabletopAck,
      );
    },
    [handleTabletopAck],
  );

  const ttrEndTurn = useCallback(() => {
    socketRef.current?.emit('ttr:end_turn', handleTabletopAck);
  }, [handleTabletopAck]);

  // --- Phase 3 Saved Games & Game-Night History Actions ---

  const saveGame = useCallback((label: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setErrorCode('CONNECTION_LOST');
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      socket.emit('room:save_game', { label }, (res) => {
        if (res.ok) {
          setRoom(res.room);
          setErrorCode(null);
          resolve(true);
        } else {
          setErrorCode(res.error);
          resolve(false);
        }
      });
    });
  }, []);

  const loadSavedGame = useCallback((saveId: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setErrorCode('CONNECTION_LOST');
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      socket.emit('room:load_saved_game', { saveId }, (res) => {
        if (res.ok) {
          setRoom(res.room);
          setErrorCode(null);
          resolve(true);
        } else {
          setErrorCode(res.error);
          resolve(false);
        }
      });
    });
  }, []);

  const deleteSavedGame = useCallback((saveId: string): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setErrorCode('CONNECTION_LOST');
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      socket.emit('room:delete_saved_game', { saveId }, (res) => {
        if (res.ok) {
          setRoom(res.room);
          setErrorCode(null);
          resolve(true);
        } else {
          setErrorCode(res.error);
          resolve(false);
        }
      });
    });
  }, []);

  const recordSessionHistory = useCallback((winnerName?: string | null): Promise<boolean> => {
    const socket = socketRef.current;
    if (!socket || !socket.connected) {
      setErrorCode('CONNECTION_LOST');
      return Promise.resolve(false);
    }
    return new Promise((resolve) => {
      socket.emit('room:record_history', { winnerName }, (res) => {
        if (res.ok) {
          setRoom(res.room);
          setErrorCode(null);
          resolve(true);
        } else {
          setErrorCode(res.error);
          resolve(false);
        }
      });
    });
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

  const canResumeActiveGame = Boolean(
    room &&
      room.phase === 'lobby' &&
      tabletop &&
      (tabletop.activeGameId !== 'sandbox' ||
        tabletop.ludo !== null ||
        tabletop.yahtzee !== null ||
        tabletop.tileRummy !== null ||
        tabletop.skyjo !== null ||
        tabletop.ticketToRide !== null ||
        tabletop.communityCards.length > 0 ||
        tabletop.drawPileCount > 0 ||
        tabletop.myHand.length > 0 ||
        Object.values(tabletop.handCounts).some((count) => count > 0) ||
        tabletop.roundNumber > 1 ||
        tabletop.scoreHistory.length > 0 ||
        tabletop.pot > 0),
  );

  const remoteAims = useMemo(() => Object.values(remoteAimsMap), [remoteAimsMap]);

  return {
    initialRoute,
    connState,
    transport,
    socketId,
    connectedClients,
    samples,
    health,
    pinRequired,
    customPacks,
    isBursting,
    room,
    tabletop,
    remoteAims,
    role,
    isPassiveTv,
    playerId,
    errorCode,
    removedNotice,
    canResumeActiveGame,
    isBusy,
    isAutoReconnecting,
    clearError,
    clearRemovedNotice,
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
    updateTvDisplay,
    claimTv,
    launchGame,
    leaveRoom,
    saveGame,
    loadSavedGame,
    deleteSavedGame,
    recordSessionHistory,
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
    emitThrowAim,
    pullToHand,
    pullDiscardPile,
    reorderHand,
    sortHand,
    advanceTurn,
    reverseDirection,
    betChips,
    foldHand,
    checkTurn,
    awardPot,
    resetChips,
    dealHoldemStage,
    claimTrick,
    setBid,
    adjustScore,
    setPlayerTeam,
    commitWizardRound,
    rollDice,
    toggleDieLock,
    setDiceCount,
    moveLudoPawn,
    dragLudoPawn,
    scoreYahtzeeCategory,
    drawTileRummyTile,
    discardTileRummyTile,
    drawTileRummyDiscard,
    playTileRummyMeld,
    addTileRummyToMeld,
    moveTileRummyTile,
    returnTileRummyTile,
    sortTileRummyRack,
    undoTileRummyTurn,
    endTileRummyTurn,
    skyjoFlipCard,
    skyjoDrawPile,
    skyjoTakeDiscard,
    skyjoSwapSlot,
    skyjoDiscardHeld,
    skyjoCancelHeld,
    skyjoNextRound,
    ttrDrawPile,
    ttrTakeMarket,
    ttrDiscardCards,
    ttrTakeDiscard,
    ttrShuffleDiscard,
    ttrRefreshMarket,
    ttrSortHand,
    ttrSetPlayerColor,
    ttrScoreRoute,
    ttrAdjustScore,
    ttrUndoScore,
    ttrEndTurn,
    getJoinUrl,
  };
}
