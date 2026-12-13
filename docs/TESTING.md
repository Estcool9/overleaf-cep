# Testing and release validation

## Reproducible CI

The repository uses Node.js `24.18.1` and Yarn `4.18.0` through Corepack. The proposed `.github/workflows/application-validation.yml` runs for pull requests targeting `develop`, `main` or `stable`, pushes to `develop` and scoped work branches, and manual dispatch.

It performs an immutable lockfile install, monorepo formatting, root ESLint, ShellCheck on the upstream synchronization script, then unit tests for the CLSI compile service, real-time service, CE+ Nextcloud sync service and Overleaf web application.

Run the same checks locally:
The repository requires Node.js `24.18.1` or later and Yarn `4.18.0`, activated through Corepack.

The single `.github/workflows/application-validation.yml` workflow runs on pull requests targeting `ext-ce`, `develop` or `stable`; pushes to those branches and scoped work branches (`chore/**`, `fix/**`, `feature/**`, `sync/**`, `ci/**`); and manual dispatch. It performs an immutable Yarn install, monorepo formatting, root ESLint, then runs only workspace scripts explicitly named `test:ci`. The runner fails if no workspace opts in and continues through selected workspaces to report all failures.

Run the common checks locally:

```bash
corepack enable
corepack yarn install --immutable
corepack yarn format:monorepo-check
corepack yarn lint
shellcheck -S warning tools/upstream-sync-report.sh
corepack yarn workspace @overleaf/clsi test:unit
corepack yarn workspace @overleaf/real-time test:unit
corepack yarn workspace @overleaf/nextcloud-sync test:unit
corepack yarn workspace @overleaf/web test:unit
```

These unit tests do not require production MongoDB, Redis, SMTP, storage or MCP credentials. They do not prove that service integration, browser collaboration, compilation isolation, container image builds or migrations work end-to-end.

## Pull request automation status

The application-validation workflow currently on `ext-ce` has duplicate YAML mapping keys in its trigger section. GitHub Actions runs #81–#84 failed before any jobs were listed. A corrected single-job workflow is provided in this branch; it must be merged and then observed completing successfully before its check is made a required protection rule.

The workflow tests the four workspaces listed above; it does not run the full service acceptance suite, browser tests, database/Redis integrations, compiler compatibility tests, Docker image builds, or deployment smoke tests. Those remain separate release and staging gates.

## Test layers

1. Static: formatting, lint, ShellCheck, YAML validation and documentation links.
node tools/run-workspace-ci-tests.mjs
```

The CI workflow does not claim that service integration, browser collaboration, compilation isolation, container image builds, database/Redis integrations or migrations work end-to-end. Those remain separate release and staging gates.

For Estcool9's redacted MCP identity audit helper, which uses only the Python standard library:

```bash
python3 -m unittest discover -s tests -p "test_*.py" -v
```

Never commit private identity manifests, raw MCPHub settings, credential-binding files, MongoDB user-ID exports or production test data.

## Test layers

1. Static: formatting, lint, type checks, docs links and YAML validation.
2. Unit: touched packages, compiler adapters, config parsing and path validation.
3. Service integration: CLSI API, files, artifacts, output validation, locking and cleanup.
4. Browser: independent sessions, collaboration, permission roles and Python worker lifecycle.
5. Security: cross-user path traversal, network denial, resource exhaustion, malicious archives, symlink/mount checks, API authorization, secrets and upload limits.
6. Operations: parallel compile load, restart/failure recovery, backup restore and rollback.
7. Migration: account/password/project/history/file/MCP parity against an isolated production restore.

## Synthetic fixtures

Keep a small synthetic project set for pdfLaTeX, XeLaTeX, LuaLaTeX, BibTeX, Biber, makeindex, TikZ, PGFPlots, local fonts, images, custom classes/styles, SyncTeX, shell escape and custom build rules. No production project content may be committed.

## Release gate

A release must include commit SHA, source and image digests, changelog, SBOM, vulnerability scan results, manual security review, compatibility matrix, multi-user tests, restore proof and rollback report. Missing tests remain **not verified**; a Docker build does not imply production readiness.

Never commit private identity manifests, raw MCPHub settings, credential-binding files, MongoDB user-ID exports or production test data.
