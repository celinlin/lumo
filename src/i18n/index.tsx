import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Locale } from '@shared/types';
import { BRAND } from '@shared/brand';

/**
 * Bilingual FR/EN. Each product area owns one dictionary file in ./locales/<area>.ts
 * exporting `{ fr: {...}, en: {...} }` with identical keys. Keys are namespaced "area.key".
 * Interpolation: t('discover.count', { n: 12 }) with "{n}" in the string; {brand} is always available.
 */
const modules = import.meta.glob('./locales/*.ts', { eager: true }) as Record<string, { default: { fr: Record<string, string>; en: Record<string, string> } }>;

const dict: Record<Locale, Record<string, string>> = { fr: {}, en: {} };
for (const [path, mod] of Object.entries(modules)) {
  const ns = path.split('/').pop()!.replace('.ts', '');
  for (const loc of ['fr', 'en'] as Locale[]) for (const [k, v] of Object.entries(mod.default[loc] || {})) dict[loc][`${ns}.${k}`] = v;
}

type Ctx = { locale: Locale; setLocale: (l: Locale) => void; t: (key: string, vars?: Record<string, string | number>) => string };
const I18nCtx = createContext<Ctx | null>(null);

function initial(): Locale {
  try {
    const s = localStorage.getItem('lumo.locale');
    if (s === 'fr' || s === 'en') return s;
  } catch {}
  return navigator.language?.startsWith('fr') ? 'fr' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initial);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try { localStorage.setItem('lumo.locale', l); } catch {}
  }, []);
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      let s = dict[locale][key] ?? dict.fr[key] ?? key;
      const all = { brand: BRAND.name, agent: BRAND.agentName, ...(vars || {}) };
      for (const [k, v] of Object.entries(all)) s = s.split(`{${k}}`).join(String(v));
      return s;
    },
    [locale],
  );
  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nCtx.Provider value={value}>{children}</I18nCtx.Provider>;
}

export function useI18n() {
  const c = useContext(I18nCtx);
  if (!c) throw new Error('I18nProvider missing');
  return c;
}
export const useT = () => useI18n().t;
