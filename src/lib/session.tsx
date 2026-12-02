import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from './api';
import type { AgentState } from '@/components/Agent';
import { useI18n } from '@/i18n';

export interface Me {
  user: { id: string; email: string; name: string; locale: 'fr' | 'en'; theme: 'system' | 'light' | 'dark'; isDemo: boolean };
  onboardingDone: boolean;
  onboardingStep: number;
  demoMode: boolean;
  ai: { provider: 'anthropic' | 'local' };
  liveSubmissions: boolean;
  counts: { toReview: number; actionRequired: number; newJobs: number; unread: number; replies?: number; newForYou?: number };
  /** Is the background search really running? (scheduler ran recently and the agent is not paused) */
  search?: { active: boolean; lastRunAt: string | null };
  agent: { state: AgentState; text: string; paused: boolean };
}

const Ctx = createContext<{ me: Me | null; loading: boolean; refresh: () => Promise<void>; setMe: (m: Me | null) => void } | null>(null);

export function applyTheme(theme: 'system' | 'light' | 'dark') {
  const dark = theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#1F1A16' : '#F8F3E9');
  try { localStorage.setItem('lumo.theme', theme); } catch {}
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);
  const { setLocale } = useI18n();
  // Only the latest /api/me response wins: a stale 401 sent before login must not erase a fresh session.
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const mine = ++seq.current;
    try {
      const m = await api.get<Me>('/api/me');
      if (mine !== seq.current) return;
      setMe(m);
      applyTheme(m.user.theme);
    } catch {
      if (mine === seq.current) setMe(null);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    const h = () => { seq.current++; setMe(null); };
    window.addEventListener('lumo:unauthorized', h);
    return () => window.removeEventListener('lumo:unauthorized', h);
  }, [refresh]);
  useEffect(() => {
    if (me?.user.locale) setLocale(me.user.locale);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.user.locale]);
  useEffect(() => {
    if (!me) return;
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [!!me, refresh]);
  return <Ctx.Provider value={{ me, loading, refresh, setMe }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const c = useContext(Ctx);
  if (!c) throw new Error('SessionProvider missing');
  return c;
}
