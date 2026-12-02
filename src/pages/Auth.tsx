import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession } from '@/lib/session';
import { api, ApiError } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import { BRAND } from '@shared/brand';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { Wordmark } from '@/components/AppShell';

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
  const reduce = useReducedMotion();
  return (
    <aside className="relative hidden overflow-hidden bg-ink text-bg lg:flex lg:flex-col lg:justify-between lg:p-12">
      <Link to="/" className="relative z-10 inline-flex w-fit items-center gap-2.5 font-display text-[19px] font-extrabold text-bg">
        <span className="grid place-items-center rounded-full bg-bg p-1"><AgentMark state="idle" size={24} label="" /></span>
        {BRAND.name}
      </Link>
      {/* agent composition */}
      <div className="relative mx-auto my-10 h-[300px] w-[300px]" aria-hidden>
        <motion.div className="absolute inset-0 rounded-full border border-bg/10" animate={reduce ? {} : { rotate: 360 }} transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}>
          <span className="absolute left-1/2 top-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-lime" />
        </motion.div>
        <motion.div className="absolute inset-12 rounded-full border border-bg/10" animate={reduce ? {} : { rotate: -360 }} transition={{ duration: 40, repeat: Infinity, ease: 'linear' }}>
          <span className="absolute bottom-0 left-1/2 h-2.5 w-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-iris" />
        </motion.div>
        <div className="absolute inset-0 grid place-items-center">
          <div className="rounded-full bg-bg p-7 shadow-[0_0_80px_rgb(var(--iris)/0.35)]"><AgentMark state="waiting" size={92} label="" /></div>
        </div>
      </div>
      <div className="relative z-10">
        <h2 className="display-xl text-[46px]">
          {t('auth.sideTitleA')}<br /><span className="serif-accent text-lime">{t('auth.sideTitleB')}</span>
        </h2>
        <p className="mt-4 max-w-sm text-[15px] leading-relaxed text-bg/65">{t('auth.sideBody')}</p>
        <ul className="mt-8 space-y-2.5">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex items-center gap-3 text-[14px] font-semibold text-bg/85">
              <span className="grid h-6 w-6 place-items-center rounded-full bg-lime text-lime-ink"><Icon name="check" size={13} strokeWidth={2.8} /></span>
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
      className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-line bg-surface text-[14.5px] font-semibold transition hover:border-ink/30 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon} {label}
      {!enabled && <span className="rounded-full bg-raised px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-muted">{t('auth.soonShort')}</span>}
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
          <h1 className="display-xl text-[40px] sm:text-[48px]">{isSignup ? t('auth.signupTitle') : t('auth.loginTitle')}</h1>
          <p className="mt-3 text-[15.5px] text-muted">{isSignup ? t('auth.signupSub') : t('auth.loginSub')}</p>

          <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
            <ProviderButton label="Google" enabled={!!providers?.google.enabled} icon={GoogleIcon} />
            <ProviderButton label="Apple" enabled={!!providers?.apple.enabled} icon={AppleIcon} />
          </div>
          <div className="my-6 flex items-center gap-3 text-[12px] font-semibold uppercase tracking-widest text-muted">
            <span className="h-px flex-1 bg-line" />{t('auth.or')}<span className="h-px flex-1 bg-line" />
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            {isSignup && <Input label={t('auth.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />}
            <Input label={t('auth.email')} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="pw" className="label">{t('auth.password')}</label>
                <button type="button" onClick={() => setShowPw(!showPw)} className="mb-1.5 text-[12.5px] font-semibold text-iris-ink" aria-controls="pw">{showPw ? t('auth.hide') : t('auth.show')}</button>
              </div>
              <input id="pw" className="field" type={showPw ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isSignup ? 8 : 1} aria-describedby={isSignup ? 'pw-hint' : undefined} />
              {isSignup && (
                <div id="pw-hint" className="mt-2">
                  <div className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((k) => <span key={k} className={clsx('h-1 flex-1 rounded-full transition-colors', password && k <= st ? (st === 0 ? 'bg-coral' : st === 1 ? 'bg-iris' : 'bg-forest') : 'bg-ink/10')} />)}
                  </div>
                  <p className="mt-1.5 text-[12.5px] text-muted">{st === 0 ? t('auth.pwWeak') : st === 1 ? t('auth.pwOk') : t('auth.pwStrong')}</p>
                </div>
              )}
            </div>
            {isSignup && (
              <label className="flex cursor-pointer items-start gap-3 rounded-2xl bg-raised/70 p-3.5">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--iris))]" required />
                <span className="text-[13.5px] leading-snug">{t('auth.consent')} <span className="text-muted">{t('auth.consentNote')}</span></span>
              </label>
            )}
            {error && <p role="alert" className="rounded-xl bg-coral/20 px-3.5 py-2.5 text-[13.5px] font-medium text-coral-ink">{error}</p>}
            <Button type="submit" size="lg" full loading={loading === 'form'} disabled={!!loading || !email || !password || (isSignup && (!name || password.length < 8))}>
              {isSignup ? t('auth.submitSignup') : t('auth.submitLogin')}
            </Button>
          </form>

          {providers?.demo && (
            <div className="mt-5 rounded-2xl border border-dashed border-line p-4">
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
