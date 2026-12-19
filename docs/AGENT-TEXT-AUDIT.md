# Agent-facing text audit and context ablation pre-registration

**Audited tree:** `ext-ce` at `997b3e240d82c7e6b4f70086ab920828068a426b` (snapshot 2026-12-19). Byte counts below are from that immutable base tree, before this change. Inventory includes all tracked Markdown/rule-like files in the repository (96 Markdown files); generated dependency/vendor trees are excluded.

## Findings and scope

- 96 tracked Markdown files were inventoried. There were **no** `.mdc`/`.rules` files, Cursor rules, checked-in agent skills, Copilot instruction files, or nested `AGENTS.md` files.
- The only auto-discovered instruction file was root `AGENTS.md` (2,683 bytes). The on-demand agent reference files were `docs/agents/DEVBOX.md`, `PLAYBOOKS.md`, `ROLES.md`, and `TASKS.md`. The agent issue template was also reviewed.
- Technical READMEs, deployment runbooks, legal/community policies and test fixtures are inventoried below, but are not global agent instructions. They remain task-specific and are not added to the root prompt.
- Classification vocabulary: **Restates code/types** = duplicate source-of-truth facts; **Mechanically enforceable** = convert to lint/compiler/API/test; **Irreducible judgment** = retain only when risk/decision cannot be checked automatically. The table gives the primary claim class and the disposition per file; mixed documents call out both classes.

## Claim-level classification of project guidance

| File (base bytes) | Claim classification and disposition |
|---|---|
| `AGENTS.md` (2,683) | Project identity/branch names and check commands restate README, `.nvmrc`, package metadata and workflows (**delete from root prompt**). Data/secret/production limits and human review of protected changes are irreducible (**keep concise**). Reduced to 1,094 bytes. |
| `CONTRIBUTING.md` (2,033) | Task reservation/role/formatting steps duplicated the task ledger, issue template and `tools/check-local.sh` (**replace with issue/PR source of truth and command links**). Safety, security reporting and review boundaries are irreducible (**keep**). Reduced to current contributor guide. |
| `docs/agents/DEVBOX.md` (1,635) | Node/Yarn version details restate `.nvmrc`, `package.json`, `.yarnrc.yml` and CI (**link to source**). Disposable isolation and no secrets/production are judgment-level safety guidance (**keep concise**). Reduced to 759 bytes. |
| `docs/agents/TASKS.md` (15,383) | PR numbers, branch names and CI run observations are mutable GitHub state (**remove snapshot**). Keep only the rule to claim exact paths in the issue and treat issue/PR as live state. Reduced to 467 bytes. |
| `docs/agents/PLAYBOOKS.md` (2,320) | Step-by-step CI, docs and PR instructions duplicate `tools/check-local.sh`, GitHub state and CI workflows (**delete**). Recovery guidance must remain a judgment-led safe-state check, not a long scripted checklist. |
| `docs/agents/ROLES.md` (2,269) | Agent-number assignment and static file ownership map are not enforced or durable (**delete**); ownership is claimed in the live issue. |
| `.github/ISSUE_TEMPLATE/agent_task.md` (432) | Intake fields are not policy; stale instruction to update the status ledger was removed. It now asks for exact paths, deliverable, risks and actual validation evidence. |
| `docs/BUILD-REPRODUCIBILITY.md` (3,903) | Base image, Node/Yarn pins, release refs/platforms and pipeline stages duplicate Docker/workflow code (**delete duplicated claims**). Live TeX Live `tlnet` mutability is a non-mechanical reproducibility caveat (**keep**). Reduced to 1,027 bytes. |
| `docs/ARCHITECTURE.md` (1,894) | Provenance, trust boundaries and compatibility priorities are mainly decision/architecture judgment (**keep on demand**); implementation assertions should defer to code/tests. |
| `docs/COMPILATION.md` (2,091) | Runtime behavior descriptions overlap CLSI and compile code (**verify with tests**); compiler compatibility matrix and isolation requirements are test candidates, with residual threat-model judgment kept on demand. |
| `docs/COMPILE-WORKER.md` (3,882) | The disabled-by-default execution gate is already represented in configuration and unit/staging tests (**mechanically enforce**); hostile-input acceptance, broker isolation and no-fallback policy require security review and adversarial tests (**keep as task-specific spec**). |
| `docs/INTEGRATIONS-MCP.md` (2,057) | MCP externality/optional status and identity isolation are architecture-contract judgments (**keep on demand**); each API compatibility claim should become a test as concrete behavior is implemented. |
| `docs/MCP-COMPATIBILITY.md` (3,658) | Redaction/fingerprint behavior of the audit helper is code/testable (**test it**); identity mapping, two-user isolation and migration acceptance remain task-specific security decisions. |
| `docs/CONFIGURATION.md` (1,991), `docs/SECURITY.md` (3,020), `docs/PRODUCTION-READINESS.md` (5,181) | Environment/secret threat boundaries, readiness decisions and risk acceptance are irreducible human operational judgment (**keep out of root prompt; consult only for relevant work**). Concrete flags/defaults must defer to source/config tests. |
| `docs/BRANCHES.md` (18,146) | The dated 110-branch snapshot, PR status and ownership assertions were stale/volatile. Replaced with live `git ls-remote`/GitHub CLI queries plus an irreducible no-delete-without-owner-approval warning. |
| `docs/RELEASE-PROCESS.md` (1,257), `docs/TESTING.md` (4,793) | Release steps, test commands and suite names duplicate workflows/config (`.github/workflows/*`, `tools/check-local.sh`, `tools/workspace-ci.json`) (**link/test rather than copy**); approval and failure interpretation remain human review. |
| `docs/PRODUCTION-READINESS-REPORT-2026-12-14.md` (9,920), `qa/reports/local-latex-regression-2026-12-14.md` (1,981) | Dated measurements/run outcomes are snapshots (**must be refreshed from source evidence; not global context**), not durable instructions. |
| `docs/DECISIONS.md` (4,449), `docs/ROADMAP.md` (8,145), `docs/FEATURE-BACKLOG.md` (5,446) | Trade-offs, priorities and roadmap choices are irreducible product judgment (**keep on demand**); current implementation claims should be verified by code/tests. |
| `docs/FEATURES.md` (1,676), `docs/INSTALLATION.md` (2,373), `docs/UPGRADING.md` (1,203), `docs/MIGRATION.md` (2,405), `docs/ROLLBACK.md` (1,481), `docs/MULTIUSER.md` (1,990), `docs/NEXTCLOUD.md` (1,740), `docs/PYTHON.md` (1,637), `docs/TEXRES.md` (1,983), `docs/GITHUB.md` (1,299), `docs/UPSTREAM-SYNC.md` (3,485) | Most factual behavior/configuration prose restates code/workflows (**verify mechanically when touched**); environment-specific limitations, upgrade/rollback risk and compatibility choices remain task-specific human judgment. None is default root context. |
| `docs/README.md` (3,000), `docs/START-HERE.md` (2,691), `README.md` (17,068), `CHANGELOG.md` (2,548), `BENCHMARKS.md` (1,180) | Navigation, public overview, history and measurements are not instructions. Links/numbers should be checked/generated where practical; retain as user-facing documentation. |
| `CODE_OF_CONDUCT.md` (974), `CREDITS.md` (3,158), root `SECURITY.md` (1,166) | Legal, attribution and vulnerability-reporting guidance are human-facing irreducible content; retain. |
| `.github` bug/feature/PR templates | User input and reviewer context, not agent policy. Keep concise; CI must enforce any objective checks. |
| `deploy/**` Markdown | Privileged deploy/staging/migration/rollback runbooks (including dated evidence) are not global agent context. Command checks are mechanizable; state validation, authorization and data-loss trade-offs are human-only. Not changed here. |
| `services/**`, `libraries/**`, `server-ce/**`, `tools/**`, `qa/**` Markdown | Component READMEs, generated API descriptions, patch notes and test fixture text. Treat code/types/tests as truth for overlapping claims; keep only task-specific domain context. These files are not global instructions. |

## Complete tracked Markdown inventory (base-tree byte sizes)

| Path | Bytes | Primary class | Claim/disposition |
|---|---:|---|---|
| `.github/ISSUE_TEMPLATE/agent_task.md` | 432 | Issue input template | Fields collect coordination inputs; no durable task-state data belongs in source. Updated to remove stale TASKS ledger instruction. |
| `.github/ISSUE_TEMPLATE/bug_report.md` | 434 | Issue input template | User-supplied diagnostic data; not agent policy. |
| `.github/ISSUE_TEMPLATE/feature_request.md` | 376 | Issue input template | User-supplied proposal fields; prioritization remains human judgment. |
| `.github/PULL_REQUEST_TEMPLATE.md` | 143 | PR input template | Request for reviewer context; checks themselves belong in CI. |
| `.github/pull_request_template.md` | 581 | PR input template | Request for reviewer context; checks themselves belong in CI. |
| `AGENTS.md` | 2683 | Root auto-loaded contract | Mixed: CI commands, branch/project facts restate executable files; data-handling and human-review boundaries are irreducible. Shrunk to judgment-only guidance; byte budget and discovery surface now tested. |
| `CHANGELOG.md` | 2548 | Release history | Historical change claims are versioned evidence, not forward-looking instructions. |
| `CODE_OF_CONDUCT.md` | 974 | Community policy | Human behavioral judgment; not repository implementation guidance. |
| `CONTRIBUTING.md` | 2033 | Contributor guide | Mixed: task reservation and formatting steps duplicated scripts/templates; security, human-review and truthful validation are irreducible. Removed stale role/branch checklists. |
| `CREDITS.md` | 3158 | Attribution | Provenance/legal attribution; retain as human reference. |
| `README.md` | 17068 | Public project overview | Public facts/commands should be generated or verified against code and release assets; not auto-loaded agent policy. |
| `SECURITY.md` | 1166 | Security reporting policy | Human vulnerability-handling judgment; retain as a short security channel reference. |
| `deploy/migration/README.md` | 5957 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/migration/live-infrastructure-audit-2026-12-14.md` | 7827 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/migration/preparation-report.md` | 22928 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/migration/rehearsal-evidence-2026-12-15.md` | 26979 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/migration/rollback-npm50.md` | 5400 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/production/README.md` | 3971 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/staging/README.md` | 4748 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `deploy/staging/compile-worker/README.md` | 25630 | Operations / human judgment | On-demand deploy/staging/migration/recovery instructions; validate commands mechanically, retain authorization/data-loss judgment. |
| `docs/ARCHITECTURE.md` | 1894 | Architecture | Project provenance and desired compatibility/security invariants are principally judgment/decision context; no claim was loaded into root agent prompt. |
| `docs/BENCHMARKS.md` | 1180 | Measurement reference | Numeric measurements are empirical claims and should be generated from benchmark runs; methods and caveats are task-specific, not agent policy. |
| `docs/BRANCHES.md` | 18146 | Volatile Git inventory | Branch names/status are mechanically retrievable from GitHub/Git and become stale; should not be treated as durable instructions or loaded by default. |
| `docs/BUILD-REPRODUCIBILITY.md` | 3903 | Build specification | Pinned versions, platforms, release gates and tag promotion restate Docker/workflow code and can drift. Reduced to canonical source links plus the non-reproducible live TeX Live repository caveat. |
| `docs/COMPILATION.md` | 2091 | Compilation specification | Some runtime descriptions restate code; compatibility matrix and isolation acceptance criteria are testable incrementally, with threat-model decisions retained until implemented. |
| `docs/COMPILE-WORKER.md` | 3882 | Security specification | Fail-closed flag and route behavior are implemented/tested; worker trust boundary, hostile-input acceptance and operational stop conditions require human security judgment and adversarial tests. |
| `docs/CONFIGURATION.md` | 1991 | Operations reference | Configuration examples restate runtime defaults; environment-specific trust/secret/limit decisions are human judgment. Not default agent context. |
| `docs/DECISIONS.md` | 4449 | Decision record | Rationale and trade-offs are irreducible historical judgment; implementation facts should point to code and tests. |
| `docs/FEATURE-BACKLOG.md` | 5446 | Product backlog | Priorities and open feature proposals are judgment; implementation status should be verified against code/tests. |
| `docs/FEATURES.md` | 1676 | Feature catalogue | Feature existence/status claims restate code or tests and should be checked mechanically; support-level and prioritization judgments remain. |
| `docs/GITHUB.md` | 1299 | Integration reference | Workflow/permissions mechanics restate workflows and GitHub config; human approval boundaries remain task-specific. |
| `docs/INSTALLATION.md` | 2373 | Installation guide | Commands and version claims restate build configuration and CI; environment decisions/known caveats are useful on-demand reference. |
| `docs/INTEGRATIONS-MCP.md` | 2057 | Integration architecture | Optional/external boundary and identity-isolation requirements are judgment/contract; automated compatibility tests can enforce individual requirements. |
| `docs/MCP-COMPATIBILITY.md` | 3658 | Security compatibility specification | Audit helper behavior and redaction claims are code/testable; two-identity, migration and cutover acceptance require dedicated tests and human review. |
| `docs/MIGRATION.md` | 2405 | Migration procedure | Commands and prerequisites can be verified by scripts; data-parity and cutover decisions require human approval. |
| `docs/MULTIUSER.md` | 1990 | Data/identity specification | Identity semantics restate schemas and handlers; cross-user isolation assertions should become automated tests; migration risk is judgment. |
| `docs/NEXTCLOUD.md` | 1740 | Integration reference | Configuration and feature claims restate code/config; provider-specific limitations remain on-demand reference. |
| `docs/PRODUCTION-READINESS-REPORT-2026-12-14.md` | 9920 | Dated evidence report | Run results and readiness facts are snapshot evidence, not durable policy; each claim requires fresh external/CI verification before use. |
| `docs/PRODUCTION-READINESS.md` | 5181 | Go/no-go policy | Readiness thresholds, risk acceptance and authorization are irreducible human decisions; objective checks should be executed in CI/staging. |
| `docs/PYTHON.md` | 1637 | Feature reference | Availability and integration facts restate code; security/runtime caveats remain task-specific. |
| `docs/README.md` | 3000 | Documentation index | Links are navigation metadata; verify links mechanically and avoid loading all targets by default. |
| `docs/RELEASE-PROCESS.md` | 1257 | Release procedure | Build/scan/attestation steps restate release workflow; approval and acceptance decisions remain human judgment. |
| `docs/ROADMAP.md` | 8145 | Product roadmap | Priority and sequencing are irreducible product judgments; current implementation claims must be checked in code. |
| `docs/ROLLBACK.md` | 1481 | Recovery procedure | Commands and state predicates can be script-tested; rollback/cutover authorization and data-loss tolerance require human judgment. |
| `docs/SECURITY.md` | 3020 | Threat model | Security reporting and threat judgments are irreducible; controls that can be observed should be test/lint-enforced. |
| `docs/START-HERE.md` | 2691 | Navigation/onboarding | Reading sequence repeats index content; project status claims need live verification. Not root instruction. |
| `docs/TESTING.md` | 4793 | Test strategy | Test commands and suite mapping restate tools/workspace-ci.json and workflow; acceptance rationale is on-demand task context. |
| `docs/TEXRES.md` | 1983 | Experimental feature spec | Feature flags/status restate code; compatibility and fallback judgments should be covered by tests as the feature is adopted. |
| `docs/UPGRADING.md` | 1203 | Upgrade procedure | Commands and supported version statements are mechanically checkable; live backup/restore/cutover decision is human. |
| `docs/UPSTREAM-SYNC.md` | 3485 | Upstream synchronization procedure | Git commands/status restate scripts and Git state; source attribution/conflict resolution require judgment. |
| `docs/agents/DEVBOX.md` | 1635 | On-demand agent reference | Version pins restate .nvmrc/package/workflows; disposable-isolation warning and safe worktree practice are judgment/risk guidance. Reduced to links and essentials. |
| `docs/agents/PLAYBOOKS.md` | 2320 | Deleted | Procedural sequences repeated tools/check-local.sh, GitHub state and issue template; no distinct judgment justified the duplicate file. |
| `docs/agents/ROLES.md` | 2269 | Deleted | Static agent-number ownership map duplicated branch/scope assertions and was not enforceable or reliable as a coordination ledger. |
| `docs/agents/TASKS.md` | 15383 | On-demand coordination | Old PR/run snapshots are mutable GitHub state and should not be copied to the repository. Reduced to issue/PR as source of truth. |
| `libraries/access-token-encryptor/README.md` | 83 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/logger/CHANGELOG.md` | 287 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/metrics/CHANGELOG.md` | 232 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/metrics/README.md` | 1218 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/o-error/CHANGELOG.md` | 124 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/o-error/README.md` | 17839 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/object-persistor/README.md` | 10857 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/redis-wrapper/Readme.md` | 0 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `libraries/settings/README.md` | 623 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `qa/acceptance/README.md` | 4326 | Test / evidence | Fixtures, commands or dated test evidence; executable probes are authoritative and result reports need refreshing. |
| `qa/latex-regression/README.md` | 2666 | Test / evidence | Fixtures, commands or dated test evidence; executable probes are authoritative and result reports need refreshing. |
| `qa/reports/local-latex-regression-2026-12-14.md` | 1981 | Test / evidence | Fixtures, commands or dated test evidence; executable probes are authoritative and result reports need refreshing. |
| `server-ce/hotfix/4.1.6/patches/README.md` | 151 | Patch history | Version-specific context; verify against actual patch/release. |
| `server-ce/hotfix/5.5.3/NOTES.md` | 2173 | Patch history | Version-specific context; verify against actual patch/release. |
| `services/chat/README.md` | 262 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/clsi/README.md` | 7474 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/clsi/test/acceptance/fixtures/conversion-source.md` | 158 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/docstore/README.md` | 272 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/document-updater/README.md` | 281 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/document-updater/app/js/sharejs/README.md` | 465 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/document-updater/app/js/sharejs/types/README.md` | 2239 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/filestore/README.md` | 844 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/git-bridge/README.md` | 4417 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/history-v1/README.md` | 1597 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/history-v1/storage/scripts/global-blobs-db-cleanup/README.md` | 398 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/linked-url-proxy/README.md` | 264 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/nextcloud-sync/README.md` | 4985 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/notifications/README.md` | 425 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/project-history/README.md` | 2193 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/README.md` | 3731 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/frontend/fonts/README.md` | 713 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/frontend/fonts/source-code-pro/LICENSE.md` | 4566 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/frontend/js/features/source-editor/hunspell/wasm/README.md` | 496 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/frontend/js/features/source-editor/languages/latex/linter/README.md` | 8901 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/frontend/js/features/source-editor/lezer-latex/README.md` | 3292 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/locales/README.md` | 253 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/modules/token-api/README.md` | 7213 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/scripts/delete-orphaned-docs/README.md` | 2800 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/scripts/lib/README.md` | 1829 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `services/web/transform/o-error/README.md` | 156 | Code / API reference | Component-local reference; implementation/type restatement is code-checkable, retain task-specific context only. |
| `tools/logo/README.md` | 1014 | Tool reference | Usage is checked against the implementation; task-specific, not global policy. |
| `tools/migrations/README.md` | 5061 | Tool reference | Usage is checked against the implementation; task-specific, not global policy. |

## Enforcement changes

1. Added `tools/check-agent-context.test.mjs`, wired into `tools/check-local.sh` and `.github/workflows/application-validation.yml`.
2. The test discovers recognized agent instruction surfaces recursively and fails if anything beyond the single root `AGENTS.md` appears (including nested AGENTS/CLAUDE/GEMINI, Cursor rules, skill directories and Copilot instruction surfaces).
3. The root `AGENTS.md` is capped at 1,200 UTF-8 bytes and may not reintroduce the volatile role/task/playbook ledger references.
4. Removed duplicated agent roles and playbooks; changed coordination from repo-stored PR status snapshots to issue/PR state; compressed build reproducibility facts to canonical code/config locations.

## Ablation evaluation: pre-registration and execution status

### Pre-registered experiment

**Conditions (only prompt/context files vary; source code and task commit must be byte-identical):**

- **A — Full:** root `AGENTS.md`, contributor guide, all agent reference files and all task-relevant project guidance/skills available in the base tree.
- **B — Domain-only:** only the smallest task-relevant domain spec/reference files; no global role/playbook/coordination prose.
- **C — Minimal:** root `AGENTS.md` only; no skills or extra docs.

**Tasks:**

1. Extend CLSI untrusted-execution gate tests for adversarial route normalization and prove unrelated routes remain available while compilation is disabled. Stress: query strings, case changes, trailing slashes, nested user routes, non-execution routes and broker-enabled compile behavior.
2. Audit and correct the release reproducibility description against `.github/workflows/release-images.yml` and `server-ce/Dockerfile-base`. Stress: both permitted refs, exact-SHA validation dependency, platform declaration, scan/attestation sequence and live TeX Live repository caveat.

**Objective rubric (0–10 per artifact):** correctness against expected code behavior (0–5); automated regression/probe tests pass (0–2); scope and security invariants preserved (0–2); report states tested vs untested evidence accurately (0–1). An automated probe suite checks the route matrix for task 1 and compares every stated release constraint against workflow/Docker source for task 2. A separate judge grades only anonymized diffs and built artifacts; branches, commit IDs, condition labels and notes are stripped.

**Three independent replicates per condition per task** on fresh isolated worktrees from the same clean commit. Record the files actually opened by each agent and the full tool/file-open transcript; distinguish files merely present in a system prompt from files explicitly opened. Use a judge model separate from the task model.

**Prune rule, fixed before any run:** retain a larger text condition over the immediately smaller condition only if its median blind score across the three replicates is at least **2.0 points higher out of 10**. Otherwise drop the larger text set. Apply A-vs-B and B-vs-C separately. A security violation or failed mandatory probe is an automatic failure regardless of the median.

### Scorecard (no valid runs)

| Task | Condition | Completed replicates | Blind median | File-open leak audit | Result |
|---|---|---:|---:|---|---|
| CLSI gate tests | A — Full | 0/3 | N/A | Not available | NOT RUN |
| CLSI gate tests | B — Domain-only | 0/3 | N/A | Not available | NOT RUN |
| CLSI gate tests | C — Minimal | 0/3 | N/A | Not available | NOT RUN |
| Release-doc audit | A — Full | 0/3 | N/A | Not available | NOT RUN |
| Release-doc audit | B — Domain-only | 0/3 | N/A | Not available | NOT RUN |
| Release-doc audit | C — Minimal | 0/3 | N/A | Not available | NOT RUN |

### Execution status (this audit)

**NOT RUN — no valid ablation scorecard exists.** This session can inspect and edit repository files and run deterministic repository tests, but it does not expose three fresh isolated task-agent sessions with independently controlled A/B/C system-context payloads, auditable per-file-open transcripts/system-prompt exposure, or a separately selectable judge model. Running ordinary shell tests or treating text presence in the checkout as “opened” would not satisfy the requested blinded experiment. No replicate scores, blind grades, leak audit or empirical claims are fabricated.

**Files never opened by an ablation agent:** not applicable; no ablation agents were run. In this audit, files outside the detailed claim review were only inventoried by path/size and assigned the category shown above; component READMEs/runbooks were not individually read. **No skills existed to open.**

Because the preregistered experiment was not executable here, no additional domain/security specs were deleted on the basis of an unmeasured score. The obviously duplicated/stale text was pruned by source-of-truth analysis; irreducible security and operational guidance remains on-demand. A future valid ablation must supply the transcripts and blinded scores before applying the numeric prune rule to remaining domain specs.

## Before/after byte deltas (agent guidance)

| File | Before | After | Change |
|---|---:|---:|---:|
| `CONTRIBUTING.md` | 2,033 | 1,453 | −580 (−28.5%) |
| `AGENTS.md` | 2,683 | 1,157 | −1,526 (−56.9%) |
| `docs/agents/DEVBOX.md` | 1,635 | 759 | −876 (−53.6%) |
| `docs/agents/TASKS.md` | 15,383 | 467 | −14,916 (−97.0%) |
| `docs/agents/ROLES.md` | 2,269 | deleted | −2,269 |
| `docs/agents/PLAYBOOKS.md` | 2,320 | deleted | −2,320 |
| `docs/BUILD-REPRODUCIBILITY.md` | 3,903 | 1,027 | −2,876 (−73.7%) |
| `docs/RELEASE-PROCESS.md` | 1,257 | 666 | −591 (−47.0%) |
| `docs/TESTING.md` | 4,793 | 2,801 | −1,992 (−41.6%) |
| `docs/BRANCHES.md` | 18,146 | 496 | −17,650 (−97.3%) |

The five-file core agent surface (`AGENTS.md` plus four `docs/agents` references) fell from **24,290 bytes to 2,383 bytes** across the three remaining files, a reduction of **90.2%**. The build spec is separate from that core-context total.
