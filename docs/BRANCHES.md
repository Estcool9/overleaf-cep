À lire quand : vous devez comprendre les lignes Git sans supprimer de branche.
Résumé : inventaire exhaustif observé le 14 décembre 2026 ; aucun nettoyage destructif n’est autorisé.

# Inventaire des branches

Liste lue sur GitHub le 14 décembre 2026. La colonne statut décrit le rôle observé, pas une autorisation de suppression. Les branches Dependabot peuvent rester présentes après la fermeture d’une PR.

| Branche                                                   | Statut observé / règle                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ext-ce`                                                  | Branche principale / référence                                                               |
| `stable`                                                  | Branche candidate, non validée comme release                                                 |
| `upstream-tracking`                                       | Référence de suivi amont (lecture seule)                                                     |
| `main`                                                    | Référence de suivi amont (lecture seule)                                                     |
| `develop`                                                 | Abandonnée pour le travail courant                                                           |
| `ext-ce-llm`                                              | Références CE+ héritées / amont à conserver                                                  |
| `ext-ce-v6.1`                                             | Références CE+ héritées / amont à conserver                                                  |
| `ext-ce-v6.2`                                             | Références CE+ héritées / amont à conserver                                                  |
| `ext-ce-v6.3`                                             | Références CE+ héritées / amont à conserver                                                  |
| `davrot-ext-ce-v6.3.1`                                    | Références CE+ héritées / amont à conserver                                                  |
| `git-bridge-fix`                                          | Références CE+ héritées / amont à conserver                                                  |
| `assistant/agent-handoff`                                 | Branche de travail — vérifier PR et propriétaire avant toute action                          |
| `chore/governance-ci-clean-20261214`                      | Branche de travail — vérifier PR et propriétaire avant toute action                          |
| `chore/governance-ci-clean-develop-20261214`              | Branche de travail — vérifier PR et propriétaire avant toute action                          |
| `chore/independent-governance-upstream-sync`              | Branche de travail — vérifier PR et propriétaire avant toute action                          |
| `ci/agent1-clsi-20261214`                                 | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `ci/agent1-develop-ci-release-20261214`                   | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `ci/application-validation-20261213`                      | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `ci/fix-application-validation`                           | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `ci/repair-validation-release-20261214`                   | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `ci/repair-yarn-format-20261214`                          | CI — périmètre Agent 1 ou maintenance CI ; aucune suppression automatique                    |
| `deploy/agent2-infra-migration-20261214`                  | Infrastructure / migration — circuit sensible, revue obligatoire                             |
| `deploy/agent2-infra-timed-20261214`                      | Infrastructure / migration — circuit sensible, revue obligatoire                             |
| `deploy/fix-init-mongo-shellcheck-20261214`               | Infrastructure / migration — circuit sensible, revue obligatoire                             |
| `deploy/readiness-no-go-20261214`                         | Infrastructure / migration — circuit sensible, revue obligatoire                             |
| `docs/agent5-github-templates-2026-12-14`                 | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `docs/agent5-governance-2026-12-14`                       | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `docs/agent5-readme-quickstart-2026-12-14`                | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `docs/feature-backlog-20261214`                           | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `docs/production-readiness-cleanup-20261214`              | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `docs/qa-format-and-release-status-20261214`              | Docs — vérifier l’état PR ; Agent 5 governance est fusionné, templates et quickstart ouverts |
| `dependabot/github_actions/actions/checkout-7`            | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/github_actions/actions/setup-python-7`        | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/archiver-8.0.0`                  | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/autoprefixer-10.7.1`             | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/cache-flow-2.0.0`                | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/cookie-2.0.2`                    | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/cookie-parser-1.4.7`             | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/csv-6.6.4`                       | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/eslint-plugin-chai-expect-4.1.1` | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/eslint-plugin-cypress-7.2.1`     | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/focus-trap-react-12.0.4`         | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/google-cloud/profiler-8.3.0`     | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/idb-8.0.4`                       | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/mini-css-extract-plugin-2.10.2`  | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/react-chartjs-2-6.0.0`           | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/tailwindcss-4.3.5`               | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/typescript-7.0.2`                | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/utf-8-validate-6.1.0`            | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `dependabot/npm_and_yarn/vitest/mocker-5.1.2`             | Dépendances automatisées — vérifier la PR Dependabot correspondante                          |
| `feat/ct116-staging-profile-20261214`                     | Fonctionnalité — vérifier PR et propriétaire avant action                                    |
| `feat/ct116-staging-profile-final-20261214`               | Fonctionnalité — vérifier PR et propriétaire avant action                                    |
| `feat/ghcr-release-pipeline-20261214`                     | Fonctionnalité — vérifier PR et propriétaire avant action                                    |
| `feat/secure-compose-backup-runbooks-20261214`            | Fonctionnalité — vérifier PR et propriétaire avant action                                    |
| `feature/mcp-identity-audit`                              | Fonctionnalité — vérifier PR et propriétaire avant action                                    |
| `fix/application-validation-cache-optin-20261214b`        | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/application-validation-cache-optin-20261214`         | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/application-validation-strict-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-allowlisted-workspaces-20261214`                  | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-and-staging-validation-final-20261214`            | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-compose-docs-prettier-20261214`                   | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-corepack-setupnode-20261214`                      | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-immutable-install-lockfile-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-redis-prettier-20261214`                          | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-release-smoke-readiness-20261214`                 | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-restore-lockfile-only-20261214`                   | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-root-eslint-config-unavailable-20261214`          | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-validated-current-20261214`                       | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-workflow-validator-20261214`                      | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ci-yarn-yaml-staging-dedupe-20261214`                | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/compose-restore-script-safety-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/deploy-docs-restore-archive-order-20261214`          | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/deploy-init-mongo-loop-syntax-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/deploy-mongo-init-loop-final-20261214`               | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/deploy-mongo-init-shellcheck-20261214`               | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/deploy-mongo-wait-loop-syntax-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/disable-pro-only-sandbox-in-ce-compose-20261214`     | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/eslint-plugin-typescript-compat-20261214`            | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ghcr-attest-before-publish-20261214`                 | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/ghcr-preflight-reproducible-base-20261214`           | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/qa-acceptance-cleanup-synctex-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/release-summary-shellcheck-final-20261214`           | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/release-workflow-actionlint-20261214`                | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/repair-application-validation-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/staging-profile-hygiene-smoke-20261214`              | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/staging-profile-smoke-and-mcp-ci-20261214`           | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `fix/yarn-lock-and-workflow-cleanup-20261214`             | Correctif / maintenance — vérifier PR, tests et propriétaire                                 |
| `qa/acceptance-refinements-20261214`                      | QA — travaux de test ; vérifier leur PR et leur propriétaire                                 |
| `qa/browser-api-acceptance-20261214`                      | QA — travaux de test ; vérifier leur PR et leur propriétaire                                 |
| `qa/functional-e2e-20261214`                              | QA — travaux de test ; vérifier leur PR et leur propriétaire                                 |
| `qa/latex-docs-cleanup-20261214`                          | QA — travaux de test ; vérifier leur PR et leur propriétaire                                 |
| `qa/real-time-acceptance-ci-20261214`                     | QA — travaux de test ; vérifier leur PR et leur propriétaire                                 |
| `release/ci-security-gate-20261214`                       | Release — préparer les livrables ; ne pas interpréter comme release active                   |
| `security/compile-execution-fail-closed-20261214`         | Sécurité — périmètre sensible ; revue humaine requise                                        |
| `sync/upstream-cep-b6d3ac3ba217`                          | Synchronisation amont — branche à comparer et revoir avant action                            |
| `test/mcp-connector-check`                                | Test — branche de vérification ; préserver jusqu’à revue                                     |

## Branches candidates à une revue du propriétaire

Le propriétaire peut examiner les branches déjà fusionnées, obsolètes ou redondantes. Avant toute suppression éventuelle, vérifier le contenu unique, les PR associées, les tags, les sauvegardes et les besoins de récupération. Une branche fermée ou ancienne n’est pas automatiquement inutile.

## Règles

- Ne jamais supprimer de branche, tag, backup ou donnée dans une tâche de documentation.
- Pas de force-push, pas de réécriture d’historique.
- Toute nouvelle tâche part de `ext-ce`.
- `develop` est abandonnée pour le travail courant.
- Les chemins sensibles restent réservés aux branches `ci/` ou `deploy/` approuvées.
