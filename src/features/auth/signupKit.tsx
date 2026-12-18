import { useCallback, useEffect, useState } from 'react';
import { useI18n } from '@/i18n';
import { api, ApiError } from '@/lib/api';

/**
 * Shared by the two signup forms (/signup and the visitor gate on /decouvrir):
 * client-side checks that mirror the server's zod schema (the server stays the source of truth), the consent text
 * with real links, the honeypot and the anti-spam token (server/security/antispam.ts).
 */
export type Field = 'name' | 'email' | 'password' | 'consent';
export type FieldErrors = Partial<Record<Field, string>>;

// Same shape as zod's email check on the server: something@something.tld, no spaces.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function useFieldChecks(mode: 'login' | 'signup') {
  const { t } = useI18n();
  return useCallback((v: { name?: string; email: string; password: string; consent?: boolean }): FieldErrors => {
    const e: FieldErrors = {};
    if (mode === 'signup' && !v.name?.trim()) e.name = t('auth.errName');
    if (!v.email.trim()) e.email = t('auth.errEmailEmpty');
    else if (!EMAIL.test(v.email.trim())) e.email = t('auth.errEmailFormat');
    if (!v.password) e.password = t('auth.errPasswordEmpty');
    else if (mode === 'signup' && v.password.length < 8) e.password = t('auth.errPasswordShort');
    if (mode === 'signup' && !v.consent) e.consent = t('auth.errConsent');
    return e;
  }, [mode, t]);
}

/** Moves focus to the first field in error (in form order). */
export function focusFirst(errors: FieldErrors, ids: Record<Field, string>) {
  const order: Field[] = ['name', 'email', 'password', 'consent'];
  const f = order.find((k) => errors[k]);
  if (f) document.getElementById(ids[f])?.focus();
}

/** Server error → message next to a field when it concerns one, otherwise a message for the whole form. */
export function serverErrors(err: unknown, t: (k: string) => string): { fields: FieldErrors; form: string | null } {
  const code = err instanceof ApiError ? err.code : '';
  if (code === 'email_taken') return { fields: { email: t('auth.errEmailTaken') }, form: null };
  if (code === 'bad_credentials') return { fields: {}, form: t('auth.errBadCredentials') };
  if (code === 'rate_limited') return { fields: {}, form: t('auth.errRate') };
  if (code === 'invalid') {
    const issues: string[] = (err as ApiError).data?.issues || [];
    const fields: FieldErrors = {};
    if (issues.includes('email')) fields.email = t('auth.errEmailFormat');
    if (issues.includes('password')) fields.password = t('auth.errPasswordShort');
    if (issues.includes('name')) fields.name = t('auth.errName');
    if (issues.includes('consent')) fields.consent = t('auth.errConsent');
    return Object.keys(fields).length ? { fields, form: null } : { fields: {}, form: t('auth.errInvalid') };
  }
  // 'rejected' (anti-spam) and anything else: the same generic message, no hint.
  return { fields: {}, form: t('auth.errGeneric') };
}

/** Signed timestamp from the server, asked for when the form appears; refreshed after a failed attempt. */
export function useFormToken(active: boolean) {
  const [token, setToken] = useState<string | null>(null);
  const load = useCallback(() => {
    api.get<{ token: string }>('/api/auth/form-token').then((r) => setToken(r.token)).catch(() => setToken(null));
  }, []);
  useEffect(() => {
    if (active) load();
  }, [active, load]);
  return { token, refresh: load };
}

/** Hidden from people (off-screen, out of the tab order, hidden from assistive tech); robots fill it. */
export function Honeypot({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', top: 'auto', width: 1, height: 1, overflow: 'hidden' }}>
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

/** « J'ai lu et j'accepte les conditions d'utilisation et la politique de confidentialité. » with real links. */
export function ConsentText() {
  const { t } = useI18n();
  const cls = 'font-semibold underline decoration-accent decoration-2 underline-offset-[4px] hover:decoration-ink';
  return (
    <>
      {t('auth.consentA')}
      <a href="/cgu" target="_blank" rel="noopener" className={cls}>{t('auth.consentTerms')}</a>
      {t('auth.consentB')}
      <a href="/confidentialite" target="_blank" rel="noopener" className={cls}>{t('auth.consentPrivacy')}</a>
      {t('auth.consentC')}
    </>
  );
}

/** Error line under a field, announced by screen readers through aria-describedby on the field. */
export function FieldError({ id, text }: { id: string; text?: string }) {
  if (!text) return null;
  return <p id={id} className="mt-1.5 text-[13px] font-medium text-danger">{text}</p>;
}
