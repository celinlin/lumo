# 06. Matching et données

Porteur : à décider.

## Périmètre

Cet aspect couvre la façon dont Lumo rapproche un profil et une offre : les critères, le score, les explications données à l'utilisateur, l'apprentissage à partir des choix, la mesure de la qualité, et plus tard le matching dans l'autre sens (entreprise vers étudiant).

## Ce que la réunion en a dit

La réunion veut un score sur 100 réparti en 5 catégories. Elle imagine un matching spontané : Lumo pousse des offres aux étudiants même sans recherche active, et une entreprise peut pousser directement une offre à un étudiant qui y correspond à 90 %. Chaque acceptation ou refus réentraîne l'algorithme. La différenciation attendue tient à la vitesse et à la qualité du matching.

## Ce qui existe déjà dans le code

- Le moteur est dans `server/engines/matching.ts` et résumé à la fin de `docs/COLLECTION.md`. Il est hybride et explicable.
- Les critères durs écartent une offre (entreprise exclue, contrat, lieu, télétravail, langue exigée, salaire minimum quand il est strict, offre expirée).
- Les signaux souples classent les offres : compétences demandées et transférables, famille de métier, séniorité, similarité de texte, lieu, contrat, salaire, fraîcheur, secteurs voulus et historique des swipes. Cet historique décroît d'environ 3 % par jour, ce qui constitue déjà un apprentissage léger à partir des choix.
- Un reclassement par LLM est possible en option.
- L'utilisateur voit un niveau (« Très pertinent pour ton profil », « Une compétence à vérifier », « Une opportunité en dehors de tes critères habituels ») et 1 à 3 raisons concrètes. Le nombre reste interne, et le contrat d'API l'interdit explicitement (`docs/API.md` : « No percentage »).

## Questions ouvertes

- Affiche-t-on un score sur 100 ? Le code a écarté ce choix pour ne pas présenter un chiffre comme une chance d'être embauché. On peut aussi imaginer un score visible côté entreprise et des niveaux côté étudiant.
- Quelles seraient les 5 catégories, et comment se rattachent-elles aux signaux qui existent déjà ?
- Comment mesurer la qualité du matching : taux de swipe à droite, taux de dossiers validés, taux de réponse des recruteurs ?
- Au lancement, on aura peu de données. Un vrai réentraînement n'a de sens qu'avec un volume suffisant, donc les règles actuelles restent probablement le socle.
- La recommandation de profils LinkedIn à contacter (feature secondaire inspirée de Gigi) relève-t-elle de cet aspect ou d'un autre ?

## Premières actions

1. Proposer 5 catégories et montrer comment chacune se calcule avec les signaux actuels.
2. Construire un petit jeu d'évaluation : 20 profils réels anonymisés et, pour chacun, les offres qu'un humain juge pertinentes.
3. Choisir une métrique de qualité et la suivre à chaque changement du moteur.
