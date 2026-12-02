import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { useI18n } from '@/i18n';
import { AccountPanel, SearchPanel, WritingPanel, ApplicationsPanel, SourcesPanel, AgentPanel, PrivacyPanel } from '@/features/settings/Sections';

const SECTIONS = ['account', 'search', 'writing', 'applications', 'agent', 'sources', 'privacy'] as const;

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
      <Link to="/app/profile" className="mb-4 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink"><Icon name="arrowLeft" size={16} /> {t('settings.backProfile')}</Link>
      <h1 className="font-display text-[40px] font-extrabold leading-[0.98] tracking-[-0.005em] md:text-[60px]">{t('settings.titleA')} <span className="font-serif font-medium italic text-accent-ink">{t('settings.titleB')}</span></h1>

      {/* Mobile: horizontal section switcher */}
      <nav aria-label={t('settings.title')} className="sticky top-14 z-20 -mx-4 mt-5 border-b border-ink/10 bg-bg/95 backdrop-blur-md sm:-mx-6 md:top-0 lg:hidden">
        <div className="flex gap-1.5 overflow-x-auto px-4 py-2.5 scrollbar-none">
          {SECTIONS.map((s) => (
            <button key={s} onClick={() => jump(s)} aria-current={active === s ? 'true' : undefined} className={clsx('shrink-0 rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors', active === s ? 'bg-ink text-bg' : 'text-muted')}>
              {t(`settings.nav.${s}`)}
            </button>
          ))}
        </div>
      </nav>

      <div className="mt-8 grid gap-12 lg:grid-cols-[210px_minmax(0,1fr)]">
        <nav aria-label={t('settings.title')} className="hidden lg:block">
          <ul className="sticky top-8 space-y-1">
            {SECTIONS.map((s) => (
              <li key={s}>
                <button onClick={() => jump(s)} aria-current={active === s ? 'true' : undefined} className={clsx('flex w-full items-center gap-3 border-l-2 py-2 pl-4 text-left text-[14.5px] font-semibold transition-colors', active === s ? 'border-accent text-ink' : 'border-transparent text-muted hover:text-ink')}>
                  <span className="font-display text-[11px] tabular text-accent-ink/80">{String(SECTIONS.indexOf(s) + 1).padStart(2, '0')}</span>{t(`settings.nav.${s}`)}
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
          <AgentPanel />
          <SourcesPanel />
          <PrivacyPanel />
        </div>
      </div>
    </div>
  );
}
