import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '@/i18n';

const KEY = 'lumo.cookieNotice';

/**
 * One-time information, not a consent banner: Lumo only sets strictly necessary cookies (session, LinkedIn sign-in
 * state) and measures its audience without cookies, so CNIL rules require no consent. Shown once on the public pages,
 * dismissed for good (remembered in localStorage). Never shown inside the signed-in app, nor on the policy itself.
 */
export function CookieNotice() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
  });
  if (seen || pathname.startsWith('/app') || pathname === '/onboarding' || pathname === '/confidentialite') return null;
  const close = () => {
    try { localStorage.setItem(KEY, '1'); } catch {}
    setSeen(true);
  };
  return (
    <section
      aria-label={t('legal.cookieLabel')}
      className="fixed bottom-3 left-3 right-3 z-40 rounded-[12px] border border-line bg-surface p-3.5 text-[13.5px] leading-snug text-ink shadow-[0_6px_24px_-12px_rgb(0_0_0/0.35)] sm:right-auto sm:max-w-[380px]"
      style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
    >
      <p>
        {t('legal.cookieText')}{' '}
        <Link to="/confidentialite#cookies" className="link whitespace-nowrap">{t('legal.cookieMore')}</Link>
      </p>
      <div className="mt-2.5 flex justify-end">
        <button type="button" onClick={close} className="inline-flex h-11 items-center rounded-[10px] bg-ink px-4 text-[14px] font-semibold text-bg hover:opacity-90">{t('legal.cookieOk')}</button>
      </div>
    </section>
  );
}
