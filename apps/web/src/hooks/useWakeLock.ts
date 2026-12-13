import { useEffect, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

/**
 * Keeps mobile/tablet screens awake while inside an active Zark room.
 * Automatically re-acquires the lock when returning from background/sleep
 * and retries on the first user gesture if an initial request was blocked.
 */
export function useWakeLock(enabled: boolean): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setActive(false);
      return;
    }

    const nav = navigator as unknown as NavigatorWithWakeLock;
    if (!nav.wakeLock) {
      setActive(false);
      return;
    }

    let sentinel: WakeLockSentinelLike | null = null;
    let cancelled = false;
    let inFlight = false;
    let gestureAttached = false;

    const detachGestureRetry = () => {
      if (!gestureAttached) return;
      gestureAttached = false;
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
    };

    const attachGestureRetry = () => {
      if (cancelled || gestureAttached) return;
      gestureAttached = true;
      window.addEventListener('pointerdown', handleUserGesture, { passive: true });
      window.addEventListener('keydown', handleUserGesture, { passive: true });
    };

    const requestLock = async () => {
      if (cancelled || inFlight || document.visibilityState !== 'visible') return;
      if (sentinel && !sentinel.released) return;

      inFlight = true;
      try {
        const nextSentinel = await nav.wakeLock!.request('screen');
        if (cancelled) {
          await nextSentinel.release().catch(() => {});
          return;
        }
        sentinel = nextSentinel;
        setActive(true);
        detachGestureRetry();
        nextSentinel.addEventListener('release', () => {
          if (sentinel === nextSentinel) {
            sentinel = null;
          }
          if (!cancelled) {
            setActive(false);
            attachGestureRetry();
          }
        });
      } catch {
        if (!cancelled) {
          setActive(false);
          attachGestureRetry();
        }
      } finally {
        inFlight = false;
      }
    };

    function handleUserGesture() {
      if (!sentinel || sentinel.released) {
        void requestLock();
      } else {
        detachGestureRetry();
      }
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void requestLock();
      }
    };

    attachGestureRetry();
    void requestLock();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      detachGestureRetry();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinel && !sentinel.released) {
        void sentinel.release().catch(() => {});
      }
      sentinel = null;
      setActive(false);
    };
  }, [enabled]);

  return active;
}
