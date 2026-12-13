# Changelog

All notable Estcool9-specific changes will be recorded here. Inherited Overleaf and CE+ history remains available in the upstream commit graph and \`CREDITS.md\`.

## Unreleased — 2026-12-13

### Fixed
- Restored immutable Yarn installation by aligning the root `@lezer/common` resolution with the lockfile and web workspace.
- Removed generated Yarn install-state from version control and made application CI run only explicitly opted-in workspace test scripts.
- Enabled application CI on pull requests and pushes for the active `ext-ce`, `develop` and `stable` branches.

### Added
- Added pull-request CI for the pinned Node.js/Yarn toolchain, monorepo formatting, linting and workspace unit tests explicitly marked for CI.
- Established Estcool9/overleaf-cep as an independent public repository outside the GitHub fork network, while preserving source attribution.
- Added `upstream-tracking`, `develop` and `stable` branches.
- Added project governance, architecture, security, migration, compiler, integration and maintainer documentation.
- Recorded the initial source review and production-readiness gates.
- Redacted MCP identity-manifest utility for comparing Overleaf shadow identities, MongoDB user-ID membership, OAuth client/token associations and encrypted credential-binding store fingerprints.
- Standard-library unit tests and a dedicated GitHub Actions workflow for the MCP audit utility.
- Updated migration and MCP documentation to distinguish identity inventory from authenticated per-user acceptance.

### Not implemented
- No Estcool9-specific Overleaf application source changes.
- No production image, release tag or deployment.
- No TeXres integration, custom compile broker or server-side Python worker.
- No MCP, Nextcloud, SMTP or GitHub credential changes.
- No production database or storage migration.

## En cours — 2026-12-14 (non encore validé)

- Prépare un profil `deploy/staging` isolé pour CT116 : projets/volumes/réseaux dédiés, MongoDB/Redis privés, Mailpit loopback, images digest, secrets locaux idempotents, galerie désactivée par un nouveau flag CE+, aucun docker.sock et compilation CLSI fail-closed.
- Ajoute un runbook CT116 et des smoke tests synthétiques; le test latexmk natif est distinct du chemin CLSI et ne constitue pas une preuve de compilation utilisateur. Aucun démarrage hôte n'a été effectué.

- La CI ajoute le cache Yarn/Cypress, des timeouts et une liste blanche explicite de cinq suites dans `tools/workspace-ci.json`; la découverte automatique des scripts hérités a déclenché des suites non isolées.
- Le pipeline d'images utilise `printf` pour éviter les avertissements ShellCheck du résumé. La CI complète reste en attente d'une exécution PR verte.
- La boucle d'attente MongoDB est réécrite sans condition imbriquée incomplète; le compteur sert à journaliser périodiquement la progression. Ce correctif reste non validé tant qu'une CI n'a pas passé ShellCheck.
