/**
 * DEMO ENVIRONMENT ONLY (DEMO_MODE, never in production).
 * - Registers fictional, clearly-labelled demo offers whose "career site" is the local sandbox ATS.
 * - Creates a demo account on request (button "Essayer la démo").
 * Real offers come from the Scout agent (official public ATS boards) in every mode.
 */
import { q, uid } from './index';
import { newUser } from '../auth';
import { upsertPosting } from '../engines/jobs';
import { registerSandboxJob } from '../routes/sandbox';
import { ensureDefaultBoards } from '../agents/scout';
import { DEFAULT_BOARDS } from '../sources/connectors';
import { savePassportSections, savePreferences, saveWriting } from '../engines/passport';
import { enqueue } from '../agents/queue';

const STD_Q = [
  { id: 'question_why', label: 'Pourquoi souhaitez-vous rejoindre notre entreprise ?', type: 'textarea' as const, required: true },
  { id: 'question_start', label: 'Quelles sont vos disponibilités (date de début) ?', type: 'text' as const, required: true },
  { id: 'question_auth', label: 'Êtes-vous autorisé·e à travailler en France ?', type: 'select' as const, required: true, options: ['Oui', 'Non'] },
];

const DEMO_JOBS = [
  {
    slug: 'atelier-nova-pm', company: 'Atelier Nova', title: 'Chef de projet digital', location: 'Paris', contract: 'permanent', remote: 'hybrid', salary: { min: 45000, max: 52000, currency: 'EUR' },
    about: 'Atelier Nova conçoit des outils de paiement pour les commerces indépendants. L\'équipe produit compte 25 personnes réparties entre Paris et Lyon.',
    missions: ['Piloter la refonte du parcours d\'inscription des commerçants, de la discovery au lancement', 'Coordonner les équipes produit, design et support autour d\'une roadmap trimestrielle', 'Suivre les indicateurs d\'activation et présenter les résultats au comité de direction'],
    must: ['3 ans d\'expérience en gestion de projet digital', 'Pratique des méthodes agiles (Scrum ou Kanban)', 'Aisance avec l\'analyse de données (SQL apprécié)', 'Anglais professionnel'],
    nice: ['Expérience en fintech ou paiement'], questions: STD_Q,
  },
  {
    slug: 'helio-product-analyst', company: 'Helio Mobility', title: 'Product Analyst', location: 'Lyon', contract: 'permanent', remote: 'hybrid', salary: null,
    about: 'Helio Mobility opère un réseau de vélos électriques partagés dans six villes françaises.',
    missions: ['Construire les tableaux de bord de suivi de la flotte et de l\'usage', 'Analyser les parcours utilisateurs pour orienter les priorités produit', 'Travailler avec les product managers sur le cadrage des tests A/B'],
    must: ['Maîtrise de SQL et d\'un outil de BI (Looker, Power BI ou Tableau)', 'Capacité à vulgariser des analyses pour des équipes non techniques'], nice: ['Python'], questions: STD_Q,
  },
  {
    slug: 'maison-oree-crm', company: 'Maison Orée', title: 'Chargé·e de marketing CRM', location: 'Paris', contract: 'fixed_term', remote: 'onsite', salary: { min: 38000, max: 42000, currency: 'EUR' },
    about: 'Maison Orée est une maison de maroquinerie française présente dans 14 boutiques en Europe.',
    missions: ['Concevoir les campagnes emailing et SMS des clientèles fidèles', 'Segmenter la base clients avec l\'équipe data', 'Mesurer la performance des campagnes et proposer des optimisations'],
    must: ['Expérience en marketing CRM ou marketing digital', 'Connaissance d\'un outil CRM (Salesforce, HubSpot ou équivalent)', 'Excellente expression écrite'], nice: ['Anglais'],
    questions: [...STD_Q, { id: 'question_portfolio', label: 'Pouvez-vous partager un exemple de campagne dont vous êtes fier·e (lien ou description) ?', type: 'textarea' as const, required: true }],
  },
  {
    slug: 'brindille-ops-intern', company: 'Brindille', title: 'Stage — Business Operations', location: 'Paris', contract: 'internship', remote: 'hybrid', salary: { min: 1400, max: 1400, currency: 'EUR', text: '1 400 € brut / mois' },
    about: 'Brindille livre des paniers de produits locaux aux entreprises franciliennes.',
    missions: ['Optimiser les tournées de livraison avec l\'équipe logistique', 'Automatiser le reporting hebdomadaire sur Google Sheets', 'Participer au lancement d\'une nouvelle zone de livraison'],
    must: ['Étudiant·e en école de commerce ou d\'ingénieurs', 'Excel ou Google Sheets avancé', 'Esprit d\'analyse'], nice: [], questions: STD_Q,
  },
  {
    slug: 'quartz-sante-po', company: 'Quartz Santé', title: 'Product Owner — Parcours patient', location: 'Remote (France)', contract: 'permanent', remote: 'remote', salary: { min: 55000, max: 62000, currency: 'EUR' },
    about: 'Quartz Santé développe un logiciel de prise de rendez-vous pour les centres de santé.',
    missions: ['Rédiger et prioriser le backlog de l\'équipe parcours patient', 'Mener des entretiens utilisateurs avec des secrétariats médicaux', 'Animer les rituels agiles de l\'équipe'],
    must: ['Expérience de product owner ou product manager', 'Pratique de la recherche utilisateur', 'Méthodes agiles'], nice: ['Secteur santé'], questions: STD_Q, captcha: true,
  },
  {
    slug: 'sillage-transfo', company: 'Coopérative Sillage', title: 'Consultant·e transformation digitale junior', location: 'Nantes', contract: 'permanent', remote: 'hybrid', salary: null,
    about: 'Sillage accompagne des collectivités et des associations dans leurs projets numériques.',
    missions: ['Animer des ateliers de cadrage avec les équipes clientes', 'Rédiger les cahiers des charges et suivre les prestataires', 'Former les utilisateurs aux nouveaux outils'],
    must: ['Première expérience en conseil ou gestion de projet', 'Qualités rédactionnelles', 'Goût pour l\'intérêt général'], nice: ['Connaissance du secteur public'], questions: STD_Q,
  },
  {
    slug: 'nordlys-data-alternance', company: 'Nordlys Energy', title: 'Alternance — Data Analyst', location: 'Lille', contract: 'apprenticeship', remote: 'hybrid', salary: null,
    about: 'Nordlys Energy installe et exploite des centrales solaires sur les toits d\'entrepôts.',
    missions: ['Fiabiliser les données de production des centrales', 'Construire des tableaux de bord pour les équipes maintenance', 'Automatiser les extractions avec Python'],
    must: ['Formation en data, statistiques ou école d\'ingénieurs', 'Bases en SQL et Python'], nice: ['Power BI'], questions: STD_Q,
  },
  {
    slug: 'studio-pivot-ux', company: 'Studio Pivot', title: 'Product Designer', location: 'Bordeaux', contract: 'permanent', remote: 'hybrid', salary: { min: 42000, max: 50000, currency: 'EUR' },
    about: 'Studio Pivot conçoit des applications mobiles pour des marques culturelles et sportives.',
    missions: ['Concevoir les parcours et interfaces de nouvelles applications', 'Construire et maintenir le design system sur Figma', 'Tester les prototypes avec des utilisateurs'],
    must: ['Portfolio en product design', 'Maîtrise de Figma', 'Expérience en UX design et tests utilisateurs'], nice: [], questions: STD_Q,
  },
];

function description(j: (typeof DEMO_JOBS)[number]) {
  return [
    'À propos', j.about, '', 'Tes missions', ...j.missions.map((m) => `• ${m}`), '', 'Ton profil', ...j.must.map((m) => `• ${m}`),
    ...(j.nice.length ? ['', 'Serait un plus', ...j.nice.map((m) => `• ${m}`)] : []), '', 'Cette offre est fictive et sert à démontrer le produit.',
  ].join('\n');
}

let seeded = false;
export async function seedPlatform() {
  if (seeded) return;
  seeded = true;
  ensureDefaultBoards(DEFAULT_BOARDS);
  const days = [0, 1, 1, 2, 3, 4, 6, 8];
  DEMO_JOBS.forEach((j, i) => {
    registerSandboxJob({ slug: j.slug, company: j.company, title: j.title, questions: j.questions, captcha: (j as any).captcha });
    upsertPosting({
      source: 'demo', externalId: j.slug, url: `/sandbox/ats/${j.slug}`, applyUrl: `/sandbox/ats/${j.slug}`, official: true,
      company: { name: j.company, description: j.about }, title: j.title, location: j.location, country: 'France', contract: j.contract, remote: j.remote,
      salary: j.salary, descriptionText: description(j), publishedAt: new Date(Date.now() - days[i] * 864e5).toISOString(), atsType: 'sandbox', atsRef: { slug: j.slug }, isDemo: true,
    });
  });
  // Platform scout run (real public boards) in the background.
  enqueue('scout', null, {}, { idempotencyKey: `scout:platform:${new Date().toISOString().slice(0, 13)}` });
}

export async function ensureDemoUser() {
  await seedPlatform();
  const email = 'demo@lumo.local';
  const ex = q.get<any>('SELECT id FROM users WHERE email=?', [email]);
  if (ex) return ex.id as string;
  const id = newUser(email, null, 'Camille Durand', 'fr', true);
  q.run("UPDATE candidate_profiles SET goal='switch_company', onboarding_done=1, onboarding_step=7 WHERE user_id=?", [id]);
  savePassportSections(id, {
    profile: {
      firstName: 'Camille', lastName: 'Durand', email, phone: '+33 6 00 00 00 00', headline: 'Cheffe de projet digital', city: 'Paris', country: 'France',
      summary: 'Cheffe de projet digital depuis 2021. Je pilote des refontes de parcours en ligne, de la phase de discovery au lancement, avec des équipes produit, design et data.',
      links: [{ label: 'LinkedIn', url: 'https://www.linkedin.com/in/demo-camille' }], mobility: 'Paris et Lyon', availability: 'Disponible sous 2 mois (préavis)', workAuthorization: 'Oui — nationalité française',
    } as any,
    experiences: [
      { id: '', title: 'Cheffe de projet digital', company: 'Groupe Ventoux', location: 'Paris', start: '2022-09', end: '', current: true, description: '', skills: ['gestion de projet', 'agile', 'SQL'], achievements: [
        'Pilotage de la refonte du tunnel de souscription en ligne avec une équipe de 9 personnes',
        'Participation à la mise en place des rituels Scrum dans 3 équipes',
        'Suivi des indicateurs de conversion avec des requêtes SQL et un tableau de bord Looker',
        'Coordination des prestataires et du support client pendant 2 lancements',
      ] },
      { id: '', title: 'Chargée de projet e-commerce', company: 'Lune & Fils', location: 'Lyon', start: '2021-01', end: '2022-08', description: '', skills: ['e-commerce', 'excel'], achievements: [
        'En charge de la migration du catalogue produit vers un nouveau CMS (1 200 références)',
        'Animation des points hebdomadaires avec les équipes marketing et logistique',
        'Création des reportings mensuels de ventes sur Excel',
      ] },
      { id: '', title: 'Stage — Assistante marketing', company: 'Atelier Bleu', location: 'Lyon', start: '2020-02', end: '2020-08', description: '', skills: ['marketing'], achievements: ['Rédaction des newsletters mensuelles', 'Organisation de 2 événements clients'] },
    ],
    education: [{ id: '', school: 'IAE Lyon', degree: 'Master', field: 'Management des projets numériques', start: '2018', end: '2020', description: '' }],
    skills: ['Gestion de projet', 'Scrum', 'Kanban', 'SQL', 'Looker', 'Excel', 'Jira', 'Analyse de données', 'Communication', 'Coordination transverse'].map((n, i) => ({ id: '', name: n, category: i >= 8 ? 'soft' : 'hard' })) as any,
    languages: [{ id: '', name: 'Français', level: 'Langue maternelle' }, { id: '', name: 'Anglais', level: 'C1' }],
  });
  savePreferences(id, { roles: ['Chef de projet digital', 'Product Owner'], contracts: ['permanent'], locations: ['Paris', 'Lyon', 'Remote'], remote: 'hybrid', salaryMin: 45000, languages: ['Français', 'Anglais'], sectors: ['Fintech', 'Mobilité', 'Santé'], mandatory: ['excludedCompanies', 'contracts'] });
  saveWriting(id, { style: 'corporate', personalization: 'balanced', coverLetter: 'always' });
  q.run("INSERT INTO ats_answers (id,user_id,question_key,question,answer) VALUES (?,?,?,?,?)", [uid('qa_'), id, 'salary_expectations', 'Prétentions salariales', '48 000 € brut annuel']);
  enqueue('scout', id, {}, { idempotencyKey: `scout:${id}:first` });
  return id;
}
