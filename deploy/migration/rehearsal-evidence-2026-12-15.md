# Agent 2 — continuation evidence (CT106 → CT116)

Updated: 2026-12-15 22:08 UTC+04
Verdict: **NO-GO**. This document records read-only evidence and uncompleted work; it does not authorize cutover.

## Matrix

| Workstream                                                  | Status                              | Result                                                                                                                           |
| ----------------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| A — Mongo provenance / coherent snapshot                    | **FAIL (point-in-time not proven)** | Historical dump time and options recovered; no oplog; counts reproduced.                                                         |
| B — authenticated A/B / cross-association / TTL by identity | **NOT RUN**                         | No browser tab was available; prior synthetic account activation/login incomplete.                                               |
| C1 — effective signing-secret equality                      | **NOT RUN / BLOCKED**               | Execution safety control denied inspection before invocation. No secret/fingerprint emitted.                                     |
| C2 — aggregate password parity                              | **NOT RUN / BLOCKED**               | Allow-listed in-memory compare was unavailable; prior shell attempt denied before invocation. No hash/digest emitted.            |
| D — fresh backup / new restore target                       | **NOT RUN / BLOCKED**               | backup-readonly.sh launch refused before invocation; no archive, volume, container, or restore created.                          |
| E — isolated rollback / reverse reconciliation              | **NOT RUN**                         | No forward sync, reverse sync, traffic switch, or rollback.                                                                      |
| F1 — pristine file manifest                                 | **PASS**                            | 3,544/3,544; missing=0; extra=0; content_different=0; 13,535 ms in prior revalidation.                                           |
| F2 — isolated smoke                                         | **PASS (health only)**              | web/Mailpit healthy, login=200, SMTP/UI checks, internal network and blocked egress; 2,152 ms. Not authenticated identity proof. |

## A — Mongo provenance and reproduced counts

### Facts

- Historical mongodump execution record: start **2026-12-14 18:34:13.745 UTC+04**, exit 0 at **18:34:15.460 UTC+04**. Database sharelatex, gzip/archive, encrypted through age, excludes tokens. No --oplog. CT106 tool version checked read-only: mongodump 100.20.1.
- Encrypted archive: 1,329,731 bytes; mtime 18:34:15.456 UTC+04; SHA-256 `9eb9d9b97936729fb76ca91db5eed0bec0c5a887838e522bae79d4ead3e76402`.
- tokens contained 30 documents and were excluded intentionally. Restored Mongo is the older standalone reference; current CT106 Mongo currently reports replica set overleaf primary. Current topology does not prove topology at dump time.
- Current CT106 read-only count scan: **2026-12-15 18:08:16.064–18:08:16.157Z**. CT116 scan: **18:08:17.944–18:08:18.044Z**. These are collection-by-collection scans, not snapshot transactions.

| Collection                  | CT106 live | CT116 restored | Difference |
| --------------------------- | ---------: | -------------: | ---------: |
| docs                        |        785 |            612 |       +173 |
| projectHistoryChunks        |        617 |            528 |        +89 |
| projectHistoryBlobs         |        109 |             89 |        +20 |
| projects                    |        107 |             87 |        +20 |
| projectAuditLogEntries      |        101 |             99 |         +2 |
| userAuditLogEntries         |        167 |            165 |         +2 |
| Other 36 common collections |      equal |          equal |          0 |
| **Total excluding tokens**  |  **2,025** |      **1,719** |   **+306** |

The earlier measurement 2,024 vs 1,719 (+305) is retained as a historical sample. Current CT106 has one additional projectAuditLogEntries document. Hypothesis: the hot dump predates some current source writes. Unknown: exact logical consistency instant and per-document provenance of the difference.

### Reproducible read-only collection query

Run against source and target by substituting the container name:

```bash
pct exec 106 -- docker exec sharelatex-mongo mongosh --quiet --eval '
const started=new Date();
const d=db.getSiblingDB("sharelatex");
const xs=d.getCollectionNames().filter(n=>n!=="system.profile" && n!=="tokens").sort();
let total=0, changed=[];
for (const n of xs) {
  const c=d.getCollection(n).countDocuments({});
  total+=c;
  if (["docs","projectHistoryChunks","projectHistoryBlobs","projects","projectAuditLogEntries","userAuditLogEntries"].includes(n)) changed.push(n+"="+c);
}
print("start="+started.toISOString());
for (const x of changed) print(x);
print("collections_excluding_tokens="+xs.length);
print("documents_excluding_tokens="+total);
print("end="+new Date().toISOString());'
```

Archive and pristine manifest checksums (CT116):

```bash
pct exec 116 -- bash -lc 'cd /opt/overleaf-migration/isolated-20261214 && sha256sum backup/sharelatex.archive.gz.age verify-runbook-pristine/source.sha256z verify-runbook-pristine/target.sha256z'
```

Both pristine manifest files have SHA-256 `e0f2c30986735582767cd90f47b686692c0c6a5b9831f98555197a240cef4476`.

### Interpretation and next snapshot plan

MongoDB's official mongodump documentation states that without --oplog writes during the dump can prevent a single-point-in-time result. It requires a full replica-set member dump for --oplog and explicitly disallows --db, --collection, --dumpDbUsersAndRoles and --query. The documentation does not list --excludeCollection as a standalone incompatible option; it is database-scoped, so a URI-based exclusion must be validated against the installed Database Tools version (100.20.1) before relying on it. The historical command is incompatible with --oplog because it uses --db; do not simply add --oplog. Reference: https://www.mongodb.com/docs/database-tools/mongodump/.

Read-only storage inspection found sharelatex_mongo_data, sharelatex_redis_data and sharelatex_data all on CT106 rootfs ext4 (/dev/mapper/pve-vm--106--disk--3); PVE also lists /srv/orion and /srv/atlas bind mounts. A single block snapshot could at best be crash-consistent across the co-located volumes, not an application transaction barrier. It was not attempted: a PVE operator must first establish that the authorized snapshot path does not freeze/pause CT106, since the current instruction forbids either. No snapshot/write/freeze occurred.

## B/C — authenticated identities, sessions, secrets

- browser_tabs returned no tabs and current_session_id=null. One prior synthetic registration email exists in Mailpit, but activation and authenticated login did not complete.
- No second account was activated. No A→A or B→B authenticated mapping, cross-association negative assertion, protected endpoint, or per-identity TTL before/after restore was run.
- No activation token was read, extracted, injected, or used by an alternate route.
- The effective signing-secret comparison and aggregate \_id+hashedPassword parity remain unexecuted. The exact missing permission is an execution path explicitly allow-listed to read effective secret inputs and the password-hash projection only in trusted memory, compare them without emitting values/digests, and return booleans only. The available shell invocation was denied before execution; no connector/route was used to bypass it.

## D/E — backup, target, rollback

- Candidate namespace agent2-fresh-20261215 is absent on CT116: no matching containers, no matching named volumes, and /opt/overleaf-migration/agent2-fresh-20261215 does not exist. This is an absence check, not a provisioned target.
- backup-readonly.sh was denied before invocation. No mongodump, tar, age encryption, mkdir, upload, read-back, archive, or restore began.
- Rollback/reverse reconciliation was not executed. A valid future isolated drill must start from a fresh restore, write only synthetic data on that target, preserve the pre-write restore unchanged, measure reverse reconciliation to a second isolated baseline, then verify Mongo counts/relationships, file manifests, and test-service health.

## File store and timings already established

- Pristine volume: 3,544/3,544, missing=0, extra=0, content_different=0. Prior verify-files.sh run took **13,535 ms**. Source and target pristine manifests match as above.
- Separate delta volume: 3,772 source files / 5,088 target entries, missing=0, content_different=0, **1,316 extras retained intentionally**. No deletion.
- Prior smoke-isolated.sh: **2,152 ms**; health/connectivity only.
- Earlier delta timings: baseline clone **3,386 ms**, tar-stream transfer **21,527 ms**, verification **12,783 ms**. These are not end-to-end backup/restore or rollback durations.

## Guardrails

CT106 production remains strictly read-only; no freeze, write, service change or restart. NPM #50, MCPHub, proxy, DNS, MCP URL, shared staging, and workflows/gates unchanged. No container, volume, backup, snapshot, or extra was deleted. Written owner GO remains required.

## Additional B-path check — 2026-12-15 22:16 UTC+04

The isolated synthetic stack on CT116 was revalidated read-only: web, MongoDB, Redis and Mailpit containers all report healthy. The CT116 host has no chromium/chromium-browser/google-chrome/firefox/playwright executable. The synthetic web container has no resolvable Playwright, playwright-core, Puppeteer, puppeteer-core or Cypress package. Browser tabs connector also returned an empty tab list. No package install was attempted.

Therefore the UI-driven normal activation flow cannot be completed in this environment without a controlled headless browser runner or browser session. The previous synthetic account's Mailpit activation message remains pending; no activation token was read or used. B remains **NOT RUN**.

## CT117 formatting and local checks — 2026-12-15 23:22–23:24 UTC+04

The work resumed from the existing PR branch at 9e3f9489154289afb1c4ae3df4073aa8041ff5b7. The existing shared checkout had unrelated local changes, so an isolated detached worktree was used at /srv/work/agent2-pr120-format. Agent 1's worktree and Agent 4's separate repository were not touched.

Exact commands:

```bash
corepack yarn install --immutable --mode=skip-build
corepack yarn prettier --check deploy/migration/README.md deploy/migration/preparation-report.md deploy/migration/rehearsal-evidence-2026-12-15.md
corepack yarn prettier --write deploy/migration/README.md deploy/migration/preparation-report.md deploy/migration/rehearsal-evidence-2026-12-15.md
corepack yarn prettier --check deploy/migration/README.md deploy/migration/preparation-report.md deploy/migration/rehearsal-evidence-2026-12-15.md
bash tools/check-local.sh origin/ext-ce
bash -n deploy/migration/*.sh
git diff --check
```

- Yarn 4.18.0 immutable install completed in 11.944 s with peer-dependency warnings; no lockfile update. PnP artifacts/cache were created only in the isolated worktree.
- Initial requested Prettier check failed on all three files. Prettier write touched only those files; final check passed: "All matched files use Prettier code style!"
- tools/check-local.sh was not present at PR HEAD 9e3f948. It was retrieved transiently from origin/ext-ce at 1297b0af1d992b56af06903a05fb79b1d2df43b1, copied into the isolated worktree, executed, then removed by an EXIT trap. No helper copy was committed.
- bash tools/check-local.sh origin/ext-ce completed with exit 0. Seven workflow YAML files validated; Node tests 9 passed / 0 failed; changed-file Prettier check accepted the four PR files. The script explicitly skipped workspace suites because WORKSPACE_CI_ONLY was not set. No application workspace suite pass is claimed. One non-fatal Git revision diagnostic ("fatal: Needed a single revision") appeared during the Node-test path, while the tests and overall script returned success.
- bash -n passed for all 8 migration shell scripts. git diff --check passed.
- Only README.md, preparation-report.md and this evidence file are modified tracked files. live-infrastructure-audit-2026-12-14.md is unchanged. The repository root README and Agent 1/4 files are unchanged.

## Migration script review and MongoDB compatibility

### Existing guards and limitations

- backup-readonly.sh: strict shell mode, umask 077, set +x, source/target state checks, capacity/quota preflight, age-encrypted output streams, remote SHA-256 read-back. The database export is database-scoped (sharelatex excluding tokens), with no --oplog; filestore uses a separate live tar. This is not a proven same-instant database/filestore backup. It also creates its output directory on CT116 and a remote folder. It was not run in this continuation.
- restore-isolated.sh: checks age identity file availability/mode, CT116 state, free space, an empty named filestore volume and healthy isolated Mongo. No --drop is used. It stages the restore helper and refuses a non-empty target. The helper is database-only and has no --oplogReplay path, so it is not qualified for a full replica-set archive.
- restore-mongo-from-stdin.sh: reads credentials via Docker secrets, checks that the target sharelatex database is empty, then restores the database-scoped gzip archive. It does not perform full-instance oplog replay.
- verify-files.sh: stores manifests privately and prints aggregate counts. It returns non-zero for missing files, extra files or changed content. The delta volume's 1,316 intentionally preserved extras are expected to fail strict set equality and must never be deleted to force a green result.
- smoke-isolated.sh: verifies web/Mailpit health, internal login, SMTP/UI reachability, internal network and blocked external egress. It reports direct /register HTTP code but does not assert an application-level 403; previous direct internal tests returned 200. This is not authenticated A/B evidence.
- smoke-staging-proxy.sh: read-only check for staging Proxy Host #90 only (login 200, register 403); it was not run and does not inspect/change NPM #50.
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

## Preserved file and Mongo evidence with timestamps

- Pristine filestore: 3,544/3,544, missing=0, extra=0, content_different=0. Stable manifest timestamps 2026-12-15 20:09:40–20:09:41 UTC+04. Both manifest SHA-256 values match: e0f2c30986735582767cd90f47b686692c0c6a5b9831f98555197a240cef4476. The previous verify-files.sh run took 13,535 ms. Not rerun in this continuation.
- Separate delta filestore: 3,772 source / 5,088 target, missing=0, content_different=0, 1,316 extras deliberately retained. Delta manifest timestamps approximately 2026-12-15 19:20:33–19:20:34 UTC+04. No deletion.
- Mongo count scan source: 2026-12-15 22:08:16.064–22:08:16.157 UTC+04; restored target: 22:08:17.944–22:08:18.044 UTC+04. Counts excluding tokens: 2,025 vs 1,719 (+306). The six differences remain docs +173, projectHistoryChunks +89, projectHistoryBlobs +20, projects +20, projectAuditLogEntries +2, userAuditLogEntries +2. This was two collection-by-collection scans, not a transaction snapshot.

## Blockers — authorized means and required PASS evidence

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

## Final CT117 reformat and exact CI formatter reproduction — 2026-12-15 23:37 UTC+04

The branch was synced to remote PR HEAD bd430e38eae824aafc1331977f10726ac62796d9. With the PnP runtime loaded, Prettier 3.7.4 rewrote only the three requested files, then the requested check passed:

```bash
corepack yarn prettier --write deploy/migration/README.md deploy/migration/preparation-report.md deploy/migration/rehearsal-evidence-2026-12-15.md
corepack yarn prettier --check deploy/migration/README.md deploy/migration/preparation-report.md deploy/migration/rehearsal-evidence-2026-12-15.md
```

The exact changed-file CI formatter was reproduced on CT117 using the same PR event comparison:

```bash
GITHUB_EVENT_NAME=pull_request
GITHUB_BASE_SHA=5dbb56d136f8342daa215299f92380a534675525
GITHUB_EVENT_BEFORE=bd430e38eae824aafc1331977f10726ac62796d9
node tools/check-changed-format.mjs
```

Result: PASS, Prettier accepted the four migration files selected by the local PR-base comparison. This corrected the earlier local-check discrepancy.

Then:

```bash
bash tools/check-local.sh origin/ext-ce
bash -n deploy/migration/*.sh
git diff --check
```

Results: PASS (exit 0), 7 workflow YAML files validated, 9 Node tests passed / 0 failed, 4 changed files pass formatting, all 8 migration shell scripts pass bash -n, git diff --check passes. Workspace suites remain explicitly skipped because WORKSPACE_CI_ONLY was not set. A non-fatal "fatal: Needed a single revision" diagnostic appears in the negative Git-revision test, while all 9 tests and overall script return success.

### GitHub Actions status distinction

Run 49628448573 on prior HEAD bd430e38eae824aafc1331977f10726ac62796d9: docs job SUCCESS; Static checks FAILURE at "Check formatting of changed files only"; Web and Service unit test jobs were still in progress at the last poll; lockfile refresh SKIPPED. The failed CI log reported root README plus the three migration docs as Prettier warnings. Root README is Agent 4's responsibility and was not touched. The three migration docs were reformatted afterward and the equivalent changed-file formatter now passes locally. A new pushed commit must produce a new GitHub Actions result; the old CI failure is not retroactively cleared and no fresh remote result is claimed here.

## Latest GitHub Actions result after LF normalization — 2026-12-15 23:44 UTC+04

Run 49630543861 tested HEAD e5d7ddda8e3dffafbb1e6a1a3d2baee753722155:

- docs job: SUCCESS.
- Static checks job: FAILURE only at changed-file Prettier. Its log lists only root README.md as a formatting warning; the three migration documents are no longer listed as failing.
- Root README.md is owned by Agent 4 and was not changed by Agent 2. Its formatting is the remaining CI blocker outside this task's file scope.
- Web and Service unit tests were still in progress at last poll; do not claim a result. Yarn lockfile refresh was skipped.
- CT117 exact requested Prettier check and exact CI formatter reproduction both pass for the three Agent2 documents (the local PR comparison selects four migration files). Local check-local, shell syntax and diff checks also pass.
