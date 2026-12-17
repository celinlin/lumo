# Lumo — charte « Warm Intelligence » (remplacée)

> ⚠️ **Remplacée** par l'identité validée (vermillon #F34225, noir #141414, blanc cassé #F5F4EE, Neue Montreal / Inter) : voir [docs/brand/](brand/README.md) et la décision D-006 du [decision log](brand/decision-log.md). Ce document décrit encore le code actuel du produit jusqu'à la migration du design system (Sprint 2).

> **Tu choisis les offres. Lumo postule.**
> Trouver un emploi ne devrait pas être un deuxième travail.

« Lumo » reste un nom de travail (`shared/brand.ts`). La mascotte (pieuvre en feutre) a sa propre charte : `docs/MASCOT.md`.

---

## 1. Principes

1. **Calme d'abord.** Un fond crème, une encre espresso, une seule couleur d'action. Si tout est coloré, plus rien n'est important.
2. **Chaque mot correspond à un état réel.** Lumo ne dit « je continue à chercher » que si la recherche tourne vraiment
   (`/api/me → search.active`). Pas de chiffre inventé, pas de promesse décorative.
3. **Éditorial, pas tableau de bord.** Une phrase, puis seulement ce qui attend la personne. Les listes sont à filets
   (`.row`, `<ListRow>`), pas des grilles de cartes arrondies. Les chiffres racontent une semaine, ils ne notent personne.
4. **Physique, pas brillant.** Boutons-touches qui s'enfoncent, filets, bords francs. Pas d'ombre floue lourde,
   pas de verre dépoli, pas de dégradé bleu-violet.
5. **Un compagnon discret.** La mascotte apparaît aux moments qui comptent (vide, attente, blocage, bilan) — une fois par écran,
   jamais pour remplir.

## 2. Palette

| Rôle | Nom | Hex | Token CSS (`src/styles.css`) | Classe Tailwind |
|---|---|---|---|---|
| Fond | **Oat Milk** | `#F8F3E9` | `--bg` | `bg-bg` / `bg-oat` |
| Papier (champs, fiches) | Oat clair | `#FCFAF4` | `--surface` | `bg-surface` |
| Fond appuyé | Oat pressé | `#EFE7D7` | `--raised` | `bg-raised` |
| Filet | — | `#E2D8C5` | `--line` | `border-line` |
| Texte | **Espresso** | `#302821` | `--ink` | `text-ink` / `text-espresso` |
| Texte secondaire | Espresso doux | `#6B6158` | `--muted` | `text-muted` |
| Marque | **Paprika** | `#EC6937` | `--paprika` | `bg-paprika` / `text-paprika` |
| Action | **Paprika Deep** | `#B5451B` | `--accent` | `bg-accent` |
| Paprika en texte | Paprika Ink | `#A23C15` | `--accent-text` | `text-accent-ink` / `text-accent-text` |
| Sélection douce | Paprika tint | `#F6E0D2` | `--accent-tint` | `bg-accent-tint` |
| « Lumo a besoin de toi » | **Cherry** | `#713D45` | `--cherry` | `bg-cherry` / `text-danger` |
| Chaleur, surlignage | **Butter** | `#EAC76D` | `--butter` | `bg-butter` |
| Calme, succès | **Pistachio** | `#BBC4A4` | `--pistachio` | `bg-pistachio` |
| Succès en texte | Pistachio Deep | `#4E5A35` | `--success` | `text-success` |

**Usage** : crème partout, texte espresso, paprika pour l'action et la marque. Butter, Pistachio et Cherry restent rares
(une bande, un point, un filet) — jamais trois à l'écran en même temps.

**Anciens noms conservés** (alias, rien ne casse) : `iris`→accent, `iris-ink`→accent-text, `lavender`→accent-tint,
`plum`→cherry, `lime`→butter, `sky`/`olive`→pistachio, `forest`→success, `coral`/`clay`→paprika, `coral-ink`/`clay-ink`→cherry.
Le nouveau code utilise les noms sémantiques.

### Contraste (WCAG 2.1 AA — 4,5:1 texte normal, 3:1 grand texte ≥ 24 px ou 19 px gras, 3:1 éléments d'interface)

**Clair**

| Paire | Ratio | Verdict |
|---|---|---|
| Espresso `#302821` sur Oat `#F8F3E9` | 13,1 | AA / AAA |
| Muted `#6B6158` sur Oat | 5,5 | AA |
| Muted sur Oat pressé `#EFE7D7` | 4,9 | AA |
| Blanc sur **Paprika `#EC6937`** | 3,2 | ✗ texte normal — grand texte seulement |
| Oat sur Paprika | 2,9 | ✗ — jamais de texte |
| Paprika sur Oat (texte) | 2,9 | ✗ texte — OK pour illustration, chiffres ≥ 80 px, marques non textuelles |
| Espresso sur Paprika | 4,6 | AA (libellés gras uniquement) |
| **Oat sur Paprika Deep `#B5451B`** (boutons) | 5,0 | AA |
| Blanc sur Paprika Deep | 5,5 | AA |
| Paprika Deep sur Oat (focus, icônes) | 5,0 | AA |
| Paprika Ink `#A23C15` sur Oat (liens) | 6,0 | AA |
| Paprika Ink sur Paprika tint `#F6E0D2` | 5,2 | AA |
| Oat sur Cherry `#713D45` | 7,7 | AA / AAA |
| Espresso sur Butter `#EAC76D` | 8,9 | AA / AAA |
| Butter text `#5B4413` sur Butter | 5,7 | AA |
| Espresso sur Pistachio `#BBC4A4` | 8,0 | AA / AAA |
| Pistachio Deep `#4E5A35` sur Oat | 6,7 | AA |

**Sombre** (nuit espresso, pas une inversion)

| Paire | Ratio | Verdict |
|---|---|---|
| Oat `#F3ECDF` sur nuit `#1F1A16` | 14,7 | AAA |
| Muted `#BDB2A3` sur nuit | 8,3 | AAA |
| Muted sur surface `#2A231E` | 7,4 | AAA |
| Paprika `#EC6937` sur nuit (texte/focus) | 5,5 | AA |
| Nuit sur Paprika (boutons sombres) | 5,5 | AA |
| Paprika clair `#F2895E` sur nuit (liens) | 7,0 | AAA |
| Butter sur nuit (focus) | 10,6 | AAA |
| Oat sur Cherry | 7,3 | AAA |

Script de vérification : n'importe quel calcul de luminance relative WCAG ; les valeurs ci-dessus viennent de la formule officielle.

## 3. Typographie

| Usage | Police | Classe |
|---|---|---|
| Titres éditoriaux, wordmark, gros chiffres | **Antonio** 600–700, capitales, interlignage serré | `t-hero`, `t-h1`, `t-h2`, `t-h3`, `font-display` |
| Interface, corps, **phrases de Lumo** | **Jost** 400–600 | `t-body`, `t-say`, `font-sans` |
| Petits libellés, heures, compteurs | **JetBrains Mono** 400, capitales, approche 0,12em | `t-label` / `eyebrow`, `font-mono` |

Échelle :

| Classe | Taille | Notes |
|---|---|---|
| `t-hero` | clamp(44 → 96 px) | Landing, une fois par écran |
| `t-h1` | clamp(32 → 56 px) | Titre de page |
| `t-h2` | clamp(22 → 28 px) | Titre de section |
| `t-h3` | 18 px | Sous-section, états vides |
| `t-say` | clamp(24 → 38 px), Jost 500, casse normale | Ce que Lumo dit. Une phrase. |
| `t-body` | 15,5 px / 1,55 | Texte courant |
| `t-small` | 13 px | Aides, métadonnées |
| `t-label` | 11 px mono | Têtes de section (« CE QUI T'ATTEND ») |

Règle : Antonio **parle de la page** (titres), Jost **parle à la personne** (Lumo, UI). Jamais Antonio pour un paragraphe.
Pas d'italique (Jost n'en a pas ici : on ne le simule pas).

## 4. Espacement, formes, profondeur

- Grille de 4 px. Gouttière mobile 16 px, tablette 24 px, desktop 40 px. Sections séparées de 48 px (`space-y-12`).
- **Rayons** : 6 px (badges), 10 px (chips, icônes carrées, onglets internes), 12–16 px (champs, boutons), 24 px (feuilles).
  Pas de pilules sauf toggles et barres de progression.
- **Boutons « touche »** : coins 14 px, un bord plein de 3 px dessous (`--accent-edge`, ou espresso pour le secondaire) ;
  à l'appui, le bouton descend de 2 px et le bord tombe à 1 px. Hauteurs : 40 / 48 / 56 px.
- **Listes** : `.row` / `<ListRow>` — 56 px minimum, filet en bas, chevron discret ; une barre paprika de 3 px à gauche
  pour ce qui attend la personne (`tone="attention"`).
- **Ombres** : aucune ombre floue sur les éléments posés. Seules les couches flottantes (feuille, modale, toast) ont `shadow-lift`.
- Cibles tactiles ≥ 44 px (zones étendues par `after:-inset-*` si l'élément visuel est plus petit).

## 5. Mouvement

| Token | Durée | Usage |
|---|---|---|
| `--dur-1` | 120 ms | Survol, appui de bouton, couleur |
| `--dur-2` | 180 ms | Entrée de page, toast, toggle |
| `--dur-3` | 280 ms | Feuille, repli de la barre latérale |
| `--dur-4` | 420 ms | Révélations éditoriales (récap) |

Courbes : `--ease-out` `cubic-bezier(.2,.8,.2,1)` (par défaut) · `--ease-in-out` `cubic-bezier(.6,0,.3,1)` ·
ressort `stiffness 520 / damping 42` pour les indicateurs de navigation (`layoutId`).
Les pages ne se « quittent » pas : la suivante apparaît tout de suite (fondu + 6 px, 180 ms).
Tout est coupé par `prefers-reduced-motion`.

## 6. Navigation — quatre espaces

| Espace | Route | Contient |
|---|---|---|
| **Découvrir** | `/app/discover` | Nouvelles offres, swipe, favoris |
| **Candidatures** | `/app/apply`, `/app/apply/:id` | Dossiers prêts, validation, suivi |
| **Lumo** | `/app/lumo` · `/app/lumo/replies` · `/app/lumo/week`, `/app/interviews/:id` | Ce que Lumo fait, ce qui t'attend, réponses des recruteurs, entretiens, récap de la semaine |
| **Profil** | `/app/profile`, `/app/profile/settings`, `/app/studio/:id` | CV, expériences, préférences, réglages |

Anciennes adresses → redirections : `/app/activity` → `/app/lumo` (`?view=progress` → `/app/lumo/week`),
`/app/progress` → `/app/lumo/week`, `/app/inbox` → `/app/lumo/replies`, `/app/settings` → `/app/profile/settings` (ancre conservée).

Mobile : barre du bas, 4 entrées, 64 px + zone de sécurité, fond oat plein (pas de flou), un trait paprika au-dessus de l'actif.
Desktop : barre latérale compacte de 220 px (repliable à 76 px), statut de Lumo en bas.
Pastilles : uniquement des nombres réels de choses qui attendent la personne (dossiers à valider ; blocages + réponses).
Jamais le nombre d'offres non vues.

## 7. Composants (`src/components/ui`)

`Button` (touche), `IconButton`, `Input`/`Textarea`/`TagInput` (champ papier : filet, bord espresso + soulignement paprika au focus),
`.chip` (étiquette 10 px), `Segmented`, `Toggle`, `Checkbox`, `Sheet` (feuille du bas sur mobile, panneau latéral sur desktop),
`Modal`, `Toast` (bandeau espresso au-dessus du pouce), `ListRow`, `Loading` (lignes squelettes à filets), `EmptyState`,
`ErrorState` (filet cherry, jamais d'alarme rouge), `Badge` (étiquette imprimée, 2 max), `PaperCard` (fiche, rare).

## 8. À faire / à ne pas faire

| Faire | Ne pas faire |
|---|---|
| Une phrase d'état tirée des vraies données | Un mur de KPI, un score, un classement |
| Listes à filets, colonnes asymétriques | Grilles uniformes de cartes arrondies, bento systématique |
| Paprika Deep pour agir, Paprika pour la marque | Texte crème ou blanc sur Paprika `#EC6937` |
| Bords francs, bouton qui s'enfonce | Ombres floues lourdes, glassmorphism |
| La pieuvre aux moments clés, une fois | Robots, étoiles scintillantes « IA », dégradés bleu-violet |
| « Semaine calme. C'est bien aussi. » | Culpabiliser une pause, récompenser le nombre d'envois |
| Badge = vrai état (« À régler ») | Badges décoratifs (« Nouveau ! », « Top match 🔥 ») |

## 9. Voix et ton

Chaleureux, clair, un peu malicieux. **Tutoiement.** Lumo parle à la première personne, en une phrase, quand il a
quelque chose à dire — pas à chaque clic. Le mot « IA » n'apparaît pas dans l'interface (sauf réglages / mentions légales).
Pas d'emoji décoratif, pas de point d'exclamation en série.

Exemples réels de l'interface (chacun correspond à un état précis) :

| Situation (donnée) | Lumo dit |
|---|---|
| `counts.newForYou = 12` | « J'ai trouvé 12 nouvelles offres pour toi. » |
| Rien en attente, `search.active = true` | « Tout est à jour. Je continue à chercher. » |
| Rien en attente, recherche arrêtée | « Tout est à jour. » + « La recherche automatique ne tourne pas en ce moment. » |
| `toReview = 3` | « 3 dossiers sont prêts. Il ne manque que ton feu vert. » |
| `action_required` | « J'ai besoin de toi pour une candidature. » → ligne « Atelier Nova : il me manque une info » |
| Email non traité | « Un recruteur t'a répondu. » |
| Agent en pause | « Je suis en pause. Rien ne part sans toi. » |
| Semaine sans activité | « Semaine calme. C'est bien aussi. » |
| Erreur réseau | « Ça a coincé. » / « Rien n'est perdu. Réessaie dans un instant. » |

À réécrire si on les croise :
- ✗ « Notre IA optimise vos candidatures » → ✓ « Un CV adapté à chaque poste. »
- ✗ « Traitement en cours… » → ✓ « Je prépare ton dossier. »
- ✗ « Bravo ! 10 candidatures envoyées 🎉 » → ✓ « 2 dossiers préparés · environ 50 min de gagné (estimation). »
- ✗ « Vous n'avez rien fait cette semaine » → ✓ « Semaine calme. C'est bien aussi. »
