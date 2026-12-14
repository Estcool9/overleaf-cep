À lire quand : vous devez comprendre les lignes Git sans supprimer de branche.
Résumé : inventaire observé le 14 décembre 2026 ; aucun nettoyage destructif n’est autorisé.

# Inventaire des branches

Base vérifiée : dépôt public `Estcool9/overleaf-cep`. La liste GitHub a été consultée en lecture seule. Les SHA sont volontairement omis : utilisez le lien pour consulter l’état courant.

| Branche                                                                                                                   | Statut / usage                                                                            |
| ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `ext-ce`                                                                                                                  | Principale ligne applicative et base de travail.                                          |
| `stable`                                                                                                                  | Branche candidate ; ne pas considérer comme release validée.                              |
| `upstream-tracking`                                                                                                       | Référence de suivi amont ; lecture seule.                                                 |
| `develop`                                                                                                                 | Abandonnée pour le travail courant ; ne pas utiliser.                                     |
| `main`                                                                                                                    | Snapshot amont officiel conservé pour comparaison.                                        |
| `ext-ce-llm`, `ext-ce-v6.1`, `ext-ce-v6.2`, `ext-ce-v6.3`, `davrot-ext-ce-v6.3.1`, `git-bridge-fix`                       | Branches héritées/amont ; conserver comme références.                                     |
| `dependabot/**`                                                                                                           | Branches automatisées de dépendances ; examiner via leurs PR.                             |
| `ci/**`                                                                                                                   | Branches d’agents CI ; changements sensibles soumis à approbation.                        |
| `deploy/**`                                                                                                               | Branches d’agents infrastructure ; approbation obligatoire.                               |
| `docs/**`                                                                                                                 | Branches de documentation ; aucun chemin sensible.                                        |
| `fix/**`, `feat/**`, `feature/**`, `qa/**`, `security/**`, `release/**`, `sync/**`, `test/**`, `assistant/**`, `chore/**` | Branches de travail existantes ; vérifier PR, propriétaire et contenu avant toute action. |

## Branches candidates à une revue du propriétaire

Aucune branche n’est supprimée par cette documentation. Le propriétaire peut examiner les branches déjà fusionnées, obsolètes ou redondantes après vérification de leur contenu, de leurs PR, des tags et des besoins de récupération. Ne pas déduire qu’une branche est supprimable de son seul préfixe.

## Règles

- Ne jamais supprimer de branche, tag, backup ou donnée.
- Pas de force-push, pas de réécriture d’historique.
- Toute nouvelle tâche part de `ext-ce`.
- Les branches `ci/` et `deploy/` suivent le circuit d’approbation.
