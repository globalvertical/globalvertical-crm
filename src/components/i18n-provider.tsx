'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LOCALE_COOKIE, type Locale } from '@/i18n/config';
import { installI18n } from '@/i18n/runtime';

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

const I18nContext = createContext<I18nContextValue>({ locale: 'zh', setLocale: () => undefined });

export function I18nProvider({ initialLocale, children }: { initialLocale: Locale; children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  useEffect(() => {
    installI18n(initialLocale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLocale = useCallback((next: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    setLocaleState(next);
    // A full reload guarantees server-rendered pages, PDF locale and the copy
    // deck all agree on the new language (and avoids half-restored DOM).
    window.location.reload();
  }, []);

  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

/** Inline bilingual helper for strings that interpolate values at render time. */
export function useT(): (zh: string, en: string) => string {
  const { locale } = useI18n();
  return useCallback((zh: string, en: string) => (locale === 'en' ? en : zh), [locale]);
}
