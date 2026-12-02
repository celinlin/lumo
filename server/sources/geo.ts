import { norm } from '../engines/ontology';

/**
 * Country normalisation for every connector. Sources disagree ("FR", "France, Metropolitan", "fr", "Frankreich",
 * "Paris, Île-de-France") and hard location criteria need one spelling. Canonical value = English country name.
 * Unknown → null (never guessed).
 */
const ISO: Record<string, string> = {
  fr: 'France', gb: 'United Kingdom', uk: 'United Kingdom', us: 'United States', usa: 'United States', de: 'Germany', es: 'Spain', it: 'Italy',
  pt: 'Portugal', nl: 'Netherlands', be: 'Belgium', ch: 'Switzerland', lu: 'Luxembourg', ie: 'Ireland', at: 'Austria', dk: 'Denmark', se: 'Sweden',
  no: 'Norway', fi: 'Finland', pl: 'Poland', cz: 'Czechia', ro: 'Romania', bg: 'Bulgaria', gr: 'Greece', hu: 'Hungary', hr: 'Croatia', ee: 'Estonia',
  lt: 'Lithuania', lv: 'Latvia', ca: 'Canada', mx: 'Mexico', br: 'Brazil', ar: 'Argentina', cl: 'Chile', co: 'Colombia', in: 'India', cn: 'China',
  jp: 'Japan', kr: 'South Korea', sg: 'Singapore', hk: 'Hong Kong', au: 'Australia', nz: 'New Zealand', ae: 'United Arab Emirates', il: 'Israel',
  ma: 'Morocco', tn: 'Tunisia', za: 'South Africa', tr: 'Turkey', ua: 'Ukraine', rs: 'Serbia', mt: 'Malta', cy: 'Cyprus', sa: 'Saudi Arabia',
};
/** Country names and common spellings (EN / FR / native) → canonical. Keys are norm()-ed. */
const NAMES: Record<string, string> = {
  france: 'France', 'france metropolitan': 'France', 'france metropolitaine': 'France',
  'united kingdom': 'United Kingdom', 'royaume uni': 'United Kingdom', england: 'United Kingdom', scotland: 'United Kingdom', 'great britain': 'United Kingdom',
  'united states': 'United States', 'united states of america': 'United States', 'etats unis': 'United States',
  germany: 'Germany', allemagne: 'Germany', deutschland: 'Germany', spain: 'Spain', espagne: 'Spain', espana: 'Spain',
  italy: 'Italy', italie: 'Italy', italia: 'Italy', portugal: 'Portugal', netherlands: 'Netherlands', 'the netherlands': 'Netherlands', 'pays bas': 'Netherlands', nederland: 'Netherlands',
  belgium: 'Belgium', belgique: 'Belgium', switzerland: 'Switzerland', suisse: 'Switzerland', schweiz: 'Switzerland', luxembourg: 'Luxembourg',
  ireland: 'Ireland', irlande: 'Ireland', austria: 'Austria', autriche: 'Austria', denmark: 'Denmark', danemark: 'Denmark', sweden: 'Sweden', suede: 'Sweden',
  norway: 'Norway', finland: 'Finland', poland: 'Poland', pologne: 'Poland', czechia: 'Czechia', 'czech republic': 'Czechia', romania: 'Romania', roumanie: 'Romania',
  bulgaria: 'Bulgaria', greece: 'Greece', hungary: 'Hungary', croatia: 'Croatia', estonia: 'Estonia', lithuania: 'Lithuania', latvia: 'Latvia',
  canada: 'Canada', mexico: 'Mexico', brazil: 'Brazil', bresil: 'Brazil', argentina: 'Argentina', chile: 'Chile', colombia: 'Colombia',
  india: 'India', inde: 'India', china: 'China', chine: 'China', japan: 'Japan', japon: 'Japan', 'south korea': 'South Korea', korea: 'South Korea',
  singapore: 'Singapore', singapour: 'Singapore', 'hong kong': 'Hong Kong', australia: 'Australia', australie: 'Australia', 'new zealand': 'New Zealand',
  'united arab emirates': 'United Arab Emirates', uae: 'United Arab Emirates', israel: 'Israel', morocco: 'Morocco', maroc: 'Morocco', tunisia: 'Tunisia', tunisie: 'Tunisia',
  'south africa': 'South Africa', turkey: 'Turkey', turkiye: 'Turkey', ukraine: 'Ukraine', serbia: 'Serbia', malta: 'Malta', cyprus: 'Cyprus', 'saudi arabia': 'Saudi Arabia',
};
/** Cities / regions frequently written without their country. */
const CITIES: [RegExp, string][] = [
  [/\b(paris|lyon|marseille|lille|bordeaux|nantes|toulouse|nice|rennes|strasbourg|montpellier|grenoble|sophia antipolis|la defense|boulogne|neuilly|levallois|issy|ile de france|idf|rouen|toulon|dijon|angers|reims|clermont|tours|metz|nancy|aix en provence|annecy|saint denis|puteaux|courbevoie|nanterre|massy|saclay|orleans|le mans|caen|brest|limoges|amiens|besancon|perpignan|mulhouse|valence|pau|bayonne|la rochelle|poitiers|avignon|nimes)\b/, 'France'],
  [/\b(london|manchester|edinburgh|bristol|cambridge uk|birmingham|leeds|glasgow)\b/, 'United Kingdom'],
  [/\b(berlin|munich|munchen|hamburg|frankfurt|cologne|koln|stuttgart|dusseldorf|leipzig|dresden|hannover|hanover|nuremberg|nurnberg|bremen|essen|dortmund|kiel|rostock|wurzburg|hildesheim|weimar|mannheim|karlsruhe|bonn|niedersachsen|bayern|bavaria|nordrhein westfalen|baden wurttemberg|hessen|sachsen)\b/, 'Germany'],
  [/\b(madrid|barcelona|valencia spain|sevilla|seville|malaga|bilbao)\b/, 'Spain'],
  [/\b(milan|milano|rome|roma|turin|torino|naples|napoli|bologna|florence|firenze)\b/, 'Italy'],
  [/\b(lisbon|lisboa|porto)\b/, 'Portugal'],
  [/\b(amsterdam|rotterdam|utrecht|eindhoven|the hague)\b/, 'Netherlands'],
  [/\b(brussels|bruxelles|antwerp|anvers|ghent|gand|liege)\b/, 'Belgium'],
  [/\b(geneva|geneve|zurich|lausanne|basel|bern)\b/, 'Switzerland'],
  [/\b(dublin|cork|galway|waterford)\b/, 'Ireland'],
  [/\b(new york|nyc|san francisco|boston|seattle|austin|chicago|los angeles|denver|atlanta|miami|washington dc)\b/, 'United States'],
  [/\b(toronto|montreal|vancouver)\b/, 'Canada'],
  [/\b(sao paulo|rio de janeiro)\b/, 'Brazil'],
  [/\b(bangalore|bengaluru|pune|mumbai|hyderabad|chennai|new delhi)\b/, 'India'],
  [/\b(tokyo|osaka)\b/, 'Japan'],
  [/\b(sydney|melbourne)\b/, 'Australia'],
  [/\b(warsaw|warszawa|krakow)\b/, 'Poland'],
  [/\b(stockholm)\b/, 'Sweden'],
  [/\b(copenhagen)\b/, 'Denmark'],
  [/\b(vienna|wien)\b/, 'Austria'],
  [/\b(sofia)\b/, 'Bulgaria'],
  [/\b(dubai|abu dhabi)\b/, 'United Arab Emirates'],
  [/\b(casablanca|rabat)\b/, 'Morocco'],
];

/** Canonical country from an explicit country field (ISO code or name). */
export function normalizeCountry(raw?: string | null): string | null {
  if (!raw) return null;
  const n = norm(String(raw)).replace(/\./g, '');
  if (!n) return null;
  if (n.length <= 3 && ISO[n]) return ISO[n];
  if (NAMES[n]) return NAMES[n];
  const head = n.split(/[,(/-]/)[0].trim();
  if (NAMES[head]) return NAMES[head];
  return countryFromLocation(String(raw));
}

/**
 * Country read from a free-text location ("Paris, France", "Remote - Switzerland", "Tokyo, Japan").
 * Multi-location strings ("Paris · London") return the first country found, France first when it is one of them.
 */
export function countryFromLocation(loc?: string | null): string | null {
  const l = ` ${norm(loc || '')} `;
  if (!l.trim()) return null;
  const found: string[] = [];
  for (const [name, c] of Object.entries(NAMES)) if (l.includes(` ${name} `)) found.push(c);
  for (const [re, c] of CITIES) if (re.test(l)) found.push(c);
  // Trailing ISO code: "Paris, FR" / "Berlin, DE"
  const iso = (loc || '').match(/(?:,|\s-)\s*([A-Z]{2})\s*$/)?.[1]?.toLowerCase();
  if (iso && ISO[iso]) found.push(ISO[iso]);
  if (!found.length) return null;
  return found.includes('France') ? 'France' : found[0];
}

/** All countries mentioned by a multi-location string (used by hard location criteria). */
export function countriesIn(loc?: string | null): string[] {
  const out = new Set<string>();
  for (const part of String(loc || '').split(/[·;|\n]| \/ /)) {
    const c = countryFromLocation(part);
    if (c) out.add(c);
  }
  return [...out];
}
