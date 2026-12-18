import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { useSession } from '@/lib/session';
import { usePageMeta } from '@/lib/head';
import { Wordmark } from '@/components/AppShell';
import { Mascot } from '@/components/Mascot';
import { Icon } from '@/components/Icon';
import { CtaLink } from '@/features/landing/CtaLink';
import { LegalLinks } from '@/features/legal/LegalLinks';

/**
 * Unknown address. The server already answers it with HTTP 404 (server/spa.ts); here the person gets a way back:
 * the same main action as the landing (« Découvrir mes offres »), or the app when signed in.
 * `inApp`: rendered inside the signed-in shell for an unknown /app/... path (no header or footer of its own).
 */
export default function NotFound({ inApp = false }: { inApp?: boolean }) {
  const { t } = useI18n();
  const { me } = useSession();
  usePageMeta('notFound');
  const body = (
    <div className="mx-auto grid max-w-3xl items-center gap-8 px-4 py-14 sm:px-6 md:grid-cols-[auto_1fr] md:py-24">
      <Mascot pose="blocked" size={160} className="mx-auto md:mx-0" />
      <div className="text-center md:text-left">
        <p className="font-mono text-[13px] text-muted">404</p>
        <h1 className="t-h1 mt-2 text-balance">{t('legal.nfTitle')}</h1>
        <p className="mx-auto mt-4 max-w-[46ch] text-[16px] leading-relaxed text-muted md:mx-0">{t('legal.nfBody')}</p>
        <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row md:items-start">
          {me ? (
            <CtaLink to="/app/discover" icon={<Icon name="arrowRight" size={18} />}>{t('legal.nfApp')}</CtaLink>
          ) : (
            <CtaLink to="/decouvrir" icon={<Icon name="arrowRight" size={18} />}>{t('landing.heroCta')}</CtaLink>
          )}
          {!inApp && <Link to="/" className="inline-flex h-14 items-center px-4 text-[16px] font-semibold underline decoration-ink/25 decoration-2 underline-offset-[6px] hover:decoration-accent">{t('legal.nfHome')}</Link>}
        </div>
      </div>
    </div>
  );
  if (inApp) return body;
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <header className="border-b border-line" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4 sm:px-6">
          <Link to="/" aria-label={t('legal.home')}><Wordmark className="!text-[22px]" /></Link>
        </div>
      </header>
      <main id="main" className="flex-1">{body}</main>
      <footer className="border-t border-line">
        <div className="mx-auto max-w-3xl px-4 py-6 text-[14px] text-muted sm:px-6"><LegalLinks /></div>
      </footer>
    </div>
  );
}
