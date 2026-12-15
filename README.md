# Overleaf CE+ — Estcool9 distribution

Overleaf CE+ maintained by Estcool9 is an independently governed downstream distribution built from the Overleaf Community Edition codebase and the CE+ extension lineage. It is intended to preserve the familiar collaborative LaTeX editing experience while allowing separately reviewed integration, operational and security work.

This repository is **not the official Overleaf project** and is not affiliated with, endorsed by, or supported by the Overleaf team. See [CREDITS.md](CREDITS.md) and [LICENSE](LICENSE) for attribution and licensing.

> [!WARNING]
> **Project status: engineering and migration rehearsal only — not production-ready.** The current `ext-ce` head does not have a green Application validation run. No Estcool9 GHCR release image has been published and verified. A complete migration rehearsal, authenticated session continuity test and rollback with reconciliation have not passed. Do not use this branch against production data, volumes, credentials or traffic.

## What this project contains

- The Overleaf CE editor, account, project, collaboration and compilation application inherited from upstream.
- CE+ extensions and compatibility changes inherited from the CE+ lineage.
- Estcool9-specific maintenance, integration, CI, deployment preparation, security controls and migration tooling.
- Optional integrations such as Nextcloud, Git/GitHub and the external MCP bridge. These integrations must remain optional; the core editor must work without them.

Upstream source and downstream changes are reviewed independently. A feature is described as Estcool9-authored only after its provenance has been checked.

## Architecture

The repository is a Yarn workspaces monorepo. Its main runtime areas are:

| Area                 | Responsibility                                                              |
| -------------------- | --------------------------------------------------------------------------- |
| `services/web`       | Web application, HTTP routes, accounts, projects, editor and APIs           |
| `services/real-time` | Real-time collaboration and WebSocket transport                             |
| `services/clsi`      | Compilation service integration                                             |
| `server-ce`          | Community Edition image and TeX Live build definitions                      |
| `libraries`          | Shared libraries and packages                                               |
| `deploy/`            | Isolated staging/production configuration and operator scripts              |
| `tools/`             | CI validation, migration, audit and maintenance helpers                     |
| `.github/workflows/` | CI, documentation checks and the manually dispatched image-release workflow |

MongoDB stores application records and project metadata. Redis supports transient/runtime state, including web sessions and real-time coordination. Project files and history also depend on persistent filestore data; a database-only backup is not a complete migration backup.

The compile path is a separate security boundary. User-supplied LaTeX, archives and build inputs must be treated as untrusted. The isolated compile worker is not yet implemented and accepted as a production boundary. Compilation/conversion must remain fail-closed when the approved isolation path is unavailable.

The external MCP integration is deliberately outside the Overleaf core. It maps each MCP runtime to one Overleaf identity and relies on Overleaf authorization for project access. It must not share cookies, credential bindings or user identity across accounts.

See [Architecture](docs/ARCHITECTURE.md), [Security](docs/SECURITY.md), and [MCP compatibility](docs/MCP-COMPATIBILITY.md).

## Installation and development

### Requirements

- Linux development host with enough memory and disk for the monorepo and TeX Live image build.
- Node.js `24.18.1` or later.
- Corepack and Yarn `4.18.0`.
- Docker Engine/BuildKit for image work.
- A disposable environment with synthetic accounts and projects.

### Source checkout

```bash
git clone https://github.com/Estcool9/overleaf-cep.git
cd overleaf-cep
corepack enable
corepack prepare yarn@4.18.0 --activate
corepack yarn install --immutable
```

The inherited CE+ image build entry points are:

```bash
cd server-ce
make build-base
make build-community
```

These commands describe the inherited source-build route; they are not a claim that a reproducible Estcool9 release build has passed. Record the source SHA, build inputs, resulting image digests and SBOM when validating a build.

### Runtime setup

Use fresh, dedicated MongoDB and Redis instances, isolated networks and new volumes. Keep web access private or loopback-bound. Use synthetic data and a mail sink. Do not mount the host Docker socket into the web container. Do not reuse production MongoDB, Redis, filestore, secrets, SMTP, reverse-proxy routes or user sessions.

There is currently no verified Estcool9 image tag to pull. The intended application image name is `ghcr.io/estcool9/overleaf-ce`; the intended base image name is `ghcr.io/estcool9/overleaf-ce-base`. These names are not evidence that a package or release tag exists. Wait for a published release record and verify its immutable digest before using either image.

The detailed setup and configuration guidance is in [Installation](docs/INSTALLATION.md) and [Configuration](docs/CONFIGURATION.md).

## CI and validation

The `.github/workflows/application-validation.yml` workflow targets pull requests and pushes for `ext-ce`, `develop` and `stable`. It performs immutable dependency installation, workflow YAML validation, changed-file formatting checks, actionlint, whitespace and ShellCheck checks, Compose structural validation, workspace allow-list checks, and separate Web and service unit-test jobs.

The monorepo-wide ESLint command is **not verified**: the root flat ESLint configuration is absent, so CI explicitly reports that the full root lint was not run. Passing plugin tests do not substitute for a full monorepo lint.

### Current exact-head CI evidence — 2026-12-15

- Current verified `ext-ce` HEAD at the time of this audit: `de1c2c004d3eca67ca55c68dda4f17bff7b0c15d`.
- Application validation run **#484** ([run 49562740000](https://github.com/Estcool9/overleaf-cep/actions/runs/49562740000)) failed on that exact SHA.
- The Static checks, Web unit tests and Service unit tests jobs all failed in the shared **Set up the monorepo** step. Their downstream validation steps were skipped; this run therefore does not prove that the Web suite or static checks passed.
- PR [#132](https://github.com/Estcool9/overleaf-cep/pull/132) and PR [#133](https://github.com/Estcool9/overleaf-cep/pull/133) were merged on 2026-12-15, but their merges did not make the resulting `ext-ce` validation green.
- The reported set of 67 corrected Web tests is not credited as a completed CI milestone until a dated test result demonstrates those tests passing on the intended revision. A started, modified or merged test change is not a passing test result.

Use the DevBox workflow described in [docs/agents/DEVBOX.md](docs/agents/DEVBOX.md). The prescribed local check is `bash tools/check-local.sh origin/ext-ce` on DevBox CT117 only. Do not run builds or tests on the command-relay host.

## Migration and data preservation

Migration is a gated, evidence-driven process. The candidate must preserve:

- MongoDB user and project identities, references, metadata and access relationships.
- Existing password hashes and successful authentication; do not silently rehash passwords or force resets.
- The complete filestore, including binary assets and project history.
- Redis-backed sessions and compatible cookie-signing behavior.
- Authenticated WebSocket reconnection and per-user authorization.
- A measured migration delta and elapsed time.
- A tested rollback that restores a consistent MongoDB/filestore state and reconciles the result before traffic is returned.

A database restore alone does not establish application parity. A filestore count alone does not establish session continuity. A healthy container or HTTP login page does not establish a successful migration.

The owner’s explicit GO is a separate release lock. It is never inferred from a percentage, a green CI run, a merged PR or an agent’s report. No production cutover is authorized by this README.

See [Migration](docs/MIGRATION.md) and [Rollback](docs/ROLLBACK.md).

## MCP and external integrations

MCP is an optional external integration, not an embedded dependency of the Overleaf web application. The editor must remain usable with MCP disabled.

The compatibility contract requires one mapped Overleaf identity per MCP runtime, isolated cookie jars and encrypted credential bindings, normal Overleaf project authorization, revocation behavior, and tests with at least two independent synthetic users. Never publish account mappings, cookies, OAuth credentials, tokens, private URLs or internal network details.

Nextcloud and Git/GitHub integrations are also optional and must use scoped credentials. See [MCP integration boundaries](docs/INTEGRATIONS-MCP.md), [MCP compatibility](docs/MCP-COMPATIBILITY.md), [Nextcloud](docs/NEXTCLOUD.md) and [GitHub integration](docs/GITHUB.md).

## Security

Treat uploaded documents, LaTeX source, archives, build scripts and project assets as untrusted input. Keep compilation fail-closed until a separately isolated worker or broker is implemented and security-reviewed. Do not expose an unrestricted Docker API socket to the web service.

Security review must cover authentication/session handling, CSRF, XSS, upload and archive extraction, path traversal, SSRF, template publishing, OAuth callbacks, API permissions, cross-user access, compiler isolation, dependency vulnerabilities and supply-chain provenance.

A clean scanner result or an SBOM is useful evidence, not a security certification. Never put secrets, private addresses, cookie values, identity inventories or operational credentials in public documentation.

See [Security](docs/SECURITY.md) and [SECURITY.md](SECURITY.md).

## Project Progress

**Audit timestamp:** 2026-12-15 (UTC+04:00)  
**Last verified application revision:** `de1c2c004d3eca67ca55c68dda4f17bff7b0c15d`  
**Overall evidence-backed progress: 14%**  
**Owner GO: NOT GRANTED / independent hard gate**

The overall percentage is calculated from the three weighted workstreams below. Credit is awarded only for dated, observable evidence. Work that is merely proposed, started, merged without a passing result, or described in documentation receives no credit.

### Weighted workstreams

| Workstream          |   Weight |  Earned | Basis                                                                                                                                |
| ------------------- | -------: | ------: | ------------------------------------------------------------------------------------------------------------------------------------ |
| CI                  |      35% |  0 / 35 | The 67-test correction milestone has no passing dated result verified for this audit; exact-head Application validation #484 is red. |
| GHCR publication    |      20% |  0 / 20 | No release run or published immutable image has been verified.                                                                       |
| Migration rehearsal |      45% | 14 / 45 | MongoDB restore rehearsal and filestore inventory are credited below; the other migration gates remain unproven or incomplete.       |
| **Overall**         | **100%** | **14%** | `0 + 0 + (14 / 45 × 45) = 14`.                                                                                                       |

### CI evidence — 35 points

| Milestone                                              | Points | Earned | Evidence / status                                |
| ------------------------------------------------------ | -----: | -----: | ------------------------------------------------ |
| 67 corrected Web tests demonstrated passing            |     20 |      0 | No dated passing result verified for this audit. |
| Application validation green on the exact `ext-ce` SHA |     15 |      0 | **FAIL** — run #484, SHA `de1c2c0…`, 2026-12-15. |

### GHCR evidence — 20 points

| Milestone                     | Points | Earned | Evidence / status                                             |
| ----------------------------- | -----: | -----: | ------------------------------------------------------------- |
| Image publication             |      5 |      0 | No release run/package publication verified.                  |
| Vulnerability scans           |      5 |      0 | No release scan result verified.                              |
| SBOM and attestations         |      5 |      0 | Workflow definitions exist; no published artifacts verified.  |
| Immutable digest verification |      5 |      0 | No published digest and pull-by-digest verification verified. |

The manual workflow `.github/workflows/release-images.yml` defines the intended process, but a workflow definition is not a release. It must not be dispatched until its independent prerequisites are met.

### Migration rehearsal evidence — 45 points

| Milestone                               | Points | Earned | Dated evidence / remaining gap                                                                                                                                                                                                                    |
| --------------------------------------- | -----: | -----: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MongoDB restoration                     |      7 |      7 | 2026-12-14 isolated rehearsal recorded restoration of 1,719 MongoDB documents (23 users and 87 projects) in the Agent 2 report on [PR #99](https://github.com/Estcool9/overleaf-cep/pull/99). This does not by itself prove full business parity. |
| Password-hash parity and authentication |      7 |      0 | No before/after hash-parity and representative login proof verified.                                                                                                                                                                              |
| Filestore completeness                  |      7 |      7 | 2026-12-15 audit baseline: 3,544 / 3,544 filestore entries verified. Keep the underlying private evidence in the operator record; do not publish paths or identifiers.                                                                            |
| Redis session continuity                |      7 |      0 | Incomplete: Redis snapshot inspection is not proof that existing signed browser sessions resume.                                                                                                                                                  |
| Authenticated WebSocket continuity      |      7 |      0 | No authenticated reconnect and cross-user isolation acceptance result verified.                                                                                                                                                                   |
| Migration delta and timing              |      5 |      0 | No complete, measured rehearsal with a final delta and elapsed time verified.                                                                                                                                                                     |
| Rollback and reconciliation             |      5 |      0 | No end-to-end rollback rehearsal with MongoDB/filestore consistency and functional reconciliation verified.                                                                                                                                       |
| **Migration subtotal**                  | **45** | **14** | **31 points remain unearned.**                                                                                                                                                                                                                    |

### Current blockers

1. Application validation #484 is red on the exact current `ext-ce` SHA; all three validation jobs failed during monorepo setup, so their substantive checks did not complete.
2. No GHCR release has been published, scanned, attested and verified by immutable digest.
3. Password parity, live Redis session continuity and authenticated WebSocket reconnection remain unverified.
4. A complete measured migration delta/timing and rollback with reconciliation remain outstanding.
5. The isolated compile worker is not accepted; untrusted compilation must remain fail-closed.
6. The owner’s explicit GO remains a separate mandatory gate.

### Pull request and branch audit

Audit scope: pull requests targeting `ext-ce`, branch refs and `[auto-flow]` conversation comments as observed on 2026-12-15.

- PRs [#132](https://github.com/Estcool9/overleaf-cep/pull/132) and [#133](https://github.com/Estcool9/overleaf-cep/pull/133) are merged. Their merge is not evidence of green post-merge CI.
- PRs [#122](https://github.com/Estcool9/overleaf-cep/pull/122) and [#128](https://github.com/Estcool9/overleaf-cep/pull/128) remain open Agent 5 documentation PRs. Their files are intentionally outside Agent 4’s scope and must not be edited here.
- Other open work observed includes Agent 1 CI branches/PRs #121, #123–#127 and #129–#131, plus Agent 2 deployment/readiness PR #120. Their individual head/base SHAs and checks must be reviewed before any merge decision.
- The repository inventory returned 123 branch refs across the first two pages, including active and historical Agent 1, Agent 2 and Agent 5 branches. Branch existence is not completion evidence.
- `[auto-flow]` comments on PRs #97 and #99 show both a sensitive-path human approval gate and merge-refusal events (head modified / conflicts). Those comments are audit evidence, not authorization to add labels, retry merges or bypass gates.

This README change is limited to the root `README.md`. It does not edit PR #122/#128 documentation, n8n gates, DRY_RUN settings, deployment configuration or production resources.

## Documentation map

| Topic                            | Guide                                                                                                                                                                 |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture and decisions       | [ARCHITECTURE.md](docs/ARCHITECTURE.md) · [DECISIONS.md](docs/DECISIONS.md)                                                                                           |
| Getting started and installation | [START-HERE.md](docs/START-HERE.md) · [INSTALLATION.md](docs/INSTALLATION.md) · [CONFIGURATION.md](docs/CONFIGURATION.md)                                             |
| Features and roadmap             | [FEATURES.md](docs/FEATURES.md) · [ROADMAP.md](docs/ROADMAP.md) · [FEATURE-BACKLOG.md](docs/FEATURE-BACKLOG.md)                                                       |
| Testing and CI                   | [TESTING.md](docs/TESTING.md) · [BUILD-REPRODUCIBILITY.md](docs/BUILD-REPRODUCIBILITY.md)                                                                             |
| Migration and recovery           | [MIGRATION.md](docs/MIGRATION.md) · [ROLLBACK.md](docs/ROLLBACK.md) · [UPGRADING.md](docs/UPGRADING.md)                                                               |
| Security and compilation         | [SECURITY.md](docs/SECURITY.md) · [COMPILATION.md](docs/COMPILATION.md) · [COMPILE-WORKER.md](docs/COMPILE-WORKER.md)                                                 |
| MCP and integrations             | [INTEGRATIONS-MCP.md](docs/INTEGRATIONS-MCP.md) · [MCP-COMPATIBILITY.md](docs/MCP-COMPATIBILITY.md) · [NEXTCLOUD.md](docs/NEXTCLOUD.md) · [GITHUB.md](docs/GITHUB.md) |
| Operations and release           | [PRODUCTION-READINESS.md](docs/PRODUCTION-READINESS.md) · [RELEASE-PROCESS.md](docs/RELEASE-PROCESS.md) · [UPSTREAM-SYNC.md](docs/UPSTREAM-SYNC.md)                   |

## Contributing and licensing

Keep changes small, attributable and independently reviewable. Use dedicated branches and pull requests. Do not merge a PR solely because it exists or because a different SHA had green checks. Do not bypass sensitive-path review or owner approval.

This project retains the inherited GNU AGPL v3 licensing and upstream notices. See [LICENSE](LICENSE), [CREDITS.md](CREDITS.md) and [CONTRIBUTING.md](CONTRIBUTING.md).
