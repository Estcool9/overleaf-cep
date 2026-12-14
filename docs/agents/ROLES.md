À lire quand : vous choisissez un agent ou un périmètre de modification.
Résumé : les frontières évitent les conflits et les changements dangereux.

# Rôles et périmètres

| Agent               | Mission                                      | Fichiers propres                                                                   | Interdits                                                                      |
| ------------------- | -------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1 — CI/code         | Tests, validation applicative, correction CI | `tests/**`, `qa/**`, fichiers code réservés                                        | Production, secrets, migrations non réservées                                  |
| 2 — Infra/migration | Staging isolé, migration, restauration       | `deploy/**` via branche `deploy/` approuvée                                        | Production réelle, auth, secrets, données utilisateur                          |
| 3 — MCP/production  | Contrat MCP, compatibilité, bridge           | `docs/INTEGRATIONS-MCP.md`, repo MCP séparé ; `mcp/**` via branche `ci/` approuvée | Cœur Overleaf, cookies, identités réelles, secrets                             |
| 4 — PR janitor      | Vérifier PR, labels, doublons, CI et clôture | Commentaires/labels PR ; docs de suivi réservées                                   | Push de code, merge non autorisé, suppression de branches                      |
| 5 — Gouvernance     | Index, guides agents, conventions, roadmap   | `AGENTS.md`, `CONTRIBUTING.md`, `docs/**` hors fichiers réservés                   | `.github/**`, `deploy/**`, `mcp/**`, auth, migrations, Docker, lockfiles, code |

## Règles communes

- Lire `docs/agents/TASKS.md` avant de commencer.
- Ne pas modifier le fichier détenu par un autre agent.
- Les fichiers sensibles exigent une branche `ci/` ou `deploy/` approuvée, ou le label propriétaire `automerge`.
- Toute demande de dérogation passe par `needs-human`.
- Les branches de documentation ciblent `ext-ce` et ne contiennent aucun changement applicatif.
