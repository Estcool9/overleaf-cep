# Production readiness — decision criteria

Status as of December 14, 2026: **NO-GO**. This page supports a production decision based on evidence; it does not declare the project ready merely because files or workflows exist.

## Current status

| Area | Status | Reason |
|---|---|---|
| Source and governance | Needs consolidation | The fork is still linked to the CE+ parent; `ext-ce` is the default application branch and `develop` remains separate. |
| CI | Validation in progress | Current CI exists, but no complete green run has been established on the current HEAD. |
| JavaScript lint | Blocked | ESLint 10 cannot find a root flat `eslint.config.*` configuration. |
| Compilation | Disabled by default | The CLSI guardrail rejects untrusted requests; the isolated worker is absent. |
| Multi-tenant isolation | Unverified | No adversarial evidence for isolation, quotas, or cleanup. |
| Image build | Unverified | The GHCR workflow exists but has not been run; build, Trivy scan, SBOM, attestations, and runtime tests have not been demonstrated; no image has been published. |
| Migration | Unverified | No complete restore has been demonstrated on independent staging. |
| Identity and MCP | Not acceptance-tested | No evidence of continuity for every account/client on staging. |
| SMTP and integrations | Unverified | Staging validation and a mail sink are required. |
| Backup/rollback | Unverified | No complete restore/rollback has been proven. |
| Git protections | Incomplete | No active branch protection has been confirmed for `ext-ce`, `develop`, or `stable`. |

## Mandatory GO conditions

1. Green CI on the candidate SHA, including immutable installation, YAML/actionlint validation, configured lint, ShellCheck, unit suites, and compilation tests. Global ESLint lint is currently unverified because there is no root configuration.
2. A compilation worker separated from web/CLSI, service authentication, digest allowlist, network disabled, no Docker socket exposed to web, and strict resource limits.
3. Adversarial tests demonstrating separation of two tenants, blocked host/network/metadata access, and cleanup after failure, cancellation, and crash.
4. Run the GHCR workflow in pre-production only after CI and security validation; produce a reproducible, signed image with pinned digests, SBOM, provenance, and scans, then run smoke tests before promotion.
5. Encrypted off-host backup, recoverable key, and verified restore on an isolated instance.
6. Verify account, password-hash, ID, project, file, history, and permission parity after migration on staging.
7. Real multi-user MCP, browser collaboration, Nextcloud, Git/GitHub, and email-to-mail-sink tests.
8. Document and rehearse upgrade, rollback, monitoring, alerting, and incident-response procedures.
9. Final human review and explicit cutover approval.

## Prohibitions before GO

- Do not set `CLSI_UNTRUSTED_EXECUTION_ENABLED=true` to bypass the guardrail.
- Do not expose `/var/run/docker.sock` to the web service.
- Do not point tests or migrations at production databases, volumes, or accounts.
- Do not treat non-isolated local compilation as acceptable for untrusted multi-user workloads.
- Do not automatically merge upstream pull requests or deploy from GitHub Actions.

## Validation environments

Application tests must use synthetic data. Migration tests must use an anonymized/isolated restore, never the active instance. Email must be captured by a mail sink. Staging MongoDB, Redis, storage, broker, and worker services must be dedicated and independent of production.

## Decision

The status remains **NO-GO** until every mandatory condition is linked to timestamped test results and the exact candidate SHA.
