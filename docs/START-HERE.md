# Start here

This document is the first reading entry point for maintainers and coding agents.

## Project state

As of 2026-12-13, `Estcool9/overleaf-cep` is a standalone public GitHub repository outside the fork network. The application source and history retain CE+ and official Overleaf lineage and attribution; governance, CI, application changes and releases are owned here. The project is still in engineering bootstrap: no Estcool9 production image has been published, no complete staging migration has passed, and no production cutover has occurred.

## Read in this order

1. [AGENTS.md](../AGENTS.md) — rules, paths, commands and release gate.
2. [Architecture](ARCHITECTURE.md) — service boundaries and proposed additions.
3. [Features](FEATURES.md) — inherited features vs Estcool9 status.
4. [Security](SECURITY.md) — threat model and blockers.
5. [Compilation](COMPILATION.md) and [TeXres](TEXRES.md) — compiler behavior and fallback policy.
6. [Migration](MIGRATION.md), [MCP compatibility](MCP-COMPATIBILITY.md) and [Testing](TESTING.md) — acceptance criteria.
7. [Decisions](DECISIONS.md) and [Upstream sync](UPSTREAM-SYNC.md) — repository structure and sync policy.

## What must not happen

Do not deploy this source onto a live database or production data volume. Do not reset accounts or passwords. Do not change project IDs or permissions. Do not expose host Docker control to the web application. Do not replace the existing MCP identity bridge. Do not enable TeXres globally. Do not interpret inherited feature labels as Estcool9 test results.

## Repository branches

- `ext-ce`: current GitHub default and application integration line; the name is inherited historical nomenclature.
- `develop`: separate Estcool9 documentation/governance development line; integration with the application line is still in progress.
- `upstream-tracking`: official Overleaf source snapshot for read-only comparison.
- `stable`: reserved for tested release candidates; currently only a bootstrap snapshot.

## How to report progress

For each implementation, record the reason, exact paths, tests and results, expected behavior, limitations and rollback. Use the changelog for user-visible changes and update the decision log for architectural choices.
