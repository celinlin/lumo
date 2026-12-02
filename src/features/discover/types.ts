import type { DiscoverCard } from '@shared/types';

/** Legacy card payload (/api/jobs/search, /api/jobs/saved, undo). `match.score` exists for back-compat: never shown. */
export type Card = DiscoverCard & {
  missions?: string[]; reasons?: string[]; seniority?: string; applicationStatus?: string | null;
  sourceId?: string; sourceName?: string; originalUrl?: string;
  match: DiscoverCard['match'] & { tier?: { key: TierKey; label: string }; reasons?: string[]; hard?: { ok: boolean; blockers: { key: string; text: string }[] } };
};

export interface Learned { likes: string[]; dislikes: string[]; signals: number }

export type SwipeAction = 'like' | 'pass' | 'save';
export type TierKey = 'strong' | 'check' | 'stretch';

/** Fit as the server explains it: a qualitative tier and concrete reasons. Never a number. */
export interface Fit {
  tier: { key: TierKey; label: string };
  reasons: string[];
  gaps: string[];
  exploration: boolean;
  outsideCriteria: { key: string; text: string }[];
}

/** One offer as the Discover UI shows it (normalized from the Daily Drop or from a legacy card). */
export interface Offer {
  id: string;
  title: string;
  company: { id?: string; name: string; logoUrl: string | null; domain: string | null };
  location: string;
  contract: string | null;
  remote: string | null;
  salary: { min?: number | null; max?: number | null; currency?: string | null; text?: string | null } | null;
  publishedAt: string | null;
  lastCheckedAt: string | null;
  missions: string[];
  source: { name: string | null; url: string | null };
  simplified: boolean;
  isDemo: boolean;
  fit: Fit;
  /** Position in today's drop (relevance order); null outside the drop. */
  position: number | null;
}

export interface DropItem { position: number; decision: SwipeAction | null; decidedAt: string | null; available: boolean; offer: Offer }

export interface DropProgress { total: number; seen: number; remaining: number; liked: number; passed: number; saved: number; done: boolean }

export interface DailyDropRaw {
  day: string; size: number; generatedAt: string; semantic: string;
  progress: DropProgress;
  hardCriteria: string[];
  tiers: { key: TierKey; label: string }[];
  items: {
    position: number; decision: SwipeAction | null; decidedAt: string | null; available: boolean;
    job: {
      id: string; title: string; company: { id: string; name: string; logoUrl: string | null; domain: string | null };
      location: string; country: string | null; contract: string | null; remote: string | null; salary: Offer['salary'];
      publishedAt: string | null; missions: string[]; lastCheckedAt: string | null; applyUrl: string;
      source: { id: string | null; name: string | null; url: string | null }; simplified: boolean; status: string;
    };
    fit: Fit;
  }[];
}

export interface SwipeResult { ok: true; applicationId: string | null; interactionId: string; effect: 'preparation_queued' | 'saved' | 'dismissed'; sends: false; progress: DropProgress | null }

export interface WatchItem {
  id: string; input: string; label: string | null; createdAt: string;
  board: { id: string; ats: string; source: string; token: string; company: string; enabled: boolean } | null;
  status: 'ok' | 'collecting' | 'error' | 'disabled' | 'removed';
  lastRunAt: string | null; lastError: string | null; lastRun: { fetched: number; created: number; expired: number } | null;
  activeOffers: number; matchingOffers: number; notified: number; lastNotifiedAt: string | null;
  created?: boolean; detected?: { ats: string; token: string; evidence: 'url' | 'html' | 'json-ld' | 'slug-probe' };
}

const isDemoSource = (id: string | null | undefined) => id === 'demo';

export function offerFromDrop(it: DailyDropRaw['items'][number]): Offer {
  const j = it.job;
  return {
    id: j.id, title: j.title, company: { id: j.company.id, name: j.company.name, logoUrl: j.company.logoUrl, domain: j.company.domain },
    location: j.location, contract: j.contract, remote: j.remote, salary: j.salary, publishedAt: j.publishedAt, lastCheckedAt: j.lastCheckedAt,
    missions: j.missions || [], source: { name: j.source?.name ?? null, url: j.source?.url ?? j.applyUrl ?? null }, simplified: !!j.simplified,
    isDemo: isDemoSource(j.source?.id), fit: it.fit, position: it.position,
  };
}

/** Legacy card → Offer. Tier comes from match.tier (server); fallback 'check' — never derived from a percentage in the UI. */
export function offerFromCard(c: Card): Offer {
  const blockers = c.match?.hard?.blockers || [];
  return {
    id: c.id, title: c.title, company: { id: c.company.id, name: c.company.name, logoUrl: c.company.logoUrl ?? null, domain: c.company.domain ?? null },
    location: c.location, contract: c.contract ?? null, remote: c.remote ?? null, salary: c.salary ?? null, publishedAt: c.publishedAt ?? null,
    lastCheckedAt: c.lastCheckedAt ?? null, missions: c.missions || [],
    source: { name: c.sourceName ?? c.sources?.[0]?.source ?? null, url: c.originalUrl ?? c.applyUrl ?? null },
    simplified: !!c.simplified, isDemo: !!c.isDemo,
    fit: {
      tier: c.match?.tier ? { key: c.match.tier.key, label: c.match.tier.label } : { key: 'check', label: '' },
      reasons: (c.match?.reasons?.length ? c.match.reasons : c.reasons?.length ? c.reasons : [c.reason]).filter(Boolean),
      gaps: c.match?.gaps?.slice(0, 3) || [],
      exploration: !!c.discovery,
      outsideCriteria: blockers.map((b) => ({ key: b.key, text: b.text })),
    },
    position: null,
  };
}
