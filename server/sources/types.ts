/** Normalised posting as produced by any source connector, before deduplication. */
export interface RawPosting {
  source: string;              // greenhouse | lever | ashby | jsonld | manual | demo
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
  salary?: { min?: number | null; max?: number | null; currency?: string | null; text?: string | null } | null;
  descriptionText: string;
  publishedAt?: string | null;
  atsType: string;             // greenhouse | lever | ashby | sandbox | unknown
  atsRef?: Record<string, any>;
  isDemo?: boolean;
}

export interface SourceConnector {
  id: string;
  label: string;
  /** true when usable without credentials; otherwise `requires` documents the prerequisite */
  enabled: boolean;
  requires?: string;
  fetchBoard?(token: string, companyName?: string): Promise<RawPosting[]>;
}
