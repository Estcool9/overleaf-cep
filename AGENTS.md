À lire quand : vous contribuez au dépôt ou démarrez une tâche d’agent.
Résumé : ce fichier donne les règles minimales ; consultez docs/README.md pour le reste.

# Guide agents — Overleaf CE+ Estcool9

## Projet en 5 lignes
- Fork communautaire de [Overleaf CE+](https://github.com/yu-i-i/overleaf-cep), maintenu indépendamment.
- Ce dépôt n’est ni officiel, ni affilié à Overleaf.
- Le code applicatif hérité est suivi sur `ext-ce`.
- La compatibilité, la sécurité et les déploiements Estcool9 restent à prouver par des tests.
- Le projet n’est pas déclaré prêt pour la production.

## Branches
- Base de travail : `ext-ce`. Ne travaillez pas sur `develop` (abandonnée).
- Réservez d’abord votre tâche dans `docs/agents/TASKS.md`.
- Noms : `docs/agent5-<sujet>-YYYY-MM-DD`, `ci/agent1-<sujet>-YYYY-MM-DD`, `deploy/agent2-<sujet>-YYYY-MM-DD`, `mcp/agent3-<sujet>-YYYY-MM-DD`, `chore/agent4-<sujet>-YYYY-MM-DD`.
- Les branches `ci/` et `deploy/` nécessitent approbation. Les chemins sensibles exigent une branche autorisée ou le label propriétaire `automerge`.
- Les PR automatiques ciblent `ext-ce`. Pas de force-push ni de squash local.

## Faire
- Lire `docs/agents/TASKS.md` avant toute modification.
- Réserver une tâche par PR docs/, un fichier = un propriétaire par tâche.
- Faire des changements petits, indépendants et documentés.
- Lancer Prettier avant chaque push ; signaler tout outil indisponible.
- Vérifier les liens, commandes et preuves ; distinguer fait et hypothèse.
- Demander un humain avec le label `needs-human` pour une décision ou un chemin protégé.

## Ne pas faire
- Ne pas modifier production, secrets, données réelles ou configuration privée.
- Ne pas modifier `.github/**`, `deploy/**`, `mcp/**`, auth, migrations, Docker ou lockfiles depuis `docs/**`.
- Ne pas toucher au workflow n8n, au code applicatif ou à `develop`.
- Ne pas supprimer branche, tag, sauvegarde ou donnée.
- Ne pas renommer les labels `agent:locked`, `needs-human`, `needs-codex`, `autofix`.

## Où trouver quoi
- `README.md` : état public et aperçu du projet.
- `docs/README.md` : index des documents.
- `docs/agents/` : tâches, rôles et recettes de travail.
- `docs/INSTALLATION.md` : installation source et limites.
- `docs/INTEGRATIONS-MCP.md` : frontière et compatibilité MCP.
- `docs/BRANCHES.md` : inventaire et statut des branches.
- `docs/ROADMAP.md` : priorités communautaires.
- `SECURITY.md`, `docs/SECURITY.md` : signalement et modèle de menace.

## Escalade humaine
Ouvrez une PR ciblée avec `needs-human` et décrivez décision attendue, risque, preuves et chemins concernés. N’effectuez pas l’action protégée avant approbation.
