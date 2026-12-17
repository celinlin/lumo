# Lumo — agent de recherche d'emploi

> **You choose. We personalize. We apply.**
> « Lumo » est un **nom de travail**. Il se change à un seul endroit : `shared/brand.ts` (+ `public/manifest.webmanifest` et le `<title>` de `index.html`).

Application web responsive (mobile-first, PWA installable) : on découvre des offres en swipant, l'agent prépare un dossier hyperpersonnalisé (CV, lettre, réponses aux formulaires), on valide d'une case à cocher, l'agent postule réellement et on suit les réponses.

## Ouvrir l'application en un clic (GitHub Codespaces)

[![Ouvrir dans GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/celinlin/lumo?quickstart=1)

GitHub installe tout et lance l'app (≈ 3–4 min la première fois), puis ouvre un onglet sur l'application (port 8787).
Clique sur **« Essayer la démo »**. Pour l'ouvrir sur ton téléphone : onglet **Ports** → clic droit sur 8787 → *Port Visibility* → *Public*, puis copie l'adresse.
Le Codespace s'arrête tout seul après 30 min d'inactivité (relance depuis github.com/codespaces).

## Mettre Lumo en ligne pour de vrai

GitHub Pages ne sert que la vitrine statique. Pour l'appli complète (comptes, collecte des offres, préparation et
envoi des candidatures), un conteneur avec un volume persistant suffit : voir [docs/DEPLOY.md](docs/DEPLOY.md)
(Dockerfile, variables d'environnement, prérequis). Collecte et sources : [docs/COLLECTION.md](docs/COLLECTION.md).
API de Découvrir : [docs/API.md](docs/API.md). **Marque (nouvelle identité, Sprint 1) : [docs/brand/](docs/brand/README.md)** — l'ancienne charte [docs/BRAND.md](docs/BRAND.md) est remplacée. Mascotte :
[docs/MASCOT.md](docs/MASCOT.md).

## Lancer le projet

```bash
npm install
npm run dev          # API http://localhost:8787 + interface http://localhost:5173
```

- Le produit tourne sur des **offres réelles uniquement** (sites carrières officiels) et **envoie réellement** les candidatures autorisées.
- Tests : `npm test` (moteurs, collecte, parseur de CV). Parcours complet : `npm run dev:demo` puis `npm run e2e`
  (le mode démo, réservé aux tests, ajoute des offres fictives reliées à un ATS de test et coupe les envois réels).
- Répétition sur de vrais formulaires, sans rien envoyer : `npx tsx scripts/rehearse-apply.ts <url d'offre Greenhouse/Lever/Ashby>`.
- Production : `npm run build && npm start` (sert `dist/` + API ; `DEMO_MODE` est forcé à `false`).
- Configuration : voir `.env.example`.

## Ce qui est réel, ce qui ne l'est pas (encore)

| Domaine | État |
|---|---|
| Offres | **Réelles**, à la source : Greenhouse, Lever, Ashby, SmartRecruiters (API officielles), Teamtailor, Recruitee, Workday et pages carrières JSON-LD (flux publics, robots.txt respecté). ~2 100 offres de ~40 employeurs, actualisées toutes les heures même sans utilisateur connecté (nouvelles / modifiées / expirées / doublons). France Travail, **La bonne alternance** (API de l'État, alternance) et **Adzuna** branchés (clés gratuites requises, voir `.env.example`). LinkedIn, Indeed, WTTJ, JobTeaser, Apec : partenariat requis, jamais aspirés. Espace admin : `/app/admin`. |
| Offres de démo | Aucune dans le produit. 8 offres fictives existent **uniquement pour les tests** (`DEMO_MODE=true`). |
| Envoi des candidatures | **Réel**, après ta case cochée et ta validation : Lumo remplit et soumet le **formulaire officiel** Greenhouse, Lever ou Ashby (navigateur côté serveur), joint le CV adapté, répond avec tes réponses validées, et ne marque « envoyée » qu'après la confirmation du site (capture + référence). Il s'arrête et te demande la main sur CAPTCHA, connexion requise ou question inconnue (réponse mémorisée ensuite), et ne répond jamais à une question d'autorisation de travail visant un autre pays. API officielles Greenhouse/Lever utilisées quand l'employeur fournit sa clé. **La bonne alternance** : envoi officiel par l'API de l'État (CV + message transmis au recruteur), avec l'habilitation « applications:write » (automatique en bac à sable, `LBA_SANDBOX=true`). Autres ATS (Workday, Teamtailor, SmartRecruiters…) : **envoi assisté** (dossier prêt + lien officiel, statut « envoyée par toi »). `APPLY_LIVE_SUBMISSIONS=false` = mode répétition. |
| France Travail, Apec, WTTJ, LinkedIn Jobs, Indeed, Workday… | Listés avec leur prérequis (clé API / partenariat). Rien n'est scrapé. |
| Mot du matin | Un mail court chaque matin (heure au choix), **seulement s'il y a du nouveau**, désinscription en un clic. Envoi via Resend (`RESEND_API_KEY`) ; sans clé, le mot est préparé et visible en aperçu, jamais présenté comme envoyé. |
| Logos | logo.dev si `LOGO_DEV_TOKEN`, sinon le logo lu sur le site officiel de l'employeur, sinon un monogramme. |
| IA générative | Optionnelle (`LUMO_ANTHROPIC_API_KEY`, côté serveur uniquement). Sans clé, **moteur local déterministe** — l'interface l'indique sur chaque document. |
| Google / Apple Sign-in | Boutons présents, désactivés tant que les identifiants OAuth ne sont pas configurés. |
| Smart Inbox | Analyse d'emails **collés/transférés** (classification, rattachement, dates). Gmail/Outlook : non connectés (OAuth + revue de sécurité Google requis). Aucun email n'est envoyé par l'app. |
| Base de données | SQLite (`node:sqlite`) en dev/démo. Schéma Postgres/Supabase + RLS prêt : `supabase/migrations/0001_init.sql` (la couche d'accès Supabase reste à brancher). |

## Garanties (déterministes, sans IA)

- Un swipe à droite **ne déclenche que la préparation**. Rien ne part sans autorisation explicite (cases décochées par défaut).
- L'autorisation porte sur un **hash du dossier exact** (CV, lettre, réponses, destination). Toute modification après coup l'annule.
- Avant l'envoi : offre encore en ligne, pas de candidature déjà envoyée (contrainte unique), autorisation valide.
- CAPTCHA, connexion requise, question inconnue, échec de téléversement → **pause + action précise demandée**. Aucun contournement.
- « Envoyée et confirmée » uniquement après une confirmation observée sur le site ; preuve (capture + référence) conservée. Après un clic d'envoi incertain, **aucune relance automatique** (pas de doublon).
- Garde-fou de véracité : toute modification introduisant un chiffre ou une compétence absents du Career Passport est écartée.
- Contenus tiers (offres, sites, emails) traités comme des données : lignes suspectes retirées, balisage `<untrusted_*>`.

## Architecture

```
shared/        types, machine à états des candidatures, modèle CV + rendu HTML unique (aperçu = PDF envoyé), marque
server/
  routes/      auth, profile (passport, import, réglages, vie privée), jobs (discover, swipe, import),
               applications (dossiers, autorisation, documents), activity, progress, inbox, interviews, files, sandbox
  engines/     ontology (compétences FR/EN), matching, jobs (dédoublonnage), tailor (CV), writer (recherche entreprise,
               lettre, réponses ATS), quality, cvParse, consistency, gamification, inbox, interview
  agents/      queue (file persistante, retries, idempotence), scout, applications (préparation + autorisation),
               apply/ (connecteurs, rendu PDF/DOCX, runner Playwright)
  sources/     connecteurs Greenhouse / Lever / Ashby, import URL/texte
src/           React + Tailwind + Motion — design system (components/ui), shell, pages, features/*, i18n FR/EN
supabase/      migration Postgres + RLS + bucket privé
e2e/           parcours critique (journey.mjs), tour visuel, captures
```

Agents (traitements déterministes là où l'IA n'apporte rien) : Scout → Deduplication → Matching → Company Research → Resume → Writing → Quality → Authorization → Apply → Inbox → Interview. Tous lisent le **Career Passport**. Les tâches tournent côté serveur dans une file persistante (`WORKER_INLINE=false` + `npm run worker` pour un process séparé).

## Design

Palette du brief, ajustée pour le contraste AA (gris texte `#62656E`, iris texte `#4B40E0`) ; dark mode dédié (anthracite chaud, iris éclairci). Manrope (titres), Inter (interface), Instrument Serif en accent éditorial. L'agent est une forme organique abstraite dont le cœur change selon l'activité (recherche, préparation, attente, envoyé, action, entretien, pause). `prefers-reduced-motion` respecté partout.

## Avant un lancement public

- Validation juridique RGPD (base légale, durées de conservation, DPA), CGU et politique de confidentialité (placeholders actuels).
- Brancher Supabase (auth + storage + RLS) à la place de SQLite.
- Vérifier, ATS par ATS, que l'automatisation est conforme à leurs conditions avant d'activer `APPLY_LIVE_SUBMISSIONS`.
- OCR pour les CV scannés, import LinkedIn depuis le zip, fuseaux horaires des entretiens.
