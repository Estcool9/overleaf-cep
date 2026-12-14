# Overleaf migration — preparation report

Updated: 2026-12-14 22:36 UTC+04

Overall verdict: **NO-GO**

## Scope and guardrails

- This report covers Agent 2 infrastructure and data-rehearsal evidence only.
- CT106 production and NPM Proxy Host #50 remain unchanged.
- No production cutover, rollback, CT106 stop, PVE reboot, or deletion of containers, volumes, data, backups, or snapshots has been performed.
- No private IP addresses, credentials, cookies, password hashes, age private key material, dumps, or environment values are included in this repository document.

## Completed evidence

- CT106 and CT116 PVE snapshots completed and archive integrity checks passed. CT106 snapshot duration: **20 min 27 s**; CT116: **1 min 24 s**.
- Encrypted Mongo and filestore archives were uploaded off-host and read back with matching archive checksums.
- An isolated Mongo restore completed without `--drop`: **1,719 documents restored, 0 failures**. The timed restore duration was not captured.
- A new timed filestore volume was confirmed empty before restore. The encrypted archive was streamed through age decryption directly into that volume, without a plaintext intermediate file. Restore duration: **11 s**.
- Filestore SHA-256 manifest comparison: **3,544 source files, 3,544 target files, 0 missing, 0 extra, 0 content differences**.
- `smoke-isolated.sh` passed on the earlier isolated application stack: web and Mailpit healthy, login HTTP 200, SMTP and Mailpit UI reachable, backend network internal, external egress blocked.
- CT106 and CT116 were confirmed running during the latest read-only host check. The timed filestore restore touched only its new CT116 volume.

## Important limits of the smoke result

The successful smoke run used the earlier isolated application stack, not a new web instance on the two timed volumes. The timed Mongo container is a standalone `mongod` with no replica set and no network. It was not connected to a new web instance, and the existing isolated stack was not replaced or disturbed. Therefore application smoke on the exact timed Mongo-plus-filestore pair remains **NON VÉRIFIÉ**.

## Data-parity evidence still missing

- User count is 23, but count equality does not prove password-hash equality.
- The requested SHA-256 aggregate of the sorted `_id|hashedPassword` projection remains **NON VÉRIFIÉ / BLOQUÉ**. A previous execution-control refusal prevented that operation; it has not been retried or routed through another method. No individual or aggregate password hash is shown or exported.
- Redis session continuity remains **NON VÉRIFIÉ**: source CT106 Redis 6.2.24 with AOF has 1,325 DB0 keys (171 with expiry); isolated CT116 Redis 7.4.12 with AOF has 12 DB0 keys (all with expiry). These global counts are not a session-only count, and no session restore/copy was performed.
- Session-signing secret equality, effective Secure-cookie behavior, and reconnect of an already authenticated WebSocket client remain **NON VÉRIFIÉ**.
- Agent 3 reported that the primary cookie defaults to `overleaf.sid`, SameSite=Lax, a five-day sliding expiry, and host-only scope when no cookie domain is set. The reviewed application code does not appear to read the Compose variable `OVERLEAF_SECURE_COOKIE`; effective Secure behavior therefore remains unverified.
- Generic Socket.IO WebSocket probes returned HTTP 502 via the CT106 frontend and public hostname; a direct Node WebSocket probe also failed. In contrast, the internal real-time health endpoint on port 3026 returned HTTP 200, and the internal Nginx config contains a `/socket.io` location with Upgrade headers pointing to loopback 3026. The exact 502 cause remains unresolved; no production Nginx or NPM configuration was edited.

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
| Timed Mongo restore                           |      Not measured | Complete; 1,719 documents, 0 failures                                |
| Timed filestore restore                       |              11 s | Complete; new isolated volume                                        |
| Filestore manifest comparison                 |      Not measured | Complete; 3,544/3,544, no differences                                |
| `smoke-isolated.sh`                           |      Not measured | Pass on earlier isolated stack only                                  |
| Application startup and smoke on timed pair   |           Not run | Timed Mongo needs a safe replica-set/application initialization plan |
| Source write freeze and final consistent dump |      Not measured | Required before any cutover                                          |
| NPM #50 propagation and production rollback   |           Not run | Forbidden without explicit owner GO                                  |

The arithmetic sum of the two PVE snapshots is **21 min 51 s**; this is not a cutover window. The full backup-to-restore-to-smoke-to-proxy-to-rollback window has not been measured. Do not publish an estimated migration SLA from these partial timings.

The successful smoke run used the earlier isolated application stack, not a new web instance on the two timed volumes. No new application container was started against the timed pair. The timed Mongo remains standalone, so application smoke on that exact pair is still **NON VÉRIFIÉ**.

## Rollback readiness

The manual NPM #50 routing rollback procedure is maintained separately in `deploy/migration/rollback-npm50.md`. It intentionally omits private IP addresses and refers to the protected pre-cutover NPM configuration for the exact CT106 origin. It has not been rehearsed against production. A proxy rollback does not reconcile writes accepted by CT116; freeze and data reconciliation are mandatory before restoring traffic to CT106.

## Accepted key-custody risk

**Séquestre indépendant : refusé par le propriétaire, risque accepté (clé unique sur OpenTerminal)**.

This is an explicitly accepted residual risk, not a completed independent escrow. Do not request or retry the Bitwarden step. No private age identity material is stored in this report, Git, Obsidian, or chat.

## CI and ownership

- PR #100 was merged into `ext-ce` at 22:09 UTC+04.
- PR #110 (the initial rollback/report documentation) was merged at 22:31 UTC+04.
- For PR #110, `docs` passed and `Application validation` failed on `git diff --check` because of trailing Markdown hard-break spaces on line 3 in each Agent 2 document; the owner noted this exact cause. A follow-up documentation-only patch removes those trailing spaces.
- Any remaining application-level validation failure after the documentation fix belongs to **Agent 1**; Agent 2 must not alter application code.
- The Yarn lockfile refresh check was skipped.
- Agent 3's remaining session, cookie, Redis, and WebSocket evidence is still required.

## Decision

**NO-GO** remains in force. Do not modify NPM #50, stop CT106, or cut over until all missing data, session-continuity, application-smoke, final-consistent-backup, full-window, and rollback proofs are resolved and the owner explicitly authorizes the operation.
