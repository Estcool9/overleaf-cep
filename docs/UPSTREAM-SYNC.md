# Politique de synchronisation amont

Estcool9 suit séparément deux sources de code. Ces dépôts sont des entrées en lecture seule. Ne poussez jamais vers les dépôts amont.

| Remote logique | Dépôt | Branche | Rôle |
|---|---|---|---|
| `origin` | `Estcool9/overleaf-cep` | `ext-ce`, `develop`, `stable` | Dépôt maintenu ici |
| `upstream-official` | `overleaf/overleaf` | `main` | Source Community Edition officielle |
| `upstream-cep` | `yu-i-i/overleaf-cep` | `ext-ce` | Source CE+ |

## État des références — 14 décembre 2026

- Fork Estcool9, branche par défaut `ext-ce` : `3063958ca00482723de1b300e1652492691c752f`.
- Parent CE+, branche `ext-ce` : `b6d3ac3ba2170644e9c4ef24a1a3a967e75570de`.
- Overleaf officiel, branche `main` : `e039ad26c5bf5422eb57b89fc7e57c75055e631d`.
- Ligne Estcool9 `develop` : `03a567997768b35ba21111309ba1971832429d38`.

Le fork n'a pas été détaché. La séparation entre `develop` et `ext-ce` est une décision provisoire de gouvernance, pas une preuve de divergence fonctionnelle résolue.

## Workflows

Les workflows sont définis dans :
- `.github/workflows/check-upstream-official.yml`
- `.github/workflows/check-upstream-cep.yml`

Ils sont configurés pour une exécution hebdomadaire, un déclenchement manuel et des pushes sur `develop`. Ils comparent l'historique, identifient les patches équivalents via `git cherry`, construisent un rapport, et peuvent ouvrir une branche de synchronisation à SHA précis avec une PR vers `develop`.

Une PR de synchronisation est une proposition de revue; elle n'est jamais une instruction de fusion. Aucun merge automatique ni push vers les sources amont n'est autorisé. Le succès du déclenchement hebdomadaire et la création effective d'une PR depuis un run planifié restent à démontrer.

## Procédure de revue

1. Enregistrer l'URL source, la branche, les SHAs, l'ancêtre commun et la date.
2. Lire l'intégralité des patches, notes de version, avis de sécurité et modifications de dépendances.
3. Identifier les patches déjà hérités de l'autre amont; ne pas les réappliquer.
4. Classer chaque changement : applicable, déjà présent, incompatible, différé ou rejeté.
5. Examiner les impacts sur identité, authentification, droits, compilation, MCP, Nextcloud, Git/GitHub, fichiers, historique et email.
6. Exécuter CI, tests ciblés et acceptation sur staging isolé.
7. Documenter les conflits et exclusions dans la PR.
8. Exiger une approbation humaine avant l'intégration.

## Branches

- `ext-ce` : branche applicative et branche GitHub par défaut actuelle.
- `develop` : ligne séparée d'intégration/gouvernance; changements à intégrer explicitement par PR.
- `stable` : branche de release réservée, non validée à ce jour.
- `feature/*`, `fix/*`, `ci/*` : changements isolés.
- `sync/upstream-official-*`, `sync/upstream-cep-*` : branches de revue amont immuables par SHA.

Les protections de branche ne sont pas encore confirmées comme actives. Les workflows de contrôle ne doivent devenir des checks requis qu'après un run vert fiable et après vérification du nom exact du check.

## Sécurité et production

Traitez le code amont, les scripts de build et les dépendances comme non fiables jusqu'à leur revue. Ne mettez jamais de secrets, données utilisateurs ou inventaires opérationnels privés dans les rapports publics. Aucun workflow ne déploie ni ne touche aux bases, volumes, credentials, DNS ou proxy de production.
