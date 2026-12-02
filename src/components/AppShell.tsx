import { useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { useSession } from '@/lib/session';
import { Icon } from './Icon';
import { AgentMark } from './Agent';
import { BRAND } from '@shared/brand';

const NAV = [
  { to: '/app/discover', key: 'discover', icon: 'discover' },
  { to: '/app/apply', key: 'apply', icon: 'apply', count: 'toReview' as const },
  { to: '/app/activity', key: 'activity', icon: 'activity', count: 'actionRequired' as const },
  { to: '/app/progress', key: 'progress', icon: 'progress' },
  { to: '/app/profile', key: 'profile', icon: 'profile' },
];

function Count({ n, tone = 'iris' }: { n?: number; tone?: 'iris' | 'coral' }) {
  if (!n) return null;
  return <span className={clsx('grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold tabular', tone === 'coral' ? 'bg-coral text-coral-ink' : 'bg-iris text-white')}>{n > 99 ? '99+' : n}</span>;
}

export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={clsx('inline-flex items-center gap-2 font-display text-[19px] font-extrabold tracking-tight', className)}>
      <AgentMark state="idle" size={26} label={BRAND.name} />
      {BRAND.name}
    </span>
  );
}

export function AppShell() {
  const t = useT();
  const { me } = useSession();
  const loc = useLocation();
  const reduce = useReducedMotion();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('lumo.sidebar') === '1'; } catch { return false; }
  });
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem('lumo.sidebar', c ? '0' : '1'); } catch {}
      return !c;
    });
  };
  const counts = me?.counts;
  const section = loc.pathname.split('/')[2] || 'discover';

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{t('common.skipToContent')}</a>

      {/* Desktop sidebar — minimal, collapsible */}
      <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line/70 bg-bg/80 backdrop-blur-xl transition-[width] duration-300 ease-out md:flex', collapsed ? 'w-[76px]' : 'w-[232px]')}>
        <div className={clsx('flex h-16 items-center', collapsed ? 'justify-center' : 'justify-between pl-5 pr-3')}>
          <Link to="/app/discover" aria-label={BRAND.name}>{collapsed ? <AgentMark state={me?.agent.state || 'idle'} size={30} /> : <Wordmark />}</Link>
          {!collapsed && (
            <button onClick={toggle} aria-label={t('common.collapse')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink">
              <Icon name="sidebar" size={18} />
            </button>
          )}
        </div>
        <nav className="mt-4 flex flex-1 flex-col gap-1 px-3" aria-label="Main">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              title={collapsed ? t(`common.${n.key}`) : undefined}
              className={({ isActive }) => clsx('group relative flex h-11 items-center gap-3 rounded-full px-3.5 text-[14.5px] font-semibold transition-colors', isActive ? 'text-ink' : 'text-muted hover:text-ink', collapsed && 'justify-center px-0')}
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-surface shadow-sm ring-1 ring-line/70" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                  <span className="relative"><Icon name={n.icon} size={20} /></span>
                  {!collapsed && <span className="relative flex-1">{t(`common.${n.key}`)}</span>}
                  {n.count && <span className={clsx('relative', collapsed && 'absolute right-2 top-1')}><Count n={counts?.[n.count]} tone={n.count === 'actionRequired' ? 'coral' : 'iris'} /></span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="p-3">
          {collapsed ? (
            <button onClick={toggle} aria-label={t('common.expand')} className="mx-auto grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/5 hover:text-ink">
              <Icon name="sidebar" size={18} />
            </button>
          ) : (
            <Link to="/app/activity" className="flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-line/70 transition hover:ring-ink/20">
              <AgentMark state={me?.agent.state || 'idle'} size={34} />
              <span className="min-w-0">
                <span className="block text-[12px] font-semibold uppercase tracking-wider text-muted">{BRAND.agentName}</span>
                <span className="block truncate text-[13px] font-semibold">{me?.agent.text || t('common.agentIdle')}</span>
              </span>
            </Link>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line/60 bg-bg/85 px-4 backdrop-blur-xl md:hidden">
        <Link to="/app/discover"><Wordmark className="text-[17px]" /></Link>
        <Link to="/app/activity" className="flex items-center gap-2 rounded-full py-1 pl-1 pr-3 ring-1 ring-line" aria-label={me?.agent.text}>
          <AgentMark state={me?.agent.state || 'idle'} size={24} label="" />
          <span className="max-w-[140px] truncate text-[12px] font-semibold">{me?.agent.text || t('common.agentIdle')}</span>
        </Link>
      </header>

      {me?.demoMode && (
        <div className={clsx('border-b border-line/60 bg-lime/60 px-4 py-1.5 text-center text-[12px] font-medium text-lime-ink dark:bg-lavender dark:text-ink', collapsed ? 'md:pl-[76px]' : 'md:pl-[232px]')}>{t('common.demoBanner')}</div>
      )}

      <main id="main" className={clsx('pb-[calc(88px+env(safe-area-inset-bottom))] transition-[padding] duration-300 md:pb-10', collapsed ? 'md:pl-[76px]' : 'md:pl-[232px]')}>
        <AnimatePresence mode="wait">
          <motion.div key={section} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Mobile bottom navigation — thumb zone */}
      <nav aria-label="Main" className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line/60 bg-bg/90 backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => clsx('relative flex h-14 flex-col items-center justify-center gap-1 rounded-2xl text-[10.5px] font-semibold transition-colors', isActive ? 'text-ink' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <span className={clsx('grid h-8 w-12 place-items-center rounded-full transition-colors', isActive && 'bg-lavender text-iris-ink')}>
                    <Icon name={n.icon} size={21} strokeWidth={isActive ? 2.1 : 1.8} />
                  </span>
                  {t(`common.${n.key}`)}
                  {n.count && counts?.[n.count] ? <span className="absolute right-3 top-1"><Count n={counts[n.count]} tone={n.count === 'actionRequired' ? 'coral' : 'iris'} /></span> : null}
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

/** Standard page frame: editorial header + content. */
export function Page({ title, eyebrow, actions, children, wide, intro }: { title: ReactNode; eyebrow?: string; actions?: ReactNode; children: ReactNode; wide?: boolean; intro?: ReactNode }) {
  return (
    <div className={clsx('mx-auto w-full px-4 pt-6 sm:px-6 md:pt-10 lg:px-10', wide ? 'max-w-7xl' : 'max-w-5xl')}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 md:mb-8">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h1 className="font-display text-[32px] font-extrabold leading-[1.02] tracking-[-0.03em] md:text-[44px]">{title}</h1>
          {intro && <div className="mt-2 max-w-2xl text-[15px] text-muted">{intro}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
