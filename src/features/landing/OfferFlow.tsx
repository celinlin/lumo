import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'motion/react';
import { useI18n } from '@/i18n';
import { api } from '@/lib/api';

/**
 * Hero band: offers turning slowly on a concave curve (cards at the edges come closer and turn inward).
 * Flat colour cards in the palette only (vermillon, noir, blanc, gris). The cards are real open offers from
 * GET /api/public/showcase (one per company, with the company logo), each opening the visitor flow (/decouvrir).
 * The fictional cards below are only the fallback of the static preview (GitHub Pages, no API) and of an API error,
 * and the caption then says they are examples. Hover or focus pauses it; with reduced motion it is a still,
 * scrollable row.
 */
type L = { fr: string; en: string };
type Tone = 'vermillon' | 'ink' | 'white' | 'grey';
type Card = { key: string; kind: L; title: L; company: string; place: string; tone: Tone; logoUrl?: string | null; real?: boolean };
type ShowcaseItem = { id: string; title: string; contract: string | null; remote: string | null; place: string | null; company: { name: string; logoUrl: string | null; domain: string | null } };

const SAMPLE: Card[] = [
  { key: 's1', kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Chef·fe de projet digital', en: 'Digital project manager' }, company: 'Atelier Nova', place: 'Paris', tone: 'vermillon' },
  { key: 's2', kind: { fr: 'Stage · 6 mois', en: 'Internship · 6 months' }, title: { fr: 'Data analyst produit', en: 'Product data analyst' }, company: 'Helio', place: 'Lyon', tone: 'ink' },
  { key: 's3', kind: { fr: 'CDI', en: 'Permanent' }, title: { fr: 'Product designer junior', en: 'Junior product designer' }, company: 'Studio Pivot', place: 'Nantes', tone: 'white' },
  { key: 's4', kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Chargé·e de communication', en: 'Communications officer' }, company: 'Maison Orée', place: 'Bordeaux', tone: 'grey' },
  { key: 's5', kind: { fr: 'Stage · 4 mois', en: 'Internship · 4 months' }, title: { fr: 'Développeur·se front-end', en: 'Front-end developer' }, company: 'Kiosque', place: 'Lille', tone: 'ink' },
  { key: 's6', kind: { fr: 'CDD · 12 mois', en: 'Fixed-term · 12 months' }, title: { fr: 'Assistant·e marketing', en: 'Marketing assistant' }, company: 'Ligne 9', place: 'Marseille', tone: 'vermillon' },
  { key: 's7', kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'Business developer', en: 'Business developer' }, company: 'Cobalt & Fils', place: 'Toulouse', tone: 'white' },
  { key: 's8', kind: { fr: 'Stage · 6 mois', en: 'Internship · 6 months' }, title: { fr: 'Chargé·e RH', en: 'HR officer' }, company: 'Plein Air', place: 'Rennes', tone: 'grey' },
  { key: 's9', kind: { fr: 'CDI', en: 'Permanent' }, title: { fr: 'Ingénieur·e données', en: 'Data engineer' }, company: 'Méridien', place: 'Paris', tone: 'ink' },
  { key: 's10', kind: { fr: 'Alternance', en: 'Work-study' }, title: { fr: 'UX researcher', en: 'UX researcher' }, company: 'Fauve', place: 'Strasbourg', tone: 'white' },
];

/** Same colour rhythm as the sample band: vermillon, noir, blanc, gris, noir, vermillon, blanc, gris… */
const RHYTHM: Tone[] = ['vermillon', 'ink', 'white', 'grey', 'ink', 'vermillon', 'white', 'grey', 'ink', 'white'];
const KIND: Record<string, L> = {
  internship: { fr: 'Stage', en: 'Internship' }, apprenticeship: { fr: 'Alternance', en: 'Work-study' }, permanent: { fr: 'CDI', en: 'Permanent' },
  fixed_term: { fr: 'CDD', en: 'Fixed-term' }, freelance: { fr: 'Freelance', en: 'Freelance' }, vie: { fr: 'VIE', en: 'VIE' },
};
const STATIC_PREVIEW = import.meta.env.VITE_STATIC_PREVIEW === 'true';

function fromShowcase(items: ShowcaseItem[]): Card[] {
  return items.map((it, i) => {
    const kind = (it.contract && KIND[it.contract]) || { fr: 'Offre', en: 'Offer' };
    const remote = it.remote === 'remote' ? { fr: ' · télétravail', en: ' · remote' } : { fr: '', en: '' };
    return {
      key: it.id, kind: { fr: kind.fr + remote.fr, en: kind.en + remote.en }, title: { fr: it.title, en: it.title },
      company: it.company.name, place: it.place || '', tone: RHYTHM[i % RHYTHM.length], logoUrl: it.company.logoUrl, real: true,
    };
  });
}

/** Company logo on a white tile (logos are drawn for light backgrounds); the initial letter when there is none. */
function Logo({ name, url, tone }: { name: string; url?: string | null; tone: Tone }) {
  const [broken, setBroken] = useState(false);
  const initial = (name.trim()[0] || '?').toUpperCase();
  if (url && !broken) {
    return (
      <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-[10px] bg-white p-1.5 ring-1 ring-[#141414]/10">
        <img src={url} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" onError={() => setBroken(true)} />
      </span>
    );
  }
  const tile = tone === 'ink' ? 'bg-[#F5F4EE] text-[#141414]' : tone === 'vermillon' ? 'bg-[#141414] text-[#F5F4EE]' : 'bg-[#141414] text-[#F5F4EE]';
  return <span aria-hidden className={`grid h-10 w-10 shrink-0 place-items-center rounded-[10px] text-[17px] font-semibold ${tile}`}>{initial}</span>;
}

const TONE: Record<Tone, string> = {
  vermillon: 'bg-vermillon text-[#141414]',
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
  const [cards, setCards] = useState<Card[] | null>(STATIC_PREVIEW ? SAMPLE : null);

  useEffect(() => {
    if (STATIC_PREVIEW) return;
    let alive = true;
    api.get<{ items: ShowcaseItem[] }>('/api/public/showcase')
      .then((r) => { if (alive) setCards(r.items.length >= 6 ? fromShowcase(r.items) : SAMPLE); })
      .catch(() => { if (alive) setCards(SAMPLE); });
    return () => { alive = false; };
  }, []);
  const CARDS = cards || [];
  const real = !!CARDS[0]?.real;

  useEffect(() => {
    if (reduce || !CARDS.length) return;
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
        el.style.visibility = hidden ? 'hidden' : 'visible'; // off-curve cards leave the tab order
        el.style.zIndex = String(100 - Math.round(Math.abs(p) * 10));
      });
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [reduce, CARDS.length]);

  const card = (c: Card) => {
    const inner = (
      <article className={`flex h-full flex-col justify-between rounded-[18px] p-5 ${TONE[c.tone]}`}>
        <div className="flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium opacity-80">{c.kind[locale]}</p>
          {c.real && <Logo name={c.company} url={c.logoUrl} tone={c.tone} />}
        </div>
        <div>
          <h3 className={`font-sans font-semibold normal-case tracking-[-0.02em] ${c.real ? 'line-clamp-4 text-[21px] leading-[1.1]' : 'text-[24px] leading-[1.08]'}`}>{c.title[locale]}</h3>
          <p className="mt-3 truncate text-[13.5px] opacity-80">{c.place ? `${c.company} · ${c.place}` : c.company}</p>
        </div>
      </article>
    );
    if (!c.real) return inner;
    return (
      <Link to="/decouvrir" className="block h-full rounded-[18px] outline-none focus-visible:ring-4 focus-visible:ring-[#141414]/40" aria-label={t('landing.flowOpen', { title: c.title[locale], company: c.company })}>
        {inner}
      </Link>
    );
  };

  return (
    <div className="border-y border-line">
      {reduce ? (
        <ul className="flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 py-8 sm:px-6 lg:px-10" aria-label={t(real ? 'landing.flowLabel' : 'landing.flowLabelSample')}>
          {CARDS.map((c) => <li key={c.key} className="h-[300px] w-[220px] shrink-0 snap-start">{card(c)}</li>)}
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
          <ul className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }} aria-label={t(real ? 'landing.flowLabel' : 'landing.flowLabelSample')}>
            {CARDS.map((c, i) => (
              <li key={c.key} ref={(el) => { refs.current[i] = el; }} className="absolute left-1/2 top-1/2 h-[270px] w-[200px] sm:h-[310px] sm:w-[230px]" style={{ opacity: 0 }}>
                {card(c)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className="mx-auto w-full max-w-[1200px] px-4 pb-4 text-[12.5px] text-muted sm:px-6 lg:px-10">{cards ? t(real ? 'landing.flowNote' : 'landing.flowNoteSample') : '\u00a0'}</p>
    </div>
  );
}
