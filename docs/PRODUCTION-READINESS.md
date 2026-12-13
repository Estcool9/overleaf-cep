# Préparation à la production — critères de décision

État au 14 décembre 2026 : **NO-GO**. Cette page sert à décider d'une mise en production à partir de preuves, pas à déclarer le projet prêt sur la base de l'existence de fichiers ou de workflows.

## État actuel

| Domaine                | État                        | Motif                                                                                                                            |
| ---------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Source et gouvernance  | À consolider                | Le fork est encore lié au parent CE+; `ext-ce` est la branche applicative par défaut et `develop` reste distincte                |
| CI                     | En cours de validation      | La CI actuelle existe, mais aucun run complet vert n'est encore établi sur le HEAD actuel                                        |
| Lint JavaScript        | Bloqué                      | ESLint 10 ne trouve pas de configuration flat `eslint.config.*` à la racine                                                      |
| Compilation            | Désactivée par défaut       | Le garde-fou CLSI ferme les requêtes non fiables; worker isolé absent                                                            |
| Isolation multi-tenant | Non vérifiée                | Pas de preuve adversariale d'isolement, de quotas et de nettoyage                                                                |
| Build d'image          | Non vérifié                 | Workflow GHCR présent mais non lancé; build, scan Trivy, SBOM, attestations et tests runtime non démontrés; aucune image publiée |
| Migration              | Non vérifiée                | Pas de restauration complète démontrée sur staging indépendant                                                                   |
| Identité et MCP        | Non vérifiés en acceptation | Pas de preuve de continuité pour chaque compte/client sur staging                                                                |
| SMTP et intégrations   | Non vérifiés                | Validation staging et mail sink requis                                                                                           |
| Sauvegarde/rollback    | Non vérifiés                | Pas de restauration/rollback complet prouvé                                                                                      |
| Protections Git        | Incomplètes                 | Aucune protection de branche active confirmée pour `ext-ce`, `develop` et `stable`                                               |

## Conditions obligatoires de GO

1. CI verte sur le SHA candidat, comprenant l'installation immuable, validation YAML/actionlint, lint configuré, ShellCheck, suites unitaires et tests de compilation. Le lint ESLint global est actuellement non vérifié faute de configuration racine.
2. Worker de compilation séparé du web/CLSI, authentification de service, allow-list de digests, réseau coupé, aucun socket Docker exposé au web et limites de ressources strictes.
3. Tests adversariaux démontrant la séparation de deux tenants, le blocage des accès hôte/réseau/metadata, et le nettoyage après échec, annulation et crash.
4. Exécuter le workflow GHCR en préproduction seulement après CI et sécurité validées; produire une image reproductible et signée, digests verrouillés, SBOM, provenance et scans, puis exécuter des smoke tests avant toute promotion.
5. Backup chiffré hors hôte, clé récupérable et restauration vérifiée sur une instance isolée.
6. Parité des comptes, hashes de mots de passe, IDs, projets, fichiers, historique et permissions vérifiée après migration sur staging.
7. Tests réels de MCP multi-utilisateur, collaboration navigateur, Nextcloud, Git/GitHub et email vers mail sink.
8. Procédures d'upgrade, rollback, surveillance, alerting et intervention documentées et répétées.
9. Revue humaine finale et approbation explicite du cutover.

## Interdictions avant GO

- Ne pas définir `CLSI_UNTRUSTED_EXECUTION_ENABLED=true` pour contourner le garde-fou.
- Ne pas exposer `/var/run/docker.sock` au service web.
- Ne pas pointer les tests ou migrations sur les bases, volumes ou comptes de production.
- Ne pas considérer une compilation locale non isolée comme acceptable pour une charge multi-utilisateur non fiable.
- Ne pas fusionner automatiquement les PR amont ou déployer depuis GitHub Actions.

## Environnements de validation

Les tests applicatifs doivent utiliser des données synthétiques. Les tests de migration doivent utiliser une restauration anonymisée/isolée, jamais l'instance active. Le mail doit être capturé par un mail sink. Les services MongoDB, Redis, stockage, broker et worker de staging doivent être dédiés et indépendants de la production.

## Décision

Le statut reste **NO-GO** jusqu'à ce que toutes les conditions obligatoires soient reliées à des résultats de tests horodatés et au SHA exact du candidat.
