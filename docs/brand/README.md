# Lumo — Bibliothèque de marque et de produit

`lumo.` · Ton avenir. À ta façon. · DISCOVER. CONNECT. GROW.

Point d'entrée unique de tous les livrables. Un livrable = un seul fichier de référence. On ne duplique pas : on fait un lien.

## Sprints

| Sprint | Objectif | Contenu | État |
|---|---|---|---|
| **1 — Brand Foundations** | Définir l'identité avant de construire les interfaces | Plateforme de marque, logo, typographie, palette, composition, charte graphique | **En cours** : plateforme + recherche identité livrées, **choix du logo attendu** |
| 2 — Product Design | Transformer la marque en expérience | Design system, landing page, carrousel automatique, onboarding, swipe, dashboards | À venir |
| 3 — Matching & Data | Rendre l'expérience intelligente et explicable | Règles de matching, données, scoring, feedback, invitations spontanées | À venir (le moteur actuel existe : `server/engines/matching.ts`) |
| 4 — Brand in Motion | Faire vivre Lumo | Mascotte, motion design, micro-interactions, prototype haute fidélité | À venir |
| 5 — Marketing & Community | Déployer l'identité hors du produit | Réseaux sociaux, campagnes, newsletter, ambassadeurs, calendrier éditorial | À venir |
| 6 — Consolidation | Préparer le travail collectif et les présentations | Documentation, Figma, GitHub, roadmap, tests utilisateurs | À venir |

## Registre des livrables

| Livrable | Format recommandé | Priorité | Sprint | État | Où |
|---|---|---|---|---|---|
| Plateforme de marque | Document | P0 | 1 | **v0.1 à valider** | [01-plateforme-de-marque.md](01-plateforme-de-marque.md) |
| Charte graphique complète | Figma + PDF | P0 | 1 | Fondations v0.1 (couleur, typo, grille, langage graphique) ; brand book complet après choix du logo | [02-identite-visuelle.md](02-identite-visuelle.md) |
| Logo et déclinaisons | SVG + PNG | P0 | 1 | **3 directions** (6 déclinaisons couleur chacune, icônes, animation C) | `brand/logo/` |
| Design system | Figma + tokens | P0 | 2 | Tokens couleur de base | `brand/tokens/` |
| Landing page | Prototype interactif | P0 | 2 | À venir | — |
| User flows | FigJam | P0 | 2 | À venir | — |
| Prototype étudiant | Figma / Web | P0 | 2–4 | Produit existant à réaligner sur la nouvelle charte | `src/` |
| Prototype entreprise | Figma / Web | P0 | 2–4 | À venir | — |
| Méthodologie de matching | Document technique | P0 | 3 | À venir | — |
| Dictionnaire de données | Tableur | P0 | 3 | À venir | — |
| Roadmap et backlog | GitHub Projects / Notion | P0 | 6 | À venir | — |
| Kit réseaux sociaux | Figma | P1 | 5 | À venir | — |
| Stratégie marketing | Document | P1 | 5 | À venir | — |
| Calendrier éditorial | Tableur | P1 | 5 | À venir | — |
| Mascotte et motion design | SVG / Rive | P1 | 4 | Poulpe feutrine recoloré vermillon dans le produit (D-016) ; pistes vectorielles dans `brand/mascot/` | — |
| Programme communautaire | Document | P2 | 5 | À venir | — |
| Decision log | Tableau | — | continu | Ouvert | [decision-log.md](decision-log.md) |

## Arborescence

```
docs/brand/          documents de référence (markdown, versionnés)
brand/logo/{a,b,c}/  logos : lumo-<direction>-<variante>.{svg,png}
brand/logo/icons/    app icons, favicons, monogrammes
brand/tokens/        tokens (JSON W3C + CSS) et contrastes mesurés
brand/presentation/  présentation HTML des fondations (Sprint 1)
brand/preview/       preview interactive de la plateforme (landing, app étudiant, espace entreprise)
scripts/brand/       générateurs : logos.py, export-png.cjs, contrast.py
```

**Nommage :** `lumo-<objet>-<variante>-<taille>.<ext>`, en minuscules, avec des tirets et sans accents. Pas de « final », « v2 » ni « copie » dans un nom de fichier : l'historique est dans git.

## Ce qui est réel, ce qui ne l'est pas

- Les logos sont de **vrais tracés vectoriels** générés par script (Inter Display pour A, géométrie construite pour B et C). Ce ne sont pas des fichiers Figma : aucun fichier Figma n'a été créé, faute d'accès à Figma dans cet environnement. Les SVG s'importent directement dans Figma.
- Les contrastes sont **calculés** (formule WCAG 2.1), pas estimés.
- Les CMJN sont **indicatifs** et doivent être validés par l'imprimeur.
- Aucun chiffre de traction, client, partenaire ou témoignage n'apparaît : il n'en existe pas à ce jour.
