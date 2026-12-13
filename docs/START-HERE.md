# Démarrer ici

Ce document est le point d'entrée des mainteneurs et des contributeurs.

## État réel du projet — 14 décembre 2026

`Estcool9/overleaf-cep` est toujours un fork GitHub de `yu-i-i/overleaf-cep`. Il n'a pas été détaché. La branche par défaut et la ligne applicative restent `ext-ce`; la branche `develop` contient une ligne distincte de gouvernance/intégration et n'est pas encore intégrée à l'application.

Le projet est en amorçage d'ingénierie, pas prêt pour la production. Aucun cycle complet de staging, de restauration et de migration n'a été validé. La compilation non approuvée est désactivée par défaut; le worker isolé cible n'est pas encore implémenté.

## Lecture recommandée

1. [AGENTS.md](../AGENTS.md) — limites et règles de contribution.
2. [Architecture](ARCHITECTURE.md) — services existants et frontières proposées.
3. [Features](FEATURES.md) — fonctionnalités héritées et état de validation.
4. [Security](SECURITY.md) — modèle de menace et blocages.
5. [Compilation](COMPILATION.md) et [Compile worker](COMPILE-WORKER.md) — exécution TeX non fiable.
6. [Multi-user](MULTIUSER.md), [Migration](MIGRATION.md), [MCP](MCP-COMPATIBILITY.md) et [Testing](TESTING.md) — preuves d'acceptation.
7. [Upstream sync](UPSTREAM-SYNC.md), [Decisions](DECISIONS.md) et [Production readiness](PRODUCTION-READINESS.md) — gouvernance et release.

## Branches

- `ext-ce` : branche par défaut et ligne applicative actuelles.
- `develop` : ligne distincte d'intégration/gouvernance; les changements doivent être intégrés à l'application par PR explicite.
- `main` : instantané officiel Overleaf conservé pour comparaison; pas la branche de release Estcool9.
- `stable` : base réservée aux versions candidate validées; pas de release actuelle.

## Interdictions

Ne déployez pas le code sur une base ou un volume de production. Ne réinitialisez pas de comptes ou de mots de passe. Ne modifiez pas les IDs de projets ou les permissions. N'exposez pas le socket Docker de l'hôte au web. Ne remplacez pas le pont d'identité MCP existant. Ne passez pas outre le garde-fou CLSI avec un mode de compilation local. N'activez pas TeXres globalement. Ne considérez pas un composant hérité comme accepté tant que les tests correspondants n'ont pas réussi.

## Rapport de progression

Pour chaque changement, consignez le but, les chemins modifiés, le SHA, les commandes lancées, les résultats observés, les limites et la méthode de retour arrière. Les inventaires opérationnels privés, les identifiants et les détails de déploiement restent dans un runbook privé, jamais dans la documentation publique.
