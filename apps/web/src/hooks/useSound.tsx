import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type SoundEffectName =
  | 'card'
  | 'flip'
  | 'shuffle'
  | 'dice'
  | 'pawn'
  | 'capture'
  | 'chip'
  | 'win'
  | 'turn'
  | 'undo'
  | 'tap';

const SOUND_STORAGE_KEY = 'zark.pref.soundEnabled';

function loadSavedSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const raw = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // Ignore
  }
  return true;
}

interface SoundContextValue {
  enabled: boolean;
  toggleSound: () => void;
  setEnabled: (next: boolean) => void;
  play: (effect: SoundEffectName) => void;
}

const SoundContext = createContext<SoundContextValue | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [enabled, setEnabledState] = useState<boolean>(() => loadSavedSoundEnabled());
  const ctxRef = useRef<AudioContext | null>(null);

  const getAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctxRef.current) {
      ctxRef.current = new AudioCtx();
    }
    if (ctxRef.current.state === 'suspended') {
      void ctxRef.current.resume().catch(() => {});
    }
    return ctxRef.current;
  }, []);

  const play = useCallback(
    (effect: SoundEffectName) => {
      if (!enabled) return;
      const ctx = getAudioContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;

        const playTone = (
          freq: number,
          startOffset: number,
          duration: number,
          type: OscillatorType,
          gainPeak: number,
          endFreq?: number,
        ) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, now + startOffset);
          if (endFreq) {
            osc.frequency.exponentialRampToValueAtTime(endFreq, now + startOffset + duration);
          }
          gain.gain.setValueAtTime(0.0001, now + startOffset);
          gain.gain.exponentialRampToValueAtTime(gainPeak, now + startOffset + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + startOffset);
          osc.stop(now + startOffset + duration + 0.02);
        };

        switch (effect) {
          case 'card':
            playTone(320, 0, 0.07, 'triangle', 0.08, 170);
            break;
          case 'flip':
            playTone(440, 0, 0.06, 'sine', 0.07, 620);
            break;
          case 'shuffle':
            playTone(260, 0, 0.05, 'triangle', 0.06, 180);
            playTone(310, 0.055, 0.05, 'triangle', 0.06, 210);
            playTone(360, 0.11, 0.06, 'triangle', 0.06, 240);
            break;
          case 'dice':
            playTone(420, 0, 0.045, 'triangle', 0.09, 260);
            playTone(540, 0.06, 0.045, 'triangle', 0.08, 310);
            playTone(470, 0.125, 0.055, 'triangle', 0.07, 290);
            break;
          case 'pawn':
            playTone(290, 0, 0.08, 'sine', 0.1, 410);
            break;
          case 'capture':
            playTone(520, 0, 0.09, 'triangle', 0.1, 210);
            playTone(210, 0.09, 0.12, 'sine', 0.09, 340);
            break;
          case 'chip':
            playTone(980, 0, 0.06, 'sine', 0.07, 1320);
            break;
          case 'turn':
            playTone(659.25, 0, 0.13, 'sine', 0.075);
            playTone(880, 0.095, 0.18, 'triangle', 0.07);
            break;
          case 'undo':
            playTone(460, 0, 0.065, 'sine', 0.07, 320);
            playTone(340, 0.055, 0.075, 'triangle', 0.06, 260);
            break;
          case 'win':
            playTone(523.25, 0, 0.18, 'triangle', 0.11); // C5
            playTone(659.25, 0.11, 0.18, 'triangle', 0.11); // E5
            playTone(783.99, 0.22, 0.22, 'triangle', 0.12); // G5
            playTone(1046.5, 0.34, 0.4, 'triangle', 0.13); // C6
            break;
          case 'tap':
          default:
            playTone(380, 0, 0.04, 'sine', 0.04, 440);
            break;
        }
      } catch {
        // Ignore audio errors on locked contexts
      }
    },
    [enabled, getAudioContext],
  );

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
    } catch {
      // Ignore
    }
  }, []);

  const toggleSound = useCallback(() => {
    setEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const value = useMemo<SoundContextValue>(
    () => ({ enabled, toggleSound, setEnabled, play }),
    [enabled, toggleSound, setEnabled, play],
  );

  return <SoundContext.Provider value={value}>{children}</SoundContext.Provider>;
}

export function useSound(): SoundContextValue {
  const ctx = useContext(SoundContext);
  if (!ctx) {
    throw new Error('useSound must be used inside SoundProvider');
  }
  return ctx;
}
