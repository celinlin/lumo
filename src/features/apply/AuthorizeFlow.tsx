import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Button, CompanyLogo, Sheet, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { Destination, cleanCompany, type Row } from './shared';

/** Exactly what goes where, then one tap. Nothing leaves before this sheet is confirmed. */
export function AuthorizeSheet({ open, onClose, items, onDone }: { open: boolean; onClose: () => void; items: Row[]; answersCount?: Record<string, number>; onDone: (okIds: string[]) => void }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [moment, setMoment] = useState<number | null>(null);
  const n = items.length;

  const confirm = async () => {
    setBusy(true);
    try {
      // Each item is bound to the exact version shown here (dossier hash). Only what is listed is ticked.
      const r = await api.post<{ results: { id: string; ok: boolean; error?: string }[] }>('/api/applications/authorize', { items: items.map((i) => ({ id: i.id, hash: i.dossierHash, checked: true })) });
      const ok = r.results.filter((x) => x.ok).map((x) => x.id);
      const failed = r.results.filter((x) => !x.ok);
      const ko = failed.length;
      const err = failed[0]?.error || '';
      const errKey = ['hash_mismatch', 'already_applied', 'incomplete'].includes(err) ? `apply.authErr_${err}` : 'apply.authErr_generic';
      haptic([12, 40, 18]);
      onClose();
      if (ok.length) {
        setMoment(ok.length);
        setTimeout(() => setMoment(null), 2200);
      }
      if (ko) toast.push({ title: t('apply.authorizePartial', { ok: ok.length, ko }), body: t(errKey), tone: 'error' });
      onDone(ok);
    } catch {
      toast.push({ title: t('common.error'), body: t('common.errorHint'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        title={t('apply.confirmTitle')}
        footer={
          <div>
            <Button full size="lg" onClick={confirm} loading={busy} icon={<Icon name="send" size={18} />}>
              {n > 1 ? t('apply.confirmCtaN', { n }) : t('apply.confirmCta')}
            </Button>
            <p className="mt-2 text-center text-[12px] text-muted">{t('apply.confirmFoot')}</p>
          </div>
        }
      >
        <p className="mb-4 text-[14.5px] leading-relaxed text-muted">{t('apply.confirmIntro')}</p>
        <ol className="divide-y divide-line/70 border-y border-line/70">
          {items.map((a, i) => (
            <li key={a.id} className="flex items-start gap-3 py-4">
              <span className="w-5 shrink-0 pt-2.5 font-display text-[13px] font-bold tabular text-muted">{i + 1}</span>
              <CompanyLogo name={cleanCompany(a.job.company.name)} url={a.job.company.logoUrl} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[16px] font-bold leading-tight">{cleanCompany(a.job.company.name)}</p>
                <p className="truncate text-[13.5px] text-muted">{a.job.title}</p>
                {a.summary && <p className="mt-2 text-[13px] leading-snug text-ink/90">{a.summary}</p>}
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink/80">
                  {t('apply.confirmDocs', { v: a.cvVersion ?? '1' })}
                  {a.hasLetter || a.letterVersionId ? ` · ${t('apply.confirmLetter')}` : ` · ${t('apply.confirmNoLetter')}`}
                  {a.answersCount != null ? ` · ${t('apply.confirmAnswers', { n: a.answersCount })}` : ''}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                  <Destination a={a} />
                  <span className="truncate">→ {destination(a.job.applyUrl)}</span>
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Sheet>
      <SendMoment n={moment} />
    </>
  );
}

export function destination(url: string) {
  try {
    return url.startsWith('/') ? 'ATS de test (local)' : new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** The short "it's in Lumo's hands" moment. Lumo carries the letters off. Respects reduced motion. */
export function SendMoment({ n }: { n: number | null }) {
  const t = useT();
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {n != null && (
        <motion.div className="pointer-events-none fixed inset-0 z-[55] grid place-items-center px-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-live="assertive">
          <div className="absolute inset-0 bg-plum/95" />
          <motion.div className="relative flex flex-col items-center text-center text-on-plum" initial={reduce ? false : { y: 24, scale: 0.94 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }}>
            <Mascot pose="send" size={180} sticker />
            <p className="mt-4 font-wordmark text-[40px] leading-none">{t('apply.momentTitle')}</p>
            <p className="mt-3 max-w-xs text-[15.5px] leading-relaxed opacity-85">{n === 1 ? t('apply.momentBodyOne') : t('apply.momentBody', { n })}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
