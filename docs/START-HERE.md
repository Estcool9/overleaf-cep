# Start here

This document is the entry point for maintainers and contributors.

## Actual project status — December 14, 2026

`Estcool9/overleaf-cep` is still a GitHub fork of `yu-i-i/overleaf-cep`. It has not been detached. The default branch and application line remain `ext-ce`; the `develop` branch contains a separate governance/integration line and has not yet been integrated into the application.

The project is in the engineering bootstrap phase, not production-ready. No complete staging, restore, and migration cycle has been validated. Unapproved compilation is disabled by default; the target isolated worker has not yet been implemented.

## Recommended reading

1. [AGENTS.md](../AGENTS.md) — boundaries and contribution rules.
2. [Architecture](ARCHITECTURE.md) — existing services and proposed boundaries.
3. [Features](FEATURES.md) — inherited features and validation status.
4. [Security](SECURITY.md) — threat model and blockers.
5. [Compilation](COMPILATION.md) and [Compile worker](COMPILE-WORKER.md) — untrusted TeX execution.
6. [Multi-user](MULTIUSER.md), [Migration](MIGRATION.md), [MCP](MCP-COMPATIBILITY.md), and [Testing](TESTING.md) — acceptance evidence.
7. [Upstream sync](UPSTREAM-SYNC.md), [Decisions](DECISIONS.md), and [Production readiness](PRODUCTION-READINESS.md) — governance and release.

## Branches

- `ext-ce`: current default branch and application line.
- `develop`: separate integration/governance line; changes must be integrated into the application through an explicit PR.
- `main`: official Overleaf snapshot retained for comparison; not the Estcool9 release branch.
- `stable`: branch reserved for validated release candidates; no current release.

## Prohibitions

Do not deploy code against a production database or volume. Do not reset accounts or passwords. Do not modify project IDs or permissions. Do not expose the host Docker socket to the web service. Do not replace the existing MCP identity bridge. Do not bypass the CLSI guardrail with local compilation mode. Do not enable TeXres globally. Do not treat an inherited component as accepted until its corresponding tests pass.

## Progress reporting

For each change, record the goal, modified paths, SHA, commands run, observed results, limitations, and rollback method. Private operational inventories, identifiers, and deployment details belong in a private runbook, never in public documentation.
