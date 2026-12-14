À lire quand : vous devez comprendre les lignes Git sans supprimer de branche.
Résumé : inventaire exhaustif du snapshot GitHub du 14 décembre 2026 ; aucun nettoyage destructif n’est autorisé.

# Inventaire des branches

Snapshot lu sur GitHub le 14 décembre 2026 : **118 branches distinctes** (100 sur la première page et 18 sur la seconde, sans doublon). Le snapshot comprend la branche de documentation en cours. Le rôle observé n’autorise ni suppression ni réécriture d’historique ; une PR fusionnée ne signifie pas que sa branche doit être supprimée.

| Branche                                                     | Rôle observé / précaution                                                                                                                                  |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `assistant/agent-handoff`                                   | Maintenance / coordination ; vérifier PR et propriétaire.                                                                                                  |
| `chore/governance-ci-clean-20261214`                        | Maintenance / coordination ; vérifier PR et propriétaire.                                                                                                  |
| `chore/governance-ci-clean-develop-20261214`                | Maintenance / coordination ; vérifier PR et propriétaire.                                                                                                  |
| `chore/independent-governance-upstream-sync`                | Maintenance / coordination ; vérifier PR et propriétaire.                                                                                                  |
| `ci/agent1-auth-oauth-absolute-mock-20261214`               | Agent 1 — PR #123 ouverte ; deux runs Application validation en échec, docs PASS.                                                                          |
| `ci/agent1-auth-oauth-mock-path-20261214`                   | Agent 1 — PR #116 fusionnée par le propriétaire malgré l’échec du run Web.                                                                                 |
| `ci/agent1-clsi-20261214`                                   | Agent 1 — PR #104 fusionnée.                                                                                                                               |
| `ci/agent1-develop-ci-release-20261214`                     | CI / maintenance ; vérifier propriétaire, PR et checks avant action.                                                                                       |
| `ci/agent1-web-compilecontroller-enforce-20261214`          | Agent 1 — PR #127 ouverte ; docs PASS, deux exécutions Application validation encore en cours au snapshot.                                                 |
| `ci/agent1-web-linkedfiles-test-syntax-20261214`            | Agent 1 — PR #119 fusionnée ; le run Web continue d’échouer sur d’autres suites.                                                                           |
| `ci/agent1-web-projectcontroller-fixture-20261214`          | Agent 1 — PR #107 fusionnée ; suite ProjectController corrigée.                                                                                            |
| `ci/agent1-web-subscriptiongroup-enforce-20261214`          | Agent 1 — PR #126 ouverte ; deux runs Application validation en échec, docs PASS.                                                                          |
| `ci/agent1-web-subscriptionlocator-saas-fixture-20261214`   | Agent 1 — PR #124 ouverte ; deux runs Application validation en échec, docs PASS.                                                                          |
| `ci/agent1-web-templatesmanager-filestore-fixture-20261214` | Agent 1 — PR #125 ouverte ; dernier retry Application validation en cours, run précédent en échec.                                                         |
| `ci/agent1-web-userpages-provider-fixture-20261214`         | Agent 1 — PR #115 fusionnée ; erreurs Web résiduelles après correction du provider.                                                                        |
| `ci/agent1-web-userpages-req-fixture-20261214`              | Agent 1 — PR #108 fusionnée ; tests Web résiduels.                                                                                                         |
| `ci/agent1-web-validation-tests-enforce-20261214`           | Agent 1 — PR #121 ouverte ; Application validation échoue aux tests workspace Web (MockResponse/UserPages, registration, Features, Launchpad) ; docs PASS. |
| `ci/application-validation-20261213`                        | CI / maintenance ; vérifier propriétaire, PR et checks avant action.                                                                                       |
| `ci/fix-application-validation`                             | CI / maintenance ; vérifier propriétaire, PR et checks avant action.                                                                                       |
| `ci/repair-validation-release-20261214`                     | CI / maintenance ; vérifier propriétaire, PR et checks avant action.                                                                                       |
| `ci/repair-yarn-format-20261214`                            | CI / maintenance ; vérifier propriétaire, PR et checks avant action.                                                                                       |
| `davrot-ext-ce-v6.3.1`                                      | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `dependabot/github_actions/actions/checkout-7`              | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/github_actions/actions/setup-python-7`          | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/archiver-8.0.0`                    | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/autoprefixer-10.7.1`               | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/cache-flow-2.0.0`                  | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/cookie-2.0.2`                      | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/cookie-parser-1.4.7`               | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/csv-6.6.4`                         | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/eslint-plugin-chai-expect-4.1.1`   | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/eslint-plugin-cypress-7.2.1`       | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/focus-trap-react-12.0.4`           | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/google-cloud/profiler-8.3.0`       | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/idb-8.0.4`                         | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/mini-css-extract-plugin-2.10.2`    | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/react-chartjs-2-6.0.0`             | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/tailwindcss-4.3.5`                 | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/typescript-7.0.2`                  | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/utf-8-validate-6.1.0`              | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `dependabot/npm_and_yarn/vitest/mocker-5.1.2`               | Dépendance automatisée ; vérifier la PR Dependabot correspondante.                                                                                         |
| `deploy/agent2-fix-docs-diffcheck-20261214`                 | Agent 2 — PR #114 fusionnée ; trailing whitespace corrigé.                                                                                                 |
| `deploy/agent2-infra-migration-20261214`                    | Infrastructure sensible ; circuit deploy et revue humaine requis.                                                                                          |
| `deploy/agent2-infra-rollback-20261214`                     | Agent 2 — PR #110 fusionnée ; rollback réel non vérifié.                                                                                                   |
| `deploy/agent2-infra-timed-20261214`                        | Agent 2 — PR #100 fusionnée ; NO-GO, smoke de la nouvelle paire timed non prouvé.                                                                          |
| `deploy/agent2-readiness-refresh-20261214-2242`             | Agent 2 — PR #120 ouverte ; docs PASS, Application validation FAIL sur tests workspace Web (dépendance Agent 1).                                           |
| `deploy/fix-init-mongo-shellcheck-20261214`                 | Infrastructure sensible ; circuit deploy et revue humaine requis.                                                                                          |
| `deploy/readiness-no-go-20261214`                           | Infrastructure sensible ; circuit deploy et revue humaine requis.                                                                                          |
| `develop`                                                   | Abandonnée pour le travail courant ; ne pas utiliser.                                                                                                      |
| `docs/agent5-branches-current-2026-12-14`                   | Agent 5 — snapshot #117 fusionné ; PR #122 ouverte, inventaire actualisé à 118 branches.                                                                   |
| `docs/agent5-branches-inventory-2026-12-14`                 | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-branches-refresh-2026-12-14`                   | Agent 5 — PR #111 fusionnée.                                                                                                                               |
| `docs/agent5-github-templates-2026-12-14`                   | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-governance-2026-12-14`                         | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-postmerge-audit-2026-12-14`                    | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-readme-quickstart-2026-12-14`                  | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-task-postmerge-2026-12-14`                     | Agent 5 — PR #128 ouverte ; registre post-fusion des tâches.                                                                                               |
| `docs/agent5-task-status-2026-12-14`                        | Agent 5 — documentation ; vérifier la PR associée.                                                                                                         |
| `docs/agent5-task-status-final-2026-12-14`                  | Agent 5 — PR #118 ouverte ; registre courant.                                                                                                              |
| `docs/agent5-task-status-refresh-2026-12-14`                | Agent 5 — PR #112/#113 fusionnées.                                                                                                                         |
| `docs/feature-backlog-20261214`                             | Documentation ; vérifier PR, propriétaire et statut avant action.                                                                                          |
| `docs/production-readiness-cleanup-20261214`                | Documentation ; vérifier PR, propriétaire et statut avant action.                                                                                          |
| `docs/qa-format-and-release-status-20261214`                | Documentation ; vérifier PR, propriétaire et statut avant action.                                                                                          |
| `ext-ce-llm`                                                | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `ext-ce-v6.1`                                               | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `ext-ce-v6.2`                                               | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `ext-ce-v6.3`                                               | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `ext-ce`                                                    | Branche principale et base de travail ; nouvelles tâches à partir de cette branche.                                                                        |
| `feat/ct116-staging-profile-20261214`                       | Fonctionnalité ; vérifier PR, validation et propriétaire.                                                                                                  |
| `feat/ct116-staging-profile-final-20261214`                 | Fonctionnalité ; vérifier PR, validation et propriétaire.                                                                                                  |
| `feat/ghcr-release-pipeline-20261214`                       | Fonctionnalité ; vérifier PR, validation et propriétaire.                                                                                                  |
| `feat/secure-compose-backup-runbooks-20261214`              | Fonctionnalité ; vérifier PR, validation et propriétaire.                                                                                                  |
| `feature/mcp-identity-audit`                                | Fonctionnalité ; vérifier PR, validation et propriétaire.                                                                                                  |
| `fix/application-validation-cache-optin-20261214`           | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/application-validation-cache-optin-20261214b`          | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/application-validation-strict-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-allowlisted-workspaces-20261214`                    | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-and-staging-validation-final-20261214`              | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-compose-docs-prettier-20261214`                     | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-corepack-setupnode-20261214`                        | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-immutable-install-lockfile-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-redis-prettier-20261214`                            | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-release-smoke-readiness-20261214`                   | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-restore-lockfile-only-20261214`                     | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-root-eslint-config-unavailable-20261214`            | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-validated-current-20261214`                         | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-workflow-validator-20261214`                        | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ci-yarn-yaml-staging-dedupe-20261214`                  | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/compose-restore-script-safety-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/deploy-docs-restore-archive-order-20261214`            | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/deploy-init-mongo-loop-syntax-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/deploy-mongo-init-loop-final-20261214`                 | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/deploy-mongo-init-shellcheck-20261214`                 | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/deploy-mongo-wait-loop-syntax-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/disable-pro-only-sandbox-in-ce-compose-20261214`       | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/eslint-plugin-typescript-compat-20261214`              | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ghcr-attest-before-publish-20261214`                   | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/ghcr-preflight-reproducible-base-20261214`             | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/qa-acceptance-cleanup-synctex-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/release-summary-shellcheck-final-20261214`             | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/release-workflow-actionlint-20261214`                  | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/repair-application-validation-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/staging-profile-hygiene-smoke-20261214`                | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/staging-profile-smoke-and-mcp-ci-20261214`             | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `fix/yarn-lock-and-workflow-cleanup-20261214`               | Correctif / maintenance ; vérifier PR, tests et propriétaire.                                                                                              |
| `git-bridge-fix`                                            | Référence héritée/amont à conserver pour comparaison.                                                                                                      |
| `main`                                                      | Snapshot amont ; lecture seule.                                                                                                                            |
| `qa/acceptance-refinements-20261214`                        | Assurance qualité ; vérifier PR et portée des tests.                                                                                                       |
| `qa/browser-api-acceptance-20261214`                        | Assurance qualité ; vérifier PR et portée des tests.                                                                                                       |
| `qa/functional-e2e-20261214`                                | Assurance qualité ; vérifier PR et portée des tests.                                                                                                       |
| `qa/latex-docs-cleanup-20261214`                            | Assurance qualité ; vérifier PR et portée des tests.                                                                                                       |
| `qa/real-time-acceptance-ci-20261214`                       | Assurance qualité ; vérifier PR et portée des tests.                                                                                                       |
| `release/ci-security-gate-20261214`                         | Préparation release ; ne constitue pas une release publiée.                                                                                                |
| `security/compile-execution-fail-closed-20261214`           | Périmètre sécurité ; revue humaine requise.                                                                                                                |
| `stable`                                                    | Candidate ; aucune release stable validée par ce seul nom.                                                                                                 |
| `sync/upstream-cep-b6d3ac3ba217`                            | Synchronisation amont ; comparer avant toute action.                                                                                                       |
| `test/mcp-connector-check`                                  | Branche de test ; conserver jusqu’à revue.                                                                                                                 |
| `upstream-tracking`                                         | Suivi amont ; lecture seule.                                                                                                                               |

## Branches candidates à une revue du propriétaire

Le propriétaire peut examiner les branches déjà fusionnées, obsolètes ou redondantes. Avant toute suppression éventuelle, vérifier le contenu unique, les PR associées, les tags, les sauvegardes et les besoins de récupération. Une branche fermée ou ancienne n’est pas automatiquement inutile.

## Règles

- Ne jamais supprimer de branche, tag, backup ou donnée dans une tâche de documentation.
- Pas de force-push, pas de réécriture d’historique.
- Toute nouvelle tâche part de `ext-ce`.
- `develop` est abandonnée pour le travail courant.
- Les chemins sensibles restent réservés aux branches `ci/` ou `deploy/` approuvées.
