# Tests et validation des releases

## Source de vérité exécutable

- `.github/workflows/application-validation.yml` définit les contrôles réellement exécutés en CI.
- `tools/workspace-ci.json` définit les suites autorisées et leurs scripts.
- `tools/check-local.sh` exécute les validations locales rapides et les suites explicitement sélectionnées via `WORKSPACE_CI_ONLY`.

Ne recopiez pas ici les versions Node/Yarn, la séquence des jobs ou la liste des suites : elles doivent rester dans leur configuration exécutable. La CI n’exécute le lint monorepo que si une configuration ESLint plate racine existe ; sinon, le lint complet reste **non vérifié**. Les tests du plugin ESLint ne valent pas lint global.

## Lacunes de validation à traiter

Le corpus synthétique `qa/latex-regression` contient quelques fixtures pdfLaTeX, XeLaTeX, LuaLaTeX, BibTeX multi-fichiers et échec attendu. Il n’est pas intégré à la CI ; la présence d’une fixture ne prouve pas qu’un moteur a été exécuté. Biber, makeindex, SyncTeX, classes personnalisées, TikZ/PGFPlots, polices, shell escape et tests adverses restent à ajouter ou à exécuter.

La sécurité de compilation exige des tests d’isolation réels dans un worker dédié : accès réseau et métadonnées bloqués, fichiers hôte invisibles, secrets absents, quotas CPU/mémoire/PID/disque, limites de logs et d’artefacts, concurrence multi-tenant, annulation et nettoyage après crash. Un statut HTTP fail-closed et une analyse statique ne prouvent pas l’isolation du worker.

## Niveaux de preuve

1. **Statique** : formatage, lint, YAML, actionlint, ShellCheck, dépendances et secret scan.
2. **Unitaire** : modules CLSI, real-time, Nextcloud, web, identité et permissions.
3. **Intégration service** : API CLSI, stockage, sorties, Redis/MongoDB dédiés et nettoyage.
4. **Navigateur** : sessions distinctes, collaboration, permissions, reconnexion et expérience multi-utilisateur.
5. **Sécurité** : traversal, archives malicieuses, liens symboliques, réseau, épuisement de ressources, séparation des utilisateurs et contrôle des jobs.
6. **Migration** : hashes de mots de passe, comptes, IDs, projets, fichiers, historique, collaborateurs, associations MCP et paramètres de compatibilité sur une restauration isolée.
7. **Opérations** : sauvegarde chiffrée hors hôte, restauration vérifiée, panne, reprise, montée en charge et rollback.

Les tests d’acceptation utilisent uniquement des données synthétiques dans un environnement isolé. Aucun test ne doit accéder à la production, ses bases, volumes, secrets, SMTP, DNS ou proxy. Toute preuve manquante reste marquée **non vérifiée** ; le statut de release et les conditions GO/NO-GO relèvent de `docs/PRODUCTION-READINESS.md`.
