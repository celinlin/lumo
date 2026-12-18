import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Logo } from '../components/brand/Logo';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'motion/react';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { Button, Input } from '@/components/ui';
import { BRAND } from '@shared/brand';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { Wordmark } from '@/components/AppShell';
import { Mascot } from '@/components/Mascot';
import { LinkedInIcon } from '@/features/visitor/Gate';
import { usePageMeta } from '@/lib/head';
import { ConsentText, FieldError, Honeypot, focusFirst, serverErrors, useFieldChecks, useFormToken, type FieldErrors } from '@/features/auth/signupKit';

const IDS = { name: 'auth-name', email: 'auth-email', password: 'pw', consent: 'auth-consent' } as const;

interface Providers { email: boolean; google: { enabled: boolean }; apple: { enabled: boolean }; linkedin?: { enabled: boolean }; demo: boolean }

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
    <aside className="relative hidden overflow-hidden bg-noir text-blanc-casse dark:bg-grey-800 lg:flex lg:flex-col lg:justify-between lg:p-16">
      <Link to="/" className="relative z-10 inline-flex w-fit items-center gap-2 text-blanc-casse">
        <Logo height={26} />
      </Link>
      <div className="relative my-8" aria-hidden>
        <Mascot pose="wave" size={240} />
      </div>
      <div className="relative z-10">
        <h2 className="t-h1">
          {t('auth.sideTitleA')}<br /><span className="text-grey-400">{t('auth.sideTitleB')}</span>
        </h2>
        <p className="t-body mt-5 max-w-sm text-grey-400">{t('auth.sideBody')}</p>
        <ul className="mt-10 space-y-0 border-t border-grey-700">
          {[1, 2, 3].map((n) => (
            <li key={n} className="flex items-center gap-4 border-b border-grey-700 py-3.5 text-[15px] font-medium">
              <span className="text-[13px] font-medium tabular text-grey-400">{String(n).padStart(2, '0')}</span>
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
      className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[4px] border border-line-strong bg-surface text-[15px] font-medium transition hover:border-ink disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon} {label}
      {!enabled && <span className="rounded-[4px] bg-ink/[0.07] px-2 py-0.5 text-[12px] font-semibold tracking-[0.005em] text-muted">{t('auth.soonShort')}</span>}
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
  const liResult = params.get('linkedin');
  const [error, setError] = useState<string | null>(liResult && !['ok', 'created'].includes(liResult) ? t(`visitor.liErr.${['state', 'email', 'consent', 'cancelled', 'disabled'].includes(liResult) ? liResult : 'error'}`) : null);
  const isSignup = mode === 'signup';
  usePageMeta(isSignup ? 'signup' : 'login');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [tried, setTried] = useState(false);
  const [website, setWebsite] = useState('');
  const check = useFieldChecks(mode);
  const form = useFormToken(isSignup);
  // After a first attempt, the messages follow what the person types.
  useEffect(() => {
    if (tried) setFieldErrors(check({ name, email, password, consent }));
  }, [tried, name, email, password, consent, check]);

  useEffect(() => {
    api.get<Providers>('/api/auth/providers').then(setProviders).catch(() => setProviders(null));
  }, []);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setError(null);
    setFieldErrors({});
    setTried(false);
  }, [mode]);
  /** LinkedIn (OpenID Connect): signing in reaches an existing account; creating one needs the consent box ticked. */
  const linkedin = () => {
    if (isSignup && !consent) return setError(t('visitor.linkedinNeedsConsent'));
    window.location.assign(`/api/auth/linkedin/start?consent=${isSignup ? 1 : 0}&locale=${locale}&next=${encodeURIComponent(next || '/app/discover')}`);
  };
  useEffect(() => {
    // Coming from the visitor flow (/decouvrir): it records the answers, which complete the onboarding.
    if (me) nav(me.onboardingDone || next?.startsWith('/decouvrir') ? next || '/app/discover' : '/onboarding', { replace: true });
  }, [me, nav, next]);

  const errMsg = (e: unknown) => serverErrors(e, t).form || t('auth.errGeneric');

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setTried(true);
    const errs = check({ name, email, password, consent });
    setFieldErrors(errs);
    if (Object.keys(errs).length) return focusFirst(errs, IDS);
    setLoading('form');
    try {
      if (isSignup) await api.post('/api/auth/signup', { email: email.trim(), password, name: name.trim(), locale, consent: true, website, formToken: form.token || '' });
      else await api.post('/api/auth/login', { email: email.trim(), password });
      await refresh();
      nav(isSignup ? '/onboarding' : next || '/app/discover', { replace: true });
    } catch (err) {
      const r = serverErrors(err, t);
      setFieldErrors(r.fields);
      setError(r.form);
      focusFirst(r.fields, IDS);
      if (isSignup) form.refresh();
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
          <Link to="/" className="hidden items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-ink lg:inline-flex"><Icon name="arrowLeft" size={16} /> {t('auth.back')}</Link>
        </div>
        <motion.div key={mode} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }} className="mx-auto my-auto w-full max-w-[420px] py-10">
          <div className="mb-5 lg:hidden"><Mascot pose="wave" size={92} /></div>
          <h1 className="display-xl text-[42px] sm:text-[52px]">{isSignup ? t('auth.signupTitle') : t('auth.loginTitle')}</h1>
          <p className="mt-3 text-[16px] text-muted">{isSignup ? t('auth.signupSub') : t('auth.loginSub')}</p>

          <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
            <ProviderButton label="Google" enabled={!!providers?.google.enabled} icon={GoogleIcon} />
            <ProviderButton label="Apple" enabled={!!providers?.apple.enabled} icon={AppleIcon} />
          </div>
          {providers?.linkedin?.enabled && (
            <button type="button" onClick={linkedin} className="mt-2.5 flex h-12 w-full items-center justify-center gap-2.5 rounded-[4px] border border-line-strong bg-surface text-[15px] font-medium transition hover:border-ink">
              {LinkedInIcon} {t('visitor.linkedin')}
            </button>
          )}
          <div className="my-6 flex items-center gap-3 text-[12px] font-semibold tracking-[0.005em] text-muted">
            <span className="h-px flex-1 bg-ink/15" />{t('auth.or')}<span className="h-px flex-1 bg-ink/15" />
          </div>

          <form onSubmit={submit} className="relative space-y-4" noValidate>
            {isSignup && <Honeypot value={website} onChange={setWebsite} />}
            {isSignup && <Input id={IDS.name} label={t('auth.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} error={fieldErrors.name} />}
            <Input id={IDS.email} label={t('auth.email')} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254} error={fieldErrors.email} />
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="pw" className="label">{t('auth.password')}</label>
                <button type="button" onClick={() => setShowPw(!showPw)} className="relative mb-1.5 text-[13px] font-semibold text-accent-ink after:absolute after:-inset-x-2 after:-inset-y-3" aria-controls="pw">{showPw ? t('auth.hide') : t('auth.show')}</button>
              </div>
              <input id="pw" className="field" type={showPw ? 'text' : 'password'} autoComplete={isSignup ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={isSignup ? 8 : 1} maxLength={200} aria-invalid={!!fieldErrors.password || undefined} aria-describedby={[fieldErrors.password && 'pw-err', isSignup && 'pw-hint'].filter(Boolean).join(' ') || undefined} />
              <FieldError id="pw-err" text={fieldErrors.password} />
              {isSignup && (
                <div id="pw-hint" className="mt-2">
                  <div className="flex gap-1" aria-hidden>
                    {[0, 1, 2].map((k) => <span key={k} className={clsx('h-1 flex-1 transition-colors', password && k <= st ? (st === 0 ? 'bg-danger' : st === 1 ? 'bg-warning' : 'bg-success') : 'bg-ink/10')} />)}
                  </div>
                  <p className="mt-1.5 text-[13px] text-muted">{st === 0 ? t('auth.pwWeak') : st === 1 ? t('auth.pwOk') : t('auth.pwStrong')}</p>
                </div>
              )}
            </div>
            {isSignup && (
              <label className="flex min-h-[56px] cursor-pointer items-start gap-2 rounded-[12px] border border-line bg-surface py-1.5 pl-1.5 pr-3.5">
                {/* 44×44 hit area around a 24px box */}
                <span className="grid h-11 w-11 shrink-0 place-items-center">
                  <input id={IDS.consent} type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-6 w-6 cursor-pointer accent-[rgb(var(--accent))]" required aria-invalid={!!fieldErrors.consent || undefined} aria-describedby={fieldErrors.consent ? 'consent-err consent-note' : 'consent-note'} />
                </span>
                <span className="pt-2.5 text-[14px] leading-snug">
                  <ConsentText />
                  <span id="consent-note" className="mt-1 block text-[13px] text-muted">{t('auth.consentNote')}</span>
                </span>
              </label>
            )}
            {isSignup && <FieldError id="consent-err" text={fieldErrors.consent} />}
            {error && <p role="alert" className="border-l-2 border-danger py-1.5 pl-3.5 text-[14px] font-medium text-danger">{error}</p>}
            <Button type="submit" size="lg" full loading={loading === 'form'} disabled={!!loading}>
              {isSignup ? t('auth.submitSignup') : t('auth.submitLogin')}
            </Button>
          </form>

          {providers?.demo && (
            <div className="mt-5 rounded-[12px] border border-dashed border-ink/25 p-4">
              <Button variant="lime" full onClick={demo} loading={loading === 'demo'} disabled={!!loading}>{t('auth.demo')}</Button>
              <p className="mt-2.5 text-center text-[13px] leading-snug text-muted">{t('auth.demoNote')}</p>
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
