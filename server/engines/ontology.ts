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
  data: ['data analyst', 'data scientist', 'analyste de données', 'data engineer', 'bi analyst', 'analytics', 'machine learning engineer', 'ml engineer', 'ai engineer', 'data', 'machine learning', 'intelligence artificielle'],
  engineering: ['software engineer', 'développeur', 'developpeur', 'developer', 'ingénieur logiciel', 'full stack', 'backend', 'frontend', 'sre', 'devops', 'engineer', 'engineering', 'site reliability', 'ingénieur développement', 'ingénieur devops', 'ingénieur cloud', 'ingénieur informatique'],
  design: ['product designer', 'ux designer', 'ui designer', 'designer'],
  marketing: ['marketing', 'marketer', 'growth', 'growth marketer', 'brand', 'content', 'seo', 'communication'],
  sales: ['sales', 'account executive', 'business developer', 'business development', 'business development representative', 'commercial', 'sdr', 'bdr', 'account manager', 'sales engineer', 'solutions engineer', 'solution engineer', 'pre sales', 'presales', 'ingénieur commercial', 'ingénieur d\'affaires'],
  customer: ['customer success', 'support', 'customer experience', 'relation client', 'onboarding'],
  finance: ['finance', 'financial analyst', 'contrôleur de gestion', 'controller', 'fp&a', 'comptable', 'accountant', 'audit'],
  consulting: ['consultant', 'consulting', 'strategy', 'stratégie', 'business analyst'],
  operations: ['operations', 'ops', 'opérations', 'bizops', 'supply chain', 'logistique', 'logistics', 'achats', 'acheteur', 'acheteuse', 'purchasing', 'procurement', 'buyer', 'approvisionnement', 'approvisionneur'],
  people: ['hr', 'rh', 'talent', 'talent acquisition', 'recruiter', 'people', 'recruteur', 'recruiting'],
  legal: ['juriste', 'avocat', 'avocate', 'legal', 'counsel', 'legal counsel', 'paralegal', 'compliance', 'conformité', 'juridique', 'droit', 'dpo', 'privacy'],
  industry: ['ingénieur méthodes', 'ingénieur production', 'ingénieur qualité', 'ingénieur process', 'ingénieur procédés', 'ingénieur mécanique', 'ingénieur industrialisation', 'process engineer', 'quality engineer', 'manufacturing', 'manufacturing engineer', 'mechanical engineer', 'electrical engineer', 'hardware engineer', 'industrialisation', 'responsable production', 'chef d\'atelier', 'technicien', 'technician', 'maintenance', 'qhse', 'hse'],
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

// Compiled once (this runs for every offer × every user during matching).
// Short aliases that are ordinary words in prose ("go to market", "safe", "node of the network") are only matched
// by their unambiguous forms (golang, scaled agile, node.js…).
const AMBIGUOUS_ALIASES = new Set(['go', 'py', 'ts', 'safe', 'node', 'po']);
const aliasRes: [RegExp, string][] = [...aliasIndex].filter(([alias]) => alias.length >= 2 && !AMBIGUOUS_ALIASES.has(alias)).map(([alias, canon]) => [new RegExp(`[ /(,]${escapeRe(alias)}[ /),.]`), canon]);
const skillCache = new Map<string, string[]>();
/** Find canonical skills mentioned in free text. */
export function extractSkills(text: string): string[] {
  const key = text.length > 200 ? `${text.length}:${text.slice(0, 100)}:${text.slice(-100)}` : text;
  const hit = skillCache.get(key);
  if (hit) return [...hit];
  const t = ` ${norm(text)} `;
  const found = new Set<string>();
  for (const [re, canon] of aliasRes) if (!found.has(canon) && re.test(t)) found.add(canon);
  const out = [...found];
  if (skillCache.size > 20000) skillCache.clear();
  skillCache.set(key, out);
  return [...out];
}

/** Feminine / inclusive French forms → base form, so "Cheffe de projet" and "Chargée de projet" resolve like the masculine. */
function degender(t: string) {
  return t.replace(/\bcheffe\b/g, 'chef').replace(/\bchargee\b/g, 'charge').replace(/\bdeveloppeuse\b/g, 'developpeur').replace(/\bconsultante\b/g, 'consultant').replace(/\b(\w+)\s?(?:·|\.)\s?e\b/g, '$1');
}

// Normalised once: titleFamily runs for every offer of every feed.
const familyWords: [string, string][] = Object.entries(TITLE_FAMILIES).flatMap(([fam, words]) => words.map((w) => [fam, norm(w)] as [string, string]));
/** Job family by the most specific (longest) whole-word term found in the title. */
export function titleFamily(title: string): string | null {
  const t = ` ${degender(norm(title))} `;
  let best: { fam: string; len: number } | null = null;
  for (const [fam, nw] of familyWords) {
    if (t.includes(` ${nw} `) && (!best || nw.length > best.len)) best = { fam, len: nw.length };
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
  if (/\b(cdd|fixed term|temporary|contract role|short term contract|short term|temporary contract|interim|maternity cover|parental leave cover|remplacement|contrat court|mission de \d+ mois)\b/.test(t)) return 'fixed_term';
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
// The same texts (a posting, a profile) are labelled many times in a row, one call per skill: keep their normalised
// form and the compiled term patterns. Pure caches, same results.
const normedTexts = new Map<string, string>();
const termRes = new Map<string, { a: string; re: RegExp; raw: RegExp }[]>();
export function displayTerm(canon: string, text: string): string {
  let t = normedTexts.get(text);
  if (t === undefined) {
    if (normedTexts.size > 64) normedTexts.clear();
    t = ` ${norm(text)} `;
    normedTexts.set(text, t);
  }
  let terms = termRes.get(canon);
  if (!terms) {
    if (termRes.size > 4000) termRes.clear(); // canonical skills are a bounded set, free skill names are not
    terms = [canon, ...(SKILLS[canon] || [])].sort((a, b) => b.length - a.length).map((a) => ({ a, re: new RegExp(`[ /(,]${escapeRe(norm(a))}[ /),.]`), raw: new RegExp(escapeRe(a), 'i') }));
    termRes.set(canon, terms);
  }
  for (const { a, re, raw } of terms) {
    if (re.test(t)) return text.match(raw)?.[0] || a;
  }
  return canon;
}

/* ───────────── Transferable skills (hybrid matching) ─────────────
 * Canonical skill → skills it transfers to, with partial credit. Read as: "someone who does X can credibly pick up Y".
 * Deliberately short and explainable; every edge is shown to the user as a reason. */
export const TRANSFERABLE: Record<string, string[]> = {
  'project management': ['product management', 'agile', 'stakeholder management', 'event management', 'digital transformation'],
  'product management': ['project management', 'user research', 'agile', 'data analysis', 'stakeholder management'],
  agile: ['project management', 'product management'],
  'data analysis': ['sql', 'excel', 'power bi', 'tableau', 'python', 'financial modeling', 'research'],
  sql: ['data analysis', 'power bi', 'tableau'],
  excel: ['data analysis', 'financial modeling', 'power bi'],
  'power bi': ['tableau', 'data analysis'],
  tableau: ['power bi', 'data analysis'],
  python: ['data analysis', 'machine learning'],
  javascript: ['typescript', 'react'],
  typescript: ['javascript', 'react'],
  react: ['javascript', 'typescript'],
  'ux design': ['ui design', 'user research', 'figma', 'product management'],
  'ui design': ['ux design', 'figma'],
  figma: ['ui design', 'ux design'],
  'user research': ['ux design', 'research', 'product management'],
  marketing: ['content marketing', 'seo', 'social media', 'communication', 'crm'],
  'content marketing': ['writing', 'seo', 'social media', 'communication'],
  seo: ['content marketing', 'marketing'],
  'social media': ['content marketing', 'communication', 'marketing'],
  communication: ['content marketing', 'social media', 'writing'],
  writing: ['content marketing', 'communication'],
  sales: ['customer success', 'negotiation', 'crm', 'stakeholder management'],
  'customer success': ['sales', 'stakeholder management', 'crm'],
  negotiation: ['sales', 'stakeholder management'],
  finance: ['accounting', 'financial modeling', 'excel', 'strategy'],
  accounting: ['finance', 'excel'],
  'financial modeling': ['finance', 'excel', 'data analysis'],
  consulting: ['strategy', 'stakeholder management', 'project management', 'problem solving'],
  strategy: ['consulting', 'problem solving'],
  leadership: ['stakeholder management', 'project management'],
  hr: ['communication', 'stakeholder management'],
  'supply chain': ['project management', 'negotiation', 'excel'],
  'machine learning': ['python', 'data analysis'],
  cloud: ['devops'],
  devops: ['cloud'],
  research: ['data analysis', 'writing', 'user research'],
};

/* ───────────── Sectors (excluded industries = hard; wanted sectors = soft) ───────────── */
export const SECTORS: Record<string, string[]> = {
  defense: ['défense', 'defense', 'armement', 'armes', 'weapons', 'military', 'militaire', 'missile'],
  tobacco: ['tabac', 'tobacco', 'cigarette', 'vape'],
  gambling: ['paris sportifs', 'jeux d\'argent', 'gambling', 'casino', 'betting', 'sportsbook'],
  oil_gas: ['pétrole', 'petrole', 'oil and gas', 'oil & gas', 'hydrocarbures', 'fossil fuels'],
  crypto: ['crypto', 'cryptocurrency', 'blockchain', 'web3', 'bitcoin', 'nft'],
  fintech: ['fintech', 'néobanque', 'neobank', 'paiement', 'payments', 'banking'],
  health: ['santé', 'sante', 'healthcare', 'health', 'medtech', 'médical', 'medical', 'hôpital', 'hospital', 'patients'],
  mobility: ['mobilité', 'mobilite', 'mobility', 'transport', 'automotive', 'automobile', 'covoiturage'],
  energy: ['énergie', 'energie', 'energy', 'renewable', 'renouvelable', 'solaire', 'solar'],
  retail: ['retail', 'e-commerce', 'ecommerce', 'commerce', 'marketplace'],
  education: ['edtech', 'éducation', 'education', 'formation', 'learning'],
  media: ['média', 'media', 'presse', 'streaming', 'music', 'musique'],
  gaming: ['jeux vidéo', 'video games', 'gaming', 'game studio', 'mobile games'],
  saas: ['saas', 'b2b software', 'logiciel'],
  luxury: ['luxe', 'luxury', 'mode', 'fashion'],
  public: ['secteur public', 'public sector', 'administration', 'collectivité'],
  nonprofit: ['association', 'ong', 'ngo', 'non-profit', 'nonprofit', 'esus'],
  ai: ['intelligence artificielle', 'artificial intelligence', 'machine learning', 'llm', 'generative ai'],
};
const sectorIndex: [string, RegExp][] = Object.entries(SECTORS).map(([k, words]) => [k, new RegExp(`(^| )(${[k.replace('_', ' '), ...words].map((w) => escapeRe(norm(w))).join('|')})( |$)`)]);
/** Canonical sector key for a free-text sector name typed by the user ("Santé", "Fintech", "Défense"). */
export function canonicalSector(s: string): string {
  const t = ` ${norm(s)} `;
  for (const [k, re] of sectorIndex) if (re.test(t.trim()) || re.test(t)) return k;
  return norm(s);
}
/** Sectors evidenced by a text (company description + posting). Requires ≥ 2 mentions to avoid one-off words. */
export function sectorsOf(text: string): string[] {
  const t = ` ${norm(text)} `;
  const out: string[] = [];
  for (const [k, re] of sectorIndex) {
    const g = new RegExp(re.source, 'g');
    const hits = t.match(g)?.length || 0;
    if (hits >= 2) out.push(k);
  }
  return out;
}

/* ───────────── Posting language (must-have language) ───────────── */
const STOP: Record<string, string[]> = {
  french: ['le', 'la', 'les', 'des', 'et', 'vous', 'nous', 'pour', 'avec', 'une', 'est', 'dans', 'sur', 'tu'],
  english: ['the', 'and', 'you', 'we', 'for', 'with', 'our', 'are', 'will', 'your', 'to', 'of', 'in'],
  german: ['der', 'die', 'und', 'das', 'wir', 'sie', 'mit', 'für', 'fur', 'ist', 'ein', 'eine', 'bei', 'auf'],
  spanish: ['el', 'los', 'las', 'y', 'con', 'para', 'una', 'del', 'por', 'nuestro', 'que', 'es'],
  italian: ['il', 'gli', 'della', 'con', 'per', 'una', 'che', 'del', 'siamo', 'nostro', 'sono'],
  portuguese: ['os', 'as', 'com', 'para', 'uma', 'do', 'da', 'que', 'nossa', 'voce', 'você', 'são'],
  dutch: ['de', 'het', 'een', 'en', 'wij', 'jij', 'met', 'voor', 'van', 'zijn', 'ons'],
};
/** Language the posting is written in (by stop-word frequency). Null when too short to tell. */
export function postingLanguage(text: string): string | null {
  const words = (text || '').toLowerCase().slice(0, 4000).split(/[^a-zà-ÿ]+/).filter(Boolean);
  if (words.length < 40) return null;
  let best: [string, number] | null = null;
  for (const [lang, sw] of Object.entries(STOP)) {
    const set = new Set(sw);
    const n = words.filter((w) => set.has(w)).length;
    if (!best || n > best[1]) best = [lang, n];
  }
  return best && best[1] / words.length > 0.04 ? best[0] : null;
}
const LANG_WORDS: Record<string, string> = {
  english: 'english|anglais', french: 'french|français|francais', spanish: 'spanish|espagnol|español', german: 'german|allemand|deutsch',
  italian: 'italian|italien|italiano', portuguese: 'portuguese|portugais|português', dutch: 'dutch|néerlandais|neerlandais',
};
const REQ_CUE = /(required|requis|indispensable|obligatoire|must|mandatory|fluent|fluency|courant|native|natif|bilingue|bilingual|ma[iî]trise|business level|professional (working )?proficiency|excellent|parfait|c1|c2)/i;
/** Languages the posting explicitly requires (a language named in a sentence that also carries a requirement cue). */
export function requiredLanguages(text: string): string[] {
  const out = new Set<string>();
  for (const sentence of (text || '').split(/[.\n•;!?]+/)) {
    if (!REQ_CUE.test(sentence)) continue;
    for (const [lang, words] of Object.entries(LANG_WORDS)) if (new RegExp(`\\b(${words})\\b`, 'i').test(sentence)) out.add(lang);
  }
  return [...out];
}
