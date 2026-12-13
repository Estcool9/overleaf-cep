# Tests et validation des releases

## CI actuellement configurée

Le workflow `.github/workflows/application-validation.yml` s'exécute sur PR vers `ext-ce`, `develop` ou `stable`, sur les pushes vers ces branches et les branches de travail ciblées, ainsi que sur déclenchement manuel.

Les étapes configurées sont :
1. Checkout, Node.js `24.18.1` et activation de Yarn `4.18.0` par Corepack.
2. Installation immuable avec `corepack yarn install --immutable`.
3. Tests unitaires du sélecteur Prettier et contrôle des seuls fichiers changés.
4. Validation du YAML des workflows (clés dupliquées interdites) et lint des workflows avec actionlint.
5. ESLint JavaScript/TypeScript via `corepack yarn lint`.
6. ShellCheck sur `tools/upstream-sync-report.sh`.
7. Tests unitaires CLSI, real-time, Nextcloud Sync et Web.

**État de validation : non vert à ce jour.** Les runs précédents ont montré que l'installation immuable, Corepack et la validation YAML fonctionnent, mais `yarn lint` échoue actuellement : ESLint 10 ne trouve aucun fichier `eslint.config.*` à la racine. Il n'existe pas non plus de configuration ESLint héritée `.eslintrc.*` à cet emplacement. Ce défaut de configuration doit être résolu avant de considérer le lint global comme un contrôle opérationnel. Les tests applicatifs n'ont pas encore tous été exécutés avec succès sur le HEAD actuel.

Ne faites pas de ce blocage une réussite artificielle en sautant le lint sans le signaler. Il faut ajouter une configuration flat ESLint cohérente avec les règles et conventions du monorepo, ou revoir et documenter explicitement la stratégie de lint par workspace.

## Commandes de validation locales

```bash
corepack enable
corepack prepare yarn@4.18.0 --activate
corepack yarn install --immutable
node --test tools/check-changed-format.test.mjs
corepack yarn node tools/validate-workflow-yaml.mjs .github/workflows/*.yml
corepack yarn node --test tools/validate-workflow-yaml.test.mjs
corepack yarn lint
shellcheck -S warning tools/upstream-sync-report.sh
corepack yarn workspace @overleaf/clsi test:unit
corepack yarn workspace @overleaf/real-time test:unit
corepack yarn workspace @overleaf/nextcloud-sync test:unit
corepack yarn workspace @overleaf/web test:unit
```

La commande de lint reste bloquée par l'absence de configuration ESLint. Les autres commandes doivent être exécutées et archivées individuellement; ce document ne les déclare pas réussies.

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
