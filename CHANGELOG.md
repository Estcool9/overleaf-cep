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

- La branche de correction CI ajoute le cache Yarn/Cypress, une limite de 30 minutes à l'installation et aux tests, et exécute uniquement cinq suites explicitement allow-listées dans `tools/workspace-ci.json`. Le run initial a démontré que la découverte automatique de chaque script `test:ci` hérité n'était pas sûre.
- Elle corrige également le contrôle ShellCheck du résumé du pipeline d'images. Ces changements ne sont pas considérés comme acceptés tant que la PR dédiée n'a pas terminé ses tests avec succès.
