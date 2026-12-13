# Tests et validation des releases

## CI actuellement configurée

Le workflow `.github/workflows/application-validation.yml` s'exécute sur PR vers `ext-ce`, `develop` ou `stable`, sur les pushes vers ces branches et les branches de travail ciblées, ainsi que sur déclenchement manuel.

Les contrôles réellement câblés sont :

1. Checkout, Node.js `24.18.1` et activation de Yarn `4.18.0` par Corepack.
2. Installation immuable avec `corepack yarn install --immutable`.
3. Tests unitaires du sélecteur Prettier et contrôle des seuls fichiers changés.
4. Validation YAML stricte des workflows (clés dupliquées interdites) et lint des workflows avec `actionlint v1.7.12`.
5. Vérification des erreurs d'espacement Git et ShellCheck sur `tools/upstream-sync-report.sh`.
6. Exécution du plugin ESLint `@overleaf/eslint-plugin` et de ses tests unitaires.
7. Tests unitaires CLSI, real-time, Nextcloud Sync et Web.

### Statut du lint monorepo

Le script racine `corepack yarn lint` échoue actuellement avec ESLint 10.16.0 : aucun fichier racine `eslint.config.*` n'existe dans ce dépôt. La branche officielle `overleaf/overleaf` actuelle a le même script racine et ne contient pas non plus de configuration ESLint racine. Il n'est donc pas correct de déclarer le lint monorepo réussi.

La CI tente `corepack yarn lint` uniquement lorsqu'une configuration flat ESLint racine est présente. Dans l'état actuel, elle produit un avertissement explicite et inscrit **Full monorepo ESLint: NOT RUN** dans le résumé. Les tests unitaires du plugin ESLint sont réellement exécutés, mais ils ne remplacent pas le lint global. Une configuration de lint monorepo maintenable reste une tâche ouverte.

## Commandes locales

```bash
corepack enable
corepack prepare yarn@4.18.0 --activate
corepack yarn install --immutable
node --test tools/check-changed-format.test.mjs
corepack yarn node tools/validate-workflow-yaml.mjs .github/workflows/*.yml
corepack yarn node --test tools/validate-workflow-yaml.test.mjs
corepack yarn workspace @overleaf/eslint-plugin test:ci
shellcheck -S warning tools/upstream-sync-report.sh
corepack yarn workspace @overleaf/clsi test:unit
corepack yarn workspace @overleaf/real-time test:unit
corepack yarn workspace @overleaf/nextcloud-sync test:unit
corepack yarn workspace @overleaf/web test:unit
```

La commande racine `corepack yarn lint` reste indisponible tant qu'une configuration ESLint plate racine n'est pas ajoutée et validée. Ce document ne déclare pas les commandes listées comme réussies : seuls les runs GitHub Actions correspondants font foi.

## Tests de compilation

Le corpus synthétique `qa/latex-regression` ajoute quelques fixtures pdfLaTeX, XeLaTeX, LuaLaTeX, BibTeX multi-fichiers et échec attendu. Le runner utilise des dossiers temporaires. Il n'est pas encore intégré à la CI; la présence d'une fixture ne prouve pas qu'un moteur a été exécuté. Biber, makeindex, SyncTeX, classes personnalisées, TikZ/PGFPlots, polices, shell escape et tests adverses restent à ajouter ou à exécuter.

La sécurité de compilation exige des tests d'isolation réels dans un worker dédié : accès réseau et métadonnées bloqués, fichiers hôte invisibles, secrets absents, quotas CPU/mémoire/PID/disque, limites de logs et d'artefacts, concurrence multi-tenant, annulation et nettoyage après crash.

## Niveaux de test encore requis

1. **Statique** : formatage, lint, YAML, actionlint, ShellCheck, dépendances et secret scan.
2. **Unitaire** : modules CLSI, real-time, Nextcloud, web, identité et permissions.
3. **Intégration service** : API CLSI, stockage des fichiers, sorties, Redis/MongoDB dédiés et nettoyage.
4. **Navigateur** : sessions distinctes, collaboration, permissions, reconnexion et expérience multi-utilisateur.
5. **Sécurité** : traversal, archives malicieuses, liens symboliques, réseau, épuisement de ressources, séparation des utilisateurs et contrôle des jobs.
6. **Migration** : hashes de mots de passe, comptes, IDs, projets, fichiers, historique, collaborateurs, associations MCP et paramètres de compatibilité sur une restauration isolée.
7. **Opérations** : sauvegarde chiffrée hors hôte, restauration vérifiée, panne, reprise, montée en charge et rollback.

## Critères de release

Une release nécessite le SHA source, les digests d'images, un SBOM, un scan de vulnérabilités, la revue de sécurité, une matrice de compatibilité, les tests multi-utilisateur, une preuve de restauration et un rapport de rollback. Toute preuve manquante doit rester marquée **non vérifiée**.

Aucun test ne doit accéder à la production, ses bases, volumes, secrets, SMTP, DNS ou proxy. Les tests d'acceptation utilisent des données synthétiques et un environnement isolé.
