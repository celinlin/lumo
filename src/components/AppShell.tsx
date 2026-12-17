import { useEffect, useState, type ReactNode } from 'react';
import { Logo } from './brand/Logo';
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
import { Kicker } from './ui';

/**
 * Exactly four spaces: Découvrir · Candidatures · Lumo · Profil.
 * Mobile: a quiet bottom bar (4 items, 64px, safe-area aware, labels always visible).
 * Desktop: a compact left sidebar — wordmark, the four spaces, Lumo's live status at the bottom.
 * Badges only carry real counts of things waiting for the user (never "new offers" noise).
 */
type CountKey = 'toReview' | 'needsYou';
const NAV: { to: string; key: string; icon: string; count?: CountKey; match: string[] }[] = [
  { to: '/app/discover', key: 'discover', icon: 'discover', match: ['discover'] },
  { to: '/app/apply', key: 'apply', icon: 'apply', count: 'toReview', match: ['apply'] },
  { to: '/app/lumo', key: 'lumo', icon: 'lumo', count: 'needsYou', match: ['lumo', 'interviews', 'activity', 'inbox', 'progress'] },
  { to: '/app/profile', key: 'profile', icon: 'profile', match: ['profile', 'studio', 'settings'] },
];

function Count({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return (
    // A count is a point with a number in it: vermillon disc, noir figure (4.93:1).
    <span className={clsx('grid h-[18px] min-w-[18px] place-items-center rounded-full bg-vermillon px-1 text-[12px] font-medium leading-none text-noir tabular', className)} aria-hidden>
      {n > 99 ? '99+' : n}
    </span>
  );
}

/** The wordmark, then Lumo's mark on its right (no point: the octopus ends the word). Name from shared/brand.ts. */
export function Wordmark({ className, mark = true }: { className?: string; mark?: boolean }) {
  return (
    <span className={clsx('inline-flex items-center gap-1.5 text-ink', className)}>
      <Logo height={22} point={!mark} />
      {mark && <AgentMark state="idle" size={30} label="" />}
    </span>
  );
}

/** Admin entry only appears when the server says this account can see the collection dashboard. */
export function useIsAdmin(enabled: boolean) {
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
  useEffect(() => {
    // Warm the other spaces' code once the current screen is idle: switching tabs is then instant.
    const ric: (cb: () => void) => number = (window as any).requestIdleCallback || ((cb: () => void) => window.setTimeout(cb, 1200));
    const id = ric(() => NAV.forEach((n) => prefetchRoute(n.to)));
    return () => { (window as any).cancelIdleCallback?.(id); };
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
  const c = me?.counts;
  const counts: Record<CountKey, number> = { toReview: c?.toReview || 0, needsYou: (c?.actionRequired || 0) + (c?.replies || 0) };
  const section = loc.pathname.split('/')[2] || 'discover';
  const activeKey = NAV.find((n) => n.match.includes(section))?.key;
  const agentState = me?.agent.state || 'idle';
  const agentText = me?.agent.text || t('common.agentIdle');
  const label = (n: (typeof NAV)[number]) => {
    const k = n.count ? counts[n.count] : 0;
    return k ? `${t(`common.${n.key}`)} (${t(`common.count_${n.count}`, { n: k })})` : t(`common.${n.key}`);
  };

  return (
    <div className="min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-[4px] focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">{t('common.skipToContent')}</a>

      {/* ── Desktop sidebar ── */}
      <aside className={clsx('fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-line bg-bg transition-[width] duration-280 ease-out md:flex', collapsed ? 'w-[76px]' : 'w-[220px]')}>
        <div className={clsx('flex h-[68px] items-center', collapsed ? 'justify-center' : 'justify-between pl-5 pr-2')}>
          <Link to="/app/lumo" aria-label={BRAND.name}>{collapsed ? <AgentMark state="idle" size={32} label="" /> : <Wordmark className="text-[24px]" />}</Link>
          {!collapsed && (
            <button onClick={toggle} aria-label={t('common.collapse')} className="grid h-10 w-10 place-items-center rounded-[4px] text-muted hover:bg-ink/[0.06] hover:text-ink">
              <Icon name="sidebar" size={17} />
            </button>
          )}
        </div>

        <nav className="mt-5 flex flex-1 flex-col gap-0.5 px-3" aria-label={t('common.menu')}>
          {NAV.map((n) => {
            const isActive = activeKey === n.key;
            return (
              <NavLink
                {...prefetchProps(n.to)}
                key={n.to}
                to={n.to}
                aria-current={isActive ? 'page' : undefined}
                aria-label={collapsed ? label(n) : undefined}
                title={collapsed ? t(`common.${n.key}`) : undefined}
                className={clsx('group relative flex h-11 items-center gap-3 rounded-[4px] px-3 text-[16px] font-medium transition-colors duration-120', isActive ? 'bg-raised text-ink' : 'text-muted hover:bg-ink/[0.04] hover:text-ink', collapsed && 'justify-center px-0')}
              >
                {/* Active selection = the point (charter § 6). */}
                {isActive && <motion.span layoutId="nav-tick" className={clsx('absolute h-1.5 w-1.5 rounded-full bg-vermillon', collapsed ? 'left-1.5 top-1/2 -mt-[3px]' : 'right-3 top-1/2 -mt-[3px]', n.count && counts[n.count] && !collapsed && 'hidden')} transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
                <Icon name={n.icon} size={20} strokeWidth={isActive ? 2 : 1.7} />
                {!collapsed && <span className="flex-1">{t(`common.${n.key}`)}</span>}
                {n.count && <Count n={counts[n.count]} className={clsx(collapsed && 'absolute right-1.5 top-1')} />}
              </NavLink>
            );
          })}
          {isAdmin && (
            <NavLink to="/app/admin" title={collapsed ? t('common.admin') : undefined}
              className={({ isActive }) => clsx('mt-6 flex h-10 items-center gap-3 rounded-[4px] px-3 text-[13px] font-medium transition-colors', isActive ? 'bg-raised text-ink' : 'text-muted hover:text-ink', collapsed && 'justify-center px-0')}>
              <Icon name="settings" size={17} />{!collapsed && t('common.admin')}
            </NavLink>
          )}
        </nav>

        <div className="border-t border-line p-3">
          {collapsed ? (
            <button onClick={toggle} aria-label={t('common.expand')} className="mx-auto grid h-10 w-10 place-items-center rounded-[4px] text-muted hover:bg-ink/[0.06] hover:text-ink">
              <Icon name="sidebar" size={17} />
            </button>
          ) : (
            <Link to="/app/lumo" className="flex items-center gap-2.5 rounded-[4px] p-2 transition-colors hover:bg-ink/[0.04]">
              <AgentMark state={agentState} size={32} label="" />
              <span className="min-w-0">
                <span className="block text-[12px] font-medium tracking-[0.005em] text-muted">{BRAND.agentName}</span>
                <span className="block truncate text-[14px] font-medium leading-snug">{agentText}</span>
              </span>
            </Link>
          )}
        </div>
      </aside>

      {/* ── Mobile top bar: wordmark + Lumo's state, nothing else ── */}
      <header className="flex h-14 items-center justify-between gap-3 px-4 md:hidden">
        <Link to="/app/lumo" aria-label={BRAND.name}><Wordmark className="text-[22px]" mark={false} /></Link>
        <Link to="/app/lumo" className="flex min-h-[44px] min-w-0 items-center gap-2 text-right" aria-label={agentText}>
          <span className="truncate text-[13px] font-medium text-muted">{agentText}</span>
          <AgentMark state={agentState} size={28} label="" />
        </Link>
      </header>

      {me?.demoMode && (
        <p className={clsx('flex items-center gap-2 border-b border-line bg-raised px-5 py-2 text-[13px] text-ink md:px-8', collapsed ? 'md:ml-[76px]' : 'md:ml-[220px]')}>
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--info))" strokeWidth="2" strokeLinecap="round" className="shrink-0"><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></svg>
          {t('common.demoBanner')}
        </p>
      )}

      <main id="main" className={clsx('pb-nav transition-[padding] duration-280', collapsed ? 'md:pl-[76px]' : 'md:pl-[220px]')}>
        {/* No exit animation: the next page mounts at once and settles in (≤ 180 ms) — never a wait between screens. */}
        <motion.div key={section} initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}>
          <Outlet />
        </motion.div>
      </main>

      {/* ── Mobile bottom bar — thumb zone, 4 items, solid ground (no glass), the point above the active item ── */}
      <nav aria-label={t('common.menu')} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg md:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-4 px-2">
          {NAV.map((n) => {
            const isActive = activeKey === n.key;
            return (
              <NavLink key={n.to} to={n.to} {...prefetchProps(n.to)} aria-current={isActive ? 'page' : undefined} aria-label={label(n)}
                className={clsx('relative flex flex-col items-center justify-center gap-1 text-[12px] font-medium transition-colors duration-120', isActive ? 'text-ink' : 'text-muted')}>
                {isActive && <motion.span layoutId="tab-tick" className="absolute top-1.5 h-1.5 w-1.5 rounded-full bg-vermillon" transition={{ type: 'spring', stiffness: 520, damping: 42 }} />}
                <span className="relative">
                  <Icon name={n.icon} size={23} strokeWidth={isActive ? 2 : 1.7} />
                  {n.count && <Count n={counts[n.count]} className="absolute -right-3 -top-1.5 ring-2 ring-bg" />}
                </span>
                <span aria-hidden>{t(`common.${n.key}`)}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

/** Standard page frame: editorial header + content. */
export function Page({ title, eyebrow, actions, children, wide, intro }: { title: ReactNode; eyebrow?: string; actions?: ReactNode; children: ReactNode; wide?: boolean; intro?: ReactNode }) {
  return (
    <div className={clsx('mx-auto w-full px-5 pt-4 md:px-8 md:pt-12 xl:px-16', wide ? 'max-w-[1440px]' : 'max-w-[1120px]')}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4 md:mb-12">
        <div className="min-w-0">
          {eyebrow && <Kicker className="mb-3">{eyebrow}</Kicker>}
          <h1 className="t-h1">{title}</h1>
          {intro && <div className="t-body-l mt-4 max-w-2xl text-muted">{intro}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}
