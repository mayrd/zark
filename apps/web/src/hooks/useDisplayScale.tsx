import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Minus, Plus, RotateCcw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from '../i18n';

const TEXT_SCALE_KEY = 'zark.pref.textScale';
const ITEM_SCALE_KEY = 'zark.pref.itemScale';
const SHEET_MEDIA_QUERY = '(max-width: 767px), (max-height: 460px)';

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

interface DesktopPopoverLayout {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
}

function computeDesktopPopoverLayout(triggerEl: HTMLElement | null): DesktopPopoverLayout {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const margin = 12;
  const width = Math.min(384, Math.max(280, vw - margin * 2));

  if (!triggerEl) {
    return {
      left: Math.max(margin, vw - width - margin),
      top: margin,
      width,
      maxHeight: Math.max(200, Math.min(vh - margin * 2, Math.floor(vh * 0.85))),
    };
  }

  const triggerRect = triggerEl.getBoundingClientRect();
  const left = Math.max(margin, Math.min(triggerRect.right - width, vw - width - margin));
  const preferredTop = Math.max(margin, triggerRect.bottom + 8);
  const availableBelow = vh - preferredTop - margin;

  let top: number;
  let maxHeight: number;

  if (availableBelow < 220 && triggerRect.top - 20 > availableBelow) {
    top = margin;
    maxHeight = Math.max(200, vh - margin * 2);
  } else {
    top = Math.min(preferredTop, Math.max(margin, vh - 200 - margin));
    maxHeight = Math.max(200, Math.min(vh - top - margin, Math.floor(vh * 0.85)));
  }

  return { left, top, width, maxHeight };
}

/**
 * Global header or inline tabletop control allowing any device (phone, tablet, TV) to adjust
 * text size and tabletop item/card size independently or via presets.
 */
export function DisplayScaleControl({
  variant = 'header',
}: {
  variant?: 'header' | 'inline';
} = {}) {
  const { t } = useI18n();
  const titleId = useId();
  const {
    textScale,
    itemScale,
    stepTextScale,
    stepItemScale,
    applyPreset,
    resetScale,
  } = useDisplayScale();
  const [open, setOpen] = useState(false);
  const [isSheetViewport, setIsSheetViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(SHEET_MEDIA_QUERY).matches : false,
  );
  const [popoverLayout, setPopoverLayout] = useState<DesktopPopoverLayout>(() =>
    computeDesktopPopoverLayout(null),
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mql = window.matchMedia(SHEET_MEDIA_QUERY);
    const sync = () => setIsSheetViewport(mql.matches);
    sync();
    mql.addEventListener('change', sync);
    return () => mql.removeEventListener('change', sync);
  }, []);

  useLayoutEffect(() => {
    if (!open || isSheetViewport || typeof window === 'undefined') return;
    const updatePosition = () => {
      setPopoverLayout(computeDesktopPopoverLayout(containerRef.current));
    };
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, isSheetViewport, textScale, itemScale]);

  useEffect(() => {
    if (!open) return;

    const isOutside = (target: EventTarget | null): boolean => {
      if (!(target instanceof Node)) return false;
      const inTrigger = containerRef.current?.contains(target) ?? false;
      const inDialog = dialogRef.current?.contains(target) ?? false;
      return !inTrigger && !inDialog;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isOutside(e.target)) {
        setOpen(false);
      }
    };

    const onClickCapture = (e: MouseEvent) => {
      if (isOutside(e.target)) {
        setOpen(false);
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (isOutside(e.target)) {
        setOpen(false);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('focusin', onFocusIn);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('focusin', onFocusIn);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const handleToggleOpen = () => {
    const next = !open;
    if (next && !isSheetViewport) {
      setPopoverLayout(computeDesktopPopoverLayout(containerRef.current));
    }
    setOpen(next);
  };

  const isModified = textScale !== 1 || itemScale !== 1;
  const isInline = variant === 'inline';
  const compactInline = isInline && textScale > 1.0;

  const panelBody = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zark-border)] pb-3">
        <h2
          id={titleId}
          className="font-display min-w-0 flex-1 text-base font-bold leading-snug text-[var(--zark-text)]"
        >
          {t.displayScale.title}
        </h2>
        <div className="inline-flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={resetScale}
            className="btn-tactile inline-flex min-h-[48px] items-center gap-1.5 rounded-xl border border-[var(--zark-border)] bg-[var(--zark-panel-alt)] px-3 py-1.5 text-xs font-bold text-[var(--zark-text-muted)] hover:text-[var(--zark-text)]"
          >
            <RotateCcw className="h-4 w-4 shrink-0" />
            <span>{t.displayScale.reset}</span>
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t.ux.closeDialog}
            className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        {/* Text & UI Size */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-[var(--zark-text)]">
            {t.displayScale.textSize}
          </span>
          <div className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={textScale <= MIN_TEXT_SCALE}
              onClick={() => stepTextScale(-1)}
              aria-label={`${t.displayScale.textSize}: ${t.displayScale.smaller}`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-accent)]">
              {Math.round(textScale * 100)}%
            </span>
            <button
              type="button"
              disabled={textScale >= MAX_TEXT_SCALE}
              onClick={() => stepTextScale(1)}
              aria-label={`${t.displayScale.textSize}: ${t.displayScale.bigger}`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
            >
              <Plus className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Cards & Items Size */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-[var(--zark-text)]">
            {t.displayScale.itemSize}
          </span>
          <div className="inline-flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              disabled={itemScale <= MIN_ITEM_SCALE}
              onClick={() => stepItemScale(-1)}
              aria-label={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
            >
              <Minus className="h-5 w-5" />
            </button>
            <span className="min-w-[56px] text-center font-mono text-sm font-extrabold tabular-nums text-[var(--zark-secondary)]">
              {Math.round(itemScale * 100)}%
            </span>
            <button
              type="button"
              disabled={itemScale >= MAX_ITEM_SCALE}
              onClick={() => stepItemScale(1)}
              aria-label={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
              className="btn-tactile btn-tactile-surface flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl disabled:opacity-35"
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
                aria-pressed={isActive}
                onClick={() => applyPreset(preset.text, preset.item)}
                className={`btn-tactile min-h-[48px] rounded-xl px-3 py-2 text-sm font-extrabold leading-tight ${
                  isActive ? 'btn-tactile-gold' : 'btn-tactile-surface'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t.displayScale.title}
        className={`btn-tactile inline-flex min-h-[48px] min-w-[48px] items-center justify-center border-2 font-bold transition ${
          compactInline
            ? 'gap-[6px] rounded-[14px] px-[8px] py-[4px] text-[16px]'
            : isInline
              ? 'gap-1.5 rounded-2xl px-2.5 py-2 text-sm sm:px-3'
              : 'gap-1.5 rounded-2xl px-2.5 py-2 text-sm sm:px-3.5'
        } ${
          open || isModified
            ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)]'
            : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)] hover:border-[var(--zark-accent)]'
        }`}
        title={t.displayScale.title}
      >
        <span
          className={`font-display font-bold text-[var(--zark-accent)] ${
            compactInline ? 'text-[18px] leading-none' : 'text-base'
          }`}
        >
          Aa
        </span>
        {!isInline && <span className="hidden sm:inline">{t.displayScale.buttonLabel}</span>}
        {isModified && (
          <span
            className={`rounded-lg bg-[var(--zark-accent)] font-mono font-extrabold text-[var(--zark-accent-text)] ${
              compactInline ? 'px-[6px] py-[2px] text-[13px] leading-none' : 'px-1.5 py-0.5 text-xs'
            }`}
          >
            {Math.round(itemScale * 100)}%
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        (isSheetViewport
          ? createPortal(
              <>
                <div
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                  onClick={() => setOpen(false)}
                  aria-hidden="true"
                />
                <div
                  ref={dialogRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby={titleId}
                  onClick={(e) => e.stopPropagation()}
                  style={{
                    width:
                      'min(28rem, calc(100vw - 24px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px)))',
                    maxHeight:
                      'min(90dvh, calc(100dvh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)))',
                  }}
                  className="zark-panel fixed left-1/2 bottom-[calc(env(safe-area-inset-bottom,0px)+12px)] z-50 mx-auto w-full max-w-md -translate-x-1/2 max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl border-2 p-4 backdrop-blur-md sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:p-5"
                >
                  {panelBody}
                </div>
              </>,
              document.body,
            )
          : createPortal(
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  left: `${popoverLayout.left}px`,
                  top: `${popoverLayout.top}px`,
                  width: `${popoverLayout.width}px`,
                  maxWidth: 'calc(100vw - 24px)',
                  maxHeight: `${popoverLayout.maxHeight}px`,
                }}
                className="zark-panel z-50 overflow-y-auto overscroll-contain rounded-3xl border-2 p-5 backdrop-blur-md"
              >
                {panelBody}
              </div>,
              document.body,
            ))}
    </div>
  );
}

/**
 * Direct 1-tap smaller/bigger buttons mounted right on the Community Table toolbar
 * so living-room TVs, elders, and shared tablets can enlarge cards effortlessly.
 */
export function QuickItemScaleButtons() {
  const { t } = useI18n();
  const { textScale, itemScale, stepItemScale } = useDisplayScale();
  const compactHighScale = textScale > 1.0;

  return (
    <div
      className={`inline-flex min-h-[48px] items-center overflow-hidden border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] ${
        compactHighScale ? 'rounded-[14px]' : 'rounded-2xl'
      }`}
    >
      <button
        type="button"
        disabled={itemScale <= MIN_ITEM_SCALE}
        onClick={() => stepItemScale(-1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
        aria-label={`${t.displayScale.itemSize}: ${t.displayScale.smaller}`}
        className="flex min-h-[48px] min-w-[48px] items-center justify-center text-[var(--zark-text)] transition hover:bg-black/15 disabled:opacity-35"
      >
        <ZoomOut className={compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} />
      </button>
      <span
        className={`border-x border-[var(--zark-border)] font-mono font-extrabold tabular-nums text-[var(--zark-accent)] ${
          compactHighScale ? 'px-[8px] text-[16px] leading-none' : 'px-2.5 text-sm'
        }`}
      >
        {Math.round(itemScale * 100)}%
      </span>
      <button
        type="button"
        disabled={itemScale >= MAX_ITEM_SCALE}
        onClick={() => stepItemScale(1)}
        title={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
        aria-label={`${t.displayScale.itemSize}: ${t.displayScale.bigger}`}
        className="flex min-h-[48px] min-w-[48px] items-center justify-center text-[var(--zark-text)] transition hover:bg-black/15 disabled:opacity-35"
      >
        <ZoomIn className={compactHighScale ? 'h-[20px] w-[20px]' : 'h-5 w-5'} />
      </button>
    </div>
  );
}
