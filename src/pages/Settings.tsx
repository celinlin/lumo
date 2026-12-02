import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { AccountPanel, SearchPanel, WritingPanel, ApplicationsPanel, SourcesPanel, AgentPanel, PrivacyPanel } from '@/features/settings/Sections';

const SECTIONS = ['account', 'search', 'writing', 'applications', 'sources', 'agent', 'privacy'] as const;

export default function Settings() {
  const { t } = useI18n();
  const [active, setActive] = useState<string>(() => (location.hash.slice(1) && SECTIONS.includes(location.hash.slice(1) as any) ? location.hash.slice(1) : 'account'));

  useEffect(() => {
    const hash = location.hash.slice(1);
    if (hash) setTimeout(() => document.getElementById(hash)?.scrollIntoView({ block: 'start' }), 300);
    const obs = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (vis) setActive(vis.target.id);
      },
      { rootMargin: '-20% 0px -70% 0px' },
    );
    const id = setTimeout(() => SECTIONS.forEach((s) => { const el = document.getElementById(s); if (el) obs.observe(el); }), 400);
    return () => { clearTimeout(id); obs.disconnect(); };
  }, []);

  const jump = (s: string) => {
    setActive(s);
    history.replaceState(null, '', `#${s}`);
    document.getElementById(s)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 sm:px-6 md:pt-10 lg:px-10">
      <p className="eyebrow mb-2">{t('settings.eyebrow')}</p>
      <h1 className="font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] md:text-[44px]">{t('settings.title')}</h1>

      {/* Mobile: horizontal section switcher */}
      <nav aria-label={t('settings.title')} className="sticky top-14 z-20 -mx-4 mt-4 border-b border-line/60 bg-bg/90 backdrop-blur-xl md:hidden">
        <div className="flex gap-1.5 overflow-x-auto px-4 py-2.5 scrollbar-none">
          {SECTIONS.map((s) => (
            <button key={s} onClick={() => jump(s)} aria-current={active === s ? 'true' : undefined} className={clsx('shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors', active === s ? 'bg-ink text-bg' : 'bg-raised text-muted')}>
              {t(`settings.nav.${s}`)}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-6 grid gap-10 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label={t('settings.title')} className="hidden md:block">
          <ul className="sticky top-8 space-y-1">
            {SECTIONS.map((s) => (
              <li key={s}>
                <button onClick={() => jump(s)} aria-current={active === s ? 'true' : undefined} className={clsx('w-full rounded-full px-4 py-2.5 text-left text-[14px] font-semibold transition-colors', active === s ? 'bg-surface text-ink shadow-sm ring-1 ring-line/70' : 'text-muted hover:text-ink')}>
                  {t(`settings.nav.${s}`)}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 pb-10">
          <AccountPanel />
          <SearchPanel />
          <WritingPanel />
          <ApplicationsPanel />
          <SourcesPanel />
          <AgentPanel />
          <PrivacyPanel />
        </div>
      </div>
    </div>
  );
}
