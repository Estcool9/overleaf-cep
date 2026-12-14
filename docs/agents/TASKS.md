À lire quand : avant de modifier un fichier ou de démarrer une tâche.
Résumé : registre de réservation ; ajoutez votre nom et branche avant de travailler.

# Verrou de coordination

Une ligne par tâche. Une tâche possède un seul propriétaire et un périmètre de fichiers explicite. Réservez via une petite PR `docs/` avant toute modification. N’écrasez jamais la réservation d’un autre agent.

| Tâche | Propriétaire | Statut | Branche | Lien PR |
|---|---|---|---|---|
| CI et tests applicatifs | Agent 1 | En cours | `ci/agent1-*` | — |
| Infrastructure et migration | Agent 2 | En cours | `deploy/agent2-*` | — |
| MCP et production bridge | Agent 3 | En cours | `mcp/agent3-*` | — |
| Nettoyage des PR | Agent 4 | En attente | `chore/agent4-*` | — |
| Gouvernance et documentation | Agent 5 | En cours | `docs/agent5-governance-2026-12-14` | À créer |
| Modèles PR / issue | Humain + Agent 5 | Bloqué — needs-human | `docs/agent5-templates-2026-12-14` | À créer |

## Règles de réservation
- Statuts autorisés : `Libre`, `En cours`, `En revue`, `Bloqué`, `Terminé`.
- Avant une tâche : vérifier que le fichier n’est pas déjà réservé.
- Pour réserver : ajouter nom, branche, chemins précis et PR de réservation.
- Un fichier = un seul propriétaire actif par tâche. Scindez une tâche si les chemins se chevauchent.
- Après fusion : passer à `Terminé` et ajouter le lien PR.
- Les labels `agent:locked`, `needs-human`, `needs-codex`, `autofix` sont gérés par n8n. Ne pas les renommer ni simuler leur état.
