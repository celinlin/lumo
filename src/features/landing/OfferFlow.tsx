import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { useI18n } from '@/i18n';

/**
 * Hero band: example offers turning slowly on a concave curve (cards at the edges come closer and turn inward).
 * Flat cards in the palette only (noir, blanc, gris; the highlighted one carries the vermillon point, since the hero CTA is the one vermillon fill per screen). Every offer and company here is fictional,
 * and the band says so. Hover or focus pauses it; with reduced motion it is a still, scrollable row.
 */
type L = { fr: string; en: string };
type Card = { kind: L; title: L; company: string; place: string; tone: 'vermillon' | 'ink' | 'white' | 'grey' };

const CARDS: Card[] = [
  { kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Chef·fe de projet digital', en: 'Digital project manager' }, company: 'Atelier Nova', place: 'Paris', tone: 'vermillon' },
  { kind: { fr: 'Stage · 6 mois', en: 'Internship · 6 months' }, title: { fr: 'Data analyst produit', en: 'Product data analyst' }, company: 'Helio', place: 'Lyon', tone: 'ink' },
  { kind: { fr: 'CDI', en: 'Permanent' }, title: { fr: 'Product designer junior', en: 'Junior product designer' }, company: 'Studio Pivot', place: 'Nantes', tone: 'white' },
  { kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Chargé·e de communication', en: 'Communications officer' }, company: 'Maison Orée', place: 'Bordeaux', tone: 'grey' },
  { kind: { fr: 'Stage · 4 mois', en: 'Internship · 4 months' }, title: { fr: 'Développeur·se front-end', en: 'Front-end developer' }, company: 'Kiosque', place: 'Lille', tone: 'ink' },
  { kind: { fr: 'CDD · 12 mois', en: 'Fixed-term · 12 months' }, title: { fr: 'Assistant·e marketing', en: 'Marketing assistant' }, company: 'Ligne 9', place: 'Marseille', tone: 'grey' },
  { kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Business developer', en: 'Business developer' }, company: 'Cobalt & Fils', place: 'Toulouse', tone: 'white' },
  { kind: { fr: 'Stage · 6 mois', en: 'Internship · 6 months' }, title: { fr: 'Chargé·e RH', en: 'HR officer' }, company: 'Plein Air', place: 'Rennes', tone: 'grey' },
  { kind: { fr: 'CDI', en: 'Permanent' }, title: { fr: 'Ingénieur·e données', en: 'Data engineer' }, company: 'Méridien', place: 'Paris', tone: 'ink' },
  { kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'UX researcher', en: 'UX researcher' }, company: 'Fauve', place: 'Strasbourg', tone: 'white' },
];

const TONE: Record<Card['tone'], string> = {
  // The hero CTA is the screen's one vermillon fill (charter), so the highlighted offer is marked by the point instead.
  vermillon: 'bg-white text-[#141414] border border-[#141414]',
  ink: 'bg-[#141414] text-[#F5F4EE]',
  white: 'bg-white text-[#141414] border border-[#141414]/15',
  grey: 'bg-[#E9E8E1] text-[#141414]',
};

const GAP = 36; // px between cards, measured along the curve
const SPEED = 0.06; // cards per second

export function OfferFlow() {
  const { t, locale } = useI18n();
  const reduce = useReducedMotion();
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  const wrap = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  pausedRef.current = paused;

  useEffect(() => {
    if (reduce) return;
    const n = CARDS.length;
    let pos = 0;
    let last = performance.now();
    let raf = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!pausedRef.current) pos = (pos + dt * SPEED) % n;
      const w = wrap.current?.clientWidth ?? 1200;
      const r = Math.max(520, w * 0.62);
      const cw = refs.current[0]?.offsetWidth ?? 230;
      const step = ((cw + GAP) / r) * (180 / Math.PI);
      refs.current.forEach((el, i) => {
        if (!el) return;
        let p = i - pos;
        p = ((p % n) + n) % n;
        if (p > n / 2) p -= n;
        const a = (p * step * Math.PI) / 180;
        const x = Math.sin(a) * r;
        const z = (1 - Math.cos(a)) * r * 0.55;
        const lim = Math.min(3.6, 75 / step);
        const hidden = Math.abs(p) > lim;
        el.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px) rotateY(${(-p * step).toFixed(2)}deg)`;
        el.style.opacity = hidden ? '0' : String(Math.min(1, lim - Math.abs(p)));
        el.style.zIndex = String(100 - Math.round(Math.abs(p) * 10));
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [reduce]);

  const card = (c: Card) => (
    <article className={`flex h-full flex-col justify-between rounded-[12px] p-5 ${TONE[c.tone]}`}>
      <p className="flex items-center gap-2 text-[13px] font-medium opacity-80">{c.tone === 'vermillon' && <span aria-hidden className="point" />}{c.kind[locale]}</p>
      <div>
        <h3 className="font-sans text-[22px] font-semibold normal-case leading-[1.15] tracking-[-0.01em]">{c.title[locale]}</h3>
        <p className="mt-3 text-[14px] opacity-80">{c.company} · {c.place}</p>
      </div>
    </article>
  );

  return (
    <div className="border-y border-line">
      {reduce ? (
        <ul className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 py-8 md:px-8 xl:px-16" aria-label={t('landing.flowLabel')}>
          {CARDS.map((c) => <li key={c.title.fr} className="h-[300px] w-[220px] shrink-0 snap-start">{card(c)}</li>)}
        </ul>
      ) : (
        <div
          ref={wrap}
          className="relative h-[340px] overflow-hidden sm:h-[400px]"
          style={{ perspective: '1100px' }}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <ul className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }} aria-label={t('landing.flowLabel')}>
            {CARDS.map((c, i) => (
              <li key={c.title.fr} ref={(el) => { refs.current[i] = el; }} className="absolute left-1/2 top-1/2 h-[270px] w-[200px] sm:h-[310px] sm:w-[230px]" style={{ opacity: 0 }}>
                {card(c)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="container-x pb-4 text-[12px] text-subtle">{t('landing.flowNote')}</p>
    </div>
  );
}
