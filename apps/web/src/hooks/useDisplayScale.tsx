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
        className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition ${
          open || isModified
            ? 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200'
            : 'border-slate-800 bg-slate-900/80 text-slate-300 hover:border-slate-700 hover:text-white'
        }`}
        title={t.displayScale.title}
      >
        <span className="font-bold tracking-tight">Aa</span>
        <span className="hidden sm:inline">{t.displayScale.buttonLabel}</span>
        {isModified && (
          <span className="rounded bg-cyan-400/20 px-1 font-mono text-[10px] text-cyan-200">
            {Math.round(itemScale * 100)}%
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-800 bg-slate-950/95 p-4 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
            <span className="text-xs font-semibold text-white">{t.displayScale.title}</span>
            <button
              type="button"
              onClick={resetScale}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" />
              {t.displayScale.reset}
            </button>
          </div>

          <div className="mt-3 space-y-3">
            {/* Text & UI Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">{t.displayScale.textSize}</span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={textScale <= MIN_TEXT_SCALE}
                  onClick={() => stepTextScale(-1)}
                  aria-label={t.displayScale.smaller}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-cyan-400/50 disabled:opacity-35"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-mono text-xs font-semibold text-cyan-200">
                  {Math.round(textScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={textScale >= MAX_TEXT_SCALE}
                  onClick={() => stepTextScale(1)}
                  aria-label={t.displayScale.bigger}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-cyan-400/50 disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Cards & Items Size */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-300">{t.displayScale.itemSize}</span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={itemScale <= MIN_ITEM_SCALE}
                  onClick={() => stepItemScale(-1)}
                  aria-label={t.displayScale.smaller}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-violet-400/50 disabled:opacity-35"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-11 text-center font-mono text-xs font-semibold text-violet-200">
                  {Math.round(itemScale * 100)}%
                </span>
                <button
                  type="button"
                  disabled={itemScale >= MAX_ITEM_SCALE}
                  onClick={() => stepItemScale(1)}
                  aria-label={t.displayScale.bigger}
                  className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-200 hover:border-violet-400/50 disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-2 gap-1.5 border-t border-slate-800/80 pt-3">
              <button
                type="button"
                onClick={() => applyPreset(0.9, 0.85)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-white"
              >
                {t.displayScale.presetCompact}
              </button>
              <button
                type="button"
                onClick={() => applyPreset(1, 1)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-white"
              >
                {t.displayScale.presetDefault}
              </button>
              <button
                type="button"
                onClick={() => applyPreset(1.15, 1.3)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-cyan-400/40 hover:text-white"
              >
                {t.displayScale.presetLarge}
              </button>
              <button
                type="button"
                onClick={() => applyPreset(1.3, 1.65)}
                className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
              >
                {t.displayScale.presetTv}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Direct 1-tap smaller/bigger buttons mounted right on the Community Table toolbar
 * so living-room TVs and shared tablets can enlarge cards effortlessly.
 */
export function QuickItemScaleButtons() {
  const { t } = useI18n();
  const { itemScale, stepItemScale } = useDisplayScale();

  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-800 bg-slate-900/90">
      <button
        type="button"
        disabled={itemScale <= MIN_ITEM_SCALE}
        onClick={() => stepItemScale(-1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
        className="px-1.5 py-1 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
      >
        <ZoomOut className="h-3 w-3" />
      </button>
      <span className="border-x border-slate-800 px-1.5 font-mono text-[10px] font-semibold text-cyan-200">
        {Math.round(itemScale * 100)}%
      </span>
      <button
        type="button"
        disabled={itemScale >= MAX_ITEM_SCALE}
        onClick={() => stepItemScale(1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
        className="px-1.5 py-1 text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-35"
      >
        <ZoomIn className="h-3 w-3" />
      </button>
    </div>
  );
}
