/** Normalised posting as produced by any source connector, before deduplication. Fields absent at the source stay null. */
export interface RawPosting {
  source: string;              // connector id (greenhouse | lever | ashby | smartrecruiters | teamtailor | recruitee | workday | careersite | france_travail | jsonld | url | manual | demo)
  externalId: string;          // stable id within the source
  url: string;                 // posting URL on that source
  applyUrl: string;            // official application URL
  official: boolean;           // true when the source is the employer's own ATS / career site
  company: { name: string; domain?: string | null; logoUrl?: string | null; description?: string | null };
  title: string;
  location: string;
  country?: string | null;
  contract?: string | null;
  remote?: string | null;
  seniority?: string | null;   // only when the source states it; otherwise derived from the title by the engine
  salary?: { min?: number | null; max?: number | null; currency?: string | null; text?: string | null } | null;
  descriptionText: string;
  publishedAt?: string | null;
  atsType: string;             // greenhouse | lever | ashby | smartrecruiters | teamtailor | recruitee | workday | sandbox | unknown
  atsRef?: Record<string, any>;
  isDemo?: boolean;
}

export type ConnectorKind = 'official_api' | 'public_feed' | 'career_site' | 'partner';
export type ConnectorStatus = 'active' | 'needs_credentials' | 'needs_partnership' | 'not_allowed';

export interface SourceConnector {
  id: string;
  label: string;
  kind: ConnectorKind;
  status: ConnectorStatus;
  /** Plain-language prerequisite / legal basis shown in admin. */
  requires?: string;
  /** Back-compat: true when status === 'active'. */
  enabled: boolean;
  /** Board-based sources (one employer per token). */
  fetchBoard?(token: string, companyName?: string): Promise<RawPosting[] | BoardListing>;
  /** Search-based sources (aggregators with an official API). */
  search?(q: { keywords?: string; location?: string; contracts?: string[] }): Promise<RawPosting[]>;
}

/**
 * What a board run saw. `complete` = the array (plus `listedIds`) is the employer's FULL current listing, so an
 * offer absent from it is gone. `listedIds` = ids present in the listing whose details were not fetched this run
 * (volume caps): they must not be expired. A plain array (old connectors) is treated as complete.
 */
export type BoardListing = RawPosting[] & { listedIds?: string[]; complete?: boolean };
export function listing(postings: RawPosting[], meta: { listedIds?: string[]; complete?: boolean } = {}): BoardListing {
  return Object.assign(postings, meta);
}
