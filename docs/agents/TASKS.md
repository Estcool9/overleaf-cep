À lire quand : avant de modifier un fichier ou de démarrer une tâche.
Résumé : registre de réservation ; chaque ligne indique le propriétaire, l’état vérifié et la PR.

# Verrou de coordination

Une ligne par tâche. Une tâche possède un seul propriétaire et un périmètre de fichiers explicite. Réservez via une PR `docs/` avant toute modification. N’écrasez jamais la réservation d’un autre agent.

| Tâche                                                     | Propriétaire           | Statut                                                                                                 | Branche                                    | Lien PR                                                   |
| --------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------ | --------------------------------------------------------- |
| Tests CLSI et web                                         | Agent 1                | En cours ; changements CLSI locaux non poussés, tests web ensuite                                      | `ci/agent1-clsi-20261214`                  | —                                                         |
| Restauration chronométrée, parité des hashes et séquestre | Agent 2                | En cours ; restauration filestore bloquée ; parité non vérifiée ; séquestre en attente du propriétaire | `deploy/agent2-infra-timed-20261214`       | [#100](https://github.com/Estcool9/overleaf-cep/pull/100) |
| Redis, cookies et WebSockets                              | Agent 3                | En cours ; vérification staging en attente, aucun changement de production autorisé                    | Branche non identifiée sur GitHub          | —                                                         |
| Nettoyage des PR                                          | Agent 4                | En attente                                                                                             | À réserver                                 | —                                                         |
| Gouvernance et documentation                              | Agent 5                | PR documentaire ouverte                                                                                | `docs/agent5-governance-2026-12-14`        | [#101](https://github.com/Estcool9/overleaf-cep/pull/101) |
| Modèles PR / issues                                       | Agent 5 + propriétaire | Bloqué ; revue humaine requise, PR non fusionnée                                                       | `docs/agent5-github-templates-2026-12-14`  | [#102](https://github.com/Estcool9/overleaf-cep/pull/102) |
| Démarrage rapide README                                   | Agent 5                | PR ouverte ; tag GHCR non publié                                                                       | `docs/agent5-readme-quickstart-2026-12-14` | [#103](https://github.com/Estcool9/overleaf-cep/pull/103) |

## Règles de réservation

- Statuts autorisés : `Libre`, `En cours`, `En revue`, `Bloqué`, `Terminé`.
- Avant une tâche : vérifier que le fichier n’est pas déjà réservé.
- Pour réserver : ajouter nom, branche, chemins précis et PR de réservation.
- Un fichier = un seul propriétaire actif par tâche. Scindez une tâche si les chemins se chevauchent.
- Après fusion : passer à `Terminé` et ajouter le lien PR.
- Les labels `agent:locked`, `needs-human`, `needs-codex`, `autofix` sont gérés par n8n. Ne pas les renommer ni simuler leur état.
