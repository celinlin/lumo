import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { ApplicationSummary } from '@shared/types';
import { Button, CompanyLogo, Sheet, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { AgentMark } from '@/components/Agent';
import { useT } from '@/i18n';
import { api } from '@/lib/api';
import { haptic } from '@/lib/haptics';
import { ChannelBadge } from './shared';

/** Confirmation sheet listing exactly what will be sent, then the validation moment. */
export function AuthorizeSheet({ open, onClose, items, answersCount, onDone }: { open: boolean; onClose: () => void; items: ApplicationSummary[]; answersCount?: Record<string, number>; onDone: (okIds: string[]) => void }) {
  const t = useT();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState<number | null>(null);
  const n = items.length;

  const confirm = async () => {
    setBusy(true);
    try {
      const r = await api.post<{ results: { id: string; ok: boolean; error?: string }[] }>('/api/applications/authorize', { ids: items.map((i) => i.id) });
      const ok = r.results.filter((x) => x.ok).map((x) => x.id);
      const ko = r.results.length - ok.length;
      haptic([12, 40, 18]);
      onClose();
      if (ok.length) setCelebrate(ok.length);
      setTimeout(() => setCelebrate(null), 1700);
      toast.push(ko ? { title: t('apply.authorizePartial', { ok: ok.length, ko }), tone: 'error' } : { title: t('apply.authorizedToast'), body: t('apply.authorizedToastBody'), tone: 'success' });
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
          <Button full size="lg" onClick={confirm} loading={busy} icon={<Icon name="send" size={18} />}>
            {n > 1 ? t('apply.confirmCtaN', { n }) : t('apply.confirmCta')}
          </Button>
        }
      >
        <p className="mb-4 text-[14.5px] text-muted">{t('apply.confirmIntro')}</p>
        <ul className="divide-y divide-line/70 rounded-xl2 border border-line/70 bg-surface">
          {items.map((a) => (
            <li key={a.id} className="flex items-start gap-3 p-4">
              <CompanyLogo name={a.job.company.name} url={a.job.company.logoUrl} size={40} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[15px] font-bold">{a.job.company.name}</p>
                <p className="truncate text-[13.5px] text-muted">{a.job.title}</p>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                  <span className="rounded-full bg-raised px-2 py-0.5 font-semibold">{t('apply.confirmDocs', { v: versionOf(a) })} {a.letterVersionId ? t('apply.confirmLetter') : `· ${t('apply.confirmNoLetter')}`}</span>
                  {answersCount?.[a.id] != null && <span className="rounded-full bg-raised px-2 py-0.5 font-semibold">{t('apply.confirmAnswers', { n: answersCount[a.id] })}</span>}
                  <ChannelBadge channel={a.channel} />
                </div>
                <p className="mt-1.5 truncate text-[12px] text-muted">{a.channel === 'sandbox' ? destination(a.job.applyUrl) : `${a.channelLabel} · ${destination(a.job.applyUrl)}`}</p>
              </div>
            </li>
          ))}
        </ul>
      </Sheet>
      <Celebration n={celebrate} />
    </>
  );
}

function versionOf(a: ApplicationSummary) {
  return (a as any).cvVersion ?? '·';
}
export function destination(url: string) {
  try {
    return url.startsWith('/') ? 'ATS de test (local)' : new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Short validation moment: the agent "takes" the dossiers. Respects reduced motion. */
export function Celebration({ n }: { n: number | null }) {
  const t = useT();
  const reduce = useReducedMotion();
  return (
    <AnimatePresence>
      {n != null && (
        <motion.div className="pointer-events-none fixed inset-0 z-[55] grid place-items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-live="assertive">
          <div className="absolute inset-0 bg-bg/70 backdrop-blur-sm" />
          <motion.div className="relative flex flex-col items-center text-center" initial={reduce ? false : { scale: 0.8, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
            <div className="relative">
              {!reduce &&
                Array.from({ length: 10 }).map((_, i) => (
                  <motion.span
                    key={i}
                    className="absolute left-1/2 top-1/2 h-2.5 w-2.5 rounded-full"
                    style={{ background: i % 3 === 0 ? 'rgb(var(--lime))' : i % 3 === 1 ? 'rgb(var(--iris))' : 'rgb(var(--forest))' }}
                    initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                    animate={{ x: Math.cos((i / 10) * Math.PI * 2) * 90, y: Math.sin((i / 10) * Math.PI * 2) * 90, opacity: 0, scale: 0.4 }}
                    transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1], delay: 0.1 }}
                  />
                ))}
              <AgentMark state="sent" size={88} label="" />
              <motion.span className="absolute -bottom-1 -right-1 grid h-9 w-9 place-items-center rounded-full bg-lime text-lime-ink ring-4 ring-bg" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25, type: 'spring', stiffness: 500, damping: 20 }}>
                <Icon name="check" size={20} strokeWidth={2.6} />
              </motion.span>
            </div>
            <p className="mt-6 font-display text-3xl font-extrabold tracking-tight">{t('apply.successTitle')}</p>
            <p className="mt-1 text-[15px] text-muted">{n === 1 ? t('apply.successBodyOne') : t('apply.successBody', { n })}</p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
