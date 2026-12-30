# Changelog

All notable Estcool9-specific changes will be recorded here. Inherited Overleaf and CE+ history remains available in the upstream commit graph and \`CREDITS.md\`.

## Unreleased

- Fixed: the introduction of the instant preview opened at every page load. It now shows only when ⚡ is clicked.
- Changed: a new document starts with the verified preamble of another one when both are identical, as with documents made from the same template. First compilation of the test document: 8.4 s to 5.3 s.

## 6.3.4-estcool9.5 — 2026-12-30

- Fixed: restoring a file or the project from the history failed for every project. New projects are ready for it. For projects created before this version, run once in the web container: `cd /overleaf/services/web && /sbin/setuser www-data node scripts/history/migrate_ranges_support.mjs --all` (`--all --backwards` undoes it).
- Fixed: LuaLaTeX found no OpenType font when the TeX cache folder belonged to root.
- Changed: the production stack uses 10 % of a CPU core at rest instead of 26 %: its health checks run often while starting and rarely afterwards. Needs Docker Engine 25 or later.
- Changed: `tools/mcp` sends a tool list 59 % shorter and answers without indentation. Tool names and arguments do not change.
- Added: the font list of LuaTeX is prepared in the background at start-up, so that the first LuaLaTeX document no longer waits about 40 s for it.
- Fixed: the weekly comparison with the upstream repositories failed since the `develop` branch was abandoned. It now compares `ext-ce` and only writes a report.

## 6.3.4-estcool9.4 — 2026-12-24

- Fixed: the instant preview showed an empty frame for figures with an accent in their file name.
- Changed: auto compile is off by default again. Each project can turn it on from the arrow beside Recompile.

## 6.3.4-estcool9.3 — 2026-12-24

- Added: ⚡ Instant preview in the PDF pane (PhiTeX Instant, experimental). It is computed in the browser, follows the typing and needs no installation. The compiled PDF stays the reference. TeX packages come through this site. `OVERLEAF_INSTANT_PREVIEW=false` turns it off.
- Changed: auto compile is on by default and starts 0.8 s after the last change instead of 2.5 s.
- Added: `tools/mcp`, two more MCP tools for coding agents: look at the compiled pages as pictures and send a file without access to the server.
- Fixed: the history of a project was unreadable for API clients when an author has no last name.

## 6.3.4-estcool9.2 — 2026-12-24

- Added: TikZ and PGFPlots figures are kept between compilations and drawn again only when their code, or a definition around them, changes. The result is compared with a full compilation before it is used.

## 6.3.4-estcool9.1 — 2026-12-23

First version run in production.

- Fixed: no service could start in the built image, because Node.js was not where the services expect it.
- Fixed: Git clones were refused by the default configuration.
- Security: ported the upstream fix that restricts the fields accepted by template edits (#297).
- Fixed (upstream): a failed compilation could leave state that hid the next PDF.
- Security: npm and its bundled packages are no longer shipped in the application image; `systeminformation` updated.
- Changed: the release scan blocks on High/Critical vulnerabilities that have a fix. The base image scan skips npm, a build tool; the application image is scanned in full.
- Added: `-full` image with the complete TeX Live, published only after an end-to-end feature check.
- Added: `deploy/production` with backup, restore and update with automatic rollback.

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

- La CI ajoute le cache Yarn/Cypress, des timeouts et une liste blanche explicite de cinq suites dans `tools/workspace-ci.json`. Le workflow a été nettoyé pour retirer les tâches globales non applicables et le refresh de lockfile conserve exclusivement `yarn.lock`.
- Le pipeline d'images utilise `printf` pour éviter les avertissements ShellCheck du résumé. La CI complète reste en attente d'une exécution PR verte.
- La boucle d'attente MongoDB est réécrite sans condition imbriquée incomplète; le compteur sert à journaliser périodiquement la progression. Ce correctif reste non validé tant qu'une CI n'a pas passé ShellCheck.
