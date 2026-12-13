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
- Le run [#167](https://github.com/Estcool9/overleaf-cep/actions/runs/49165407630) a réussi l'installation immuable, puis échoué au contrôle Prettier sur `CHANGELOG.md`; les suites allow-listées n'ont pas été lancées.
- La CI complète reste **non validée**. La nouvelle liste blanche explicite couvre cinq suites; il faut encore un run PR complet vert avant de cocher P0.

### Validation Compose / ShellCheck — 14 décembre 2026

- Le run [#60 CI](https://github.com/Estcool9/overleaf-cep/actions/runs/49165242960) a réussi `docker compose config --quiet` sans démarrer de service.
- Le même run s'est arrêté sur ShellCheck `SC2034` dans `deploy/production/bin/init-mongo.sh` (compteur de boucle inutilisé). Le correctif ajoute un message de progression périodique; la validation CI de ce correctif reste en attente.
- Le profil n'a pas été démarré sur CT116/CT106; aucune preuve de staging runtime ou de restauration n'est revendiquée.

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
