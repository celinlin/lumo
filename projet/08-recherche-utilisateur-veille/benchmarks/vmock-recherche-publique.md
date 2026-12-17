# VMock : recherche documentaire publique (benchmark concurrentiel)

Recherche faite le 17 décembre 2026, sur pages publiques uniquement (aucune connexion, aucun compte, aucun formulaire).

## Note de méthode (à lire avant le reste)

- **Le site vmock.com n'a plus de pages marketing lisibles en HTML.** `https://www.vmock.com/` renvoie une application React vide (titre « VMock Dashboard ») et `/about`, `/higher-education`, `/corporate`, `/partners`, `/candidate` répondent HTTP 404 à un client non navigateur ; seule `/privacy` répond 200. Le texte que ces pages affichent est embarqué dans les fichiers JavaScript publics du site. J'ai lu le fichier de traduction anglais servi par le site : `https://www.vmock.com/dist/js/2834.a2fb4a97887aadd4932c.js` (noté **[VMock-JS-EN]** ci-dessous). C'est bien VMock qui parle, mais **je ne peux pas garantir que chaque chaîne est encore affichée aujourd'hui** : certaines datent visiblement de 2014 à 2020 (témoignage INSEAD 2014, conférence NACE 2019). La politique de confidentialité, elle, est datée dans le texte (31 janvier 2025).
- Les archives Wayback de vmock.com (2024 à 2026) ne contiennent que la même coquille vide ; l'Internet Archive était en partie hors ligne pendant la recherche.
- LinkedIn, Crunchbase, G2, Trustpilot, Reddit, theorg et Sramana Mitra ont refusé l'accès (403/404) : leurs chiffres ne figurent ici que si je les ai lus ailleurs. Les sujets marqués « non trouvé » le sont pour cette raison ou faute de source.
- Légende : **[VMock]** = ce que VMock dit de lui-même ; **[Tiers]** = autre source.

---

## 1. Identité

| Élément | Constat | Source |
|---|---|---|
| Année de création | **2009** selon Built In Chicago et BounceWatch ; **2010** selon l'étude de cas Kellogg (2017). Pas de date officielle trouvée chez VMock. | [Tiers] builtinchicago.org/company/vmock ; bouncewatch.com/company/vmock ; kellogg.northwestern.edu (cas 2017) |
| Fondateur 1 | **Salil Pande**, « Founder & CEO ». Ancien de Chicago Booth et de l'IIT Kanpur. | [VMock] VMock-JS-EN (`landingPage.founder1`) |
| Parcours Salil Pande (détail) | MBA Chicago Booth, master d'ingénierie Texas A&M, B.Tech IIT Kanpur ; ex-Siemens (Head of Emerging Markets), Corporate Executive Board (Director of Sales), A.T. Kearney (consultant), Schlumberger. | [Tiers] indiaspora.org/members/salil-pande/ |
| Fondatrice 2 | **Kiran Pande**, « Co-Founder & Head of Products » : diplômée en informatique, ancienne de Kellogg, présentée comme la conceptrice de la plateforme. (Le cas Kellogg la présente comme l'épouse de Salil et responsable produit, sans le titre de cofondatrice.) | [VMock] VMock-JS-EN (`landingPage.founder2`) ; [Tiers] cas Kellogg |
| Historique produit | Démarre en 2010 comme outil de préparation aux entretiens pour MBA (vidéos commentées par des mentors), puis pivote environ 4 ans plus tard vers « Smart Resume » (IA, plus scalable). Relations avec « top business schools » aux États-Unis et en Europe. | [Tiers] cas Kellogg (Sawhney et Goodman, 28 nov. 2017) |
| Siège | **311 West Superior, Suite 500, Chicago, IL 60654** (adresse dans la politique de confidentialité et la page « Where to find us »). | [VMock] vmock.com/privacy ; VMock-JS-EN (`landingPage.map`) |
| Bureaux | **Chicago** et **Gurugram (Inde)** : « 111, Sector 44, Gurugram, Haryana ». La politique de confidentialité dit que VMock opère le service depuis les États-Unis et l'Inde. | [VMock] VMock-JS-EN ; vmock.com/privacy |
| Divergences | Le NACE Buyers Guide donne une adresse à Palo Alto (355 Bryant St) ; CB Insights une adresse à Northbrook (IL) selon un extrait de recherche non vérifié. | [Tiers] naceweb.org/buyers-guide/details?ID=60451 |
| Effectif | **~145 salariés** (estimation BounceWatch). LinkedIn et Crunchbase inaccessibles : non vérifié. | [Tiers] bouncewatch.com/company/vmock |

## 2. Financement

- **Aucune levée de fonds publique annoncée par VMock trouvée.** Aucun investisseur VC nommé, aucun communiqué.
- **CB Insights** (page lue) : 490 K$ levés en 3 tours ; dernier tour = **dette de 0,22 M$ le 10 septembre 2013** (investisseurs non divulgués) ; un tour « non attribué » au 3 janvier 2012 ; investisseurs listés : Curtin Accelerate (accélérateur, Australie) et National Environmental Technology Incubator (Ohio). Ces deux noms collent mal au profil de VMock : **possible confusion d'homonymes, à traiter avec prudence**. Source : cbinsights.com/company/vmock/financials
- **BounceWatch** : « Debt Financing, Total 500 K$ ». Source : bouncewatch.com/company/vmock
- Interview Sramana Mitra (seed 2012-2013, série A 2015, argent « friends and family » / family office) : **non lue** (403). Je ne la cite pas comme fait.
- Lecture : entreprise visiblement autofinancée ou très peu financée, sans VC connu.

## 3. Modèle économique et canaux

**B2B institutionnel avant tout.** [VMock] La page d'accueil présente trois segments (VMock-JS-EN, `landingPage.ourSolutions`) :
- **Higher Education** : « the most advanced AI-powered Career Services platform » pour étudiants et alumni.
- **Corporate** : « SMART Corporate Career Centre » pour mobilité interne, recrutement et **outplacement** (« AI powered career services to transitioning employees », avec coaching, mentors et flux d'offres ciblé).
- **Candidate** : « SMART Coach » pour les candidats.
- Page « Partnerships » : cibles listées = éditeurs (publishing), job boards, gestion du capital humain, prêts étudiants, MOOCs, gouvernements/ONG (chiffres de marché datés 2019-2020, donc page ancienne).

**Universités et business schools** : c'est le canal dominant, visible sur des dizaines de sites d'écoles (Northwestern, BU, FIU, NUS, UNSW, UCL, IE University, Virginia Tech...). L'accès se fait par l'e-mail ou le SSO de l'école (« Continue with University ID » dans [VMock-JS-EN]).

**Prix** :
- **Aucun prix public** trouvé, ni pour les institutions ni pour les candidats.
- Les CGU mentionnent des « Premium Service » payants et un paiement via prestataire tiers, sans tarif. [VMock] VMock-JS-EN (`terms.acceptance.payment`, `privacy.dataFromYou.p5`)
- Seul chiffre tiers : Hiration cite un renouvellement de **John Jay College (2025) à 27 000 $ par an**. Non vérifié dans une source primaire (recherche infructueuse). [Tiers, concurrent] hiration.com/blog/vmock-alternative-hiration-for-career-centers/
- Quotas typiques côté école : **10 téléversements de CV par an** (USC, FIU, IE, HKU, UNSW : « up to 10 uploads per year », 20 scans pour le CV Optimiser). [Tiers] unsw.edu.au career-ai ; IE PDF ; Wayback USC.

**Applis mobiles** (« VMock - Candidate », éditeur VMock, Inc.) :
- App Store : gratuite, **aucun achat intégré**, **1,6/5 sur 7 notes**, version 1.0.1 du 25/04/2023, anglais seulement. Avis : l'appli renvoie au site, erreurs de connexion. [Tiers] apps.apple.com/us/app/id6447518967
- Google Play (`com.vmock.twa.app`, une TWA, c'est-à-dire le site web emballé) : gratuite, **2,0/5 sur 17 avis**, **10 K+ téléchargements**, mise à jour le 25 février 2025. [Tiers] play.google.com/store/apps/details?id=com.vmock.twa.app

**LHH (outplacement)** :
- **Aucune annonce publique de partenariat VMock et LHH trouvée** (ni chez VMock, ni chez LHH, ni dans la presse).
- Indice ténu : l'interface de VMock contient la chaîne « Get expert resume feedback from **LHH Branding Consultants** » (module calendrier/feedback réseau). Cela suggère qu'au moins une instance VMock est configurée pour LHH ou avec ses consultants, **sans preuve d'un partenariat officiel**. [VMock] VMock-JS-EN (`calendarV2.sidebarNetworkFeedback.description`)
- LHH a lancé son propre outil numérique, **LHH Career Studio** (5 décembre 2024 : IA, LHH Career Canvas, coaching), sans nommer de fournisseur technologique. [Tiers] lhh.com/en-us/insights/career-studio-launch

## 4. Chiffres revendiqués par VMock

Tous dans [VMock-JS-EN] (date d'affichage incertaine) :

| Chiffre | Formulation | Clé |
|---|---|---|
| **250+ partenaires éducatifs** | « Empowering over 250 Global Educational Partners » | `landingPage.expandComponent.heading` |
| **130+ pays** | pays « where students use VMock » | `expandComponent.countriesTitle` |
| **720 cohortes** | « including all subjects, UG, Grad, Alumni » | `expandComponent.cohortsTitle` |
| **7M+ CV uniques** | « Unique resumes » | `candidatePageInfo.simpleCard.uniqueResumes` |
| **1 000+ parcours de carrière** | « Career Pathways » | idem |
| **40K+ compétences propriétaires** | « Proprietary Skills » | idem |
| **3 500+ coachs utilisateurs** | « Career Coach Users » | idem |
| **100+ paramètres** | analyse du CV / profil | `carousel.smartParsingText` |

Évolution du discours dans le temps (tiers reprenant VMock) : « over 50 leading institutions » (profil Indiaspora, époque 2015) ; « more than 100 institutions » (NACE Buyers Guide) ; 250+ aujourd'hui.

Études de cas citées par VMock : Northwestern, University of Maryland University College (90+ programmes), INSEAD (pilote MBA décembre 2014 : 360 étudiants, 917 CV, 97 % de recommandation), Columbia, Purdue, USC, Michigan, Michigan State, AGSM (UNSW). [VMock] VMock-JS-EN (`landingPage.caseStudies`, `landingPage.testimonial`)

## 5. Produits et modules actuels

**Modules candidats** [VMock] (VMock-JS-EN, `candidatePageInfo.productInfo` et noms de modules) :
- **SMART Resume / SMART CV** : note sur 100 contre « 100+ critical parameters » et conseils ligne par ligne. Les universités décrivent 3 axes : Impact, Presentation, Competencies (Georgia State, via extrait de recherche ; Hiration).
- **SMART Editor** : éditeur de CV avec suggestions en temps réel et modèles « ATS compliant ».
- **Resume Optimizer** : comparaison CV / offre d'emploi (mots-clés, compétences), puis retouche dans SMART Editor.
- **Career Fit** : adéquation du profil à des caractéristiques de poste et plan d'action.
- **Aspire** (nommé **« Aspiria »** dans la version française de l'interface) : optimisation du profil LinkedIn (« AI powered »), cohérence CV / profil public.
- **Elevator Pitch / SMART Pitch** : entraînement vidéo avec retour sur réponses, langage corporel, contact visuel, voix.
- **Mock Interview** et **SMART Interview / « Generated Interview »** : entretiens simulés ; la version « générée » crée des questions à partir du CV et d'offres cibles (guide BU, extrait de recherche).
- **Cover Letter Builder** : lettre de motivation, optimisée par offre (« Introducing Cover Letter Builder », `cl.4`).
- **SMART Wall of Jobs** : « targeted job-feed prioritized for your profile, preferences and fit » ; formulaire de préférences obligatoire pour personnaliser le flux ; bouton « Apply Now » ; « new jobs added by your career centre ». **C'est le seul volet « offres d'emploi » : un flux recommandé, avec candidature depuis la plateforme. Aucune trace de candidature automatisée ni d'agent qui postule.**
- Pas de module appelé « SMART Opportunities » trouvé (seulement « Partnership Opportunities » dans un formulaire de contact).

**Modules établissement / employeurs** (noms dans `product.names`) : rendez-vous (Appointments), plannings d'entretiens, Bidding, Company Branding, Events, Calendar, Network Database / Directory, Emails, notes de coach. Le code public appelle des API « jobs », « employer-api-jobs », « employer-api-applications » : VMock fait aussi **logiciel de gestion de service carrière** (concurrent de Handshake ou Symplicity), pas seulement un correcteur de CV. [VMock] main.js public (`https://www.vmock.com/dist/js/main.086b8e8913992bd375fe.js`)

**IA générative (récente)** [VMock] :
- La politique de confidentialité (31 janvier 2025) dit utiliser de l'IA générative et du machine learning pour l'analyse de CV, les entretiens, les recommandations de carrière, des **chatbots** et le feedback sur les profils.
- Avertissement in-app « genai.notice » : la fonction s'appuie sur une IA générative **tierce** à laquelle **les CV sont transmis avec les identifiants personnels** (nom, e-mail, coordonnées) ; contenus présentés comme « experimental ».
- Système de **« Generative AI Credits »** par utilisateur (« To get more Generative AI credits, please contact... ») et consentement par module.
- La FAQ mentionne « generative AI and predictive AI » pour la pertinence des questions de SMART Interview.
- Fournisseur LLM : **non nommé** (non trouvé).

**Offre Corporate** [VMock] : Career Profile, Skill Gap Assessments, SMART Career Plans, **Internal Job Match** (flux d'offres internes), Workforce Outlook, et un volet **Outplacement** (AI Prep, coaching, Curated Jobs).

## 6. Présence en France et en Europe

- **Aucune école française cliente trouvée** : recherches sur ESSEC, ESCP, HEC, EDHEC, NEOMA, SKEMA, emlyon, Sciences Po, GEM, KEDGE, Audencia, TBS, IÉSEG et sur les domaines `.fr` : zéro résultat pertinent.
- **INSEAD** (campus de Fontainebleau) : seule mention = témoignage de VMock sur un pilote MBA de décembre 2014. Aucune page insead.edu trouvée. [VMock] VMock-JS-EN
- **Europe, confirmé par les écoles elles-mêmes** :
  - **IE University (Espagne)** : VMock obligatoire dans le parcours CV (« Get 80% or higher »), Aspire pour LinkedIn ; « VMOCK accepts CVs in English » ; 10 itérations maximum. [Tiers] ieconnects.ie.edu/careersbachelors/ec-application-materials/ ; static.ie.edu/.../CV-Vmock-Instructions.pdf
  - **UCL School of Management (Royaume-Uni)** : VMock présent dans les outils carrière (page en 403, seulement vue via résultats de recherche : à revérifier).
- **Langues** : l'interface existe en **anglais, français (deux variantes, probablement fr-FR et fr-CA), allemand, espagnol, italien, néerlandais, polonais, portugais** (fichiers de traduction publics du site, par exemple le français : `https://www.vmock.com/dist/js/9954.80ae74b8a2de0e3002c4.js`). La version française de la politique de confidentialité existe (« Dernière mise à jour : 31 janvier 2025 »). En revanche, **l'analyse de CV reste limitée à l'anglais** chez IE (document de 2026 ou antérieur) ; le code prévoit un paramètre `parser_allowed_languages` par établissement, défaut « english ». Pas de déclaration publique de VMock sur les langues analysées : non trouvé.
- Infrastructure : le code public référence des instances `dashboard-prod-us`, `dashboard-prod-uk` et `dashboard-prod-au` (observation technique, **pas une promesse de résidence des données**) ; aucune instance UE visible.

## 7. Avis d'utilisateurs

| Plateforme | Note | Source |
|---|---|---|
| App Store (US) | 1,6/5, 7 notes | apps.apple.com/us/app/id6447518967 |
| Google Play | 2,0/5, 17 avis, 10 K+ installations | play.google.com/store/apps/details?id=com.vmock.twa.app |
| G2 | Pas de note : page vendeur à 0 avis selon l'extrait de recherche ; page bloquée (403), non vérifiée | g2.com/sellers/vmock-com |
| Trustpilot | Aucune page VMock trouvée (403 sur trustpilot.com/review/vmock.com) | non trouvé |
| Capterra | Non trouvé | non trouvé |
| Reddit | Aucun fil indexé trouvé ; reddit.com bloque l'accès automatisé | non trouvé |
| Blind (avis salariés) | 2,0/5 sur 3 avis, selon un extrait de recherche ; non lu directement | teamblind.com/company/VMock/reviews |

**Critiques récurrentes** :
- **Notation opaque et rigide** : barème non visible, conseils vagues sans explication, erreurs factuelles (pronoms mal détectés, numéro de téléphone valide pénalisé), aucune possibilité de poser une question. Article étudiant de l'Illinois Institute of Technology, où VMock était exigé pour les forums carrière. [Tiers] technews.iit.edu/2025/02/27/vmock-for-resume-creation-was-a-mistake/
- **Benchmarks d'école plutôt que l'offre visée**, insensible aux ATS, règles jugées arbitraires, pas d'édition en direct, cycles de re-téléversement, **perte d'accès des alumni**, quota d'uploads. [Tiers, concurrent] jobscan.co/blog/vmock-vs-jobscan/ (28 août 2025)
- **Quotas** (~10 CV/an) et **périmètre étroit** (outil ponctuel, pas d'accompagnement ni de suivi des débouchés). [Tiers, concurrent] prentus.com/alternatives/vmock (MAJ oct. 2026)
- **Applis mobiles quasi inutilisables** (renvoi vers le site, erreurs de connexion). [Tiers] avis App Store
- Les universités elles-mêmes recadrent le score : la cible 100 n'est pas un objectif, la note est en partie subjective (UCSB, via extraits de recherche).

**Points forts récurrents** :
- Retour instantané 24h/24 qui décharge les conseillers ; cas Northwestern : volume de CV relus équivalent à un poste à temps plein [VMock]. Jobscan reconnaît VMock « great at the basics » pour un premier CV ; Hiration parle d'un scoring « mature » et d'une suite large (LinkedIn, lettre, entretiens).
- Ancrage institutionnel fort : intégré dans les parcours obligatoires d'écoles (IE : 80 % requis ; IIT : requis pour les forums).

**Signal de churn** : **USC a arrêté VMock le 30 juin 2026**, avec suppression des documents, et annonce une nouvelle plateforme IA de CV pour la rentrée 2026 « no longer limited to 10 resume uploads per school year ». [Tiers] Wayback de careers.usc.edu/resources/smart-resume/ (capture du 9 juin 2026 ; la page actuelle renvoie 404). USC figure pourtant parmi les témoignages de VMock.

## 8. Concurrents cités

| Concurrent | Positionnement (une ligne) | Source |
|---|---|---|
| **Jobscan** | Optimisation du CV contre une offre précise (match rate, ATS), surtout pour candidats individuels ; se vend aussi aux écoles (scans illimités). | jobscan.co/blog/vmock-vs-jobscan/ ; prentus.com/alternatives/vmock |
| **Quinncia** | Revue de CV et entretiens simulés par IA, sans plateforme d'engagement étudiant (Prentus) ; se décrit comme passerelle étudiants-employeurs avec entretiens automatisés. | prentus.com/alternatives/vmock ; quinncia.io (meta description) |
| **Big Interview** | Plateforme d'entraînement aux entretiens (« #1 Job Interview Training Platform »), utile quand l'entretien est le maillon faible. | biginterview.com ; prentus.com/alternatives/vmock |
| **Prentus** | « Career outcomes platform » pour écoles : conseil IA, entretiens, recherche d'emploi, suivi des débouchés vérifiés. | prentus.com |
| **Hiration** | Plateforme carrière IA pour centres carrière : grilles personnalisables par les conseillers, entretiens IA ; se pose en alternative directe à VMock. | hiration.com ; hiration.com/blog/vmock-alternative-hiration-for-career-centers/ |
| **Symplicity** | Logiciel de services étudiants (carrière, stages...) revendiquant 2 000+ établissements ; concurrent sur le volet gestion du service carrière. | symplicity.com |
| **Careerflow** | « Career copilot » IA (CV ATS, LinkedIn, suivi de candidatures), 2M+ candidats revendiqués, offre aussi aux universités et à l'outplacement (extrait de recherche). | careerflow.ai |
| **Yoodli** | Pivot vers les jeux de rôle IA pour la vente, l'onboarding et la formation : plus un concurrent direct sur le marché étudiant. | yoodli.ai |
| **Rezi** | Générateur de CV IA grand public (« Trusted by 4,785,497+ »). | rezi.ai |
| **Kickresume** | Générateur de CV et lettres grand public (« 9,000,000 job seekers »). | kickresume.com |
| **Suitable** | Suivi d'engagement et de jalons de préparation à l'emploi. | prentus.com/alternatives/vmock |
| **LHH Career Studio** | Outil interne de LHH (IA + coaching) pour l'outplacement : concurrent du volet Corporate/outplacement de VMock. | lhh.com/en-us/insights/career-studio-launch |

Aucun article de presse généraliste comparant VMock à ses concurrents n'a été trouvé : les comparaisons viennent toutes de pages de concurrents (Jobscan, Prentus, Hiration), donc partiales.

## 9. Confidentialité et RGPD

Source : **politique de confidentialité VMock, « Last updated: January 31st, 2025 »**, `https://www.vmock.com/privacy` (texte lu dans le fichier de traduction servi par cette page). [VMock]

- **Où sont les données** : VMock « operates the Services from both the United States and India ». Les données peuvent partir vers les États-Unis et des pays hors EEE sans décision d'adéquation. Les données sont aussi partagées avec les sociétés du groupe, **« including... our offices in India »**. La politique ne nomme aucun hébergeur ni aucune région UE ; elle évoque des « secure servers behind firewalls » et des prestataires cloud/IaaS non nommés.
- **Transferts hors UE** : clauses contractuelles types de l'UE « where required », ou consentement explicite. VMock déclare adhérer au **EU-U.S. Data Privacy Framework** (avec extensions UK et Suisse) ; seul VMock, Inc. est couvert, pas ses filiales (donc pas l'entité indienne). Recours : ICDR/AAA, contact privacy@vmock.com.
- **Entraînement des modèles** : les systèmes d'IA « may use anonymized or aggregated data for training », dont les CV, les entretiens réalisés, les profils LinkedIn et l'historique d'interaction anonymisé. Pas de données sensibles (raciales, biométriques) sauf autorisation de l'utilisateur. Après suppression, les données d'entraînement sont anonymisées ou supprimées, et **les données anonymisées peuvent être conservées après fermeture du compte**.
- **IA générative tierce** : certains prestataires utilisent l'IA générative ; l'avertissement in-app indique que **les CV, avec nom, e-mail et coordonnées, sont transmis à une IA générative tierce** (non nommée).
- **Conservation** : tant que le compte est actif ; suppression **sous 30 jours** après vérification d'une demande. Certains registres (preuves de consentement, journaux de demandes) sont conservés **en permanence**.
- **Données traitées pour le compte des écoles** : la politique ne couvre pas l'usage qu'en fait l'organisation ; VMock les garde tant que nécessaire au contrat. Les employeurs de la plateforme peuvent accéder aux données des utilisateurs, et les « Potential Employers » figurent parmi les destinataires.
- **Droits RGPD** : section dédiée aux résidents d'Europe, de Suisse et du Royaume-Uni (« Our GDPR Compliance Commitment ») ; VMock s'y présente comme « Data Importer ».
- Participation au DPF : VMock Inc. figure dans des rapports de l'ADR listant les participants (2025-2026) selon un extrait de recherche ; registre officiel non consulté (site inaccessible en lecture automatique). À confirmer sur dataprivacyframework.gov.

---

## Sources

**VMock (auto-déclaratif)**
- https://www.vmock.com/ (coquille de l'application, titre « VMock Dashboard »)
- https://www.vmock.com/privacy (politique de confidentialité, rendue côté client)
- https://www.vmock.com/dist/js/2834.a2fb4a97887aadd4932c.js (traduction anglaise : textes des pages accueil, candidate, corporate, partners, about, privacy, terms)
- https://www.vmock.com/dist/js/9954.80ae74b8a2de0e3002c4.js (traduction française : « Aspiria », politique en français)
- https://www.vmock.com/dist/js/main.086b8e8913992bd375fe.js (code applicatif : modules, API jobs/employer, instances US/UK/AU)
- https://blog.vmock.com (dernier billet daté : 4 novembre 2020)

**Tiers**
- https://www.builtinchicago.org/company/vmock
- https://bouncewatch.com/company/vmock
- https://www.cbinsights.com/company/vmock/financials
- https://www.kellogg.northwestern.edu/academics-research/research/detail/2017/vmock-pivoting-to-succeed-and-scale-in-a-technology/
- https://indiaspora.org/members/salil-pande/
- https://naceweb.org/buyers-guide/details?ID=60451
- https://apps.apple.com/us/app/id6447518967
- https://play.google.com/store/apps/details?id=com.vmock.twa.app
- https://appgoblin.info/apps/com.vmock.twa.app
- https://web.archive.org/web/20260609083601/https://careers.usc.edu/resources/smart-resume/
- https://technews.iit.edu/2025/02/27/vmock-for-resume-creation-was-a-mistake/
- https://jobscan.co/blog/vmock-vs-jobscan/
- https://prentus.com/alternatives/vmock
- https://www.hiration.com/blog/vmock-alternative-hiration-for-career-centers/
- https://www.unsw.edu.au/business/student-life/career-accelerator/resources/career-ai
- https://ieconnects.ie.edu/careersbachelors/ec-application-materials/
- https://static.ie.edu/CMC/University/Education%20Miriam/CV-Vmock-Instructions.pdf
- https://www.lhh.com/en-us/insights/career-studio-launch
- Pages d'accueil des concurrents (titre et meta description lus) : quinncia.io, biginterview.com, yoodli.ai, rezi.ai, careerflow.ai, kickresume.com, hiration.com, symplicity.com, prentus.com

**Tentées mais inaccessibles (403/404), donc non utilisées comme source de fait** : linkedin.com/company/vmock, crunchbase.com, g2.com, trustpilot.com, reddit.com, theorg.com, sramanamitra.com, rocketreach.co, ucl.ac.uk (page carrière), dataprivacyframework.gov, careers.usc.edu (version actuelle).
