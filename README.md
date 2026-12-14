# Overleaf CE+ — Estcool9

**Distribution communautaire maintenue indépendamment à partir d'Overleaf CE+ et suivie par rapport à Overleaf Community Edition.**

Ce dépôt conserve le code et l'historique de [Overleaf CE+](https://github.com/yu-i-i/overleaf-cep) et suit également [la source officielle Overleaf](https://github.com/overleaf/overleaf). Il n'est ni affilié à Overleaf, ni approuvé, ni pris en charge par l'équipe Overleaf.

> [!WARNING]
> **État actuel : amorçage d'ingénierie, pas prêt pour la production.** Aucune image de production Estcool9 n'est publiée, aucun cycle complet de staging et de migration n'a été validé, et aucun basculement de production n'a eu lieu. Ne déployez pas cette version sur une base de données ou un volume Overleaf existant.

## Démarrage rapide — staging uniquement

1. Image prévue : `ghcr.io/estcool9/overleaf-ce:<release-tag>` ; aucun tag Estcool9 n’est encore publié ou vérifié.
2. N’exécutez pas `docker pull` avant l’annonce d’un tag de release vérifié.
3. Préparez un réseau Docker privé et des volumes dédiés.
4. Démarrez MongoDB 8.0 avec replica set sur ce réseau.
5. Démarrez Redis 6.2 sur le même réseau.
6. Définissez `OVERLEAF_APP_NAME=Overleaf Community Edition`.
7. Définissez `OVERLEAF_MONGO_URL=mongodb://mongo/sharelatex`.
8. Définissez `OVERLEAF_REDIS_HOST=redis` et `REDIS_HOST=redis`.
9. Définissez `OVERLEAF_SITE_URL=http://localhost:8080` et liez le port web à `127.0.0.1`.
10. Utilisez des comptes et données synthétiques ; aucune donnée ou configuration de production.

## État du dépôt au 14 décembre 2026

| Élément                   | État vérifié                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| Dépôt GitHub              | `Estcool9/overleaf-cep`                                                                      |
| Relation GitHub           | Fork de `yu-i-i/overleaf-cep`; pas encore détaché                                            |
| Branche par défaut        | `ext-ce` — ligne applicative héritée, pas une version validée                                |
| `ext-ce` du fork Estcool9 | [branche applicative actuelle](https://github.com/Estcool9/overleaf-cep/tree/ext-ce)         |
| Parent CE+ `ext-ce`       | `b6d3ac3ba2170644e9c4ef24a1a3a967e75570de`                                                   |
| Overleaf officiel `main`  | `e039ad26c5bf5422eb57b89fc7e57c75055e631d`                                                   |
| `develop` Estcool9        | `03a567997768b35ba21111309ba1971832429d38` — ligne distincte, pas encore intégrée à `ext-ce` |
| `stable`                  | Base d'amorçage seulement, pas une version testée                                            |
| Chaîne GHCR               | Workflow de release présent, mais non exécuté; aucune image publiée                          |

Le nom et l'URL publics existants sont conservés. Le détachement du fork est une opération distincte, potentiellement irréversible pour des métadonnées GitHub : il reste en attente d'un audit final et d'une action explicite dans les paramètres GitHub. Le dépôt ne sera ni supprimé ni recréé.

## Fonctionnalités et limites

| Domaine                                    | Situation                                                                                                                                        |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Éditeur, comptes, projets et collaboration | Code CE+ hérité; tests de régression multi-utilisateur Estcool9 incomplets                                                                       |
| Compilation LaTeX                          | Le garde-fou CLSI ferme l'exécution non approuvée par défaut; tant que le worker isolé n'existe pas, compilation et conversions sont désactivées |
| Isolation de compilation                   | Architecture cible documentée, pas encore implémentée ni validée en conditions adverses                                                          |
| Python                                     | Pyodide côté navigateur hérité; aucun worker Python côté serveur validé                                                                          |
| Nextcloud et Git/GitHub                    | Intégrations héritées; tests d'acceptation et de restauration à réaliser                                                                         |
| MCP                                        | Compatibilité à démontrer avec plusieurs utilisateurs et les clients existants                                                                   |
| SMTP                                       | Configuration de déploiement à valider en staging via un mail sink                                                                               |
| Galerie de modèles                         | Publication désactivée tant que la revue de sécurité amont n'est pas clôturée                                                                    |

Voir [les exigences du worker de compilation](docs/COMPILE-WORKER.md), [la stratégie de tests](docs/TESTING.md), [la migration](docs/MIGRATION.md) et [la feuille de route](docs/ROADMAP.md).

## Sécurité

La compilation de documents fournis par des utilisateurs exécute du code non fiable. Le chemin CE hérité ne doit pas être présenté comme une frontière multi-tenant validée. En particulier, le socket Docker de l'hôte ne doit pas être exposé au service web comme solution de facilité.

Le garde-fou CLSI ajouté dans le code refuse les requêtes de compilation et de conversion lorsque `CLSI_UNTRUSTED_EXECUTION_ENABLED` n'est pas explicitement activé. C'est une mesure de fermeture par défaut, pas un worker de production : l'activation reste interdite jusqu'à la réalisation et à la validation de la frontière d'exécution isolée décrite dans [COMPILE-WORKER.md](docs/COMPILE-WORKER.md).

## Développement

Le dépôt est un monorepo Yarn workspaces et déclare Node.js `24.18.1` ou ultérieur et Yarn `4.18.0` via Corepack. Les commandes de build héritées ne constituent pas encore une chaîne de livraison Estcool9 reproductible.

Commencez par [docs/START-HERE.md](docs/START-HERE.md), puis lisez [AGENTS.md](AGENTS.md) et [docs/TESTING.md](docs/TESTING.md). Utilisez des données synthétiques et un staging isolé. N'utilisez jamais les bases, volumes, secrets ou comptes de la production pour les validations.

## Gouvernance et synchronisation amont

- `ext-ce` reste la branche applicative et la branche par défaut actuelle.
- `develop` est une ligne séparée de gouvernance/intégration; ses changements ne sont pas automatiquement promus.
- `overleaf/overleaf:main` et `yu-i-i/overleaf-cep:ext-ce` sont des sources amont en lecture seule.
- Toute synchronisation doit être une branche dédiée et une PR revue manuellement.
- Aucun workflow de synchronisation ne fusionne automatiquement, ne pousse vers les dépôts amont ni ne déploie.

Les protections de branche et les contrôles requis ne sont pas encore confirmés comme actifs. Les checks Actions en cours ou en échec ne constituent pas une preuve de qualité logicielle.

## Documentation

| Sujet                         | Guide                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| Architecture et décisions     | [Architecture](docs/ARCHITECTURE.md) · [Décisions](docs/DECISIONS.md)                                  |
| Installation et configuration | [Installation](docs/INSTALLATION.md) · [Configuration](docs/CONFIGURATION.md)                          |
| Comptes et multi-utilisateur  | [Multi-user](docs/MULTIUSER.md)                                                                        |
| Sécurité et compilation       | [Sécurité](docs/SECURITY.md) · [Compilation](docs/COMPILATION.md) · [Worker](docs/COMPILE-WORKER.md)   |
| Migration et restauration     | [Migration](docs/MIGRATION.md) · [Rollback](docs/ROLLBACK.md)                                          |
| Intégrations                  | [MCP](docs/MCP-COMPATIBILITY.md) · [Nextcloud](docs/NEXTCLOUD.md) · [GitHub](docs/GITHUB.md)           |
| Maintenance et tests          | [Tests](docs/TESTING.md) · [Synchronisation amont](docs/UPSTREAM-SYNC.md) · [Roadmap](docs/ROADMAP.md) |
| Préparation de production     | [Production readiness](docs/PRODUCTION-READINESS.md)                                                   |

## Licence et attribution

Le dépôt conserve la licence GNU AGPL v3 héritée d'Overleaf CE/CE+ et les mentions d'attribution amont. Certains composants tiers peuvent avoir leurs propres licences. Voir [LICENSE](LICENSE) et [CREDITS.md](CREDITS.md).
