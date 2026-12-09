import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Minus, Plus, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from '../i18n';

const TEXT_SCALE_KEY = 'zark.pref.textScale';
const ITEM_SCALE_KEY = 'zark.pref.itemScale';

export const MIN_TEXT_SCALE = 0.85;
export const MAX_TEXT_SCALE = 1.6;
export const TEXT_SCALE_STEP = 0.1;

export const MIN_ITEM_SCALE = 0.75;
export const MAX_ITEM_SCALE = 2.0;
export const ITEM_SCALE_STEP = 0.15;

function clampRound(value: number, min: number, max: number): number {
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

function loadNumber(key: string, fallback: number, min: number, max: number): number {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number.parseFloat(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return clampRound(parsed, min, max);
  } catch {
    return fallback;
  }
}

interface DisplayScaleContextValue {
  textScale: number;
  itemScale: number;
  setTextScale: (scale: number) => void;
  setItemScale: (scale: number) => void;
  stepTextScale: (dir: 1 | -1) => void;
  stepItemScale: (dir: 1 | -1) => void;
  applyPreset: (text: number, item: number) => void;
  resetScale: () => void;
}

const DisplayScaleContext = createContext<DisplayScaleContextValue | null>(null);

export function DisplayScaleProvider({ children }: { children: ReactNode }) {
  const [textScale, setTextScaleState] = useState<number>(() =>
    loadNumber(TEXT_SCALE_KEY, 1, MIN_TEXT_SCALE, MAX_TEXT_SCALE),
  );
  const [itemScale, setItemScaleState] = useState<number>(() =>
    loadNumber(ITEM_SCALE_KEY, 1, MIN_ITEM_SCALE, MAX_ITEM_SCALE),
  );

  const setTextScale = useCallback((next: number) => {
    const clamped = clampRound(next, MIN_TEXT_SCALE, MAX_TEXT_SCALE);
    setTextScaleState(clamped);
    try {
      window.localStorage.setItem(TEXT_SCALE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setItemScale = useCallback((next: number) => {
    const clamped = clampRound(next, MIN_ITEM_SCALE, MAX_ITEM_SCALE);
    setItemScaleState(clamped);
    try {
      window.localStorage.setItem(ITEM_SCALE_KEY, String(clamped));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const stepTextScale = useCallback(
    (dir: 1 | -1) => {
      setTextScaleState((prev) => {
        const next = clampRound(prev + dir * TEXT_SCALE_STEP, MIN_TEXT_SCALE, MAX_TEXT_SCALE);
        try {
          window.localStorage.setItem(TEXT_SCALE_KEY, String(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [],
  );

  const stepItemScale = useCallback(
    (dir: 1 | -1) => {
      setItemScaleState((prev) => {
        const next = clampRound(prev + dir * ITEM_SCALE_STEP, MIN_ITEM_SCALE, MAX_ITEM_SCALE);
        try {
          window.localStorage.setItem(ITEM_SCALE_KEY, String(next));
        } catch {
          // Ignore
        }
        return next;
      });
    },
    [],
  );

  const applyPreset = useCallback(
    (text: number, item: number) => {
      setTextScale(text);
      setItemScale(item);
    },
    [setItemScale, setTextScale],
  );

  const resetScale = useCallback(() => {
    applyPreset(1, 1);
  }, [applyPreset]);

  // Apply root rem scaling cleanly so all Tailwind text/UI scales smoothly per device
  useEffect(() => {
    document.documentElement.style.fontSize = `${(textScale * 16).toFixed(2)}px`;
  }, [textScale]);

  const value = useMemo<DisplayScaleContextValue>(
    () => ({
      textScale,
      itemScale,
      setTextScale,
      setItemScale,
      stepTextScale,
      stepItemScale,
      applyPreset,
      resetScale,
    }),
    [
      applyPreset,
      itemScale,
      resetScale,
      setItemScale,
      setTextScale,
      stepItemScale,
      stepTextScale,
      textScale,
    ],
  );

  return <DisplayScaleContext.Provider value={value}>{children}</DisplayScaleContext.Provider>;
}

export function useDisplayScale(): DisplayScaleContextValue {
  const ctx = useContext(DisplayScaleContext);
  if (!ctx) {
    throw new Error('useDisplayScale must be used inside DisplayScaleProvider');
  }
  return ctx;
}

/**
 * Global header popover button allowing any device (phone, tablet, TV) to adjust
 * text size and tabletop item/card size independently or via presets.
 */
export function DisplayScaleControl() {
  const { t } = useI18n();
  const {
    textScale,
    itemScale,
    stepTextScale,
    stepItemScale,
    applyPreset,
    resetScale,
  } = useDisplayScale();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  const isModified = textScale !== 1 || itemScale !== 1;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`btn-tactile inline-flex min-h-[48px] items-center gap-2 rounded-2xl border-2 px-3.5 py-2 text-sm font-bold transition ${
          open || isModified
            ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
            : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)] hover:border-[var(--zark-accent)]'
        }`}
        title={t.displayScale.title}
      >
        <span className="font-display text-base font-bold text-[var(--zark-accent)]">Aa</span>
        <span className="hidden sm:inline">{t.displayScale.buttonLabel}</span>
        {isModified && (
          <span className="rounded-lg bg-[var(--zark-accent)] px-1.5 py-0.5 font-mono text-xs font-extrabold text-[var(--zark-accent-text)]">
            {Math.round(itemScale * 100)}%
          </span>
        )}
      </button>

      {open && (
        <div className="zark-panel absolute right-0 top-full z-50 mt-2 w-80 rounded-3xl border-2 p-5 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-[var(--zark-border)] pb-3">
            <span className="font-display text-base font-bold text-[var(--zark-text)]">
              {t.displayScale.title}
            </span>
            <button
              type="button"
              onClick={resetScale}
              className="btn-tactile inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-1 text-xs font-bold text-[var(--zark-text-muted)] hover:text-[var(--zark-text)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.displayScale.reset}
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {/* Text & UI Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--zark-text)]">
                {t.displayScale.textSize}
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={textScale <= MIN_TEXT_SCALE}
                  onClick={() => stepTextScale(-1)}
                  aria-label={t.displayScale.smaller}
                  className="btn-tactile btn-tactile-surface flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-14 text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-accent)]">
                  {Math.round(textScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={textScale >= MAX_TEXT_SCALE}
                  onClick={() => stepTextScale(1)}
                  aria-label={t.displayScale.bigger}
                  className="btn-tactile btn-tactile-surface flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Cards & Items Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--zark-text)]">
                {t.displayScale.itemSize}
              </span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  disabled={itemScale <= MIN_ITEM_SCALE}
                  onClick={() => stepItemScale(-1)}
                  aria-label={t.displayScale.smaller}
                  className="btn-tactile btn-tactile-surface flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Minus className="h-5 w-5" />
                </button>
                <span className="w-14 text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-secondary)]">
                  {Math.round(itemScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={itemScale >= MAX_ITEM_SCALE}
                  onClick={() => stepItemScale(1)}
                  aria-label={t.displayScale.bigger}
                  className="btn-tactile btn-tactile-surface flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-35"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-2 gap-2 border-t border-[var(--zark-border)] pt-3">
              {[
                { label: t.displayScale.presetCompact, text: 0.95, item: 0.9 },
                { label: t.displayScale.presetDefault, text: 1, item: 1 },
                { label: t.displayScale.presetLarge, text: 1.15, item: 1.3 },
                { label: t.displayScale.presetTv, text: 1.3, item: 1.65 },
              ].map((preset) => {
                const isActive =
                  Math.abs(textScale - preset.text) < 0.01 &&
                  Math.abs(itemScale - preset.item) < 0.01;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset.text, preset.item)}
                    className={`btn-tactile min-h-[44px] rounded-xl px-3 py-2 text-sm font-extrabold ${
                      isActive ? 'btn-tactile-gold' : 'btn-tactile-surface'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Direct 1-tap smaller/bigger buttons mounted right on the Community Table toolbar
 * so living-room TVs, elders, and shared tablets can enlarge cards effortlessly.
 */
export function QuickItemScaleButtons() {
  const { t } = useI18n();
  const { itemScale, stepItemScale } = useDisplayScale();

  return (
    <div className="inline-flex min-h-[48px] items-center overflow-hidden rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)]">
      <button
        type="button"
        disabled={itemScale <= MIN_ITEM_SCALE}
        onClick={() => stepItemScale(-1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
        aria-label={t.displayScale.smaller}
        className="flex h-11 w-11 items-center justify-center text-[var(--zark-text)] transition hover:bg-black/15 disabled:opacity-35"
      >
        <ZoomOut className="h-5 w-5" />
      </button>
      <span className="border-x border-[var(--zark-border)] px-2.5 font-mono text-sm font-extrabold tabular-nums text-[var(--zark-accent)]">
        {Math.round(itemScale * 100)}%
      </span>
      <button
        type="button"
        disabled={itemScale >= MAX_ITEM_SCALE}
        onClick={() => stepItemScale(1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
        aria-label={t.displayScale.bigger}
        className="flex h-11 w-11 items-center justify-center text-[var(--zark-text)] transition hover:bg-black/15 disabled:opacity-35"
      >
        <ZoomIn className="h-5 w-5" />
      </button>
    </div>
  );
}
