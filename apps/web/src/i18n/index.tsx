import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Globe } from 'lucide-react';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { SUPPORTED_LOCALES, type Locale, type TranslationDict } from './types';

export { SUPPORTED_LOCALES, type Locale, type TranslationDict };

const STORAGE_KEY = 'zark.locale';

const DICTIONARIES: Record<Locale, TranslationDict> = {
  en,
  de,
  es,
  fr,
};

function isSupportedLocale(value: string | null | undefined): value is Locale {
  return value === 'en' || value === 'de' || value === 'es' || value === 'fr';
}

export function detectDeviceLocale(): Locale {
  if (typeof window === 'undefined') return 'en';

  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (isSupportedLocale(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage errors in private browsing
  }

  const candidates = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const lang of candidates) {
    if (!lang) continue;
    const primary = lang.toLowerCase().split('-')[0];
    if (isSupportedLocale(primary)) {
      return primary;
    }
  }

  return 'en';
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (next: Locale) => void;
  t: TranslationDict;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => detectDeviceLocale());

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures
    }
  };

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = DICTIONARIES[locale].ux.documentTitle;
  }, [locale]);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t: DICTIONARIES[locale],
    }),
    [locale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside I18nProvider');
  }
  return ctx;
}

export function getLocalizedError(t: TranslationDict, code: string): string {
  const map = t.errors as Record<string, string>;
  return Object.prototype.hasOwnProperty.call(map, code) ? map[code]! : t.errors.CONNECTION_LOST;
}

export function LanguageSwitcher({
  variant = 'default',
}: {
  variant?: 'default' | 'compact';
} = {}) {
  const { locale, setLocale, t } = useI18n();
  const isCompact = variant === 'compact';

  return (
    <div
      className={
        isCompact
          ? 'flex w-full min-h-[48px] items-center gap-1 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-0.5 sm:inline-flex sm:w-auto sm:p-1'
          : 'inline-flex min-h-[48px] items-center gap-1 rounded-2xl border-2 border-[var(--zark-border)] bg-[var(--zark-panel-alt)] p-1'
      }
      role="group"
      aria-label={t.app.languageLabel}
    >
      <Globe
        className="ml-1.5 mr-0.5 hidden h-4 w-4 shrink-0 text-[var(--zark-accent)] sm:block"
        aria-hidden="true"
      />
      {SUPPORTED_LOCALES.map((item) => {
        const active = item.code === locale;
        return (
          <button
            key={item.code}
            type="button"
            onClick={() => setLocale(item.code)}
            title={item.nativeName}
            aria-pressed={active}
            aria-label={`${item.nativeName} (${item.shortLabel})`}
            className={`min-h-[48px] min-w-[48px] rounded-xl px-2 py-1.5 text-sm font-extrabold tracking-wide transition ${
              isCompact ? 'flex-1 sm:flex-initial' : ''
            } ${
              active
                ? 'bg-[var(--zark-accent)] text-[var(--zark-accent-text)] shadow-sm'
                : 'text-[var(--zark-text-muted)] hover:bg-black/10 hover:text-[var(--zark-text)]'
            }`}
          >
            {item.shortLabel}
          </button>
        );
      })}
    </div>
  );
}
