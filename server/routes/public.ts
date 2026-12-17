import { Hono } from 'hono';
import { z } from 'zod';
import type { Job, Locale } from '../../shared/types';
import { requireAuth, type AuthEnv } from '../auth';
import { seniorityOf } from '../engines/ontology';
import { analyzeJob } from '../engines/writer';
import { SOURCE_LABELS } from '../engines/jobs';
import { channelFor } from '../agents/apply/connectors';
import { cleanMission, short } from './jobs';
import {
  FEED_SIZE, VisitorAnswersSchema, VisitorPayloadSchema, applyVisitorPayload, attractiveness, rankForVisitor, visitorCorpus, visitorFit,
  type VisitorAnswers, type VisitorPick,
} from '../engines/visitor';

/**
 * Public routes, no session: the visitor feed and the landing showcase. Read-only (no DB write), rate-limited per IP
 * (security/protect.ts) and behind the CSRF header like every POST /api/*. The feed returns at most FEED_SIZE full
 * cards and only a count for the rest: the gate is real, the other offers never leave the server before signup.
 */
export const publicRoutes = new Hono<AuthEnv>();

/** The card, in the Daily Drop item shape (offerFromDrop on the client), plus what the light detail sheet shows. */
function visitorCard(p: VisitorPick, a: VisitorAnswers, loc: Locale, position: number) {
  const job = p.job as Job & { missions?: string[]; seniority?: string | null; sourceName?: string; originalUrl?: string; sourceId?: string };
  const analysis = analyzeJob(job);
  const missions = analysis.missions.map(cleanMission).filter((x): x is string => !!x);
  const src = job.sources[0];
  return {
    position,
    decision: null,
    decidedAt: null,
    available: true,
    job: {
      id: job.id, title: job.title, company: { id: job.company.id, name: job.company.name, logoUrl: job.company.logoUrl ?? null, domain: job.company.domain ?? null },
      location: job.location, country: job.country ?? null, contract: job.contract ?? null, remote: job.remote ?? null, salary: job.salary ?? null,
      seniority: job.seniority ?? seniorityOf(job.title, job.descriptionText), publishedAt: job.publishedAt ?? null, lastCheckedAt: job.lastCheckedAt,
      missions: missions.slice(0, 2).map((x) => short(x)), applyUrl: job.applyUrl,
      source: { id: src?.source ?? null, name: src ? SOURCE_LABELS[src.source] || src.source : null, url: src?.url ?? job.applyUrl },
      simplified: channelFor(job).channel !== 'assisted', status: job.status,
    },
    fit: visitorFit(p, a, loc),
    detail: {
      about: short(analysis.about || job.company.description || '', 600),
      missions: missions.slice(0, 6),
      mustHaves: analysis.mustHaves.slice(0, 6),
      excerpt: short(job.descriptionText.replace(/\s+/g, ' '), 700),
    },
  };
}

/* Same answers within a minute → same response, without running the engine again. */
const feedCache = new Map<string, { at: number; body: any }>();
const FEED_TTL = 60_000;

publicRoutes.post('/api/public/feed', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const body = z.object({ answers: VisitorAnswersSchema, locale: z.enum(['fr', 'en']).default('fr') }).safeParse(raw);
  if (!body.success) return c.json({ error: 'invalid', issues: body.error.issues.map((i) => i.path.join('.')) }, 400);
  const { answers, locale } = body.data;
  const key = JSON.stringify([locale, [...answers.looking].sort(), [...answers.domains].sort(), [...answers.places].sort(), answers.level, [...answers.priorities].sort()]);
  const hit = feedCache.get(key);
  if (hit && Date.now() - hit.at < FEED_TTL) {
    c.header('Server-Timing', 'feed;dur=0;desc="cache"');
    return c.json(hit.body);
  }
  const r = rankForVisitor(answers, locale);
  const res = {
    items: r.picks.slice(0, FEED_SIZE).map((p, i) => visitorCard(p, answers, locale, i)),
    /** Offers that match these answers, beyond the cards above. */
    more: r.more,
    total: r.total,
    corpus: r.stats.corpus,
  };
  if (feedCache.size > 300) feedCache.delete(feedCache.keys().next().value as string);
  feedCache.set(key, { at: Date.now(), body: res });
  c.header('Server-Timing', `feed;dur=${r.stats.ms}`);
  return c.json(res);
});

/* ───────────── Landing showcase: a dozen real open offers, one per company ───────────── */
let showcase: { at: number; body: any } | null = null;
const SHOWCASE_TTL = 10 * 60_000;
const EARLY = new Set(['internship', 'apprenticeship']);
const FRANCE = /\b(france|paris|lyon|lille|bordeaux|marseille|nantes|toulouse|rennes|strasbourg|nice|montpellier|grenoble|ile-de-france|île-de-france)\b/i;

/**
 * Picks ~12 attractive real offers for the landing band: open, in France, junior-friendly (no senior or lead title),
 * from distinct companies, logo first, recent first, with a mix of stage, alternance and CDI.
 */
export function pickShowcase(jobs: Job[], n = 12) {
  const now = Date.now();
  const scored = jobs
    .filter((j) => j.status !== 'expired' && (j.country === 'France' || FRANCE.test(j.location || '')))
    .map((j) => {
      const sen = ((j as any).seniority as string | null) || seniorityOf(j.title, j.descriptionText);
      const age = j.publishedAt ? (now - Date.parse(j.publishedAt)) / 864e5 : 60;
      const score = attractiveness(j).score + (j.company.logoUrl ? 6 : 0) + (age <= 14 ? 3 : age <= 45 ? 1 : 0) + (sen === 'intern' || sen === 'apprentice' || sen === 'junior' ? 2 : 0) + (j.contract ? 1 : -4) - (j.title.length > 60 ? 2 : 0);
      return { j, sen, score };
    })
    .filter((x) => x.sen !== 'senior' && x.sen !== 'lead' && !/\b(head|director|directeur|directrice|vp|principal|staff|chief|manager)\b/i.test(x.j.title))
    .sort((a, b) => b.score - a.score);
  // Two lanes so the band shows both: stage/alternance and CDI/CDD. Then alternate them, one card per company.
  const early = scored.filter((x) => x.j.contract && EARLY.has(x.j.contract));
  const jobsLane = scored.filter((x) => !(x.j.contract && EARLY.has(x.j.contract)));
  const used = new Set<string>();
  const out: Job[] = [];
  const take = (lane: typeof scored) => {
    const x = lane.find((y) => !used.has(y.j.company.id));
    if (!x) return false;
    used.add(x.j.company.id);
    out.push(x.j);
    return true;
  };
  while (out.length < n) {
    const a = take(early);
    const b = out.length < n && take(jobsLane);
    const c2 = out.length < n && take(jobsLane);
    if (!a && !b && !c2) break;
  }
  return out;
}

publicRoutes.get('/api/public/showcase', (c) => {
  if (!showcase || Date.now() - showcase.at > SHOWCASE_TTL) {
    const picks = pickShowcase(visitorCorpus().jobs);
    showcase = {
      at: Date.now(),
      body: {
        items: picks.map((j) => ({
          id: j.id, title: j.title, contract: j.contract ?? null, remote: j.remote ?? null,
          place: (j.location || '').split(/[,;·(|]/)[0].replace(/\s*-\s*France$/i, '').replace(/[\u{1F1E6}-\u{1F1FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim() || null,
          company: { name: j.company.name, logoUrl: j.company.logoUrl ?? null, domain: j.company.domain ?? null },
        })),
        updatedAt: new Date().toISOString(),
      },
    };
  }
  c.header('Cache-Control', 'public, max-age=300');
  return c.json(showcase.body);
});

/** Signed-in after the visitor flow by another path (LinkedIn): record the answers and swipes kept in the browser. */
publicRoutes.post('/api/visitor/claim', requireAuth, async (c) => {
  const u = c.get('user');
  const body = VisitorPayloadSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!body.success) return c.json({ error: 'invalid' }, 400);
  const r = applyVisitorPayload(u.id, body.data);
  return c.json({ ok: true, ...r });
});

/** Background warm-up, called once at server start: the first visitor should not pay for loading every offer. */
export function warmPublic() {
  setTimeout(() => {
    import('../engines/visitor').then((m) => m.warmVisitorFeed()).catch((e) => console.error('[visitor] warm-up', e?.message || e));
  }, 1500);
}
