import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession } from '@/lib/session';
import { api, ApiError } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import { BRAND } from '@shared/brand';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { Wordmark } from '@/components/AppShell';
import { Mascot } from '@/components/Mascot';

interface Providers { email: boolean; google: { enabled: boolean }; apple: { enabled: boolean }; demo: boolean }

function strength(pw: string) {
  if (pw.length < 8) return 0;
  let s = 1;
  if (/\d/.test(pw) && /[^\w]/.test(pw)) s = 2;
  else if (/\d/.test(pw) || /[^\w]/.test(pw)) s = pw.length >= 12 ? 2 : 1;
  if (pw.length >= 14) s = 2;
  return s;
}

function SidePanel() {
  const { t } = useI18n();
  return (
    <aside className="relative hidden overflow-hidden bg-plum text-on-plum lg:flex lg:flex-col lg:justify-between lg:p-12">
      <Link to="/" className="relative z-10 inline-flex w-fit items-center gap-2 font-wordmark text-[28px] leading-none text-on-plum">
        <AgentMark state="idle" size={32} label="" />
        {BRAND.name.toUpperCase()}
      </Link>
      <div className="relative mx-auto my-8 grid place-items-center" aria-hidden>
        <div className="absolute h-[300px] w-[300px] rounded-full bg-bg/[0.07]" />
        <Mascot pose="wave" size={240} />
      </div>
      <div className="relative z-10">
        <h2 className="font-display text-[46px] font-extrabold leading-[0.98] tracking-[-0.005em]">
          {t('auth.sideTitleA')}<br /><span className="font-serif font-medium italic text-butter">{t('auth.sideTitleB')}</span>
        </h2>
        <p className="mt-4 max-w-sm text-[15.5px] leading-relaxed opacity-80">{t('auth.sideBody')}</p>
        <ul className="mt-8 space-y-0 border-t border-on-plum/15">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex items-center gap-4 border-b border-on-plum/15 py-3 text-[14.5px] font-semibold">
              <span className="font-display text-[13px] font-extrabold tabular text-butter">{String(n).padStart(2, '0')}</span>
              {t(`auth.side${n}`)}
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

function ProviderButton({ label, enabled, icon }: { label: string; enabled: boolean; icon: JSX.Element }) {
  const { t } = useI18n();
  return (
    <button
      type="button" disabled={!enabled} aria-disabled={!enabled} title={enabled ? undefined : t('auth.soon')}
      className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border-[1.5px] border-ink/20 bg-surface text-[14.5px] font-semibold transition hover:border-ink/45 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon} {label}
      {!enabled && <span className="rounded-full bg-ink/[0.07] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">{t('auth.soonShort')}</span>}
    </button>
  );
}

const GoogleIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" /></svg>
);
const AppleIcon = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden><path d="M16.4 12.6c0-2.4 2-3.6 2.1-3.7-1.1-1.7-2.9-1.9-3.5-1.9-1.5-.2-2.9.9-3.7.9-.8 0-1.9-.9-3.2-.8-1.6 0-3.1 1-4 2.4-1.7 3-.4 7.4 1.2 9.8.8 1.2 1.8 2.5 3 2.4 1.2 0 1.7-.8 3.1-.8 1.5 0 1.9.8 3.2.8 1.3 0 2.2-1.2 3-2.4.9-1.4 1.3-2.7 1.3-2.8-.1 0-2.5-1-2.5-3.9zM14 5.5c.7-.8 1.1-1.9 1-3-1 0-2.1.7-2.8 1.5-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.6 2.8-1.4z" /></svg>
);

export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const { t, locale } = useI18n();
  const { me, refresh } = useSession();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get('next');
  const [providers, setProviders] = useState<Providers | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState<'form' | 'demo' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const isSignup = mode === 'signup';

  useEffect(() => {
    api.get<Providers>('/api/auth/providers').then(setProviders).catch(() => setProviders(null));
  }, []);
  useEffect(() => {
    setError(null);
  }, [mode]);
  useEffect(() => {
    if (me) nav(me.onboardingDone ? next || '/app/discover' : '/onboarding', { replace: true });
  }, [me, nav, next]);

  const errMsg = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : '';
    return code === 'email_taken' ? t('auth.errEmailTaken') : code === 'bad_credentials' ? t('auth.errBadCredentials') : code === 'invalid' ? t('auth.errInvalid') : code === 'rate_limited' ? t('auth.errRate') : t('auth.errGeneric');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (isSignup && !consent) return setError(t('auth.errConsent'));
    setLoading('form');
    try {
      if (isSignup) await api.post('/api/auth/signup', { email, password, name, locale, consent: true });
      else await api.post('/api/auth/login', { email, password });
      await refresh();
      nav(isSignup ? '/onboarding' : next || '/app/discover', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(null);
    }
  };

  const demo = async () => {
    setError(null);
    setLoading('demo');
    try {
      await api.post('/api/auth/demo');
      await refresh();
      nav('/app/discover', { replace: true });
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(null);
    }
  };

  const st = strength(password);

  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[0.95fr_1.05fr]">
      <SidePanel />
      <main className="flex flex-col px-4 pb-10 pt-5 sm:px-8 lg:px-16 lg:pt-10">
        <div className="flex items-center justify-between lg:justify-end">
          <Link to="/" className="lg:hidden"><Wordmark /></Link>
          <Link to="/" className="hidden items-center gap-1.5 text-[13.5px] font-semibold text-muted hover:text-ink lg:inline-flex"><Icon name="arrowLeft" size={16} /> {t('auth.back')}</Link>
        </div>
        <motion.div key={mode} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto my-auto w-full max-w-[420px] py-10">
          <div className="mb-5 lg:hidden"><Mascot pose="wave" size={92} /></div>
          <h1 className="display-xl text-[42px] sm:text-[52px]">{isSignup ? t('auth.signupTitle') : t('auth.loginTitle')}</h1>
          <p className="mt-3 text-[15.5px] text-muted">{isSignup ? t('auth.signupSub') : t('auth.loginSub')}</p>

          <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
            <ProviderButton label="Google" enabled={!!providers?.google.enabled} icon={GoogleIcon} />
            <ProviderButton label="Apple" enabled={!!providers?.apple.enabled} icon={AppleIcon} />
          </div>
          <div className="my-6 flex items-center gap-3 text-[12px] font-semibold uppercase tracking-widest text-muted">
            <span className="h-px flex-1 bg-ink/15" />{t('auth.or')}<span className="h-px flex-1 bg-ink/15" />
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {isSignup && <Input label={t('auth.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />}
            <Input label={t('auth.email')} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="pw" className="label">{t('auth.password')}</label>
                <button type="button" onClick={() => setShowPw(!showPw)} className="relative mb-1.5 text-[12.5px] font-semibold text-accent-ink after:absolute after:-inset-x-2 after:-inset-y-3" aria-controls="pw">{showPw ? t('auth.hide') : t('auth.show')}</button>
              </div>
              <input id="pw" className="field" type={showPw ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isSignup ? 8 : 1} aria-describedby={isSignup ? 'pw-hint' : undefined} />
              {isSignup && (
                <div id="pw-hint" className="mt-2">
                  <div className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((k) => <span key={k} className={clsx('h-1 flex-1 rounded-full transition-colors', password && k <= st ? (st === 0 ? 'bg-clay' : st === 1 ? 'bg-ochre' : 'bg-forest') : 'bg-ink/10')} />)}
                  </div>
                  <p className="mt-1.5 text-[12.5px] text-muted">{st === 0 ? t('auth.pwWeak') : st === 1 ? t('auth.pwOk') : t('auth.pwStrong')}</p>
                </div>
              )}
            </div>
            {isSignup && (
              <label className="flex min-h-[56px] cursor-pointer items-start gap-2 rounded-[14px] border border-line bg-surface py-1.5 pl-1.5 pr-3.5">
                {/* 44×44 hit area around a 24px box */}
                <span className="grid h-11 w-11 shrink-0 place-items-center">
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-6 w-6 cursor-pointer accent-[rgb(var(--accent))]" required aria-describedby="consent-note" />
                </span>
                <span className="pt-2.5 text-[14px] leading-snug">
                  {t('auth.consent')}
                  <span id="consent-note" className="mt-1 block text-[12.5px] text-muted">{t('auth.consentNote')}</span>
                </span>
              </label>
            )}
            {error && <p role="alert" className="rounded-[12px] border border-clay-ink/25 bg-clay/20 px-3.5 py-2.5 text-[13.5px] font-medium text-clay-ink">{error}</p>}
            <Button type="submit" size="lg" full loading={loading === 'form'} disabled={!!loading || !email || !password || (isSignup && (!name || password.length < 8))}>
              {isSignup ? t('auth.submitSignup') : t('auth.submitLogin')}
            </Button>
          </form>

          {providers?.demo && (
            <div className="mt-5 rounded-[16px] border border-dashed border-ink/25 p-4">
              <Button variant="lime" full onClick={demo} loading={loading === 'demo'} disabled={!!loading}>{t('auth.demo')}</Button>
              <p className="mt-2.5 text-center text-[12.5px] leading-snug text-muted">{t('auth.demoNote')}</p>
            </div>
          )}

          <p className="mt-8 text-center text-[14px] text-muted">
            {isSignup ? t('auth.haveAccount') : t('auth.noAccount')}{' '}
            <Link to={isSignup ? `/login${next ? `?next=${encodeURIComponent(next)}` : ''}` : '/signup'} className="link font-semibold">{isSignup ? t('auth.toLogin') : t('auth.toSignup')}</Link>
          </p>
        </motion.div>
      </main>
    </div>
  );
}
