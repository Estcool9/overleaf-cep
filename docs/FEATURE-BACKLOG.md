# Feature backlog

This document lists ideas for evolving the distribution. It is not a delivery commitment, and nothing listed here is implemented unless explicitly stated. See also the [roadmap](ROADMAP.md), which describes validation and production-readiness work.

## Goal

Provide a more complete, faster, and better-managed Overleaf instance for a small group of users while preserving the existing user base, one MCP integration per user, and the ability to run Python.

## Principles

1. Preserve users, passwords, projects, history, and permissions.
2. Keep the native Overleaf interface and workflow.
3. Optional integrations must remain optional.
4. Measure before optimizing. Do not weaken `latexmk`, `shell-escape`, or isolation globally.
5. Check whether upstream CE+ already provides a feature before developing it.

Priority: P0 is required before production, P1 has high impact, P2 is useful, and P3 can wait. Effort: S, M, or L.

## A. Compilation and speed

A LaTeX compilation uses a single core: more processors help multiple projects run in parallel, not one project. Most gains come from the sandbox (which enables optimizations such as externalized TikZ) and project optimization.

| # | Idea | Priority | Effort |
|---|---|---|---|
| A1 | Sandboxed compilation with restricted Docker access, or separate worker and broker | P1 | M to L |
| A2 | Per-project TeX Live image, with an allowlist pinned by digest | P1 | M |
| A3 | Allow `shell-escape` only inside the sandbox (externalized TikZ) | P1 | S after A1 |
| A4 | Fair compilation queue: per-user limits and per-project timeout | P2 | M |
| A5 | Compilation metrics: duration by engine and project, failures, queue length | P2 | M |
| A6 | Guide to precompute figures (PGFPlots to tables or cached PDF) | P2 | S |
| A7 | Suggest draft mode for large projects | P3 | S |
| A8 | Per-project opt-in alternative engine, with fallback to `latexmk` | P3 | L |

## B. Python and script execution

| # | Idea | Priority | Effort |
|---|---|---|---|
| B1 | Validate Pyodide in the browser (included in CE+) | P1 | S |
| B2 | Optional server-side Python worker: no network, CPU/memory/time/output quotas, package allowlist, non-root | P3 | L |
| B3 | Retrieve outputs (figures, data) as project files | P3 | M |

## C. MCP and API

| # | Idea | Priority | Effort |
|---|---|---|---|
| C1 | Preserve per-user MCP identities after migration, with end-to-end tests | P0 | M |
| C2 | Per-user API tokens, with scopes and revocation | P2 | M |
| C3 | Audit log and rate limits for MCP and API | P2 | M |
| C4 | Contract tests for the API used by MCP | P1 | S |

## D. Users and administration

| # | Idea | Priority | Effort |
|---|---|---|---|
| D1 | Migrate the existing database, including password hashes, tested against a restored copy | P0 | M |
| D2 | Per-user and per-project storage quotas, upload limits | P2 | M |
| D3 | Admin dashboard: usage, compilations, disk, health | P2 | M |
| D4 | Simplified invitation flow | P3 | S |
| D5 | SSO, OIDC, or LDAP (provided by CE+), enabled only if useful | P3 | S |
| D6 | 2FA and password hardening, based on what CE+ already provides | P2 | To evaluate |

## E. Operations and reliability

| # | Idea | Priority | Effort |
|---|---|---|---|
| E1 | Encrypted off-host backup, documented recovery key, proven restore | P0 | M |
| E2 | Images pinned by digest, SBOM and scan, without automatic updates | P1 | M |
| E3 | Documented and tested update and rollback procedures | P1 | M |
| E4 | Health and alerts: health endpoint, basic metrics, disk, database and cache | P2 | M |
| E5 | Weekly synchronization with CE+ and official Overleaf through review pull requests | P2 | S |
| E6 | Log rotation and sanitization | P2 | S |

## F. Optional integrations

- Nextcloud: import and export, conflicts, permissions; validation required.
- Git and GitHub: private backup and restore; validation required.
- SMTP: test against a test receiver before any real email is sent.
- Template gallery: keep disabled until the upstream security report is resolved.

## G. Check before developing

Track changes, comments, symbol palette, extended history, external authentication, and repository integrations may already exist in CE+. Compare against the upstream feature list before writing code.

## Out of scope

- Rewriting Overleaf or changing its interface.
- Depending on a third-party cloud service for basic operation.
- Opening compilation to untrusted users without proven isolation.
- Placing the database, cache, or project data in volatile memory.

## Suggested order

1. D1, E1, C1: data, backup, and MCP. Without these, migration cannot proceed.
2. A1 to A3 and B1: sandbox, safe `shell-escape`, and browser-based Python.
3. E2, E3, C4: reproducibility, rollback, and contract tests.
4. A4, A5, D2, D3, E4: management and monitoring.
5. Everything else only if a real need emerges.
