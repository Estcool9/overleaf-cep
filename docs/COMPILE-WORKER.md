# Compile worker security boundary

## Current enforcement

CLSI now exposes an explicit opt-in flag, `CLSI_UNTRUSTED_EXECUTION_ENABLED`. Its default is **false**. With the default, compile, word-count, document-conversion and forced smoke-test endpoints fail closed with HTTP 503 and error code `UNTRUSTED_EXECUTION_DISABLED`.

This is a safety gate, not a sandbox and not a production-ready compile worker. It intentionally disables compilation until the isolated worker boundary below has been implemented and accepted. Do not work around it by setting `SANDBOXED_COMPILES=false`: that selects a local execution path and removes the sibling-container boundary. Do not mount `/var/run/docker.sock` into the web or CLSI application container.

## Required architecture

The web tier must submit a narrowly scoped job to a separately deployed broker/worker. The web tier must never receive the Docker socket or a general-purpose container API credential. The broker must expose only a small authenticated job API with strict schemas; it must not expose arbitrary Docker create/start/exec operations.

Each job must use:
- A compiler image identified by an immutable digest and selected from a server-side allow-list. A client must never supply an arbitrary image name, registry URL, command or runtime configuration.
- A per-job, short-lived workspace. Inputs are copied or mounted read-only where feasible; outputs are written to a separate bounded location and copied back only after path, type and size validation.
- Network disabled at the runtime boundary, including DNS and metadata routes. No host paths, Docker socket, host PID namespace, host network, device access or secrets are mounted.
- A non-root UID/GID, read-only root filesystem, empty capability set, `no-new-privileges`, seccomp and AppArmor (or an equivalently enforced mandatory-access-control profile).
- Enforced CPU quota, memory ceiling, PID ceiling, wall-clock timeout, workspace/output byte quota, file count/inode quota and bounded logs. A process timeout alone is not a resource limit.
- Deterministic cleanup after success, failure, cancellation, timeout, broker restart and host restart. Job state must not be shared across tenants.

The broker itself must run on a separately hardened worker host or a stronger isolation runtime (for example a microVM). A sibling Docker container is not, by itself, proof that a hostile compiler process cannot compromise the host.

## Acceptance tests before enabling the flag

The security gate may be relaxed only after documented tests prove:
- Shell escape, subprocess, fork bomb, memory exhaustion, CPU exhaustion, disk/inode exhaustion and output/log flooding are contained.
- Attempts to read host files, process environment, mounted credentials, other users' workspaces, Docker API, cloud metadata, LAN services, DNS and public network fail.
- Symlink, hard-link, traversal, malicious archive and output-path tricks cannot cross a job boundary.
- Two different users compiling concurrently cannot see or overwrite one another's files, logs, artifacts or identity metadata.
- Cancellation and worker crashes still clean processes and temporary storage; stale jobs are reconciled after restart.
- The API rejects unapproved image digests, malformed requests, oversized inputs, replayed job tokens and unauthorized job reads.

Record test runner/runtime versions, host kernel, policy hashes, image digests, job limits and adversarial fixture commit. A clean vulnerability scan is useful but does not replace these runtime tests.

## Operational rule

Keep `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` in staging and production until the complete acceptance suite has passed. An unavailable worker must fail closed; never silently fall back to in-process execution. latexmk remains the compatibility reference once the worker is accepted. TeXres remains optional.
