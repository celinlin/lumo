import { useCallback, useEffect, useState } from 'react';
import type { DailyDropRaw, SwipeAction } from '@/features/discover/types';

/**
 * The visitor's state, kept in localStorage so a reload (or a detour through LinkedIn) keeps everything:
 * answers, the 8 cards received, the decisions taken and where they are in the flow.
 * Nothing here is sent anywhere until signup (then: POST /api/auth/signup with `visitor`, or /api/visitor/claim).
 */
export const LOOKING = ['internship', 'apprenticeship', 'first_job', 'fixed_term'] as const;
export const DOMAINS = ['tech', 'data', 'product', 'marketing', 'sales', 'finance', 'consulting', 'hr', 'legal', 'design', 'industry', 'supply'] as const;
export const PLACES = ['paris', 'lyon', 'lille', 'bordeaux', 'marseille', 'nantes', 'toulouse', 'remote', 'anywhere'] as const;
export const LEVELS = ['bac3', 'master', 'graduate'] as const;
export const PRIORITIES = ['big_company', 'startup', 'salary', 'remote', 'impact', 'training'] as const;
export const CITY_LABEL: Record<string, string> = { paris: 'Paris', lyon: 'Lyon', lille: 'Lille', bordeaux: 'Bordeaux', marseille: 'Marseille', nantes: 'Nantes', toulouse: 'Toulouse' };

export interface Answers {
  looking: string[];
  domains: string[];
  places: string[];
  level: string | null;
  priorities: string[];
}
export type VisitorItem = DailyDropRaw['items'][number] & {
  detail: { about: string; missions: string[]; mustHaves: string[]; excerpt: string };
};
export interface Feed { items: VisitorItem[]; more: number; total: number; corpus: number; key: string }
export type Phase = 'quiz' | 'feed' | 'cv';
export interface VisitorState {
  v: 1;
  phase: Phase;
  step: number;
  answers: Answers;
  feed: Feed | null;
  decisions: { jobId: string; action: SwipeAction }[];
  /** The swipes and answers were recorded on an account (signup or claim). */
  claimed: boolean;
}

const KEY = 'lumo.visitor.v1';
export const EMPTY: VisitorState = { v: 1, phase: 'quiz', step: 1, answers: { looking: [], domains: [], places: [], level: null, priorities: [] }, feed: null, decisions: [], claimed: false };

export function loadVisitor(): VisitorState {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as VisitorState) : null;
    if (s && s.v === 1 && s.answers) return { ...EMPTY, ...s, answers: { ...EMPTY.answers, ...s.answers } };
  } catch {}
  return EMPTY;
}
export function clearVisitor() {
  try { localStorage.removeItem(KEY); } catch {}
}

export function useVisitorState() {
  const [state, setState] = useState<VisitorState>(loadVisitor);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  }, [state]);
  const patch = useCallback((p: Partial<VisitorState> | ((s: VisitorState) => Partial<VisitorState>)) => setState((s) => ({ ...s, ...(typeof p === 'function' ? p(s) : p) })), []);
  return [state, patch, setState] as const;
}

export const answersKey = (a: Answers) => JSON.stringify([[...a.looking].sort(), [...a.domains].sort(), [...a.places].sort(), a.level, [...a.priorities].sort()]);
export const answersComplete = (a: Answers) => a.looking.length > 0 && a.domains.length > 0 && a.places.length > 0 && !!a.level;
/** What the server receives (and validates again with zod). */
export const payloadOf = (s: VisitorState) => ({ answers: s.answers, decisions: s.decisions.slice(0, 20) });
