import { useEffect } from 'react';
import { useI18n } from '@/i18n';

/**
 * Per-route document title and meta description, from the legal.title.* / legal.desc.* keys, in the current language.
 * index.html keeps the home values for crawlers that do not run JavaScript and for the social previews.
 */
export function usePageMeta(key: 'home' | 'decouvrir' | 'login' | 'signup' | 'privacy' | 'terms' | 'notice' | 'notFound') {
  const { t, locale } = useI18n();
  useEffect(() => {
    document.title = t(`legal.title.${key}`);
    const desc = t(`legal.desc.${key}`);
    const meta = document.querySelector('meta[name="description"]');
    if (meta && desc !== `legal.desc.${key}`) meta.setAttribute('content', desc);
  }, [key, locale, t]);
}
