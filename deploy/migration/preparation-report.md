# Overleaf migration — preparation report

Updated: 2026-12-14 23:37 UTC+04

Overall verdict: **NO-GO**

## Scope and guardrails

- This report covers Agent 2 infrastructure and data-rehearsal evidence only.
- CT106 production and NPM Proxy Host #50 remain unchanged.
- No production cutover, rollback, CT106 stop, PVE reboot, or deletion of containers, volumes, data, backups, or snapshots has been performed.
- No private IP addresses, credentials, cookies, password hashes, age private key material, dumps, or environment values are included in this repository document.

## Completed evidence

- CT106 and CT116 PVE snapshots completed and archive integrity checks passed. CT106 snapshot duration: **20 min 27 s**; CT116: **1 min 24 s**.
- Encrypted Mongo and filestore archives were uploaded off-host and read back with matching archive checksums.
- An isolated Mongo restore completed without `--drop`: **1,719 documents restored, 0 failures**. The measured encrypted stream plus restore pipeline was approximately **4.58 s**; this is a pipeline duration, not a pure `mongorestore` internal timer.
- A new timed filestore volume was confirmed empty before restore. The encrypted archive was streamed through age decryption directly into that volume, without a plaintext intermediate file. Restore duration: approximately **11.6 s**.
- Filestore SHA-256 manifest comparison took approximately **4.65 s**: **3,544 source files, 3,544 target files, 0 missing, 0 extra, 0 content differences**.
- `smoke-isolated.sh` passed on the earlier isolated application stack in approximately **1.89 s**: web and Mailpit healthy, login HTTP 200, SMTP and Mailpit UI reachable, backend network internal, external egress blocked.
- CT106, CT110 and CT116 were confirmed `running` at 22:42 UTC+04. CT116 had 26 GiB available on its data filesystem. Through NPM, the public login and staging login both returned HTTP 200; staging registration returned HTTP 403. The timed filestore restore touched only its new CT116 volume.
- Docker Compose 5.8.1 validation passed (`config --quiet`) for both the staging Compose and the existing isolated Compose overlay. All six referenced secret files were present/readable; no secret values were read or printed.

## Important limits of the smoke result

The successful smoke run used the earlier isolated application stack, not a new web instance on the two timed volumes. The timed Mongo container is a standalone `mongod` with no replica set and no network. It was not connected to a new web instance, and the existing isolated stack was not replaced or disturbed. Therefore application smoke on the exact timed Mongo-plus-filestore pair remains **NON VÉRIFIÉ**.

## Data-parity evidence still missing

- User count is 23, but count equality does not prove password-hash equality.
- The requested SHA-256 aggregate of the sorted `_id|hashedPassword` projection remains **NON VÉRIFIÉ / BLOQUÉ**. A previous execution-control refusal prevented that operation; it has not been retried or routed through another method. No individual or aggregate password hash is shown or exported.
- Redis session continuity remains **NON VÉRIFIÉ**: source CT106 Redis 6.2.24 with AOF has 1,325 DB0 keys (171 with expiry); isolated CT116 Redis 7.4.12 with AOF has 12 DB0 keys (all with expiry). These global counts are not a session-only count, and no session restore/copy was performed.
- Session-signing secret equality, effective Secure-cookie behavior, and reconnect of an already authenticated WebSocket client remain **NON VÉRIFIÉ**.
- Agent 3 reported that the primary cookie defaults to `overleaf.sid`, SameSite=Lax, a five-day sliding expiry, and host-only scope when no cookie domain is set. The reviewed application code does not appear to read the Compose variable `OVERLEAF_SECURE_COOKIE`; effective Secure behavior therefore remains unverified.
- The installed Overleaf image uses the historical fork `socket.io 0.9.19-overleaf-12` (client 0.9.17-overleaf-6). A version-correct legacy handshake completed at all four levels: real-time service on container loopback port 3026, internal application Nginx port 80, CT106 web origin, and the public hostname through NPM #50. Each returned handshake HTTP 200 followed by WebSocket `101 Switching Protocols`.
- The earlier EIO 3/4 probes that returned 502 were protocol-incompatible with this Socket.IO 0.9 fork; those 502 results are superseded and are **not** evidence of a current WebSocket outage. No production Nginx or NPM configuration was edited.
- **NON VÉRIFIÉ** — This transport handshake did not use an authenticated browser session. Session continuity after cutover, a real authenticated client reconnect, Redis session restoration, and equality of signing secrets remain unproven.

## Measured durations and remaining work

| Step                                          | Measured duration | Status / gap                                                         |
| --------------------------------------------- | ----------------: | -------------------------------------------------------------------- |
| CT106 PVE snapshot                            |       20 min 27 s | Complete; archive integrity checked                                  |
| CT116 PVE snapshot                            |        1 min 24 s | Complete; archive integrity checked                                  |
| Live Mongo dump to age                        |              ~2 s | Complete; hot read, no write freeze                                  |
| Live filestore tar+gzip to age                |             ~38 s | Complete; hot read, no write freeze                                  |
| Timed Mongo startup                           |               4 s | Complete                                                             |
| Mongo encrypted-archive prevalidation         |               2 s | Complete; age to gzip test                                           |
| Filestore encrypted-archive prevalidation     |              11 s | Complete; age to tar listing                                         |
| Timed Mongo stream + restore                  |           ~4.58 s | Complete; 1,719 documents, 0 failures                                |
| Timed filestore restore                       |           ~11.6 s | Complete; new isolated volume                                        |
| Filestore manifest comparison                 |           ~4.65 s | Complete; 3,544/3,544, no differences                                |
| `smoke-isolated.sh`                           |           ~1.89 s | Pass on earlier isolated stack only                                  |
| Application startup and smoke on timed pair   |           Not run | Timed Mongo needs a safe replica-set/application initialization plan |
| Source write freeze and final consistent dump |      Not measured | Required before any cutover                                          |
| NPM #50 propagation and production rollback   |           Not run | Forbidden without explicit owner GO                                  |

The arithmetic sum of the two PVE snapshots is **21 min 51 s**; this is not a cutover window. The full backup-to-restore-to-smoke-to-proxy-to-rollback window has not been measured. Do not publish an estimated migration SLA from these partial timings.

The successful smoke run used the earlier isolated application stack, not a new web instance on the two timed volumes. No new application container was started against the timed pair. The timed Mongo remains standalone with no replica set and no network, so application smoke on that exact pair is still **NON VÉRIFIÉ**.

## Rollback readiness

The manual NPM #50 routing rollback procedure is maintained separately in `deploy/migration/rollback-npm50.md`. It intentionally omits private IP addresses and refers to the protected pre-cutover NPM configuration for the exact CT106 origin. It has not been rehearsed against production. A proxy rollback does not reconcile writes accepted by CT116; freeze and data reconciliation are mandatory before restoring traffic to CT106.

## Accepted key-custody risk

**Séquestre indépendant : refusé par le propriétaire, risque accepté (clé unique sur OpenTerminal)**.

This is an explicitly accepted residual risk, not a completed independent escrow. Do not request or retry the Bitwarden step. No private age identity material is stored in this report, Git, Obsidian, or chat.

## CI and ownership

- PR #100 was merged into `ext-ce` at 22:09 UTC+04; PR #110 was merged at 22:31; PR #114 merged at 22:34.
- PR #110 initially failed `git diff --check` on trailing Markdown hard-break spaces on line 3 in both Agent 2 documents. Agent 2 removed those spaces; the follow-up formatting and `git diff --check` passed, and the docs check is green.
- The current `ext-ce` head validation run #393 (`5dbb56d136f8342daa215299f92380a534675525`) fails at `Run allow-listed workspace unit tests`. Its log reports failures in SubscriptionLocator, TemplatesController/TemplatesManager, ArchiveManager, UserAuditLogHandler, UserPagesController, UserRegistrationHandler, infrastructure Features, and LaunchpadController tests. This is now a substantive **Agent 1** application-test blocker, not an Agent 2 documentation issue.
- Agent 1 has remediation PRs #115, #116 and #119 open at the latest check. Agent 2 posted the failing-suite summary to PR #119 (comment 7709969795); no application source was changed by Agent 2.
- `release-images.yml` requires a successful `Application validation` run on the exact source commit. The workflow currently has zero runs, the release list is empty, and there is no Agent 1 immutable GHCR digest. Do not trigger image publication until the gate is green on the chosen commit.
- The Yarn lockfile refresh check was skipped.
- Agent 3's remaining authenticated-session, Redis-session, signing-secret, Secure-cookie, and real-client reconnect evidence is still required.

## Live infrastructure revalidation — 2026-12-14 23:37 UTC+04

See the detailed [Agent 2 live infrastructure audit](live-infrastructure-audit-2026-12-14.md).

- PVE confirms CT106 production, CT116 staging and CT110 NPM running. CT106 ShareLaTeX, MongoDB, Redis and MCP auth bridge are running; Mongo ping and Redis PONG passed. CT106 rootfs is approximately 85% used with ~16 GiB free.
- CT116 firewall remains inbound DROP and allows only the documented admin SSH/ICMP path, CT106 Portainer Agent and NPM CT110 HTTP. NPM #90 remains private, HTTPS-only, WebSocket-enabled, noindex, and blocks `/register` (HTTP 403). NPM #50 remains unchanged at CT106 `.52:8050`, with `/mcp-auth/` still routed to the existing bridge `.52:8012`.
- MongoDB 8.0.40 replica-set primary checks, authenticated Redis 7.4 PONG checks, and Mailpit API/SMTP checks passed on Agent2 boot, migration and Estcool9 staging stacks. A Mongo aggregate count without the required database credentials was not completed; no live account/project count is asserted.
- Current `sess:*` key counts are not at parity (CT106 86; boot 8; migration 17; Estcool9 staging 38). Session-signing secret equality and authenticated browser reconnect remain unverified. Agent 3 reports `secureCookie=false` on CT106 and `true` on the migration web runtime.
- Current filestore volume counts come from different captures and timestamps; the historic 3,544-file timed/pristine manifest pass is not an atomic comparison against the live production volume. A fresh coherent capture under an owner-authorized write freeze is still required.
- The new PR #120 head is `b7c4f87bd3ea430f6f177ee9c3cbd89d2116afef`. Application validation run #460 failed only at allow-listed workspace unit tests; YAML, formatting, actionlint, whitespace, Compose and ShellCheck checks passed. Agent 1 owns the remaining SubscriptionLocator, TemplatesController/TemplatesManager, ArchiveManager, UserAuditLogHandler, UserRegistrationHandler, Features and Launchpad failures. No approved immutable GHCR digest exists.
- All eight migration scripts pass local `bash -n`; the local environment does not have ShellCheck installed, but the PR workflow's ShellCheck step passed. The rollback checklist remains manual and unexecuted. The attempted extra SSH-based smoke rerun was not invoked because OpenTerminal returned a transient network-discovery error; earlier direct checks on the staging proxy remain recorded separately.
- Live diagnostic checks did not restart, stop, recreate or reconfigure production services, and did not modify NPM, DNS, routes, data, volumes, backups or snapshots.

**Readiness remains NO-GO.** Final consistent sync, session continuity, authenticated application acceptance, full migration window, reverse reconciliation and a timed rollback are not proven. No production cutover or rollback is authorized.

## Decision

**NO-GO** remains in force. Do not modify NPM #50, stop CT106, or cut over until all missing data, session-continuity, application-smoke, final-consistent-backup, full-window, and rollback proofs are resolved and the owner explicitly authorizes the operation.
