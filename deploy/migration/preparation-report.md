# Overleaf migration — preparation report

Updated: 2026-12-15 — Agent 3 synthetic-stack checkpoint integrated (UTC+04; exact capture time not supplied)

Overall verdict: **NO-GO**

## Scope and guardrails

- This report covers Agent 2 infrastructure, backup/restore and migration-readiness evidence only.
- CT106 production, NPM Proxy Host #50, production routes, bridge/MCP path and shared staging are outside the authorized change scope and remain untouched by this update.
- No production freeze, final import, cutover, rollback, CT106 stop, PVE reboot, or deletion of containers, volumes, data, backups or snapshots has been performed.
- No Agent 1 application file was changed. This PR update is documentation-only.
- No credentials, cookie values, password hashes, age private-key material, dumps or environment values are recorded here.

## Agent 3 synthetic-stack checkpoint — 2026-12-15 (UTC+04)

The checkpoint concerns a **separate independent synthetic stack on CT116**, not the shared staging stack and not CT106 production.

### Evidence reported by Agent 3

- MongoDB 8, Redis 7.4, Overleaf and Mailpit were healthy.
- Three new dedicated volumes were used. Docker networks were internal with no external egress. The stack used synthetic secrets; no production credential was used or copied.
- The application returned a signed overleaf.sid cookie with Secure, HttpOnly and SameSite=Lax. An anonymous HTTP cookie round-trip returned **200**.
- Synthetic Redis contained **10 sessions; 10/10 had positive TTLs**.
- Version-correct Socket.IO 0.9 handshake returned **HTTP 200** and WebSocket upgrade returned **HTTP 101**. This proves transport establishment only.

### Explicit authentication and secret limits

- Account activation: **NOT VERIFIED**.
- Authenticated login: **NOT VERIFIED**.
- Authenticated protected-route/session authorization: **NOT VERIFIED**.
- Authenticated Socket.IO identity or authenticated socket event: **NOT VERIFIED**.
- Effective session-signing secret equality between CT106 and CT116: **NOT COMPARED / NOT VERIFIED**.
- Production Redis session restore and authenticated-session continuity across cutover: **NOT VERIFIED**.

The signed Secure cookie and anonymous HTTP 200 must not be described as proof of authenticated identity. Socket.IO 200/101 proves only the protocol transport, not an authenticated socket. The synthetic Redis TTL check is not proof that CT106 user sessions can be restored. This checkpoint does not authorize importing data, freezing production writes, exposing the synthetic stack, or changing any shared service.

## Backup, restore and data-coherence status

### Backup evidence already completed

- CT106 and CT116 PVE snapshots completed. Archive integrity checks (zstd, tar/catalog) passed. Recorded snapshot durations: **CT106 20 min 27 s**, **CT116 1 min 24 s**.
- Encrypted logical Mongo and filestore archives were uploaded off-host and read back with matching archive checksums.
- Earlier hot logical dump timings: Mongo-to-age approximately **2 s**; filestore tar+gzip-to-age approximately **38 s**. These were hot reads, not a production write freeze.

**Status:** historical backup evidence **PASS**. There is no post-freeze final backup; a coherent final consistency point is still required after explicit owner authorization.

### Restore and filestore coherence

- An isolated Mongo restore completed without --drop: **1,719 documents restored, 0 failures**. Encrypted stream plus restore pipeline measured approximately **4.58 s** (not a pure mongorestore timer).
- A new empty timed filestore volume was restored directly from the encrypted stream, without a plaintext intermediate file. Restore took approximately **11.6 s**.
- SHA-256 manifest comparison took approximately **4.65 s**: **3,544 source files, 3,544 target files, 0 missing, 0 extra, 0 content differences** at that comparison point.
- A later boot-clone comparison found one runtime .log file changed after application start. No user-file name or content was recorded. Historic manifest equality is not a continuous or atomic comparison against the live production filestore.
- The requested sorted \_id plus hashedPassword aggregate remains **NOT VERIFIED / BLOCKED** and has not been retried through another method. No password hash was exported.

**Status:** isolated Mongo restore and point-in-time filestore restore/manifest check **PASS**. Current source parity and final frozen-pair application acceptance remain **NOT VERIFIED**.

### Delta sync

No delta filestore sync was executed and no delta-sync duration is available. There has been no authorized write freeze or final consistent capture. Delta sync remains **NOT RUN / NOT MEASURED**; do not start a sync, freeze or import without explicit owner approval.

## Synthetic and prior smoke evidence — interpretation

- Earlier Agent 2 isolated-stack smoke took approximately **1.89 s** and checked basic service health, anonymous login HTTP 200, Mailpit/SMTP reachability and internal network/egress behavior.
- Agent 3's 2026-12-15 synthetic stack adds healthy services, an anonymous signed-cookie round-trip, 10/10 synthetic Redis TTLs and Socket.IO 200/101. Its checkpoint was **not timed**.
- Neither smoke proves account activation, authenticated login, authorization to a protected resource, authenticated socket identity, a production user's existing session, or continuity after cutover.
- Application acceptance on a final frozen Mongo-plus-filestore pair remains **NOT VERIFIED**.

## Compile, cutover and rollback

| Area                        | Evidence                                                                                                 | Status                                                                                                  |
| --------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| LaTeX / Overleaf compile    | No project compile executed; CLSI sandbox readiness has not been accepted as proven.                     | **NOT RUN / NOT VERIFIED**. Require a validated isolated compile sandbox and approved synthetic fixture. |
| Production cutover          | No production freeze, final import, NPM #50 edit, production routing change or CT106 stop.               | **NOT RUN / NO AUTHORIZATION**.                                                                         |
| Proxy rollback              | Manual procedure exists in deploy/migration/rollback-npm50.md.                                           | **PROCEDURE ONLY; NOT REHEARSED**.                                                                      |
| Reverse data reconciliation | No reverse sync or reconciliation drill. A proxy flip alone does not reconcile writes accepted by CT116. | **NOT RUN / NOT VERIFIED**.                                                                              |
| Timed rollback              | No rollback drill or end-to-end migration window measured.                                               | **NOT RUN / NOT MEASURED**.                                                                             |

The arithmetic sum of the two PVE snapshots is **21 min 51 s**; it is not a cutover window. The full sequence — final backup, delta sync, restore/start, application acceptance, cutover, reverse reconciliation and rollback — has not been rehearsed or timed. No migration SLA or rollback duration can be claimed.

## Other known readiness gaps and accepted risks

- Session-signing secret equality between CT106 and the intended CT116 target has not been checked. Effective production-session validity and Redis session continuity remain unproven.
- The production/shared-runtime session key counts observed in earlier audits are not parity evidence. Agent 3's 10 synthetic sessions are separate test data.
- The independent age-key escrow was explicitly refused by the owner; the accepted residual risk is a single private-key copy on OpenTerminal. Do not request or retry the escrow step.
- No approved immutable Agent 1 GHCR image digest is recorded here.

## CI and ownership — checkpoint 2026-12-15

- PR #120 remains **OPEN** against ext-ce; branch: deploy/agent2-readiness-refresh-20261214-2242.
- Application validation run **#469 / 49375201140** tested the pre-documentation HEAD **2b74b4b6e131a11003048790e8145ec44f40957c** and failed at step 25, “Run allow-listed workspace unit tests”. Steps 1–24 passed.
- The run #469 job log reports failures in SubscriptionLocator, TemplatesController, TemplatesManager, ArchiveManager, UserAuditLogHandler, UserRegistrationHandler, Features and LaunchpadController. These are application/unit-test failures owned by **Agent 1**; Agent 2 did not alter application files.
- Documentation workflow **49375201054** on the pre-documentation checkpoint was **SUCCESS**. The Yarn lockfile refresh check was **SKIPPED**.
- The documentation-only report update committed as **7ce0c06557ba0c10082cc45d44e915c62a159533** triggered a new Application validation run **49537628463**. At the last poll it was **IN PROGRESS**: steps 1–8 passed and step 9 (Install locked dependencies) was still running. This is not a pass and no final result is asserted here. The corresponding docs workflow **49537628502** completed **SUCCESS**; Yarn lockfile refresh was **SKIPPED**.
- No successful Application validation gate has been established for the updated PR head in this checkpoint. Do not publish/select an image until Agent 1 supplies a green exact-commit gate and an approved immutable digest.
- Agent 5's review comment reports that the baseline ext-ce run also failed on overlapping application suites and does not identify evidence that the deploy-only PR #120 changes caused these test failures. This context does not convert a failed or pending gate to a pass.
- A documentation-only amendment to this section will trigger another validation run; its result must be checked on the resulting commit rather than inferred from the preceding run.

## Live infrastructure audit — 2026-12-14 23:37 UTC+04

See deploy/migration/live-infrastructure-audit-2026-12-14.md for the dated detailed audit.

- At that checkpoint, PVE reported CT106 production, CT116 shared staging and CT110 NPM running. CT106 ShareLaTeX, MongoDB, Redis and MCP auth bridge were running; Mongo ping and Redis PONG passed. CT106 rootfs was approximately 85% used with about 16 GiB free.
- NPM #90 remained private, HTTPS-only, WebSocket-enabled, noindex and blocked /register (HTTP 403). NPM #50 remained on its existing CT106 origin with the existing bridge route; no NPM configuration was edited.
- Mongo replica-set primary, authenticated Redis PONG and Mailpit API/SMTP checks passed on the previously audited Agent 2 boot, migration and shared staging stacks. A Mongo aggregate count without the required database credentials was not completed; no live account/project count is asserted.
- The previous audit's filestore counts came from different captures/timestamps; they were not an atomic comparison against live production. A new coherent capture under an owner-authorized freeze remains necessary.
- The eight migration scripts passed local bash syntax checks; the PR workflow's ShellCheck step passed. The rollback checklist remains manual and unexecuted.

## Guardrails reaffirmed

- No production freeze, final import, restore over existing data or delta sync was started.
- No CT106 production, NPM #50, production route, bridge/MCP path or shared staging configuration was changed for this update.
- The independent synthetic CT116 stack is not a substitute for shared-staging acceptance or production identity validation.
- PR #120 remains open. This update changes only deploy/migration/preparation-report.md.

## Decision

**NO-GO** remains in force. Do not change NPM #50, stop CT106, publish the synthetic stack, freeze production writes, import data, or cut over until application CI, final backup/restore coherence, delta sync, compile acceptance, identity/session continuity, full-window timing and reverse reconciliation/rollback evidence are complete and the owner explicitly authorizes the operation.

## Agent 2 continuation evidence matrix — 2026-12-15

The continuation results, exact read-only Mongo count command, per-collection table, historical dump provenance, archive/manifest SHA-256 values, durations, safety refusals, and next-step requirements are recorded in [rehearsal-evidence-2026-12-15.md](./rehearsal-evidence-2026-12-15.md).

Current source-vs-restore count excluding tokens: **2,025 vs 1,719 (+306)** across 42 common collections. Six collections differ; the prior +305 observation is retained as a previous timestamped sample. The historical dump used sharelatex database selection plus tokens exclusion and had no --oplog; do not claim a consistent transaction instant.

**A: FAIL** (coherent logical point not proven). **B: NOT RUN** (no browser; A/B activation/auth unavailable). **C signing secret: NOT RUN / BLOCKED** (no allow-listed boolean-only runtime comparator). **C password parity: NOT RUN / BLOCKED** (no allow-listed in-memory hash projection comparator). **D fresh backup/restore: NOT RUN / BLOCKED** (backup-readonly.sh refused before invocation; target absent). **E rollback/reverse sync: NOT RUN**. **F pristine file manifest: PASS** (3,544/3,544; 13,535 ms). **F isolated smoke: PASS for health only** (2,152 ms).

CT106, NPM #50, MCPHub, proxy, DNS, MCP URL, shared staging, workflows/gates remain untouched. No source freeze, write, restart, or deletion occurred. NO-GO remains.

### B-path environment check — 2026-12-15 22:16 UTC+04

The dedicated synthetic CT116 stack remains healthy (web, MongoDB, Redis and Mailpit). No Chromium/Firefox/Playwright executable is available on the CT116 host; the web container has no Playwright, Puppeteer or Cypress package. No package was installed. No browser tab is currently available. Normal UI activation and authenticated A/B checks remain **NOT RUN** pending a controlled browser runner/session. No activation token was extracted or used.

## Agent 2 CT117 local validation — 2026-12-15 23:24 UTC+04

- Worktree: `/srv/work/agent2-pr120-format`, detached from the existing PR branch at `9e3f9489154289afb1c4ae3df4073aa8041ff5b7`. The existing `/srv/work/overleaf-cep` checkout and Agent 4 worktree were left untouched. No new PR or workflow change.
- `corepack yarn install --immutable --mode=skip-build`: PASS (Yarn 4.18.0, 11.944 s; peer-dependency warnings only; no lockfile update).
- Requested Prettier `--check`: initially failed on the three requested Markdown files; `--write` was applied only to `deploy/migration/README.md`, `preparation-report.md`, and `rehearsal-evidence-2026-12-15.md`; repeated `--check` passed.
- `bash tools/check-local.sh origin/ext-ce`: PASS, exit 0. `tools/check-local.sh` is absent from the PR HEAD and was supplied transiently from the fetched `origin/ext-ce` tree, then removed. Seven workflow YAML files validated; Node tests 9/9 passed; changed-file formatting check passed (four PR files). Workspace suites were skipped by the script because `WORKSPACE_CI_ONLY` was not set; no application workspace suite is claimed.
- `bash -n deploy/migration/*.sh`: PASS for all 8 migration shell scripts. `git diff --check`: PASS.
- Only the three requested Markdown files are modified in the isolated PR worktree. The fourth migration file `live-infrastructure-audit-2026-12-14.md`, root README, Agent 1 files and Agent 4 files were not edited.

### Current migration matrix

| Item                                       | Status                        | Evidence / next requirement                                                                                                             |
| ------------------------------------------ | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Documentation Prettier                     | **PASS**                      | Three requested Markdown files on CT117.                                                                                                |
| `check-local.sh origin/ext-ce`             | **PASS**                      | Exit 0; 7 YAML validations, 9/9 Node tests, changed-file Prettier. Workspace tests explicitly skipped.                                  |
| Migration shell syntax                     | **PASS**                      | `bash -n` on 8 scripts.                                                                                                                 |
| Pristine filestore                         | **PASS (existing evidence)**  | 3,544/3,544 at 2026-12-15 20:09:40 UTC+04 manifest timestamp; missing=0, extra=0, content differences=0. Not rerun.                     |
| Delta filestore                            | **PASS with retained extras** | 3,772 source / 5,088 target, missing=0, content differences=0, 1,316 extras retained; strict equality still returns non-zero on extras. |
| Mongo current comparison                   | **FAIL / not reconciled**     | 2,025 vs 1,719, delta +306; 2026-12-15 22:08:16–22:08:18 UTC+04 scans; six collections differ.                                          |
| Mongo coherent capture method              | **NOT PROVEN**                | Current hot dump lacks oplog; see evidence document.                                                                                    |
| Authenticated A/B and per-identity TTL     | **NOT RUN**                   | Controlled browser runner and normal Mailpit activation required.                                                                       |
| Redis authenticated-session continuity     | **NOT RUN**                   | Dedicated isolated Redis + authenticated A/B checkpoint/restore test required.                                                          |
| Password parity                            | **NOT RUN / BLOCKED**         | Explicit allow-listed in-memory comparator, boolean-only output required.                                                               |
| Effective signing-secret equality          | **NOT RUN / BLOCKED**         | Explicit allow-listed runtime secret comparator, constant-time boolean-only output required.                                            |
| Fresh backup / virgin restore              | **NOT RUN**                   | Do not relaunch the refused backup; explicit allow-list and empty isolated target required.                                             |
| Isolated rollback / reverse reconciliation | **NOT RUN**                   | Two isolated copies, synthetic forward writes, reverse sync and post-rollback validation required.                                      |

**NO-GO** remains. No CT106 freeze, snapshot, write, service restart or configuration change was made. NPM #50, MCPHub, proxy, DNS, MCP URL, shared staging, workflows/gates remain unchanged.

### Capture consistency and blocked-proof prerequisites

The historical dump is a hot database-scoped export without --oplog; it cannot be treated as a coherent cross-service snapshot. A compatible future database method is a full replica-set archive using mongodump --oplog --archive --gzip and an isolated restore with mongorestore --oplogReplay, then an app-only sharelatex dump with the 30 transient tokens excluded from the static restored point. The current task does not authorize any CT106 snapshot, freeze or pause. A live filestore tar with pre/post SHA-256 manifests can show bounded stability only, not atomic Mongo/filestore consistency. No such capture was attempted.

The exact required means and PASS evidence for authenticated A/B, per-identity TTL/Redis continuity, signing-secret equality, password parity, fresh backup, virgin restore and reverse reconciliation are tabulated in rehearsal-evidence-2026-12-15.md. These remain NOT RUN/BLOCKED; the refused backup was not relaunched and no alternative secret/password route was attempted.

### Final CT117 formatting / local validation — 2026-12-15 23:37 UTC+04

After syncing to PR HEAD bd430e38eae824aafc1331977f10726ac62796d9, the three requested migration Markdown files were reformatted with Prettier 3.7.4 and passed the exact requested --check command. The GitHub CI formatter script was also reproduced with pull_request event variables (base 5dbb56d136f8342daa215299f92380a534675525) and passed against the four PR migration files.

The previous GitHub Actions run 49628448573 had reported a Static checks formatting failure on its then-tested commit bd430e38, while the docs job succeeded and Web/Service unit test jobs remained in progress at last poll. The old CI log included a root README warning, which belongs to Agent 4 and was not edited here. The three migration files were reformatted; the newly published commit triggers a fresh CI run, whose result must be checked separately. Do not treat the previous failed check as green or infer a new CI pass from the local reproduction.

Latest local command outcomes:

- Requested Prettier --check: PASS on README.md, preparation-report.md and rehearsal-evidence-2026-12-15.md.
- Exact CI changed-file formatter reproduction: PASS (four migration files in local PR-base comparison).
- bash tools/check-local.sh origin/ext-ce: PASS, exit 0; seven workflow YAML validations, nine Node tests passed, changed-file Prettier passed. Workspace unit tests are skipped unless WORKSPACE_CI_ONLY is supplied; none are claimed.
- bash -n deploy/migration/\*.sh: PASS (8 scripts).
- git diff --check: PASS.
- tools/check-local.sh was supplied transiently from origin/ext-ce and removed; it is not part of PR files.
- Root README and the fourth migration file live-infrastructure-audit-2026-12-14.md remain unchanged. Agent 1/4 files remain untouched.

### CI status after LF normalization — 2026-12-15 23:44 UTC+04

Run 49630543861 on HEAD e5d7ddda8e3dffafbb1e6a1a3d2baee753722155:

- docs: SUCCESS.
- Static checks: FAILURE only at "Check formatting of changed files only". The failed job log now lists only root README.md as a Prettier warning. None of the three Agent 2 migration Markdown files is warned after the LF-normalized commit.
- Root README.md belongs to Agent 4 and was deliberately not modified. It is the remaining external formatting blocker; hand off that one file to Agent 4.
- Web and Service unit test jobs were still in progress at the last poll; no result is inferred. Lockfile refresh was skipped.
- CT117 local Prettier and exact changed-file formatter checks pass for the requested migration files. Full GitHub Static checks do not pass because root README.md remains out of scope for Agent 2.
