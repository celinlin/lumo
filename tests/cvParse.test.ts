import { describe, it, expect } from 'vitest';
import { heuristicParse, parseRange, normDate, splitTitleCompany, parseLinkedInExport, parseCsv, fromLinkedInPdf } from '../server/engines/cvParse';

const FR = `Camille DURAND
Cheffe de projet digital
camille.durand@example.com · +33 6 12 34 56 78 · Paris
linkedin.com/in/camille-durand

PROFIL
Cheffe de projet digital depuis 2021, je pilote des refontes de parcours en ligne avec des équipes produit et data.

EXPÉRIENCES PROFESSIONNELLES
Cheffe de projet digital — Groupe Ventoux
09/2022 – aujourd'hui
• Pilotage de la refonte du tunnel de souscription avec une équipe de 9 personnes
• Mise en place des rituels Scrum dans 3 équipes
Chargée de projet e-commerce chez Lune & Fils, Lyon
Janv. 2021 - Août 2022
- Migration du catalogue produit vers un nouveau CMS (1 200 références)

FORMATION
IAE Lyon
Master Management des projets numériques
2018 – 2020

COMPÉTENCES
Gestion de projet, Scrum, SQL, Looker, Excel, Communication

LANGUES
Français (langue maternelle), Anglais (C1)
`;

const EN = `John Smith
Product Analyst
john.smith@mail.com | +44 7700 900123 | London

Experience
Product Analyst at Acme Corp
Jan 2021 - Present
• Built dashboards in Looker used by 40 people
• Ran A/B tests on onboarding
Data Intern - Globex
Jun 2019 – Dec 2019
• Automated reporting with Python

Education
BSc in Economics, University of Leeds, 2016 - 2019

Skills
SQL; Python; Tableau; Problem solving

Languages
English - Native, French - B2
`;

describe('cvParse helpers', () => {
  it('normalises dates', () => {
    expect(normDate('09/2022')).toBe('2022-09');
    expect(normDate('Janv. 2021')).toBe('2021-01');
    expect(normDate('Jan 2021')).toBe('2021-01');
    expect(normDate('2018')).toBe('2018');
  });
  it('parses ranges incl. present', () => {
    const r = parseRange("09/2022 – aujourd'hui")!;
    expect(r.start).toBe('2022-09');
    expect(r.current).toBe(true);
    expect(parseRange('Jun 2019 – Dec 2019')!.end).toBe('2019-12');
  });
  it('splits title/company', () => {
    expect(splitTitleCompany('Product Analyst at Acme Corp')).toEqual({ title: 'Product Analyst', company: 'Acme Corp' });
    expect(splitTitleCompany('Cheffe de projet — Groupe Ventoux')).toEqual({ title: 'Cheffe de projet', company: 'Groupe Ventoux' });
  });
});

describe('heuristicParse FR', () => {
  const d = heuristicParse(FR);
  it('reads contact', () => {
    expect(d.profile.email).toBe('camille.durand@example.com');
    expect(d.profile.phone).toContain('06'.slice(1));
    expect(d.profile.firstName).toBe('Camille');
    expect(d.profile.lastName).toBe('Durand');
    expect(d.profile.city).toBe('Paris');
    expect(d.profile.links?.[0].url).toContain('linkedin.com/in/camille-durand');
  });
  it('reads experiences', () => {
    expect(d.experiences).toHaveLength(2);
    expect(d.experiences[0]).toMatchObject({ title: 'Cheffe de projet digital', company: 'Groupe Ventoux', start: '2022-09', current: true });
    expect(d.experiences[0].achievements).toHaveLength(2);
    expect(d.experiences[1]).toMatchObject({ company: 'Lune & Fils', location: 'Lyon', start: '2021-01', end: '2022-08' });
  });
  it('reads education, skills, languages', () => {
    expect(d.education[0].school).toBe('IAE Lyon');
    expect(d.education[0].end).toBe('2020');
    expect(d.skills.map((s) => s.name)).toContain('SQL');
    expect(d.skills.find((s) => s.name === 'Communication')?.category).toBe('soft');
    expect(d.languages.map((l) => l.name)).toEqual(['Français', 'Anglais']);
  });
});

describe('heuristicParse EN', () => {
  const d = heuristicParse(EN);
  it('reads experiences and education', () => {
    expect(d.experiences).toHaveLength(2);
    expect(d.experiences[0]).toMatchObject({ title: 'Product Analyst', company: 'Acme Corp', current: true });
    expect(d.experiences[1]).toMatchObject({ title: 'Data Intern', company: 'Globex', end: '2019-12' });
    expect(d.education[0].school).toMatch(/Leeds/);
    expect(d.skills.map((s) => s.name)).toEqual(expect.arrayContaining(['SQL', 'Python', 'Tableau']));
    expect(d.languages[1]).toMatchObject({ name: 'French', level: 'B2' });
  });
});

describe('LinkedIn export', () => {
  it('parses CSV with quotes', () => {
    expect(parseCsv('a,b\n"x, y","z""q"\n')).toEqual([{ a: 'x, y', b: 'z"q' }]);
  });
  it('maps Positions/Education/Skills', () => {
    const d = parseLinkedInExport({
      'Profile.csv': 'First Name,Last Name,Headline\nCamille,Durand,Cheffe de projet',
      'Positions.csv': 'Company Name,Title,Description,Location,Started On,Finished On\nGroupe Ventoux,Cheffe de projet digital,"Pilotage de la refonte du tunnel de souscription",Paris,Sep 2022,\n',
      'Education.csv': 'School Name,Start Date,End Date,Notes,Degree Name,Activities\nIAE Lyon,2018,2020,,Master,\n',
      'Skills.csv': 'Name\nScrum\nSQL\n',
    });
    expect(d.experiences[0]).toMatchObject({ company: 'Groupe Ventoux', start: '2022-09', current: true });
    expect(d.education[0]).toMatchObject({ school: 'IAE Lyon', degree: 'Master' });
    expect(d.skills).toHaveLength(2);
  });
});

/* ───────── Added in the redesign: more layouts, dates, LinkedIn zip ───────── */
import zlib from 'node:zlib';
import { readLinkedInZip, splitColumns } from '../server/engines/cvParse';

describe('more date formats', () => {
  it('reads ISO-like and season dates', () => {
    expect(normDate('2022-03')).toBe('2022-03');
    expect(normDate('2021/9')).toBe('2021-09');
    expect(normDate('Été 2021')).toBe('2021-07');
    expect(parseRange('Summer 2020 – Fall 2021')).toMatchObject({ start: '2020-07', end: '2021-10' });
    expect(parseRange('2022-01 → 2023-06') ?? parseRange('2022-01 - 2023-06')).toMatchObject({ start: '2022-01', end: '2023-06' });
  });
});

describe('two-column PDF layouts', () => {
  it('splits side-by-side columns into separate lines', () => {
    expect(splitColumns('EXPÉRIENCE        COMPÉTENCES\nData Analyst — Qonto     SQL, Python').split('\n')).toEqual(['EXPÉRIENCE', 'Data Analyst — Qonto', '', 'COMPÉTENCES', 'SQL, Python']);
  });
  it('still finds the experience when the right column carries skills', () => {
    const d = heuristicParse(`Lina Haddad
lina@example.com

EXPÉRIENCE        LANGUES
Data Analyst — Qonto        Anglais (C1)
03/2021 – aujourd'hui
• Construction des tableaux de bord de suivi du churn`);
    expect(d.experiences[0]).toMatchObject({ title: 'Data Analyst', company: 'Qonto', start: '2021-03', current: true });
    expect(d.languages.map((l) => l.name)).toContain('Anglais');
  });
});

/** Builds a real zip (deflate) the way LinkedIn's export does. */
function makeZip(files: Record<string, string>) {
  const locals: Buffer[] = [], centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const raw = Buffer.from(text, 'utf8');
    const comp = zlib.deflateRawSync(raw);
    const nameB = Buffer.from(name);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(0, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameB.length, 26); lh.writeUInt16LE(0, 28);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameB.length, 28); ch.writeUInt32LE(offset, 42);
    locals.push(lh, nameB, comp);
    centrals.push(ch, nameB);
    offset += 30 + nameB.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

describe('LinkedIn zip export', () => {
  it('reads the CSVs straight from the zip and ignores the rest', () => {
    const zip = makeZip({
      'Profile.csv': 'First Name,Last Name,Headline,Summary,Geo Location\nLina,Haddad,Data Analyst,,"Paris, France"\n',
      'Positions.csv': 'Company Name,Title,Description,Location,Started On,Finished On\nQonto,Data Analyst,Tableaux de bord churn,Paris,Mar 2021,\n',
      'Email Addresses.csv': 'Email Address,Confirmed,Primary,Updated On\nlina@example.com,Yes,Yes,2024\n',
      'messages.csv': 'secret,stuff\n',
    });
    const files = readLinkedInZip(zip);
    expect(Object.keys(files).sort()).toEqual(['Email Addresses.csv', 'Positions.csv', 'Profile.csv']);
    const d = parseLinkedInExport(files);
    expect(d.profile).toMatchObject({ firstName: 'Lina', email: 'lina@example.com', city: 'Paris' });
    expect(d.experiences[0]).toMatchObject({ company: 'Qonto', start: '2021-03', current: true });
  });
  it('rejects a broken archive', () => {
    expect(() => readLinkedInZip(Buffer.from('PK not really a zip'))).toThrow('bad_zip');
  });
});

// Text of a LinkedIn profile saved as PDF (« Plus » > « Enregistrer au format PDF »), as unpdf extracts it:
// sidebar first, then the main column, lines wrapped by the PDF layout, "Page n of m" footers.
const LINKEDIN_PDF = `Coordonnées
camille.leroy.demo@example.com
www.linkedin.com/in/camille-
leroy-demo (LinkedIn)
Principales
compétences
Analyse de données
SQL
Power BI
Languages
Anglais (Professional
Working)
Français (Native or
Bilingual)
Certifications
Google Data Analytics
Camille Leroy
Étudiante en Master Data & Business Analytics | Recherche un stage de fin d'études en
data
Lyon, Auvergne-Rhône-Alpes, France
Résumé
Étudiante en dernière année de master, j'analyse des données clients et je construis
des tableaux de bord pour aider les équipes marketing à décider.
Expérience
Maison Vellin
Data Analyst (alternance)
septembre 2024 - Present (1 an 4 mois)
Lyon, Auvergne-Rhône-Alpes, France
Construction de tableaux de bord Power BI pour 3 équipes commerciales.
Automatisation du reporting hebdomadaire avec SQL et Python.
Atelier Brume
Stagiaire Business Analyst
avril 2024 - août 2024 (5 mois)
Villeurbanne, Auvergne-Rhône-Alpes, France
Analyse des ventes en ligne et segmentation de 12 000 clients.
Page 1 of 2
Formation
Université Lumière Lyon 2
Master, Data & Business Analytics · (2023 - 2025)
IUT Lyon 1
BUT, Science des données · (2020 - 2023)
Page 2 of 2`;

describe('LinkedIn profile PDF', () => {
  it('reads the sidebar and main column of a LinkedIn PDF', () => {
    const d = heuristicParse(LINKEDIN_PDF);
    expect(d.profile).toMatchObject({ firstName: 'Camille', lastName: 'Leroy', email: 'camille.leroy.demo@example.com', city: 'Lyon', headline: 'Étudiante en Master Data & Business Analytics' });
    expect(d.profile.links?.[0]?.url).toBe('https://www.linkedin.com/in/camille-leroy-demo');
    expect(d.profile.summary).toMatch(/^Étudiante en dernière année/);
    expect(d.experiences.map((e) => [e.title, e.company, e.start, e.end, e.current])).toEqual([
      ['Data Analyst (alternance)', 'Maison Vellin', '2024-09', '', true],
      ['Stagiaire Business Analyst', 'Atelier Brume', '2024-04', '2024-08', false],
    ]);
    expect(d.experiences[0].achievements).toHaveLength(2);
    expect(d.experiences[1].achievements[0]).toMatch(/^Analyse des ventes/);
    expect(d.education.map((e) => [e.school, e.start, e.end])).toEqual([['Université Lumière Lyon 2', '2023', '2025'], ['IUT Lyon 1', '2020', '2023']]);
    expect(d.skills.map((s) => s.name)).toEqual(['Analyse de données', 'SQL', 'Power BI']);
    expect(d.languages.map((l) => l.name)).toEqual(['Anglais', 'Français']);
    expect(d.items.map((i) => i.title)).toEqual(['Google Data Analytics']);
    expect(d.warnings).toEqual([]);
  });
  it('a company with several roles keeps its name on each role', () => {
    const t = LINKEDIN_PDF.replace('Atelier Brume\nStagiaire Business Analyst', 'Stagiaire Business Analyst').replace('Maison Vellin\nData Analyst', 'Maison Vellin\n1 an 9 mois\nData Analyst');
    const d = heuristicParse(t);
    expect(d.experiences.map((e) => e.company)).toEqual(['Maison Vellin', 'Maison Vellin']);
    expect(d.experiences[1].title).toBe('Stagiaire Business Analyst');
  });
  it('leaves an ordinary CV untouched', () => {
    expect(fromLinkedInPdf(FR)).toBeNull();
    expect(fromLinkedInPdf(EN)).toBeNull();
  });
});
