import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { translate, type Locale, type TranslationKey } from '@krokommo/shared';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);
const localeKey = 'krokommo.locale';

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    return localStorage.getItem(localeKey) === 'cs' ? 'cs' : 'en';
  });

  const setLocale = useCallback((next: Locale) => {
    localStorage.setItem(localeKey, next);
    setLocaleState(next);
    document.documentElement.lang = next;
  }, []);

  const t = useCallback((key: TranslationKey, vars?: Record<string, string | number>) => {
    return translate(locale, key, vars);
  }, [locale]);

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used inside I18nProvider.');
  }
  return context;
}
