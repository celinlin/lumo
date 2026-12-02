import type { AppStatus } from './status';

export type Locale = 'fr' | 'en';
export type Goal = 'internship' | 'apprenticeship' | 'first_job' | 'switch_company' | 'grow' | 'reconversion' | 'explore';
export type WritingStyle = 'corporate' | 'premium' | 'entrepreneurial' | 'technical' | 'creative' | 'academic';

export interface User { id: string; email: string; name: string; locale: Locale; theme: 'system' | 'light' | 'dark'; createdAt: string }

export interface Experience {
  id: string; title: string; company: string; location?: string; start?: string; end?: string; current?: boolean;
  description?: string; achievements: string[]; skills: string[]; sort?: number;
}
export interface Education { id: string; school: string; degree?: string; field?: string; start?: string; end?: string; description?: string }
export interface Skill { id: string; name: string; category: 'hard' | 'soft' | 'tool'; level?: number }
export interface Language { id: string; name: string; level: string }
export interface ProfileItem { id: string; kind: 'certification' | 'project' | 'publication' | 'link'; title: string; org?: string; date?: string; url?: string; description?: string }

export interface Profile {
  headline: string; summary: string; firstName: string; lastName: string; phone: string; email: string; city: string; country: string;
  links: { label: string; url: string }[]; mobility: string; availability: string; workAuthorization: string;
  goal: Goal | null; onboardingStep: number; onboardingDone: boolean; agentPaused: boolean;
}

export interface Passport {
  profile: Profile; experiences: Experience[]; education: Education[]; skills: Skill[]; languages: Language[]; items: ProfileItem[];
  completeness: { score: number; missing: string[] };
}

export interface Preferences {
  roles: string[]; sectors: string[]; contracts: string[]; seniority: string; locations: string[]; remote: 'any' | 'onsite' | 'hybrid' | 'remote';
  mobility: string; salaryMin: number | null; salaryCurrency: string; availabilityDate: string; languages: string[];
  preferredCompanies: string[]; excludedCompanies: string[]; excludedSectors?: string[]; companySizes: string[]; environments: string[]; growthSkills: string[];
  mandatory: string[]; // keys among: roles, contracts, locations, remote, salaryMin, languages, excludedCompanies
}

export interface WritingPrefs {
  style: WritingStyle; samples: string[]; rules: { id: string; kind: 'avoid' | 'prefer'; text: string; createdAt: string }[];
  cvLength: 1 | 2; cvTemplate: 'editorial' | 'classic' | 'compact'; appLanguage: 'auto' | 'fr' | 'en';
  personalization: 'light' | 'balanced' | 'deep'; coverLetter: 'when_required' | 'always' | 'never'; vocabAdaptation: 'low' | 'medium' | 'high';
  neverShare: string[]; salaryRule: 'never' | 'if_required' | 'always'; allowedDocs: string[];
}

export interface JobSourceRef { source: string; url: string; externalId: string; fetchedAt: string }
export interface Job {
  id: string; title: string; company: { id: string; name: string; logoUrl?: string | null; domain?: string | null; description?: string | null };
  location: string; country?: string; contract?: string | null; remote?: string | null;
  salary?: { min?: number | null; max?: number | null; currency?: string | null; text?: string | null } | null;
  descriptionText: string; publishedAt?: string | null; lastCheckedAt: string; status: 'active' | 'expired' | 'unknown';
  applyUrl: string; atsType: string; sources: JobSourceRef[]; isDemo: boolean; skills: string[];
}

export interface MatchBreakdown { key: string; label: string; score: number; weight: number; note: string }
export interface Match {
  score: number; breakdown: MatchBreakdown[]; explanation: string; strengths: string[]; gaps: string[];
  eligibility: { ok: boolean; blockers: string[] }; atsReadability?: number;
}
export interface DiscoverCard extends Job {
  match: Match; reason: string; discovery?: boolean;
  /** Which of the user's own criteria this offer meets ("Tu cherches : CDI · Paris"). */
  because?: string[];
  /** The agent can submit it end-to-end (sandbox or enabled connector) vs. assisted sending. */
  simplified?: boolean;
}

export interface Change {
  id: string; kind: 'added' | 'rephrased' | 'moved' | 'removed'; section: string;
  before?: string; after?: string;           // human-readable diff text
  path?: string; value?: any; prev?: any;    // machine-applicable: value set at path (prev = base value)
  reason: string; status: 'pending' | 'accepted' | 'rejected';
}
export interface QualityReport { ok: boolean; checks: { key: string; label: string; ok: boolean; detail?: string }[] }

export interface ApplicationSummary {
  id: string; status: AppStatus; job: Job; match?: Match | null; createdAt: string; updatedAt: string;
  /** Qualitative fit (tier + reasons). The UI shows this, never `match.score`. */
  fit?: { tier: { key: 'strong' | 'check' | 'stretch'; label: string }; reasons: string[] } | null;
  cvDocId?: string | null; cvVersionId?: string | null; letterDocId?: string | null; letterVersionId?: string | null;
  missing: { key: string; question: string }[]; quality?: QualityReport | null; changesCount: number;
  channel: 'auto' | 'assisted' | 'sandbox'; channelLabel: string; dossierHash?: string | null; authorizedHash?: string | null;
  submittedAt?: string | null; confirmation?: { kind: string; detail: string; at: string; screenshotUrl?: string } | null;
  snoozedUntil?: string | null; nextStep?: string | null;
}

export interface ActivityItem { id: string; kind: string; title: string; detail?: string; state: 'running' | 'done' | 'blocked' | 'info'; createdAt: string; link?: string }
