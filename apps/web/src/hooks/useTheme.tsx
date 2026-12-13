import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { MoonStar, Sun, Trees } from 'lucide-react';
import { useI18n } from '../i18n';

export type ZarkThemeId = 'walnut' | 'sunlit' | 'midnight';

export const ZARK_THEMES: readonly ZarkThemeId[] = ['walnut', 'sunlit', 'midnight'] as const;

const THEME_STORAGE_KEY = 'zark.pref.theme';

function loadSavedTheme(): ZarkThemeId {
  if (typeof window === 'undefined') return 'walnut';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'walnut' || saved === 'sunlit' || saved === 'midnight') {
      return saved;
    }
  } catch {
    // Ignore storage failures
  }
  return 'walnut';
}

interface ThemeContextValue {
  theme: ZarkThemeId;
  setTheme: (next: ZarkThemeId) => void;
  cycleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ZarkThemeId>(() => loadSavedTheme());

  const setTheme = useCallback((next: ZarkThemeId) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const cycleTheme = useCallback(() => {
    setThemeState((prev) => {
      const idx = ZARK_THEMES.indexOf(prev);
      const next = ZARK_THEMES[(idx + 1) % ZARK_THEMES.length]!;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    if (theme === 'sunlit') {
      root.classList.remove('dark');
    } else {
      root.classList.add('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme === 'sunlit' ? '#f5ede0' : theme === 'midnight' ? '#0f172a' : '#1b1410',
      );
    }
  }, [theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ theme, setTheme, cycleTheme }),
    [theme, setTheme, cycleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}

const THEME_PREVIEW: Record<ZarkThemeId, { swatch: string; rim: string; iconColor: string }> = {
  walnut: {
    swatch: 'linear-gradient(135deg, #165940 0%, #0f3d2b 60%, #4e3524 100%)',
    rim: '#f59e0b',
    iconColor: '#fef3c7',
  },
  sunlit: {
    swatch: 'linear-gradient(135deg, #fbf6ec 0%, #ebd8bc 60%, #d4a373 100%)',
    rim: '#d97706',
    iconColor: '#78350f',
  },
  midnight: {
    swatch: 'linear-gradient(135deg, #1b2a4a 0%, #10192f 60%, #312e81 100%)',
    rim: '#fbbf24',
    iconColor: '#fde68a',
  },
};

export function ThemePickerGrid() {
  const { theme, setTheme } = useTheme();
  const { t } = useI18n();

  const renderIcon = (id: ZarkThemeId) => {
    if (id === 'walnut') return <Trees className="h-5 w-5" />;
    if (id === 'sunlit') return <Sun className="h-5 w-5" />;
    return <MoonStar className="h-5 w-5" />;
  };

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
      {ZARK_THEMES.map((id) => {
        const active = theme === id;
        const preview = THEME_PREVIEW[id];
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => setTheme(id)}
            className={`btn-tactile flex min-h-[60px] items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition ${
              active
                ? 'border-[var(--zark-accent)] bg-[var(--zark-accent-soft)] text-[var(--zark-text)] ring-2 ring-[var(--zark-accent)]/35'
                : 'border-[var(--zark-border)] bg-[var(--zark-panel-alt)] text-[var(--zark-text)] hover:border-[var(--zark-accent)]/60'
            }`}
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 shadow-md"
              style={{
                background: preview.swatch,
                borderColor: preview.rim,
                color: preview.iconColor,
              }}
            >
              {renderIcon(id)}
            </span>
            <span className="text-sm font-bold leading-tight">{t.themes[id]}</span>
          </button>
        );
      })}
    </div>
  );
}
