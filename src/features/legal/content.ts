/**
 * Texts of the legal pages, French first, English second. Loaded only by the lazy Legal page (kept out of the main
 * bundle, unlike the i18n dictionaries). Each section is a list of blocks: a string is a paragraph, an array is a list.
 * Inline markup: [label](/path) or [label](https://…) or [label](mailto:…); {key} is replaced by the value in
 * src/lib/legal.ts (publisher, host, contact, date).
 *
 * The privacy policy describes what the code does (server/db/schema.sql, server/routes, server/agents, server/retention.ts).
 * Change it in the same pull request as any change to the data Lumo keeps, to its retention or to the services it calls.
 */
export type Block = string | string[];
export type Section = { id: string; title: string; blocks: Block[] };
export type LegalDoc = { title: string; intro: string; sections: Section[] };
export type LegalKey = 'privacy' | 'terms' | 'notice';

const fr: Record<LegalKey, LegalDoc> = {
  privacy: {
    title: 'Politique de confidentialité',
    intro: 'Cette page explique ce que Lumo enregistre sur toi, pourquoi, qui le reçoit, combien de temps nous le gardons et comment exercer tes droits. Elle décrit ce que fait réellement le service aujourd\'hui.',
    sections: [
      {
        id: 'responsable', title: 'Qui est responsable de tes données',
        blocks: [
          'Le responsable du traitement est {publisherName}, {publisherStatus}, {publisherAddress}.',
          'Pour toute question sur tes données, écris-nous à [{contactEmail}](mailto:{contactEmail}). Nous répondons dans un délai de 1 mois au plus.',
        ],
      },
      {
        id: 'donnees', title: 'Ce que Lumo enregistre',
        blocks: [
          'Avant de créer un compte, sur la page « Découvrir mes offres », tes 5 réponses et les offres que tu gardes ou que tu passes restent dans ton navigateur (stockage local). Tes réponses sont envoyées à notre serveur pour choisir les offres à te montrer, mais elles n\'y sont pas enregistrées. Elles ne sont gardées sur le serveur que si tu crées un compte.',
          'Quand tu as un compte, Lumo enregistre :',
          [
            'ton compte : ton email, ton nom, ta langue, ton thème d\'affichage et la date de création. Ton mot de passe n\'est jamais gardé en clair, seulement une empreinte calculée avec l\'algorithme scrypt. Si tu te connectes avec LinkedIn, nous gardons aussi ton identifiant LinkedIn et l\'email que LinkedIn nous transmet ;',
            'ton profil : prénom, nom, email, téléphone, titre, résumé, ville, pays, liens, mobilité, disponibilité, situation au regard de l\'autorisation de travail, objectif, expériences, formations, compétences, langues, projets et certifications ;',
            'tes documents : les CV que tu importes (PDF ou Word, 10 Mo au plus), les diplômes et autres pièces que tu ajoutes, ainsi que les CV et lettres que Lumo prépare, avec leurs versions successives ;',
            'tes préférences : tes critères de recherche, tes règles d\'écriture, les réponses aux questions fréquentes des formulaires que tu as validées, et les réglages que Lumo apprend de tes choix (offres aimées, passées ou gardées) ;',
            'ton activité dans Lumo : les offres que tu as vues et tes choix, ta sélection du jour, les entreprises que tu suis, tes notifications et le fil d\'activité ;',
            'tes candidatures : le dossier préparé, les réponses au formulaire, ton accord pour chaque envoi (date, liste exacte de ce qui part, et le navigateur utilisé), l\'historique de la candidature et la preuve d\'envoi ;',
            'les emails de recruteurs que tu colles ou que tu transfères dans Lumo, avec l\'analyse que Lumo en fait, et tes entretiens avec leurs notes ;',
            'l\'email du matin : le contenu préparé chaque jour quand il y a du nouveau. Son envoi n\'est pas encore activé ;',
            'un journal de sécurité : les actions importantes (création du compte, connexions, exports, autorisations d\'envoi, révocations) avec leur date, et l\'adresse IP utilisée lors d\'une connexion par email.',
          ],
          'Lumo ne te demande aucune donnée sensible (santé, origine, opinions, religion, orientation sexuelle). Évite de les mettre dans ton CV.',
        ],
      },
      {
        id: 'finalites', title: 'Pourquoi, et sur quelle base légale',
        blocks: [
          [
            'Faire fonctionner le service que tu as demandé (ton compte, ton profil, la sélection d\'offres, la préparation des dossiers, le suivi des candidatures) : c\'est l\'exécution du contrat que forment les [conditions d\'utilisation](/cgu) (article 6.1.b du RGPD).',
            'Envoyer une candidature à un employeur : l\'exécution du contrat, et seulement après ton accord explicite pour ce dossier précis. Tu peux retirer cet accord tant que l\'envoi n\'a pas eu lieu.',
            'Protéger le service et ton compte (journal de sécurité, limites de tentatives, protection contre les inscriptions automatiques) : notre intérêt légitime à garder Lumo sûr (article 6.1.f du RGPD).',
            'Mesurer l\'audience de façon anonyme, pour savoir quelles pages servent et où les visiteurs s\'arrêtent : notre intérêt légitime, sans cookie et sans aucune donnée qui permette de te reconnaître (voir plus bas).',
          ],
          'Lumo classe les offres selon ton profil et tes choix. Ce classement ne produit aucune décision qui te concerne sans toi : c\'est toi qui choisis les offres et qui autorises chaque envoi. Nous ne vendons pas tes données, nous ne les utilisons pas pour de la publicité et nous ne les envoyons à aucun service d\'intelligence artificielle : la rédaction et le classement tournent sur nos propres serveurs.',
        ],
      },
      {
        id: 'destinataires', title: 'Qui reçoit tes données',
        blocks: [
          [
            'Notre hébergeur, {hostName}, qui fait tourner le serveur et la base de données à {hostRegionFr}, sur un disque chiffré. C\'est un sous-traitant : il agit sur nos instructions. Fly.io est une société américaine qui déclare adhérer au Data Privacy Framework entre l\'Union européenne et les États-Unis, et qui encadre les transferts par des clauses contractuelles types.',
            'Les employeurs, et seulement pour les candidatures que tu as autorisées : Lumo leur transmet le dossier que tu as validé, par leur formulaire officiel (Greenhouse, Lever ou Ashby) ou par l\'API de La bonne alternance. L\'employeur devient alors responsable de ce qu\'il en fait. Aujourd\'hui, Lumo fonctionne en mode répétition : il remplit le formulaire mais ne clique jamais sur « envoyer », donc rien ne part.',
            'LinkedIn, seulement si tu choisis « Continuer avec LinkedIn » : LinkedIn sait alors que tu te connectes à Lumo et nous transmet ton nom, ton email et ton identifiant. Cette option n\'est pas encore activée.',
          ],
          'Pour trouver des offres, notre serveur interroge les sites carrières et les services d\'offres d\'emploi (Greenhouse, Lever, Ashby, SmartRecruiters, Teamtailor, Recruitee, Workday, France Travail, La bonne alternance). Pour afficher le logo des entreprises, il lit le site de l\'entreprise ou le service public d\'icônes de Google. Ces appels partent de notre serveur, sans aucune donnée te concernant, et ton navigateur ne contacte jamais ces services.',
          'Une exception à corriger : quand tu affiches l\'aperçu d\'un CV dans l\'application (espace connecté), ton navigateur charge des polices de caractères depuis Google Fonts (fonts.googleapis.com et fonts.gstatic.com), qui reçoit alors ton adresse IP. Aucun cookie n\'est déposé. Nous prévoyons d\'héberger ces polices nous-mêmes.',
          'Avant d\'activer un nouveau service qui recevrait tes données (par exemple l\'envoi de l\'email du matin), nous mettrons cette page à jour.',
        ],
      },
      {
        id: 'conservation', title: 'Combien de temps nous les gardons',
        blocks: [
          [
            'Ton compte et tout ce qu\'il contient : tant que ton compte existe. Quand tu le supprimes, ton compte, ton profil, tes documents, tes candidatures et ton journal sont effacés tout de suite de la base et du disque. Seule reste une ligne « compte supprimé » avec sa date, sans rien qui t\'identifie.',
            'Les copies de sauvegarde du disque faites par l\'hébergeur sont gardées 5 jours : une donnée effacée en disparaît au bout de 5 jours au plus.',
            'Les comptes inactifs : nous nous engageons à supprimer un compte resté inactif pendant 3 ans, après t\'avoir prévenu par email. Cette suppression automatique n\'est pas encore en place.',
            'La session de connexion : 30 jours, puis elle est effacée.',
            'L\'adresse IP d\'une connexion, dans le journal de sécurité : 12 mois, puis elle est effacée.',
            'Les mesures d\'audience anonymes : 13 mois.',
            'Les réponses et choix d\'un visiteur sans compte : dans son navigateur seulement, jusqu\'à la création du compte ou jusqu\'à ce qu\'il efface les données de son navigateur.',
          ],
          'Les candidatures déjà envoyées restent chez les employeurs, selon leurs propres règles.',
        ],
      },
      {
        id: 'cookies', title: 'Cookies et stockage local',
        blocks: [
          'Lumo n\'utilise que des cookies nécessaires au fonctionnement du service. Ils ne servent ni à la publicité ni au suivi, et aucun cookie d\'un autre site n\'est déposé. Ils sont exemptés de consentement selon les règles de la CNIL, c\'est pourquoi Lumo ne te demande pas de les accepter.',
          [
            '« __Host-lumo_sid » : garde ta session ouverte une fois connecté, 30 jours au plus. Il n\'est lisible que par le serveur et ne circule qu\'en HTTPS.',
            '« __Host-lumo_oidc » : protège la connexion avec LinkedIn contre la falsification, 10 minutes au plus, seulement pendant cette connexion.',
          ],
          'Lumo garde aussi quelques réglages dans le stockage local de ton navigateur, qui ne quittent pas ton appareil : ta langue, ton thème, tes préférences d\'affichage, le fait que tu as lu le message sur les cookies, et, avant ton inscription, tes réponses et tes choix sur la page « Découvrir mes offres ». Une copie de l\'application est gardée en cache pour qu\'elle s\'ouvre plus vite, sans aucune donnée personnelle.',
        ],
      },
      {
        id: 'audience', title: 'Mesure d\'audience',
        blocks: [
          'Lumo compte ses visites lui-même, sans cookie et sans outil d\'un autre site. Pour chaque page vue, il enregistre seulement le jour, l\'adresse de la page sans ses paramètres, le site d\'où tu viens (son nom de domaine) et le type d\'appareil (ordinateur, tablette ou téléphone). Il enregistre aussi, sans les relier à personne, les étapes du parcours sans compte : offres affichées, invitation à s\'inscrire, inscription. Il n\'enregistre ni ton adresse IP, ni ton identifiant, ni rien qui permette de reconnaître deux visites d\'une même personne. Les robots sont ignorés.',
          'Si ton navigateur envoie le signal « Do Not Track » ou « Global Privacy Control », Lumo ne compte pas tes visites. Tu peux aussi t\'y opposer en nous écrivant.',
        ],
      },
      {
        id: 'securite', title: 'Sécurité',
        blocks: [
          'Le site n\'est accessible qu\'en HTTPS. Les mots de passe sont stockés sous forme d\'empreinte, la session tient dans un cookie inaccessible aux scripts, les documents privés ne s\'ouvrent que par des liens temporaires signés, et les tentatives répétées sont limitées. Chaque compte ne voit que ses propres données.',
        ],
      },
      {
        id: 'droits', title: 'Tes droits',
        blocks: [
          'Tu disposes d\'un droit d\'accès, de rectification, d\'effacement, de limitation, d\'opposition et de portabilité sur tes données, ainsi que du droit de définir des directives sur leur sort après ton décès.',
          [
            'Accès et portabilité : dans [Profil, puis Réglages](/app/profile/settings), section « Données & confidentialité », le bouton « Exporter mes données » télécharge un fichier JSON avec ton compte, ton profil, tes préférences, tes documents, tes candidatures, ce qui a été envoyé et ton journal.',
            'Rectification : tu modifies ton profil et tes documents à tout moment dans l\'application.',
            'Effacement : au même endroit, « Supprimer mon compte » efface tout immédiatement.',
            'Pour tout le reste, ou si tu n\'as plus accès à ton compte, écris à [{contactEmail}](mailto:{contactEmail}).',
          ],
          'Si tu estimes que tes droits ne sont pas respectés, tu peux adresser une réclamation à la CNIL, sur [cnil.fr](https://www.cnil.fr/fr/plaintes) ou par courrier : CNIL, 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07.',
        ],
      },
      {
        id: 'changements', title: 'Changements',
        blocks: ['Si cette politique change de façon importante, nous te prévenons dans l\'application ou par email avant que le changement s\'applique.'],
      },
    ],
  },

  terms: {
    title: 'Conditions générales d\'utilisation',
    intro: 'Ces conditions fixent les règles d\'utilisation de Lumo. En créant un compte, tu les acceptes.',
    sections: [
      {
        id: 'objet', title: 'Ce qu\'est Lumo',
        blocks: [
          'Lumo est un service en ligne qui aide les étudiants et les jeunes diplômés à trouver des offres d\'emploi, de stage et d\'alternance et à y candidater. Il est édité par {publisherName} (voir les [mentions légales](/mentions-legales)).',
          'Lumo te propose des offres, prépare pour chacune un CV et une lettre à partir de ton profil, et peut envoyer ta candidature sur le formulaire officiel de l\'employeur, seulement quand tu l\'as autorisé.',
        ],
      },
      {
        id: 'compte', title: 'Ton compte',
        blocks: [
          [
            'Âge minimum : {minimumAge}.',
            'Tu donnes des informations exactes et tu les tiens à jour. Un compte correspond à une seule personne.',
            'Ton mot de passe est personnel : garde-le secret. Si tu penses que quelqu\'un l\'utilise, change-le et préviens-nous.',
            'Le service est gratuit aujourd\'hui. Si une offre payante arrive, tu en connaîtras le prix avant de payer quoi que ce soit, et ces conditions seront mises à jour.',
          ],
        ],
      },
      {
        id: 'service', title: 'Ce que fait Lumo, et ce qu\'il ne fait pas',
        blocks: [
          [
            'Les offres viennent des sites carrières des employeurs et de services publics d\'offres. Lumo les vérifie régulièrement, mais une offre peut être pourvue, modifiée ou retirée à tout moment par l\'employeur.',
            'Les CV et lettres sont préparés à partir de ce que tu as mis dans ton profil. Lumo réordonne et reformule, sans inventer de fait. Tu relis chaque dossier, et tu restes responsable de ce qui est envoyé en ton nom.',
            'Aucune candidature ne part sans ton accord explicite pour ce dossier précis. Si le formulaire demande une vérification humaine (CAPTCHA), une connexion ou une réponse que Lumo ne connaît pas, il s\'arrête et te laisse la main.',
            'Aujourd\'hui, Lumo fonctionne en mode répétition : il remplit les formulaires mais ne les envoie pas.',
            'Lumo ne garantit pas que tu obtiendras un entretien ou un emploi : la décision appartient toujours à l\'employeur.',
          ],
        ],
      },
      {
        id: 'engagements', title: 'Tes engagements',
        blocks: [
          'Tu t\'engages à utiliser Lumo pour ta propre recherche, de bonne foi et dans le respect de la loi. En particulier, tu ne dois pas :',
          [
            'te faire passer pour quelqu\'un d\'autre ou fournir de faux diplômes ou de fausses expériences ;',
            'importer des documents qui ne t\'appartiennent pas ou dont tu n\'as pas le droit de te servir ;',
            'utiliser des robots, aspirer les offres ou les données de Lumo, surcharger le service ou contourner ses protections.',
          ],
        ],
      },
      {
        id: 'contenu', title: 'Ton contenu',
        blocks: [
          'Tu restes propriétaire de ton CV, de tes documents et de tes textes. Tu autorises Lumo à les stocker, à les adapter et à les transmettre aux employeurs que tu choisis, uniquement pour faire fonctionner le service et pendant la durée de ton compte.',
        ],
      },
      {
        id: 'responsabilite', title: 'Disponibilité et responsabilité',
        blocks: [
          'Nous faisons notre possible pour que Lumo fonctionne sans interruption, mais le service peut être suspendu pour maintenance ou en cas de panne. Nous ne sommes pas responsables du contenu des offres, des sites des employeurs ni de leurs décisions. Rien dans ces conditions ne limite les droits que la loi te garantit.',
        ],
      },
      {
        id: 'fin', title: 'Suspension et suppression',
        blocks: [
          'Tu peux supprimer ton compte à tout moment depuis tes réglages : tout est effacé immédiatement. Nous pouvons suspendre un compte qui ne respecte pas ces conditions, après t\'avoir prévenu, sauf urgence (par exemple une attaque contre le service).',
        ],
      },
      {
        id: 'donnees', title: 'Tes données personnelles',
        blocks: ['La façon dont Lumo traite tes données est décrite dans la [politique de confidentialité](/confidentialite).'],
      },
      {
        id: 'modification', title: 'Modification des conditions',
        blocks: ['Nous pouvons faire évoluer ces conditions. En cas de changement important, nous te prévenons avant qu\'il s\'applique. Si tu n\'es pas d\'accord, tu peux supprimer ton compte.'],
      },
      {
        id: 'droit', title: 'Droit applicable et contact',
        blocks: [
          'Ces conditions sont soumises au droit français. En cas de désaccord, écris-nous d\'abord à [{contactEmail}](mailto:{contactEmail}) : nous chercherons une solution avec toi. À défaut, les tribunaux compétents sont ceux que désigne la loi.',
        ],
      },
    ],
  },

  notice: {
    title: 'Mentions légales',
    intro: 'Informations sur l\'éditeur et l\'hébergeur du site, prévues par la loi pour la confiance dans l\'économie numérique.',
    sections: [
      {
        id: 'editeur', title: 'Éditeur',
        blocks: [[
          'Nom : {publisherName}',
          'Statut : {publisherStatus}',
          'Adresse : {publisherAddress}',
          'Email : [{contactEmail}](mailto:{contactEmail})',
          'Direction de la publication : {publicationDirector}',
        ]],
      },
      {
        id: 'hebergeur', title: 'Hébergeur',
        blocks: [[
          'Nom : {hostName}',
          'Adresse : {hostAddress}',
          'Site : [fly.io]({hostWebsite})',
          'Contact : [{hostContact}](mailto:{hostContact})',
          'Lieu des serveurs : {hostRegionFr}',
        ]],
      },
      {
        id: 'propriete', title: 'Propriété intellectuelle',
        blocks: [
          'Le nom Lumo, la mascotte, les textes et l\'interface du site appartiennent à leur éditeur. Les offres d\'emploi restent la propriété des employeurs qui les publient, et les logos celle des entreprises concernées.',
          'Tes données sont traitées comme l\'explique la [politique de confidentialité](/confidentialite), et l\'usage du service est régi par les [conditions d\'utilisation](/cgu).',
        ],
      },
    ],
  },
};

const en: Record<LegalKey, LegalDoc> = {
  privacy: {
    title: 'Privacy policy',
    intro: 'This page explains what Lumo records about you, why, who receives it, how long we keep it and how to exercise your rights. It describes what the service actually does today. The French version is the reference.',
    sections: [
      {
        id: 'responsable', title: 'Who is responsible for your data',
        blocks: [
          'The data controller is {publisherName}, {publisherStatus}, {publisherAddress}.',
          'For any question about your data, write to [{contactEmail}](mailto:{contactEmail}). We answer within 1 month at most.',
        ],
      },
      {
        id: 'donnees', title: 'What Lumo records',
        blocks: [
          'Before you create an account, on the « See my offers » page, your 5 answers and the offers you keep or pass stay in your browser (local storage). Your answers are sent to our server to choose the offers to show you, but they are not recorded there. They are only kept on the server if you create an account.',
          'Once you have an account, Lumo records:',
          [
            'your account: your email, your name, your language, your display theme and the creation date. Your password is never kept in clear, only a hash computed with the scrypt algorithm. If you sign in with LinkedIn, we also keep your LinkedIn identifier and the email LinkedIn sends us;',
            'your profile: first name, last name, email, phone, headline, summary, city, country, links, mobility, availability, work authorisation status, goal, experience, education, skills, languages, projects and certifications;',
            'your documents: the CVs you import (PDF or Word, 10 MB at most), the diplomas and other files you add, and the CVs and letters Lumo prepares, with their successive versions;',
            'your preferences: your search criteria, your writing rules, the answers to common form questions you have approved, and the settings Lumo learns from your choices (offers liked, passed or kept);',
            'your activity in Lumo: the offers you viewed and your choices, your daily selection, the companies you follow, your notifications and the activity feed;',
            'your applications: the prepared dossier, the form answers, your approval for each submission (date, exact list of what goes out, and the browser used), the application history and the proof of submission;',
            'recruiter emails you paste or forward into Lumo, with Lumo\'s analysis of them, and your interviews with their notes;',
            'the morning email: the content prepared each day when there is something new. Sending it is not switched on yet;',
            'a security log: important actions (account creation, sign-ins, exports, submission approvals, revocations) with their date, and the IP address used for an email sign-in.',
          ],
          'Lumo does not ask for any sensitive data (health, origin, opinions, religion, sexual orientation). Avoid putting it in your CV.',
        ],
      },
      {
        id: 'finalites', title: 'Why, and on which legal basis',
        blocks: [
          [
            'Running the service you asked for (your account, your profile, the selection of offers, preparing dossiers, tracking applications): performance of the contract formed by the [terms of use](/cgu) (GDPR article 6.1.b).',
            'Sending an application to an employer: performance of the contract, and only after your explicit approval of that exact dossier. You can withdraw that approval as long as it has not been sent.',
            'Protecting the service and your account (security log, attempt limits, protection against automated signups): our legitimate interest in keeping Lumo safe (GDPR article 6.1.f).',
            'Measuring the audience anonymously, to know which pages help and where visitors stop: our legitimate interest, without cookies and without any data that could recognise you (see below).',
          ],
          'Lumo ranks offers according to your profile and your choices. That ranking makes no decision about you without you: you choose the offers and you approve each submission. We do not sell your data, we do not use it for advertising and we send it to no artificial intelligence service: writing and ranking run on our own servers.',
        ],
      },
      {
        id: 'destinataires', title: 'Who receives your data',
        blocks: [
          [
            'Our host, {hostName}, which runs the server and the database in {hostRegionEn}, on an encrypted disk. It is a processor acting on our instructions. Fly.io is a US company that states it adheres to the EU-U.S. Data Privacy Framework and covers transfers with standard contractual clauses.',
            'Employers, and only for the applications you approved: Lumo sends them the dossier you validated, through their official form (Greenhouse, Lever or Ashby) or the La bonne alternance API. The employer is then responsible for what it does with it. Today Lumo runs in rehearsal mode: it fills in the form but never clicks « submit », so nothing goes out.',
            'LinkedIn, only if you choose « Continue with LinkedIn »: LinkedIn then knows you are signing in to Lumo and sends us your name, email and identifier. This option is not switched on yet.',
          ],
          'To find offers, our server queries employers\' career sites and job services (Greenhouse, Lever, Ashby, SmartRecruiters, Teamtailor, Recruitee, Workday, France Travail, La bonne alternance). To show company logos, it reads the company\'s website or Google\'s public icon service. These calls leave from our server, without any data about you, and your browser never contacts these services.',
          'One exception we will fix: when you display a CV preview in the app (signed-in area), your browser loads fonts from Google Fonts (fonts.googleapis.com and fonts.gstatic.com), which then receives your IP address. No cookie is set. We plan to host these fonts ourselves.',
          'Before switching on a new service that would receive your data (for example sending the morning email), we will update this page.',
        ],
      },
      {
        id: 'conservation', title: 'How long we keep it',
        blocks: [
          [
            'Your account and everything in it: as long as your account exists. When you delete it, your account, profile, documents, applications and log are erased at once from the database and the disk. Only an « account deleted » line with its date remains, with nothing that identifies you.',
            'The host\'s disk backups are kept 5 days: erased data disappears from them within 5 days at most.',
            'Inactive accounts: we commit to deleting an account left inactive for 3 years, after warning you by email. This automatic deletion is not in place yet.',
            'The sign-in session: 30 days, then it is erased.',
            'The IP address of a sign-in, in the security log: 12 months, then it is erased.',
            'Anonymous audience figures: 13 months.',
            'A visitor\'s answers and choices without an account: in their browser only, until the account is created or until they clear their browser data.',
          ],
          'Applications already sent stay with the employers, under their own rules.',
        ],
      },
      {
        id: 'cookies', title: 'Cookies and local storage',
        blocks: [
          'Lumo only uses cookies needed to run the service. They are used neither for advertising nor for tracking, and no cookie from another site is set. They are exempt from consent under the CNIL\'s rules, which is why Lumo does not ask you to accept them.',
          [
            '« __Host-lumo_sid »: keeps you signed in, 30 days at most. Only the server can read it and it only travels over HTTPS.',
            '« __Host-lumo_oidc »: protects the LinkedIn sign-in against forgery, 10 minutes at most, only during that sign-in.',
          ],
          'Lumo also keeps a few settings in your browser\'s local storage, which never leave your device: your language, your theme, your display preferences, the fact that you have read the cookie message, and, before you sign up, your answers and choices on the « See my offers » page. A copy of the app is cached so it opens faster, without any personal data.',
        ],
      },
      {
        id: 'audience', title: 'Audience measurement',
        blocks: [
          'Lumo counts its visits itself, without cookies and without any tool from another site. For each page viewed, it only records the day, the page address without its parameters, the site you came from (its domain name) and the device type (computer, tablet or phone). It also records, without linking them to anyone, the steps of the no-account path: offers shown, invitation to sign up, signup. It records neither your IP address, nor your identifier, nor anything that could tell two visits by the same person apart. Robots are ignored.',
          'If your browser sends the « Do Not Track » or « Global Privacy Control » signal, Lumo does not count your visits. You can also object by writing to us.',
        ],
      },
      {
        id: 'securite', title: 'Security',
        blocks: [
          'The site is only reachable over HTTPS. Passwords are stored as hashes, the session lives in a cookie scripts cannot read, private documents only open through temporary signed links, and repeated attempts are limited. Each account only sees its own data.',
        ],
      },
      {
        id: 'droits', title: 'Your rights',
        blocks: [
          'You have the right to access, rectify, erase, restrict, object to and port your data, and the right to set instructions about what happens to it after your death.',
          [
            'Access and portability: in [Profile, then Settings](/app/profile/settings), « Data & privacy » section, the « Export my data » button downloads a JSON file with your account, profile, preferences, documents, applications, what was sent and your log.',
            'Rectification: you can edit your profile and documents at any time in the app.',
            'Erasure: in the same place, « Delete my account » erases everything at once.',
            'For anything else, or if you no longer have access to your account, write to [{contactEmail}](mailto:{contactEmail}).',
          ],
          'If you believe your rights are not respected, you can lodge a complaint with the CNIL, the French data protection authority, on [cnil.fr](https://www.cnil.fr/fr/plaintes) or by post: CNIL, 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07, France.',
        ],
      },
      {
        id: 'changements', title: 'Changes',
        blocks: ['If this policy changes significantly, we will tell you in the app or by email before the change applies.'],
      },
    ],
  },

  terms: {
    title: 'Terms of use',
    intro: 'These terms set the rules for using Lumo. By creating an account, you accept them. The French version is the reference.',
    sections: [
      {
        id: 'objet', title: 'What Lumo is',
        blocks: [
          'Lumo is an online service that helps students and recent graduates find job, internship and apprenticeship offers and apply to them. It is published by {publisherName} (see the [legal notice](/mentions-legales)).',
          'Lumo suggests offers, prepares a CV and a letter for each one from your profile, and can submit your application on the employer\'s official form, only once you have approved it.',
        ],
      },
      {
        id: 'compte', title: 'Your account',
        blocks: [[
          'Minimum age: {minimumAge}.',
          'You give accurate information and keep it up to date. One account is for one person.',
          'Your password is personal: keep it secret. If you think someone is using it, change it and tell us.',
          'The service is free today. If a paid plan arrives, you will know its price before paying anything, and these terms will be updated.',
        ]],
      },
      {
        id: 'service', title: 'What Lumo does, and what it does not',
        blocks: [[
          'Offers come from employers\' career sites and public job services. Lumo checks them regularly, but the employer can fill, change or withdraw an offer at any time.',
          'CVs and letters are prepared from what you put in your profile. Lumo reorders and rewords, without inventing facts. You review each dossier, and you remain responsible for what is sent in your name.',
          'No application goes out without your explicit approval of that exact dossier. If the form asks for a human check (CAPTCHA), a sign-in or an answer Lumo does not know, it stops and hands over to you.',
          'Today Lumo runs in rehearsal mode: it fills in forms but does not submit them.',
          'Lumo does not guarantee you an interview or a job: the decision always belongs to the employer.',
        ]],
      },
      {
        id: 'engagements', title: 'Your commitments',
        blocks: [
          'You agree to use Lumo for your own job search, in good faith and within the law. In particular, you must not:',
          [
            'pretend to be someone else or provide false diplomas or experience;',
            'import documents that are not yours or that you have no right to use;',
            'use robots, scrape Lumo\'s offers or data, overload the service or get around its protections.',
          ],
        ],
      },
      {
        id: 'contenu', title: 'Your content',
        blocks: ['You remain the owner of your CV, documents and texts. You allow Lumo to store, adapt and send them to the employers you choose, only to run the service and for as long as your account exists.'],
      },
      {
        id: 'responsabilite', title: 'Availability and liability',
        blocks: ['We do our best to keep Lumo running without interruption, but the service may be suspended for maintenance or in case of failure. We are not responsible for the content of offers, employers\' sites or their decisions. Nothing in these terms limits the rights the law gives you.'],
      },
      {
        id: 'fin', title: 'Suspension and deletion',
        blocks: ['You can delete your account at any time from your settings: everything is erased at once. We may suspend an account that breaks these terms, after warning you, except in an emergency (for example an attack on the service).'],
      },
      {
        id: 'donnees', title: 'Your personal data',
        blocks: ['How Lumo handles your data is described in the [privacy policy](/confidentialite).'],
      },
      {
        id: 'modification', title: 'Changes to these terms',
        blocks: ['We may change these terms. For a significant change, we will tell you before it applies. If you disagree, you can delete your account.'],
      },
      {
        id: 'droit', title: 'Governing law and contact',
        blocks: ['These terms are governed by French law. If you disagree with us, write first to [{contactEmail}](mailto:{contactEmail}): we will look for a solution with you. Failing that, the courts designated by law have jurisdiction.'],
      },
    ],
  },

  notice: {
    title: 'Legal notice',
    intro: 'Information about the publisher and the host of the site, required by French law (LCEN).',
    sections: [
      {
        id: 'editeur', title: 'Publisher',
        blocks: [[
          'Name: {publisherName}',
          'Status: {publisherStatus}',
          'Address: {publisherAddress}',
          'Email: [{contactEmail}](mailto:{contactEmail})',
          'Publication director: {publicationDirector}',
        ]],
      },
      {
        id: 'hebergeur', title: 'Host',
        blocks: [[
          'Name: {hostName}',
          'Address: {hostAddress}',
          'Website: [fly.io]({hostWebsite})',
          'Contact: [{hostContact}](mailto:{hostContact})',
          'Server location: {hostRegionEn}',
        ]],
      },
      {
        id: 'propriete', title: 'Intellectual property',
        blocks: [
          'The Lumo name, the mascot, the texts and the interface of the site belong to their publisher. Job offers remain the property of the employers who publish them, and logos that of the companies concerned.',
          'Your data is handled as the [privacy policy](/confidentialite) explains, and use of the service is governed by the [terms of use](/cgu).',
        ],
      },
    ],
  },
};

export const LEGAL_DOCS = { fr, en };
