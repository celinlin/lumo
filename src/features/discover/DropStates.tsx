import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'motion/react';
import { useI18n } from '@/i18n';
import { Button } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { Mascot } from '@/components/Mascot';
import type { DropProgress } from './types';

/**
 * First build of the day (~5 s: the whole live catalog is scored). Lumo searches; each line describes a real
 * step of that build (read offers → compare with the profile and hard criteria → keep the best).
 */
export function DropLoading() {
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = setTimeout(() => setVisible(true), 250); // cached drops answer instantly: no flash
    const tick = setInterval(() => setStep((s) => Math.min(2, s + 1)), 1700);
    return () => { clearTimeout(show); clearInterval(tick); };
  }, []);
  const lines = [t('discover.loading1'), t('discover.loading2'), t('discover.loading3')];
  return (
    <div role="status" aria-live="polite" className="flex h-full flex-col items-center justify-center px-6 text-center" style={{ opacity: visible ? 1 : 0, transition: 'opacity 180ms' }}>
      <Mascot pose="explore" size={150} />
      <motion.p key={step} initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.28 }} className="mt-5 max-w-xs text-[19px] font-medium leading-snug">
        {lines[step]}
      </motion.p>
      <ol aria-hidden className="mt-5 flex gap-1.5">
        {lines.map((_, i) => <li key={i} className={`h-1 w-8 rounded-full transition-colors duration-280 ${i <= step ? 'bg-accent' : 'bg-ink/15'}`} />)}
      </ol>
      <p className="mt-4 text-[13px] text-muted">{t('discover.loadingNote')}</p>
    </div>
  );
}

function Shell({ pose, title, body, children }: { pose: 'rest' | 'blocked' | 'wave'; title: string; body?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center px-5 py-8 text-center">
      <Mascot pose={pose} size={140} />
      <h2 className="mt-4 max-w-sm font-sans text-[22px] font-medium normal-case leading-snug tracking-[-0.01em] sm:text-[24px]">{title}</h2>
      {body && <div className="mt-2 max-w-sm text-[14.5px] leading-relaxed text-muted">{body}</div>}
      {children && <div className="mt-6 flex w-full max-w-xs flex-col gap-2.5">{children}</div>}
    </div>
  );
}

/** The day's drop is finished: Lumo rests. A recap in words, then three ways to go on. */
export function DropEnd({ progress, onFavorites, onList, onWatch }: { progress: DropProgress; onFavorites: () => void; onList: () => void; onWatch: () => void }) {
  const { t } = useI18n();
  const parts = [
    progress.liked && (progress.liked === 1 ? t('discover.recapLikedOne') : t('discover.recapLiked', { n: progress.liked })),
    progress.saved && (progress.saved === 1 ? t('discover.recapSavedOne') : t('discover.recapSaved', { n: progress.saved })),
    progress.passed && (progress.passed === 1 ? t('discover.recapPassedOne') : t('discover.recapPassed', { n: progress.passed })),
  ].filter(Boolean) as string[];
  return (
    <Shell pose="rest" title={t('discover.endTitle')} body={<>
      <p>{t('discover.endBody')}</p>
      {parts.length > 0 && <p className="mt-3 font-mono text-[11.5px] uppercase tracking-[0.1em] text-ink/70">{parts.join(' · ')}</p>}
      {progress.liked > 0 && <Link to="/app/apply" className="link mt-3 inline-block text-[14px]">{t('discover.endSeeDossiers')}</Link>}
    </>}>
      <Button variant={progress.saved ? 'primary' : 'secondary'} onClick={onFavorites} icon={<Icon name="bookmark" size={17} />}>{t('discover.endFavorites')}</Button>
      <Button variant="secondary" onClick={onList} icon={<Icon name="list" size={17} />}>{t('discover.endList')}</Button>
      <Button variant="ghost" onClick={onWatch} icon={<Icon name="eye" size={17} />}>{t('discover.endWatch')}</Button>
    </Shell>
  );
}

export function DropEmpty({ searching, onWatch, onSearch }: { searching: boolean; onWatch: () => void; onSearch: () => void }) {
  const { t } = useI18n();
  return (
    <Shell pose="rest" title={t('discover.emptyTitle')} body={<>
      <p>{t('discover.emptyBody')}</p>
      <p className="mt-1">{searching ? t('discover.emptySearching') : t('discover.emptyNotSearching')}</p>
      <Link to="/app/profile" className="link mt-3 inline-block text-[14px]">{t('discover.editCriteria')}</Link>
    </>}>
      <Button variant="secondary" onClick={onWatch} icon={<Icon name="eye" size={17} />}>{t('discover.endWatch')}</Button>
      <Button variant="ghost" onClick={onSearch} icon={<Icon name="search" size={17} />}>{t('discover.searchMyself')}</Button>
    </Shell>
  );
}

export function DropError({ onRetry }: { onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="h-full">
      <Shell pose="blocked" title={t('discover.errorTitle')} body={t('discover.errorBody')}>
        <Button onClick={onRetry} icon={<Icon name="refresh" size={17} />}>{t('discover.retry')}</Button>
      </Shell>
    </div>
  );
}
