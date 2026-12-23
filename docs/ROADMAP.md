Read this when: prioritizing community contributions.
Summary: priorities are proposals; their status depends on reproducible evidence.

# Roadmap

This roadmap describes the work required; it is not a delivery commitment. An item is complete only when reproducible evidence exists.

## P0 — Governance and CI

- [x] Document the two upstream sources and a review policy.
- [ ] Complete the GitHub metadata audit before detaching the fork.
- [ ] Resolve the branch separation between `develop` and `ext-ce`.
- [ ] Add a valid flat ESLint configuration for the monorepo; global lint currently fails because no configuration exists.
- [ ] Obtain a complete green CI run on the current HEAD.
- [ ] Enable branch protections and required checks after real validation.
- [ ] Run the weekly synchronization workflows and verify their reports/PRs.

### Observed CI status — December 14, 2026

- Run [#148](https://github.com/Estcool9/overleaf-cep/actions/runs/49164534124) passed immutable installation, YAML validation, targeted formatting, and Node/Yarn validation, then failed in `actionlint` on the old release summary (`SC2006` / `SC2086`).
- Run [#149](https://github.com/Estcool9/overleaf-cep/actions/runs/49164620214) passed installation/YAML/formatting/actionlint/ShellCheck, then failed in automatically detected tests. Six workspaces failed, including settings and migrations.
- Run [#179](https://github.com/Estcool9/overleaf-cep/actions/runs/49165907311) passed immutable installation and YAML validation, then failed targeted formatting of `CHANGELOG.md`; it did not run the allowlist.
- Run [#194](https://github.com/Estcool9/overleaf-cep/actions/runs/49166185689) failed during `yarn install --immutable`: the Git package source build for `@replit/codemirror-indentation-markers` calls `cm-buildhelper`, which was missing (`exit 127`). No ShellCheck or workspace tests ran in that run.
- Run [#242](https://github.com/Estcool9/overleaf-cep/actions/runs/49168429179) failed before Compose validation during `yarn install --immutable` (YN0028: TypeScript 6.0.3 requested by the ESLint workspace, while the lockfile remained on 7.0.2).
- Lockfile regeneration run #237 (`--mode=update-lockfile`) updated the temporary lockfile but also modified `services/linked-url-proxy/package.json`; the guardrail rejected the commit. The fix resets the temporary checkout and keeps only `yarn.lock`.
- PR #81 accidentally reintroduced the global `format:monorepo-check` and `yarn lint` checks, a duplicate YAML validator, and a malformed YAML test. CI has been cleaned up in this branch.
- Full CI remains **unvalidated** until a green run exists on the dedicated PR and all five allowlisted suites.

### Compose validation / ShellCheck — December 14, 2026

- CI run [#60](https://github.com/Estcool9/overleaf-cep/actions/runs/49165242960) passed `docker compose config --quiet` without starting any services.
- The same run stopped at ShellCheck `SC2034` in `deploy/production/bin/init-mongo.sh` (unused loop counter). PR #67 used the counter; an incomplete duplicate condition was later introduced in PR #69. Run #194 did not reach ShellCheck because Git build dependency `cm-buildhelper` failed during installation. The loop has been rewritten in a separate corrective PR; validation is still pending.
- The profile was not started on staging; no staging runtime or restore evidence is claimed.

## P1 — Multi-user security and compilation

- [ ] Keep the CLSI guardrail closed until the isolated worker is accepted.
- [ ] Implement the compile broker and worker across a separate trust boundary.
- [ ] Apply compiler images that are allowlisted and immutable by digest.
- [ ] Block network, DNS, metadata routes, host access, and cross-tenant access.
- [ ] Enforce CPU, memory, PID, time, storage, inode, output-file, and log limits.
- [ ] Prove cleanup after success, error, cancellation, timeout, and crash.
- [ ] Test shell attacks, archives, symlinks, path traversal, fork bombs, and resource exhaustion.
- [ ] Complete the latexmk/pdfLaTeX/XeLaTeX/LuaLaTeX/BibTeX/Biber/makeindex/SyncTeX/TikZ/PGFPlots matrix.

## P2 — Data integrity and integrations

- [ ] Establish an encrypted off-host backup with documented key recovery.
- [ ] Restore a complete backup into an independent staging environment.
- [ ] Verify users, password hashes, IDs, projects, files, history, and permissions.
- [ ] Verify all MCP flows across multiple accounts and clients.
- [ ] Validate SMTP using a staging mail sink.
- [ ] Test Nextcloud import/export, conflicts, and permissions.
- [ ] Test Git/GitHub integrations, backup, and restore.
- [ ] Prove that data and work from two users cannot cross over.

## P3 — Build, delivery, and operations

- [ ] Build the CE+ image on an isolated builder.
- [ ] Pin base images and dependencies by digest.
- [ ] Generate an SBOM, provenance, and vulnerability scans.
- [ ] Add smoke tests, metrics, sanitized logs, and health alerts.
- [ ] Test load, restart, failure, and recovery in staging.
- [ ] Define upgrade, migration, and rollback procedures.
- [ ] Publish a release candidate with restore evidence and a compatibility matrix.

## P4 — Production deployment

- [ ] Complete the final security review and signed readiness report.
- [ ] Obtain full staging validation from application owners.
- [ ] Review backup and restore evidence.
- [ ] Obtain an explicit operator decision for cutover.
- [ ] Have an operational, tested rollback plan.
- [ ] Schedule and monitor cutover; do not remove the old installation before post-migration validation.

## Five high-impact improvements for the community

| Improvement | Impact | Size | Expected evidence |
|---|---|---|---|
| Reproducible, multi-architecture, attested GHCR build | Simple installation and verifiable provenance | L | Published image, SBOM, signature, and smoke test |
| Externalized MCP compatibility tests | Reliable integrations without coupling the core | M | CI job with two synthetic identities and optional profile |
| Community installation path | Fewer first-start errors | M | Guide tested on a clean environment with secret-free values |
| Truly isolated compilation boundary | Lower risk from executing untrusted documents | L | Adversarial tests, resource limits, and fail-closed behavior |
| Diagnostics and backup/restore kit | Easier support and recovery | M | Non-destructive commands and verified full restore |

## Evidence rules

Identity references, MCP inventories, provider details, configuration values, and private-system status belong only in an access-controlled private runbook. Public documents include only capabilities, generic procedures, and non-sensitive test results.

Compilation remains closed by default until the isolated worker is implemented and has passed all acceptance tests. The repository is not production-ready until P1–P4 have been proven.
