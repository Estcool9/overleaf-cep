# Changelog

All notable Estcool9-maintained changes are documented here. Upstream changes must identify their source and exact commit range. This project follows a human-reviewed release process.
All notable Estcool9-specific changes will be recorded here. Inherited Overleaf and CE+ history remains available in the upstream commit graph and \`CREDITS.md\`.

## Unreleased

- Establish independent governance and release documentation.
- Add separate scheduled comparison workflows for official Overleaf and CE+.
- Document source-specific synchronization review and production safety boundaries.

## Version history

Existing upstream tags are retained for provenance. They are not, by themselves, Estcool9 release declarations. See Git tags and upstream attribution for source history.
### Added
- Added pull-request CI for the pinned Node.js/Yarn toolchain, monorepo formatting, linting and workspace unit tests explicitly marked for CI.
- Created the Estcool9 fork of CE+ while preserving the GitHub fork relationship.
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
