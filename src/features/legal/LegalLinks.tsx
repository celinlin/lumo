import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { useI18n } from '@/i18n';
import { LEGAL } from '@/lib/legal';

/** The legal links, the same everywhere (landing footer, legal pages, 404). */
export function LegalLinks({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t('legal.footerNav')} className={className}>
      <ul className={clsx('flex flex-wrap items-center gap-x-5 gap-y-1')}>
        <li><Link to="/confidentialite" className="inline-flex min-h-[44px] items-center hover:text-ink hover:underline">{t('legal.privacy')}</Link></li>
        <li><Link to="/cgu" className="inline-flex min-h-[44px] items-center hover:text-ink hover:underline">{t('legal.terms')}</Link></li>
        <li><Link to="/mentions-legales" className="inline-flex min-h-[44px] items-center hover:text-ink hover:underline">{t('legal.notice')}</Link></li>
        <li><a href={`mailto:${LEGAL.contactEmail}`} className="inline-flex min-h-[44px] items-center hover:text-ink hover:underline">{t('legal.contact')}</a></li>
      </ul>
    </nav>
  );
}
