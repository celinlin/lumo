import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '@/i18n';
import { usePageMeta } from '@/lib/head';
import { LEGAL, LEGAL_INCOMPLETE } from '@/lib/legal';
import { LEGAL_DOCS, type LegalKey } from '@/features/legal/content';
import { Wordmark } from '@/components/AppShell';
import { LegalLinks } from '@/features/legal/LegalLinks';

/** Replaces {key} with the values of src/lib/legal.ts. */
function fill(s: string) {
  const vars: Record<string, string> = {
    ...Object.fromEntries(Object.entries(LEGAL).filter(([, v]) => typeof v === 'string')) as Record<string, string>,
    hostRegionFr: LEGAL.hostRegion.fr, hostRegionEn: LEGAL.hostRegion.en,
  };
  return s.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
}

/** Inline markup: [label](href). Internal paths become router links; placeholders in brackets stay visible. */
function Rich({ text }: { text: string }) {
  const out: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  const s = fill(text);
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const [, label, href] = m;
    out.push(href.startsWith('/')
      ? <Link key={m.index} to={href} className="link">{label}</Link>
      : <a key={m.index} href={href} className="link" {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{label}</a>);
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out.map((p, i) => (typeof p === 'string' ? <Fragment key={`t${i}`}>{highlight(p)}</Fragment> : p))}</>;
}

/** Placeholders (« [à compléter : …] ») are marked so nobody mistakes the page for a final version. */
function highlight(s: string) {
  const parts = s.split(/(\[à compléter : [^\]]*\])/g);
  return parts.map((p, i) => (p.startsWith('[à compléter') ? <mark key={i} className="rounded-[3px] bg-warning/20 px-1 text-ink">{p}</mark> : p));
}

export default function Legal({ doc }: { doc: LegalKey }) {
  const { t, locale, setLocale } = useI18n();
  usePageMeta(doc === 'privacy' ? 'privacy' : doc === 'terms' ? 'terms' : 'notice');
  const d = LEGAL_DOCS[locale === 'en' ? 'en' : 'fr'][doc];
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" aria-label={t('legal.home')}><Wordmark className="!text-[22px]" /></Link>
          <button type="button" onClick={() => setLocale(locale === 'fr' ? 'en' : 'fr')} className="grid h-11 min-w-11 place-items-center rounded-[10px] px-2 font-mono text-[12px] text-muted hover:text-ink" aria-label={t('landing.switchLang')} lang={locale === 'fr' ? 'en' : 'fr'}>{locale === 'fr' ? 'EN' : 'FR'}</button>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-3xl px-4 pb-16 pt-10 sm:px-6 sm:pt-14">
        <h1 className="t-h1 text-balance">{d.title}</h1>
        <p className="mt-3 text-[14px] text-muted">{t('legal.updated', { date: LEGAL.updated[locale === 'en' ? 'en' : 'fr'] })}</p>
        {LEGAL_INCOMPLETE && <p className="mt-5 border-l-[3px] border-warning bg-warning/10 px-4 py-3 text-[14.5px] leading-relaxed">{t('legal.draft')}</p>}
        <p className="mt-6 max-w-[65ch] text-[16.5px] leading-relaxed">{d.intro}</p>
        {d.sections.length > 3 && (
          <nav aria-labelledby="toc-title" className="mt-8 border-y border-line py-5">
            <h2 id="toc-title" className="text-[13px] font-semibold uppercase tracking-[0.04em] text-muted">{t('legal.toc')}</h2>
            <ol className="mt-3 grid gap-x-8 gap-y-1.5 text-[15px] sm:grid-cols-2">
              {d.sections.map((s) => <li key={s.id}><a href={`#${s.id}`} className="link">{s.title}</a></li>)}
            </ol>
          </nav>
        )}
        {d.sections.map((s) => (
          <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`} className="scroll-mt-6 pt-10">
            <h2 id={`${s.id}-h`} className="font-display text-[24px] font-medium leading-tight tracking-[-0.015em] sm:text-[28px]">{s.title}</h2>
            {s.blocks.map((b, i) => (Array.isArray(b)
              ? <ul key={i} className="mt-4 max-w-[68ch] list-disc space-y-2 pl-5 text-[15.5px] leading-relaxed marker:text-muted">{b.map((li, k) => <li key={k}><Rich text={li} /></li>)}</ul>
              : <p key={i} className="mt-4 max-w-[68ch] text-[15.5px] leading-relaxed"><Rich text={b} /></p>))}
          </section>
        ))}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 py-8 text-[14px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6" style={{ paddingBottom: 'max(2rem, env(safe-area-inset-bottom))' }}>
          <Link to="/" className="hover:text-ink">{t('legal.home')}</Link>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
