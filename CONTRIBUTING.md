À lire quand : vous souhaitez proposer un changement ou une documentation.
Résumé : réservez votre périmètre, testez ce qui est pertinent et ouvrez une PR ciblée.

# Contribuer

Merci de contribuer à cette distribution communautaire indépendante d’Overleaf CE+.

## Avant de modifier

- Lire `AGENTS.md`, `docs/README.md` et `docs/agents/TASKS.md`.
- Réserver la tâche dans `TASKS.md` avant toute modification.
- Une tâche = un propriétaire ; un fichier ne doit pas être modifié en parallèle.
- Partir de `ext-ce`. Ne pas travailler sur `develop`.
- Garder chaque PR sur un thème et un ensemble de fichiers réduit.

## Branches et PR

- Docs : `docs/agent5-<sujet>-YYYY-MM-DD`.
- CI/code : `ci/agent1-<sujet>-YYYY-MM-DD` avec approbation.
- Infra : `deploy/agent2-<sujet>-YYYY-MM-DD` avec approbation.
- MCP : dépôt séparé ; les modifications `mcp/**` exigent une branche `ci/agent3-<sujet>-YYYY-MM-DD` approuvée.
- Les PR automatiques ciblent `ext-ce`.
- Prettier avant chaque push. Pas de force-push ni de squash local.
- Le workflow n8n gère les labels `agent:locked`, `needs-human`, `needs-codex`, `autofix` ; ne pas les renommer.

## Validation

- Donner les commandes réellement exécutées et leur résultat.
- Ne jamais présenter un test non exécuté comme réussi.
- Les tests d’intégration et migrations utilisent staging isolé et données synthétiques.
- Toute demande d’action protégée passe par une PR avec `needs-human`.

## Sécurité et licence

- Ne jamais commiter secret, token, `.env`, cookie, dump, donnée utilisateur ou configuration de production.
- Ne pas toucher production, branches, tags, backups ou données.
- Préserver AGPL-3.0, les mentions amont et les licences tierces.
- Signaler une vulnérabilité selon `SECURITY.md`, jamais dans une issue publique.

## MCP

Les intégrations MCP restent hors du cœur. Voir [docs/INTEGRATIONS-MCP.md](docs/INTEGRATIONS-MCP.md) et le dépôt [overleaf-mcp-quickstart](https://github.com/Estcool9/overleaf-mcp-quickstart).
