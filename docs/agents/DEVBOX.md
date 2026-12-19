# Environnement de développement jetable

Effectuez installation des dépendances, tests du monorepo et formatage dans un conteneur ou une VM Linux jetable, jamais sur un hôte de relais, un environnement de staging/production ou avec des données/secrets de production.

Ressources indicatives : 4 vCPU, 8 Go de RAM et 40 Go de disque. Les versions Node/Yarn sont définies par `.nvmrc`, `package.json` et `.yarnrc.yml` ; suivez `.github/workflows/application-validation.yml` pour reproduire l’installation CI.

Contrôles rapides : `bash tools/check-local.sh`. Pour sélectionner des suites, utilisez `WORKSPACE_CI_ONLY` avec les noms de `tools/workspace-ci.json`.

Ne réinitialisez jamais du travail local non publié. Utilisez un worktree par tâche.
