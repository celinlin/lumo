import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useT } from '@/i18n';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { prefetchProps, prefetchRoute } from '@/lib/prefetch';
import { Icon } from './Icon';
import { AgentMark } from './Agent';
import { BRAND } from '@shared/brand';

/**
 * Four spaces only: Découvrir · Candidatures · Activité · Profil.
 * Mobile: a one-hand bottom bar (labels always visible, big active state).
 * Desktop: a slim collapsible sidebar with the chunky wordmark and Lumo's live status.
 */
const NAV = [
  { to: '/app/discover', key: 'discover', icon: 'discover' },
  { to: '/app/apply', key: 'apply', icon: 'apply', count: 'toReview' as const },
  { to: '/app/activity', key: 'activity', icon: 'activity', count: 'actionRequired' as const },
  { to: '/app/profile', key: 'profile', icon: 'profile' },
];

function Count({ n, tone = 'iris' }: { n?: number; tone?: 'iris' | 'coral' }) {
  if (!n) return null;
  return (
    <span className={clsx('grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10.5px] font-bold tabular ring-2 ring-bg', tone === 'coral' ? 'bg-ink text-bg' : 'bg-accent text-on-accent')}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** The chunky lowercase wordmark + Lumo's mark. Brand name always comes from shared/brand.ts. */
export function Wordmark({ className, mark = true }: { className?: string; mark?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 font-wordmark text-[26px] leading-none tracking-[-0.01em] text-ink', className)}>
      {mark && <AgentMark state="idle" size={30} label="" />}
      <span className="-mt-0.5">{BRAND.name.toUpperCase()}</span>
    </span>
  );
}

/** Admin entry only appears when the server says this account can see the collection dashboard. */
function useIsAdmin(enabled: boolean) {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    api.get('/api/admin/overview').then(() => alive && setOk(true)).catch(() => alive && setOk(false));
    return () => { alive = false; };
  }, [enabled]);
  return ok;
}

export function AppShell() {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 6);
    on();
    window.addEventListener('scroll', on, { passive: true });
    // Warm the other spaces' code once the current screen is idle: switching tabs is then instant.
    const ric: (cb: () => void) => number = (window as any).requestIdleCallback || ((cb: () => void) => window.setTimeout(cb, 1200));
    const id = ric(() => NAV.forEach((n) => prefetchRoute(n.to)));
    return () => { window.removeEventListener('scroll', on); (window as any).cancelIdleCallback?.(id); };
  }, []);
  const t = useT();
  const { me } = useSession();
  const loc = useLocation();
  const reduce = useReducedMotion();
  const isAdmin = useIsAdmin(!!me);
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
  const agentState = me?.agent.state || 'idle';
  const agentText = me?.agent.text || t('common.agentIdle');

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{t('common.skipToContent')}</a>

      {/* ── Desktop sidebar ── */}
      <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-ink/10 bg-bg transition-[width] duration-300 ease-out md:flex', collapsed ? 'w-[78px]' : 'w-[236px]')}>
        <div className={clsx('flex h-[72px] items-center', collapsed ? 'justify-center' : 'justify-between pl-5 pr-3')}>
          <Link to="/app/discover" aria-label={BRAND.name}>{collapsed ? <AgentMark state="idle" size={34} label="" /> : <Wordmark />}</Link>
          {!collapsed && (
            <button onClick={toggle} aria-label={t('common.collapse')} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
              <Icon name="sidebar" size={18} />
            </button>
          )}
        </div>

        <nav className="mt-6 flex flex-1 flex-col gap-1 px-3" aria-label={t('common.menu')}>
          {NAV.map((n) => (
            <NavLink
              {...prefetchProps(n.to)}
              key={n.to}
              to={n.to}
              title={collapsed ? t(`common.${n.key}`) : undefined}
              className={({ isActive }) => clsx('group relative flex h-12 items-center gap-3 rounded-[14px] px-3.5 text-[15px] font-semibold transition-colors', isActive ? 'text-bg' : 'text-ink/70 hover:bg-ink/[0.05] hover:text-ink', collapsed && 'justify-center px-0')}
            >
              {({ isActive }) => (
                <>
                  {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-[14px] bg-ink" transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
                  <span className="relative"><Icon name={n.icon} size={20} strokeWidth={isActive ? 2.1 : 1.8} /></span>
                  {!collapsed && <span className="relative flex-1">{t(`common.${n.key}`)}</span>}
                  {n.count && <span className={clsx('relative', collapsed && 'absolute right-2 top-1.5')}><Count n={counts?.[n.count]} tone={n.count === 'actionRequired' ? 'coral' : 'iris'} /></span>}
                </>
              )}
            </NavLink>
          ))}
          {isAdmin && (
            <NavLink to="/app/admin" title={collapsed ? t('common.admin') : undefined}
              className={({ isActive }) => clsx('mt-4 flex h-10 items-center gap-3 rounded-[12px] px-3.5 text-[13px] font-semibold transition-colors', isActive ? 'bg-ink/[0.07] text-ink' : 'text-muted hover:text-ink', collapsed && 'justify-center px-0')}>
              <Icon name="settings" size={17} />{!collapsed && t('common.admin')}
            </NavLink>
          )}
        </nav>

        <div className="p-3">
          {collapsed ? (
            <button onClick={toggle} aria-label={t('common.expand')} className="mx-auto grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/[0.06] hover:text-ink">
              <Icon name="sidebar" size={18} />
            </button>
          ) : (
            <Link to="/app/activity" className="group flex items-center gap-3 rounded-[16px] border border-ink/12 bg-surface p-3 transition hover:border-ink/30">
              <AgentMark state={agentState} size={36} label="" />
              <span className="min-w-0">
                <span className="block font-wordmark text-[13px] leading-none text-ink/60">{BRAND.agentName.toUpperCase()}</span>
                <span className="mt-1 block truncate text-[13.5px] font-semibold">{agentText}</span>
              </span>
            </Link>
          )}
        </div>
      </aside>

      {/* ── Mobile top bar ── */}
      <header className={clsx('sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 transition-[background-color,border-color] duration-200 md:hidden', scrolled ? 'border-ink/10 bg-bg/85 backdrop-blur-md' : 'border-transparent bg-bg')}>
        <Link to="/app/discover" aria-label={BRAND.name}><Wordmark className="text-[23px]" /></Link>
        <Link to="/app/activity" className="flex max-w-[60%] items-center gap-2 rounded-full border border-ink/12 bg-surface py-1 pl-1 pr-3" aria-label={agentText}>
          <AgentMark state={agentState} size={26} label="" />
          <span className="truncate text-[12.5px] font-semibold">{agentText}</span>
        </Link>
      </header>

      {me?.demoMode && (
        <p className={clsx('border-b border-ink/10 bg-butter/70 px-4 py-1.5 text-center text-[12px] font-medium text-butter-ink dark:bg-butter/15 dark:text-butter', collapsed ? 'md:pl-[78px]' : 'md:pl-[236px]')}>
          {t('common.demoBanner')}
        </p>
      )}

      <main id="main" className={clsx('pb-[calc(96px+env(safe-area-inset-bottom))] transition-[padding] duration-300 md:pb-12', collapsed ? 'md:pl-[78px]' : 'md:pl-[236px]')}>
        {/* No exit animation: the next page mounts immediately and fades in (≤160 ms) — no waiting between screens. */}
        <motion.div key={section} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, ease: [0.2, 0.8, 0.2, 1] }}>
          <Outlet />
        </motion.div>
      </main>

      {/* ── Mobile bottom bar — thumb zone ── */}
      <nav aria-label={t('common.menu')} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-ink/10 bg-bg/95 backdrop-blur md:hidden">
        <div className="mx-auto grid max-w-md grid-cols-4 gap-1 px-3 pb-1 pt-2">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} {...prefetchProps(n.to)} className={({ isActive }) => clsx('relative flex h-[58px] flex-col items-center justify-center gap-1 rounded-[16px] text-[11.5px] font-semibold transition-colors', isActive ? 'text-ink' : 'text-ink/55')}>
              {({ isActive }) => (
                <>
                  <span className={clsx('grid h-8 w-14 place-items-center rounded-full transition-all duration-200', isActive ? 'bg-ink text-bg' : '')}>
                    <Icon name={n.icon} size={21} strokeWidth={isActive ? 2.1 : 1.8} />
                  </span>
                  {t(`common.${n.key}`)}
                  {n.count && counts?.[n.count] ? <span className="absolute right-3 top-0"><Count n={counts[n.count]} tone={n.count === 'actionRequired' ? 'coral' : 'iris'} /></span> : null}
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
    <div className={clsx('mx-auto w-full px-4 pt-6 sm:px-6 md:pt-12 lg:px-12', wide ? 'max-w-7xl' : 'max-w-5xl')}>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4 md:mb-10">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-2.5">{eyebrow}</p>}
          <h1 className="font-display text-[34px] font-extrabold leading-[0.98] tracking-[-0.005em] md:text-[52px]">{title}</h1>
          {intro && <div className="mt-3 max-w-2xl text-[15.5px] leading-relaxed text-muted">{intro}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
