import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';
import { Button, Input, useEscape, useFocusTrap, useLockScroll } from '@/components/ui';
import { Mascot } from '@/components/Mascot';

const LinkedInIcon = (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden><rect width="24" height="24" rx="4" fill="#0A66C2" /><path fill="#fff" d="M7.1 9.5h2.6V18H7.1zM8.4 5.4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM11.3 9.5h2.5v1.2c.4-.7 1.2-1.4 2.6-1.4 2.7 0 3.2 1.8 3.2 4.1V18H17v-4.1c0-1 0-2.2-1.4-2.2s-1.6 1.1-1.6 2.2V18h-2.6z" /></svg>
);

/**
 * The gate after the 8th offer: signup (same fields and rules as POST /api/auth/signup), or LinkedIn when configured.
 * It never opens onto more offers: closing it only minimises it into a bar (the other offers are not on this device,
 * the server only sent a count). The answers and swipes go with the signup in the same request.
 */
export function Gate({ open, more, kept, linkedin, notice, onMinimise, onSignup }: {
  open: boolean; more: number; kept: number; linkedin: boolean; notice?: string | null;
  onMinimise: () => void;
  onSignup: (form: { name: string; email: string; password: string }) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  useLockScroll(open);
  useEscape(open, onMinimise);
  const ref = useFocusTrap(open);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = more > 1 ? t('visitor.gateTitle', { n: more }) : more === 1 ? t('visitor.gateTitleOne') : t('visitor.gateTitleNone');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!consent) return setError(t('auth.errConsent'));
    setBusy(true);
    try {
      await onSignup({ name, email, password });
    } catch (err) {
      const code = err instanceof ApiError ? err.code : '';
      setError(code === 'email_taken' ? t('auth.errEmailTaken') : code === 'invalid' ? t('auth.errInvalid') : code === 'rate_limited' ? t('auth.errRate') : t('auth.errGeneric'));
    } finally {
      setBusy(false);
    }
  };
  const goLinkedIn = () => {
    if (!consent) return setError(t('visitor.linkedinNeedsConsent'));
    window.location.assign(`/api/auth/linkedin/start?consent=1&locale=${locale}&next=${encodeURIComponent('/decouvrir?from=linkedin')}`);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 grid sm:place-items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-ink/55" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
          <motion.div
            ref={ref}
            role="dialog"
            aria-modal="true"
            aria-labelledby="gate-title"
            tabIndex={-1}
            className="relative flex max-h-dvh w-full flex-col overflow-y-auto overscroll-contain bg-bg outline-none sm:max-h-[92dvh] sm:max-w-[520px] sm:rounded-[12px] sm:border sm:border-line"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
          >
            <div className="px-5 pb-6 pt-6 sm:px-8 sm:pt-8" style={{ paddingTop: 'max(1.5rem, env(safe-area-inset-top))' }}>
              <div className="flex items-start gap-4">
                <div className="min-w-0 flex-1">
                  <h2 id="gate-title" className="text-balance font-display text-[26px] font-medium leading-[1.08] tracking-[-0.02em] sm:text-[30px]">{title}</h2>
                </div>
                <span className="hidden shrink-0 min-[380px]:block"><Mascot pose="wave" size={72} /></span>
              </div>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">{t('visitor.gateBody')}</p>
              {kept > 0 && <p className="mt-3 border-l-[3px] border-accent bg-accent-tint px-3.5 py-2.5 text-[14px] font-medium text-accent-ink">{kept === 1 ? t('visitor.gateKeptOne') : t('visitor.gateKept', { n: kept })}</p>}

              {notice && <p role="alert" className="mt-4 border-l-2 border-danger py-1.5 pl-3.5 text-[14px] font-medium text-danger">{notice}</p>}
              <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
                <Input label={t('auth.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
                <Input label={t('auth.email')} type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor="gate-pw" className="label">{t('auth.password')}</label>
                    <button type="button" onClick={() => setShowPw(!showPw)} className="relative mb-1.5 text-[13px] font-semibold text-accent-ink after:absolute after:-inset-x-2 after:-inset-y-3" aria-controls="gate-pw">{showPw ? t('auth.hide') : t('auth.show')}</button>
                  </div>
                  <input id="gate-pw" className="field" type={showPw ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} aria-describedby="gate-pw-hint" />
                  <p id="gate-pw-hint" className="mt-1.5 text-[13px] text-muted">{t('auth.pwWeak')}</p>
                </div>
                <label className="flex min-h-[56px] cursor-pointer items-start gap-2 rounded-[12px] border border-line bg-surface py-1.5 pl-1.5 pr-3.5">
                  <span className="grid h-11 w-11 shrink-0 place-items-center">
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-6 w-6 cursor-pointer accent-[rgb(var(--accent))]" required aria-describedby="gate-consent-note" />
                  </span>
                  <span className="pt-2.5 text-[14px] leading-snug">
                    {t('auth.consent')}
                    <span id="gate-consent-note" className="mt-1 block text-[13px] text-muted">{t('auth.consentNote')}</span>
                  </span>
                </label>
                {error && <p role="alert" className="border-l-2 border-danger py-1.5 pl-3.5 text-[14px] font-medium text-danger">{error}</p>}
                <Button type="submit" size="lg" full loading={busy} disabled={busy || !name.trim() || !email || password.length < 8}>{t('visitor.gateSubmit')}</Button>
              </form>

              {linkedin && (
                <>
                  <div className="my-5 flex items-center gap-3 text-[12px] font-semibold tracking-[0.005em] text-muted">
                    <span className="h-px flex-1 bg-ink/15" />{t('auth.or')}<span className="h-px flex-1 bg-ink/15" />
                  </div>
                  <button type="button" onClick={goLinkedIn} className="flex h-12 w-full items-center justify-center gap-2.5 rounded-[4px] border border-line-strong bg-surface text-[15px] font-medium transition hover:border-ink">
                    {LinkedInIcon} {t('visitor.linkedin')}
                  </button>
                </>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[14px]">
                <p className="text-muted">
                  {t('visitor.haveAccount')}{' '}
                  <Link to={`/login?next=${encodeURIComponent('/decouvrir?from=login')}`} className="link font-semibold">{t('visitor.login')}</Link>
                </p>
                <button type="button" onClick={onMinimise} className="h-11 rounded-[4px] px-3 font-semibold text-muted hover:bg-ink/[0.06] hover:text-ink">{t('visitor.gateLater')}</button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export { LinkedInIcon };
