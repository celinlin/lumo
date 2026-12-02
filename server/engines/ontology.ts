/**
 * Small bilingual skills & titles ontology used by matching, tailoring and ATS keyword mapping.
 * Deterministic, explainable, extensible. Canonical key -> aliases (lowercase, accent-insensitive).
 */
export const SKILLS: Record<string, string[]> = {
  'project management': ['gestion de projet', 'pilotage de projet', 'chef de projet', 'project manager', 'conduite de projet', 'pmo'],
  'product management': ['product manager', 'gestion de produit', 'product owner', 'po', 'roadmap', 'discovery produit'],
  agile: ['scrum', 'kanban', 'méthodes agiles', 'agilité', 'safe'],
  'digital transformation': ['transformation digitale', 'transformation numérique', 'digitalisation'],
  'data analysis': ['analyse de données', 'data analyst', 'analytics', 'analyse de donnees', 'business intelligence', 'bi'],
  sql: ['postgresql', 'mysql', 'bigquery', 'snowflake', 'requêtes sql'],
  python: ['pandas', 'numpy', 'py'],
  javascript: ['js', 'ecmascript', 'node.js', 'nodejs', 'node'],
  typescript: ['ts'],
  react: ['react.js', 'reactjs', 'next.js', 'nextjs'],
  excel: ['microsoft excel', 'tableur', 'vba', 'google sheets'],
  'power bi': ['powerbi'],
  tableau: [],
  figma: [],
  'ux design': ['ux', 'expérience utilisateur', 'user experience', 'ux/ui', 'ui/ux', 'product design', 'design produit'],
  'ui design': ['ui', 'interface utilisateur', 'design d\'interface'],
  'user research': ['recherche utilisateur', 'interviews utilisateurs', 'tests utilisateurs', 'usability testing'],
  marketing: ['marketing digital', 'digital marketing', 'growth', 'growth marketing', 'acquisition'],
  seo: ['référencement naturel', 'search engine optimization'],
  'content marketing': ['marketing de contenu', 'content', 'rédaction web', 'copywriting'],
  'social media': ['réseaux sociaux', 'community management', 'community manager'],
  sales: ['vente', 'commercial', 'business development', 'développement commercial', 'bizdev', 'account executive', 'prospection'],
  'customer success': ['relation client', 'customer experience', 'support client', 'account management', 'gestion de comptes'],
  finance: ['finance d\'entreprise', 'corporate finance', 'contrôle de gestion', 'fp&a', 'controlling'],
  accounting: ['comptabilité', 'comptable', 'audit financier'],
  'financial modeling': ['modélisation financière', 'business plan', 'valorisation', 'valuation'],
  consulting: ['conseil', 'consultant', 'strategy consulting', 'conseil en stratégie'],
  strategy: ['stratégie', 'stratégie d\'entreprise', 'corporate strategy'],
  'stakeholder management': ['gestion des parties prenantes', 'coordination transverse', 'cross-functional'],
  communication: ['communication', 'prise de parole', 'communication interne', 'relations presse'],
  leadership: ['management d\'équipe', 'team management', 'encadrement', 'people management', 'management'],
  negotiation: ['négociation'],
  'problem solving': ['résolution de problèmes', 'esprit d\'analyse', 'analytical skills'],
  english: ['anglais', 'bilingue anglais', 'fluent english'],
  french: ['français', 'francais'],
  spanish: ['espagnol'],
  german: ['allemand'],
  'machine learning': ['ml', 'apprentissage automatique', 'deep learning', 'ia', 'ai', 'intelligence artificielle'],
  'cloud': ['aws', 'gcp', 'azure', 'google cloud'],
  devops: ['ci/cd', 'docker', 'kubernetes', 'terraform'],
  java: [], go: ['golang'], 'c#': ['.net', 'dotnet'], ruby: ['rails', 'ruby on rails'], php: ['laravel', 'symfony'],
  hr: ['ressources humaines', 'rh', 'talent acquisition', 'recrutement', 'people ops', 'recruiting'],
  legal: ['juridique', 'droit', 'compliance', 'conformité'],
  'supply chain': ['logistique', 'achats', 'procurement', 'approvisionnement'],
  crm: ['salesforce', 'hubspot'],
  'event management': ['événementiel', 'organisation d\'événements'],
  research: ['recherche', 'veille', 'études'],
  writing: ['rédaction', 'écriture'],
};

export const TITLE_FAMILIES: Record<string, string[]> = {
  product: ['product manager', 'product owner', 'chef de produit', 'pm', 'product lead', 'head of product'],
  project: ['chef de projet', 'project manager', 'project lead', 'pmo', 'chargé de projet', 'chargée de projet', 'program manager'],
  data: ['data analyst', 'data scientist', 'analyste de données', 'data engineer', 'bi analyst', 'analytics'],
  engineering: ['software engineer', 'développeur', 'developpeur', 'developer', 'ingénieur logiciel', 'full stack', 'backend', 'frontend', 'sre', 'devops'],
  design: ['product designer', 'ux designer', 'ui designer', 'designer'],
  marketing: ['marketing', 'marketer', 'growth', 'growth marketer', 'brand', 'content', 'seo', 'communication'],
  sales: ['sales', 'account executive', 'business developer', 'business development', 'business development representative', 'commercial', 'sdr', 'bdr', 'account manager'],
  customer: ['customer success', 'support', 'customer experience', 'relation client', 'onboarding'],
  finance: ['finance', 'financial analyst', 'contrôleur de gestion', 'controller', 'fp&a', 'comptable', 'accountant', 'audit'],
  consulting: ['consultant', 'consulting', 'strategy', 'stratégie', 'business analyst'],
  operations: ['operations', 'ops', 'opérations', 'bizops', 'supply chain', 'logistique'],
  people: ['hr', 'rh', 'talent', 'talent acquisition', 'recruiter', 'people', 'recruteur', 'recruiting'],
};

export const norm = (s: string) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9#+.&/ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const aliasIndex = new Map<string, string>();
for (const [k, aliases] of Object.entries(SKILLS)) {
  aliasIndex.set(norm(k), k);
  for (const a of aliases) aliasIndex.set(norm(a), k);
}

export function canonicalSkill(s: string) {
  return aliasIndex.get(norm(s)) || norm(s);
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Find canonical skills mentioned in free text. */
export function extractSkills(text: string): string[] {
  const t = ` ${norm(text)} `;
  const found = new Set<string>();
  for (const [alias, canon] of aliasIndex) {
    if (alias.length < 2) continue;
    const re = new RegExp(`[ /(,]${escapeRe(alias)}[ /),.]`);
    if (re.test(t)) found.add(canon);
  }
  return [...found];
}

/** Feminine / inclusive French forms → base form, so "Cheffe de projet" and "Chargée de projet" resolve like the masculine. */
function degender(t: string) {
  return t.replace(/\bcheffe\b/g, 'chef').replace(/\bchargee\b/g, 'charge').replace(/\bdeveloppeuse\b/g, 'developpeur').replace(/\bconsultante\b/g, 'consultant').replace(/\b(\w+)\s?(?:·|\.)\s?e\b/g, '$1');
}

/** Job family by the most specific (longest) whole-word term found in the title. */
export function titleFamily(title: string): string | null {
  const t = ` ${degender(norm(title))} `;
  let best: { fam: string; len: number } | null = null;
  for (const [fam, words] of Object.entries(TITLE_FAMILIES)) {
    for (const w of words) {
      const nw = norm(w);
      if (t.includes(` ${nw} `) && (!best || nw.length > best.len)) best = { fam, len: nw.length };
    }
  }
  return best?.fam ?? null;
}

export function seniorityOf(title: string, text = ''): 'intern' | 'apprentice' | 'junior' | 'mid' | 'senior' | 'lead' {
  const t = norm(`${title} ${text.slice(0, 600)}`);
  const tt = norm(title);
  if (/\b(stage|stagiaire|intern|internship)\b/.test(tt)) return 'intern';
  if (/\b(alternance|alternant|apprenti|apprentice|work study)\b/.test(tt)) return 'apprentice';
  if (/\b(head of|director|directeur|directrice|vp|chief)\b/.test(tt)) return 'lead';
  if (/\b(lead|principal|staff)\b/.test(tt)) return 'lead';
  if (/\b(senior|sr|confirme|experimente)\b/.test(tt)) return 'senior';
  if (/\b(junior|jr|graduate|debutant|entry)\b/.test(t)) return 'junior';
  return 'mid';
}

export function contractOf(text: string): string | null {
  const t = norm(text);
  if (/\b(stage|internship|intern)\b/.test(t)) return 'internship';
  if (/\b(alternance|apprentissage|apprenticeship|work study)\b/.test(t)) return 'apprenticeship';
  if (/\bv\.?i\.?e\b|volontariat international/.test(t)) return 'vie';
  if (/\b(cdd|fixed term|temporary|contract role)\b/.test(t)) return 'fixed_term';
  if (/\b(freelance|independant|contractor)\b/.test(t)) return 'freelance';
  if (/\b(cdi|full time|full-time|permanent|temps plein)\b/.test(t)) return 'permanent';
  return null;
}

export function remoteOf(text: string): 'remote' | 'hybrid' | 'onsite' | null {
  const t = norm(text);
  if (/\b(full remote|fully remote|100 remote|remote first|teletravail complet|remote)\b/.test(t) && !/hybrid|hybride/.test(t)) return 'remote';
  if (/\b(hybrid|hybride|teletravail partiel|jours de teletravail)\b/.test(t)) return 'hybrid';
  if (/\b(on site|onsite|sur site|presentiel)\b/.test(t)) return 'onsite';
  return null;
}

/** Human label for a canonical skill: the first alias actually written in `text` (keeps the user's / posting's own words). */
export function displayTerm(canon: string, text: string): string {
  const t = ` ${norm(text)} `;
  const terms = [canon, ...(SKILLS[canon] || [])].sort((a, b) => b.length - a.length);
  for (const a of terms) {
    const re = new RegExp(`[ /(,]${escapeRe(norm(a))}[ /),.]`);
    if (re.test(t)) {
      const raw = text.match(new RegExp(escapeRe(a), 'i'))?.[0];
      return raw || a;
    }
  }
  return canon;
}
