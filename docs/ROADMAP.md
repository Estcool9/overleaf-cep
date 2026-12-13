# Feuille de route

Cette feuille de route décrit les travaux nécessaires; elle ne constitue pas un engagement de livraison. Un élément n'est terminé que lorsqu'une preuve reproductible existe.

## P0 — Gouvernance et CI

- [x] Documenter les deux sources amont et une politique de revue.
- [ ] Terminer l'audit des métadonnées GitHub avant tout détachement du fork.
- [ ] Résoudre la séparation de branches entre `develop` et `ext-ce`.
- [ ] Ajouter une configuration ESLint flat valable pour le monorepo; le lint global échoue actuellement faute de configuration.
- [ ] Obtenir un run CI complet vert sur le HEAD courant.
- [ ] Activer protections de branches et checks requis après validation réelle.
- [ ] Exécuter les workflows hebdomadaires de synchronisation et vérifier rapports/PR.

### État CI observé — 14 décembre 2026

- Le run [#148](https://github.com/Estcool9/overleaf-cep/actions/runs/49164534124) a réussi l'installation immuable, la validation YAML, le formatage ciblé et les validations Node/Yarn, puis a échoué dans `actionlint` sur l'ancien résumé de publication (`SC2006` / `SC2086`).
- Le run [#149](https://github.com/Estcool9/overleaf-cep/actions/runs/49164620214) a réussi installation/YAML/formatage/actionlint/ShellCheck, puis échoué dans les tests détectés automatiquement. Six workspaces ont échoué, notamment settings et migrations.
- Le run [#179](https://github.com/Estcool9/overleaf-cep/actions/runs/49165907311) a réussi l'installation immuable et les validations YAML, puis échoué au formatage ciblé de `CHANGELOG.md`; il n'a donc pas lancé la liste blanche.
- Le run [#194](https://github.com/Estcool9/overleaf-cep/actions/runs/49166185689) a échoué pendant `yarn install --immutable` : le build source du package Git `@replit/codemirror-indentation-markers` appelle `cm-buildhelper`, absent (`exit 127`). Aucun contrôle ShellCheck ou test workspace n'a été exécuté sur ce run.
- La CI complète reste **non validée**. La liste blanche explicite couvre cinq suites, mais aucun run sur le HEAD courant ne les a encore toutes terminées avec succès.

### Validation Compose / ShellCheck — 14 décembre 2026

- Le run [#60 CI](https://github.com/Estcool9/overleaf-cep/actions/runs/49165242960) a réussi `docker compose config --quiet` sans démarrer de service.
- Le même run s'est arrêté sur ShellCheck `SC2034` dans `deploy/production/bin/init-mongo.sh` (compteur de boucle inutilisé). PR #67 a utilisé le compteur; un doublon de condition incomplet a ensuite été introduit dans PR #69. Le run #194 n'a pas atteint ShellCheck à cause du build Git `cm-buildhelper` échoué à l'installation. La boucle est réécrite dans une PR corrective distincte; sa validation reste en attente.
- Le profil n'a pas été démarré sur CT116/CT106; aucune preuve de staging runtime ou de restauration n'est revendiquée.

### Profil staging CT116 — candidat, non démarré

- Branche `feat/ct116-staging-profile-final-20261214` : Compose dédié, secrets locaux idempotents, nommage fixe des volumes/réseaux, Mailpit local, images digest obligatoires, inscriptions/public access/galerie désactivés, socket Docker absent du web, CLSI fail-closed.
- Ajout d'un interrupteur réel `OVERLEAF_DISABLE_TEMPLATE_GALLERY` dans le chargement de modules CE+ avec deux tests de settings.
- Smoke tests préparés : login/projet synthétique via Cypress, compilation CLSI attendue refusée HTTP 503, fixture latexmk séparée dans le conteneur web et SMTP Mailpit. **Non exécutés.**
- CI `docker compose config --quiet` + tests settings et ShellCheck ajoutés, run non encore observé.
- Le runbook demande à l'opérateur la règle `<NPM_LAN_IP>/32 -> <CT116_LAN_IP>:80/tcp`. Aucune règle firewall ni service hôte n'a été changé.

## P1 — Sécurité multi-utilisateur et compilation

- [ ] Conserver le garde-fou CLSI fermé tant que le worker isolé n'est pas accepté.
- [ ] Implémenter le broker et worker de compilation sur une frontière de confiance séparée.
- [ ] Appliquer des images de compilateur allow-listées et immuables par digest.
- [ ] Bloquer réseau, DNS, routes metadata, accès hôte et accès inter-tenant.
- [ ] Appliquer limites CPU, mémoire, PID, temps, stockage, inodes, fichiers de sortie et journaux.
- [ ] Prouver le nettoyage après succès, erreur, annulation, timeout et crash.
- [ ] Tester les attaques shell, archives, symlinks, path traversal, fork bombs et épuisement de ressources.
- [ ] Compléter la matrice latexmk/pdfLaTeX/XeLaTeX/LuaLaTeX/BibTeX/Biber/makeindex/SyncTeX/TikZ/PGFPlots.

## P2 — Intégrité des données et intégrations

- [ ] Établir un backup chiffré hors hôte avec récupération de clé documentée.
- [ ] Restaurer un backup complet sur un environnement staging indépendant.
- [ ] Vérifier utilisateurs, hashes de mots de passe, IDs, projets, fichiers, historique et permissions.
- [ ] Vérifier tous les flux MCP sur plusieurs comptes et clients.
- [ ] Valider SMTP vers un mail sink de staging.
- [ ] Tester Nextcloud import/export, conflits et permissions.
- [ ] Tester les intégrations Git/GitHub, sauvegarde et restauration.
- [ ] Prouver que les données et travaux de deux utilisateurs ne peuvent pas se croiser.

## P3 — Build, livraison et exploitation

- [ ] Construire l'image CE+ sur un builder isolé.
- [ ] Pinner les images de base et dépendances par digests.
- [ ] Générer SBOM, provenance et scans de vulnérabilités.
- [ ] Ajouter smoke tests, métriques, logs assainis et alertes de santé.
- [ ] Tester charge, redémarrage, panne et reprise en staging.
- [ ] Définir les procédures upgrade, migration et rollback.
- [ ] Publier une release candidate avec preuve de restauration et matrice de compatibilité.

## P4 — Mise en production

- [ ] Revue sécurité finale et rapport de readiness signé.
- [ ] Validation complète du staging par les responsables applicatifs.
- [ ] Revue de sauvegarde et restauration.
- [ ] Décision explicite d'opérateur pour le cutover.
- [ ] Plan de retour arrière opérationnel et testé.
- [ ] Cutover planifié et surveillé, sans supprimer l'ancienne installation avant validation post-migration.

## Règles d'évidence

Les identifiants, inventaires MCP, détails de fournisseurs, valeurs de configuration et état des systèmes privés sont documentés uniquement dans un runbook privé avec contrôle d'accès. Les documents publics n'incluent que les capacités, les procédures génériques et les résultats de tests non sensibles.

La compilation reste fermée par défaut jusqu'à ce que le worker isolé soit implémenté et ait passé l'ensemble de ses tests d'acceptation. Le dépôt n'est pas prêt pour la production tant que les critères P1 à P4 ne sont pas prouvés.
