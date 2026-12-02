import type { DiscoverCard } from '@shared/types';

/** Card payload sent by /api/discover and /api/jobs/search (server: routes/jobs.ts `Card`). */
export type Card = DiscoverCard & { missions?: string[]; reasons?: string[]; seniority?: string; applicationStatus?: string | null };

export interface Learned { likes: string[]; dislikes: string[]; signals: number }

export interface DiscoverData {
  firstName: string;
  prefsStale: boolean;
  goal: string | null;
  learned: Learned;
  criteria: string[];
  counts: { available: number; newToday: number; toReview: number; actionRequired: number; preparing: number; swipedToday: number; saved: number; applied: number; interviews: number };
  deadlines: { id: string; at: string; kind: string | null; applicationId: string; company: string; title: string }[];
  completeness: number;
  cards: Card[];
}

export type SwipeAction = 'like' | 'pass' | 'save';
