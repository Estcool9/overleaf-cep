# Changelog

All notable Estcool9-specific changes will be recorded here. Inherited Overleaf and CE+ history remains available in the upstream commit graph and `CREDITS.md`.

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

## In progress — 2026-12-14 (not yet validated)

- CI adds the Yarn/Cypress cache, timeouts, and an explicit allowlist of five suites in `tools/workspace-ci.json`. The workflow was cleaned up to remove inapplicable global tasks, and the lockfile refresh now keeps only `yarn.lock`.
- The image pipeline uses `printf` to avoid ShellCheck warnings in its summary. The full CI run is still waiting for a green pull-request run.
- The MongoDB wait loop was rewritten without an incomplete nested condition; the counter is now used to log progress periodically. This fix remains unvalidated until CI passes ShellCheck.
