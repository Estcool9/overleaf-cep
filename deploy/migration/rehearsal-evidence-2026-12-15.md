# Agent 2 — continuation evidence (CT106 → CT116)
Updated: 2026-12-15 22:08 UTC+04
Verdict: **NO-GO**. This document records read-only evidence and uncompleted work; it does not authorize cutover.

## Matrix

| Workstream | Status | Result |
| --- | --- | --- |
| A — Mongo provenance / coherent snapshot | **FAIL (point-in-time not proven)** | Historical dump time and options recovered; no oplog; counts reproduced. |
| B — authenticated A/B / cross-association / TTL by identity | **NOT RUN** | No browser tab was available; prior synthetic account activation/login incomplete. |
| C1 — effective signing-secret equality | **NOT RUN / BLOCKED** | Execution safety control denied inspection before invocation. No secret/fingerprint emitted. |
| C2 — aggregate password parity | **NOT RUN / BLOCKED** | Allow-listed in-memory compare was unavailable; prior shell attempt denied before invocation. No hash/digest emitted. |
| D — fresh backup / new restore target | **NOT RUN / BLOCKED** | backup-readonly.sh launch refused before invocation; no archive, volume, container, or restore created. |
| E — isolated rollback / reverse reconciliation | **NOT RUN** | No forward sync, reverse sync, traffic switch, or rollback. |
| F1 — pristine file manifest | **PASS** | 3,544/3,544; missing=0; extra=0; content_different=0; 13,535 ms in prior revalidation. |
| F2 — isolated smoke | **PASS (health only)** | web/Mailpit healthy, login=200, SMTP/UI checks, internal network and blocked egress; 2,152 ms. Not authenticated identity proof. |

## A — Mongo provenance and reproduced counts

### Facts
- Historical mongodump execution record: start **2026-12-14 18:34:13.745 UTC+04**, exit 0 at **18:34:15.460 UTC+04**. Database sharelatex, gzip/archive, encrypted through age, excludes tokens. No --oplog. CT106 tool version checked read-only: mongodump 100.20.1.
- Encrypted archive: 1,329,731 bytes; mtime 18:34:15.456 UTC+04; SHA-256 `9eb9d9b97936729fb76ca91db5eed0bec0c5a887838e522bae79d4ead3e76402`.
- tokens contained 30 documents and were excluded intentionally. Restored Mongo is the older standalone reference; current CT106 Mongo currently reports replica set overleaf primary. Current topology does not prove topology at dump time.
- Current CT106 read-only count scan: **2026-12-15 18:08:16.064–18:08:16.157Z**. CT116 scan: **18:08:17.944–18:08:18.044Z**. These are collection-by-collection scans, not snapshot transactions.

| Collection | CT106 live | CT116 restored | Difference |
| --- | ---: | ---: | ---: |
| docs | 785 | 612 | +173 |
| projectHistoryChunks | 617 | 528 | +89 |
| projectHistoryBlobs | 109 | 89 | +20 |
| projects | 107 | 87 | +20 |
| projectAuditLogEntries | 101 | 99 | +2 |
| userAuditLogEntries | 167 | 165 | +2 |
| Other 36 common collections | equal | equal | 0 |
| **Total excluding tokens** | **2,025** | **1,719** | **+306** |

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
- The effective signing-secret comparison and aggregate _id+hashedPassword parity remain unexecuted. The exact missing permission is an execution path explicitly allow-listed to read effective secret inputs and the password-hash projection only in trusted memory, compare them without emitting values/digests, and return booleans only. The available shell invocation was denied before execution; no connector/route was used to bypass it.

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
