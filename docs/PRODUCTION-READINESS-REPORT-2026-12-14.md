---
title: Overleaf CE+ production readiness — NO-GO
type: operations-readiness-report
date: 2026-12-14
status: NO-GO
candidate_branch: ext-ce
candidate_sha: f04adc2002817578c51b75eee668beccfbeedb9a
---

# Overleaf CE+ — pre-production readiness report

**Decision on December 14, 2026: NO-GO.**
This report distinguishes observed evidence from requirements that have not been demonstrated. It does not authorize a cutover.

## 1. Executive summary

The CE+ repository contains an isolated Compose profile, staging backup/restore scripts, compilation guardrails that fail closed by default, and a declared CI/GHCR pipeline. However, no complete build, staging deployment, off-site backup, production-data restore, multi-identity MCP test, or rollback rehearsal has been demonstrated.

No change was made to CT106 or the production NPM route during this phase.

## 2. E1 — CI and GHCR image

**Status: BLOCKED.**

Candidate observed at the last verification:
- Branch: `ext-ce`
- HEAD: `f04adc2002817578c51b75eee668beccfbeedb9a`
- Application validation run #211: [49166971966](https://github.com/Estcool9/overleaf-cep/actions/runs/49166971966), still running at the last check; Yarn installation was in progress. This run is not evidence of success.
- Run #206 on the previous SHA: [49166622591](https://github.com/Estcool9/overleaf-cep/actions/runs/49166622591), `yarn install --immutable` failed (TypeScript 6.0.3 in the manifest, while the Yarn lockfile remained on 7.0.2).
- Run #200 on an older SHA passed installation, YAML, formatting, actionlint, and Compose validation, then failed ShellCheck. Those checks do not validate the current HEAD.
- Run #194 on an older SHA failed while packaging a Git dependency because `cm-buildhelper` was missing.

The [release-images.yml](https://github.com/Estcool9/overleaf-cep/blob/ext-ce/.github/workflows/release-images.yml) workflow exists, but no GHCR publication run was observed. Therefore, no application or base-image digest, SBOM, Trivy scan, attestation, or digest-based pull is available.

**E1 exit criterion not met:** require green CI on the exact candidate SHA, then run the GHCR release and verify the artifacts and digests.

## 3. E2 — CT116 staging

**Status: BLOCKED / configuration partially verified.**

Static evidence from the Compose profile:
- MongoDB and Redis publish no host ports and are on an internal backend network.
- Mailpit is configured as an SMTP sink; its UI is bound to the host loopback interface.
- The web service listens on loopback by default.
- Public registration and anonymous read/write sharing are disabled.
- `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` and conversions are disabled.
- No Docker socket or Docker API is mounted into the web service.
- The web service is also attached to a bridge egress network with no allowlist policy defined in Compose; host-level egress control is still required.
- Disabling the public template gallery is not demonstrated by the inspected configuration.

The staging NPM configuration is present, enabled, and restricts access to private ranges with `noindex` headers. This does not prove that the CT116 backend is listening or that containers are running. The NPM → CT116:80 firewall rule was not verified or applied in this session.

The OpenTerminal connector failed before execution (`transient-http`), so no PVE, SSH, Docker, or firewall command was run.

**E2 exit criterion not met:** start the stack on CT116, verify ingress firewall rules, control egress, and run health checks and QA acceptance tests.

## 4. E3 — Encrypted off-site backup

**Status: BLOCKED. No verified release backup.**

The repository staging script is designed to perform a `mongodump`, Redis backup, cold volume snapshot, `age` encryption, `rclone` transfer, and read-back for SHA-256 verification. It was not run.

Destination status:
- Coolify S3: no destination configured.
- Cloudflare R2: not enabled; the API indicates that it must be enabled in the dashboard.
- Search for Drive locations named as backups: no results in either connected account.
- ORION and ATLAS storage are local to the same Proxmox host; ATLAS also has a documented SMART risk. Neither is an off-site destination.

The staging script does not archive MCP bridge configuration or encrypted bindings; these require a separate private backup.

**Sequencing conflict to resolve:** the task requests a CT106 snapshot and full backup before E7, but also prohibits access to CT106 before GO, which cannot be requested until after E7. Therefore, no CT106 access was performed. A fresh production backup must remain an explicit step in the authorized post-GO window or receive separate prior authorization.

**E3 exit criterion not met:** select an off-site destination, escrow the recovery key, create an encrypted archive, verify checksums, and authorize the requested snapshot.

## 5. E4 — Real restore and parity

**Status: NOT RUN.**

No complete backup is available for restoration. The staging restore scripts refuse to target production and require an isolated restore project, empty volumes, and an `age` identity. Running them would not automatically prove business parity; an explicit comparison is required.

A single read-only Overleaf check provided a reference point for one authenticated web session. It does not cover all accounts and does not demonstrate password-hash parity, project/file/history parity, or OAuth/MCP continuity.

The four shadow-identity bridge tests (auth, list, synthetic read/write, compile, logs, PDF, history, and OAuth continuity) were not run.

**E4 exit criterion not met:** restore a real but private backup in isolated staging, compare identities/hashes/projects/files/history/collaborators, and run multi-identity bridge tests.

## 6. E5 — Compilation

**Status: guardrail present; accepted mode not validated.**

The isolated worker has not been implemented. The deployment profile currently rejects untrusted execution and disables conversions. Repository documents warn that disabling the sandbox may select local execution without a sibling-container boundary, and prohibit exposing the Docker socket to the web service.

The requested degraded mode (native `latexmk`, sandbox OFF, access limited to trusted users) has not been proven or enforced in deployment. No guardrail bypass was applied.

**E5 exit criterion not met:** demonstrate an effective compilation-access policy limited to authorized accounts, with no untrusted access, and test the required engines in staging. Otherwise, keep compilation denied.

## 7. E6 — Dry-run migration and rollback

**Status: NOT RUN.**

No complete restore was performed on CT116; therefore, the exact migration duration cannot be measured. A rollback runbook exists, but no rehearsal has demonstrated a return to the old instance with consistent data and proxy configuration.

The planned rollback must preserve the candidate instance and its volumes, stop its writes, restore the previous image and configuration, restore consistent MongoDB/file snapshots if a schema change occurred, then point the proxy back to the old service and verify login, projects, files, compilation, permissions, and MCP.

**E6 exit criterion not met:** time a reproducible staging migration and demonstrate rollback through functional tests.

## 8. E7 — Readiness, risks, window, and decision

**Decision: NO-GO.**

Blocking risks:
1. No green CI on the current SHA; the latest CI was red because of a locked dependency.
2. No confirmed immutable, pullable GHCR image, SBOM, scan, or provenance.
3. No CT116 stack actually started and no demonstrated staging firewall/egress controls.
4. No encrypted off-site backup or proven real restore.
5. No demonstrated multi-user/MCP/OAuth parity.
6. No degraded compilation mode with proven access controls; the isolated worker is absent.
7. No timed cutover/rollback rehearsal.
8. Public template gallery status is unverified.

**Maintenance window: not measured.** There is no staging rehearsal from which to provide a reliable duration. Do not announce a production window based on this missing estimate.

**Rollback plan:** keep CT106 intact. If a future authorized cutover fails, freeze writes on the candidate, preserve its logs/volumes, restore the corresponding consistent image/configuration and data restore point, point NPM back to the old service, then verify login, project, editing, compilation, history, and MCP. This plan has not been executed.

## 9. Guardrails and prohibited actions retained

- No change to the production NPM route or CT106 before explicit GO in chat.
- No secret, dump, token, cookie, key, `.env`, or MCP binding is included in this document.
- No volume, backup, snapshot, or old container was deleted.
- No `.github/**` file was modified.
- No ROADMAP checkbox was checked without supporting evidence.

**This document is a blocker/NO-GO report, not cutover authorization.**
