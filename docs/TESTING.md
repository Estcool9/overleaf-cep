# Testing and release validation

## Executable sources of truth

- `.github/workflows/application-validation.yml` defines the checks actually run in CI.
- `tools/workspace-ci.json` defines the permitted suites and their scripts.
- `tools/check-local.sh` runs quick local validations and the suites explicitly selected through `WORKSPACE_CI_ONLY`.

Do not copy Node/Yarn versions, job sequences, or suite lists here; they must remain in executable configuration. CI runs monorepo lint only if a root flat ESLint configuration exists; otherwise, full lint remains **unverified**. ESLint plugin tests are not equivalent to global lint.

## Validation gaps to address

The synthetic `qa/latex-regression` corpus contains a few pdfLaTeX, XeLaTeX, LuaLaTeX, multi-file BibTeX, and expected-failure fixtures. It is not integrated into CI; the presence of a fixture does not prove that an engine was run. Biber, makeindex, SyncTeX, custom classes, TikZ/PGFPlots, fonts, shell escape, and adversarial tests still need to be added or run.

Compilation security requires real isolation tests in a dedicated worker: blocked network and metadata access, invisible host files, no secrets, CPU/memory/PID/disk quotas, log and artifact limits, multi-tenant concurrency, cancellation, and cleanup after crashes. An HTTP fail-closed status and static analysis do not prove worker isolation.

## Evidence levels

1. **Static:** formatting, lint, YAML, actionlint, ShellCheck, dependencies, and secret scanning.
2. **Unit:** CLSI, real-time, Nextcloud, web, identity, and permission modules.
3. **Service integration:** CLSI API, storage, outputs, dedicated Redis/MongoDB, and cleanup.
4. **Browser:** separate sessions, collaboration, permissions, reconnection, and multi-user experience.
5. **Security:** traversal, malicious archives, symlinks, network access, resource exhaustion, user separation, and job control.
6. **Migration:** password hashes, accounts, IDs, projects, files, history, collaborators, MCP associations, and compatibility settings on an isolated restore.
7. **Operations:** encrypted off-host backup, verified restore, failure, recovery, load, and rollback.

Acceptance tests use synthetic data only in an isolated environment. No test may access production, its databases, volumes, secrets, SMTP, DNS, or proxy. Missing evidence remains marked **unverified**; release status and GO/NO-GO conditions are defined in `docs/PRODUCTION-READINESS.md`.
