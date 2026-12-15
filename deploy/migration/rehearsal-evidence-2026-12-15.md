- smoke-isolated.sh: verifies web/Mailpit health, internal login, Mailpit SMTP/UI, network internal flag and external egress block. It reports direct /register HTTP code but does not assert an application-level 403; previous direct internal tests returned 200. This is not authenticated A/B evidence.
- smoke-staging-proxy.sh: read-only checks NPM staging Proxy Host #90 only (login 200, register 403); it was not run in this continuation and does not inspect/change NPM #50.
- cutover-plan.sh: inert manual checklist; no API call, proxy route edit, traffic switch or production action.
- verify-escrow.sh: not executed. It contains a fixed SHA-256 comparator for a private age identity file; treat it as requiring security review before reuse. No fingerprint value is repeated here.
- No migration script was executed against CT106 or CT116 during this continuation; this was a static source review.

### MongoDB command compatibility

- Installed CT106 Database Tools: mongodump 100.20.1, checked read-only.
- Historical dump: --db sharelatex --excludeCollection=tokens --gzip --archive, 2026-12-14 18:34:13.745–18:34:15.460 UTC+04, exit 0. No --oplog.
- MongoDB documents that a dump taken while writes occur without --oplog may not represent one point in time. --oplog is a full replica-set member dump and is incompatible with --db, --collection, --dumpDbUsersAndRoles, and --query. The docs do not list --excludeCollection as a standalone prohibited option; it must be scoped to a database using --db or a URI, so confirm the exact Database Tools 100.20.1 URI syntax before applying it.
- Therefore the historical command cannot simply add --oplog because it explicitly selects --db sharelatex.
- Reference: https://www.mongodb.com/docs/database-tools/mongodump/.

### Proposed coherent capture protocol — NOT EXECUTED

**Database consistency, while CT106 remains online and read-only:**

1. Read-only preflight: verify replica-set name and member role, Database Tools version, and remaining oplog window. Confirm the full dump can complete within the retained oplog window.
2. On the authorised read path, create a full replica-set archive using mongodump --oplog --archive --gzip without --db, --collection, --query, or other scope-limiting options. Stream directly into age encryption. This full archive includes the transient tokens collection.
3. Restore the full archive into a new isolated temporary Mongo with mongorestore --oplogReplay. Do not reuse the existing database-only restore helper; it has no --oplogReplay path and is not qualified for a full-instance archive.
4. From that static restored point, create the app-only sharelatex archive with --db sharelatex --excludeCollection=tokens. This preserves the historical exclusion after the oplog replay, without limiting the oplog capture itself.
5. Record replica-set facts, oplog-window bounds, tool versions, start/end timestamps, archive size/checksum, age/gzip integrity, restore exit status, and database/collection totals. Never print credentials, connection URI, session details, or data rows.

**Cross-service Mongo/Redis/filestore consistency:**

CT106's Mongo, Redis and filestore Docker volumes are all located on the same CT106 rootfs ext4 device. A whole-CT storage image is the only identified mechanism that could place those co-located volumes at one block-level capture point. PVE documentation describes vzdump as using snapshots for running containers, but the current owner instruction explicitly forbids any CT106 snapshot, freeze or pause. Consequently this operation was not attempted and is not authorised here. A PVE operator must establish the exact storage/backup mode and whether it pauses/freezes the guest before it can be proposed for owner approval.

Under the present strict no-snapshot/no-freeze boundary, a live read-only filestore tar bracketed by SHA-256 manifests taken immediately before and after the tar can establish only bounded file stability during that interval. Matching manifests do not make the file archive atomic with Mongo/Redis. If the manifests differ, reject the candidate and keep NO-GO. A cross-service transactional snapshot cannot be claimed under today's constraints.

PVE reference: https://pve.proxmox.com/pve-docs/pve-admin-guide.html.

### Preserved file and Mongo evidence with timestamps

- Pristine filestore: 3,544/3,544, missing=0, extra=0, content_different=0. Stable manifest timestamps 2026-12-15 20:09:40–20:09:41 UTC+04. Both manifest SHA-256 values match: e0f2c30986735582767cd90f47b686692c0c6a5b9831f98555197a240cef4476. The previous verify-files.sh run took 13,535 ms. Not rerun in this continuation.
- Separate delta filestore: 3,772 source / 5,088 target, missing=0, content_different=0, 1,316 extras deliberately retained. Delta manifest timestamps approximately 2026-12-15 19:20:33–19:20:34 UTC+04. No deletion.
- Mongo count scan source: 2026-12-15 22:08:16.064–22:08:16.157 UTC+04; restored target: 22:08:17.944–22:08:18.044 UTC+04. Counts excluding tokens: 2,025 vs 1,719 (+306). The six differences remain docs +173, projectHistoryChunks +89, projectHistoryBlobs +20, projects +20, projectAuditLogEntries +2, userAuditLogEntries +2. This was two collection-by-collection scans, not a transaction snapshot.

### Blockers — authorized means and required PASS evidence

| Blocker                                        | Authorized means required                                                                                                                                                                       | Evidence required for PASS                                                                                                                                                                                               |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authenticated A/B                              | Controlled Playwright/Cypress browser runner on isolated QA, or an explicitly provided browser session. Normal UI/mail activation only; no token extraction or direct activation route.         | Two activated synthetic accounts, separate cookie jars, protected endpoint confirms each account's own identity, cross-association tests fail closed, logout/relogin, server-side boolean assertions only.               |
| Authenticated Redis session continuity and TTL | Dedicated isolated Redis explicitly bound to test app; test must refuse to start if endpoint/port resolves to shared 6379.                                                                      | A-to-A and B-to-B before/after restore, no cross-association, per-identity TTL values within expected expiry/renewal bounds, and protected endpoint success. IDs, keys, values, cookies and payloads stay out of output. |
| Effective session-signing secret               | Explicitly allow-listed secure comparator that can read effective runtime settings of both isolated test instances, compare in memory (constant-time), and emit only PASS/FAIL.                 | Boolean comparison result plus cookie attribute policy; no secret, fingerprint, or derived digest.                                                                                                                       |
| Aggregate password parity                      | Explicitly allow-listed trusted in-memory comparator with source/target DB read permission, comparing sorted identity/hash pairs only in memory.                                                | One boolean PASS/FAIL; no hash, digest, user identifier, row or account detail in stdout/logs.                                                                                                                           |
| Fresh backup                                   | Safety-control allow-list for the exact backup-readonly.sh invocation on PVE with owner-approved read-only CT106 source and protected CT116/off-site destinations. Do not retry until approved. | Start/end timestamps, archive sizes, SHA-256 local/remote read-back, age/gzip integrity, source tool/version/replica-set facts and oplog window if applicable.                                                           |
| Virgin restore                                 | New isolated Compose project, new empty named Mongo/filestore volumes, internal-only network, and a reviewed restore helper matching the full-oplog or filtered database archive format.        | Empty-target preflight, restore status/counts/indexes/collections, pristine file manifest/checksums, service health, and no --drop.                                                                                      |
| Isolated rollback/reverse reconciliation       | Explicit permission to write only into two dedicated isolated copies; synthetic fixture and reviewed reversible reverse-sync mechanism.                                                         | Timings per step, post-reconciliation Mongo counts/relationships, file manifest, and test-service endpoint health. No production proxy/traffic operation.                                                                |

No blocker above was executed in this continuation. No alternate secret/password comparison path was attempted, the refused backup was not relaunched, and no CT106 snapshot/freeze/write/restart or production routing action occurred.
