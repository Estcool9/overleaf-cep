# Overleaf isolated compile broker / worker

Status: implementation in source control; **NOT DEPLOYED, NOT SECURITY-ACCEPTED, FAIL-CLOSED**.

This package deliberately does not enable CLSI. It does not expose a Docker/Podman socket, a generic container API, arbitrary commands, environment overrides, mounts, image names, or registry URLs to the web/CLSI caller.

## Architecture

1. CLSI authenticates to the broker over mutual TLS with client certificate CN `overleaf-clsi`.
1. CLSI submits protocol v1: authenticated service identity plus tenant/user/project/build identifiers, one allow-listed compiler profile, root TeX path, and a bounded list of path/base64 source resources.
1. Broker stores a private queued job in its own persistent state directory. It only accepts a worker certificate CN `overleaf-compile-worker` on internal endpoints.
1. Broker job state, source resources and completed PDF are encrypted on disk using AES-256-GCM. A separately mounted 32-byte state key is required; the key is not stored in the repository.
1. A worker agent on a **separate, dedicated hardened Linux host** polls the broker over outbound mTLS. The worker resolves the compiler profile to a locally present image digest from its root-owned allow-list; clients cannot choose an image or command.
1. The worker invokes a fixed Podman command in a rootless context. The TeX container uses network=none, non-root UID, read-only rootfs, dropped capabilities, no-new-privileges, seccomp and AppArmor, CPU/RAM/PID/file-size/time limits. Source is a read-only mount; output is a per-job tmpfs with a 64 MiB/2,048-inode ceiling.
1. Only a bounded, signature-checked PDF is returned to the broker. CLSI must copy it into its normal build-output directory so Overleaf's existing output-file route and `downloadPdf` path remain authoritative.

The worker processes **one job at a time**. The dedicated host's `/run/overleaf_compile_jobs` tmpfs has a 2 GiB and 4,096-inode ceiling; source input is capped at 32 MiB / 500 files; compiler output is capped at 64 MiB / 2,048 files. The broker queue defaults to one. The broker retains at most two terminal job records plus 24-hour expiry to bound encrypted PDF state size.

## API contract for CLSI integration

All client requests use mTLS and the headers below (values must be sourced from authenticated CLSI request/project context, never from browser fields):

- `X-Overleaf-Tenant-Id`
- `X-Overleaf-User-Id`
- `X-Overleaf-Project-Id`

### Submit

`POST /v1/jobs`

Exact JSON shape (unknown fields are rejected):

```json
{
  "version": 1,
  "tenantId": "staging",
  "userId": "synthetic-user-01",
  "projectId": "0123456789abcdef01234567",
  "buildId": "123e4567-e89b-42d3-a456-426614174000",
  "compiler": "pdflatex",
  "rootResourcePath": "main.tex",
  "stopOnFirstError": false,
  "files": [
    {
      "path": "main.tex",
      "contentBase64": "..."
    }
  ]
}
```

Allowed compiler values: `pdflatex`, `xelatex`, `lualatex`. `stopOnFirstError` is an optional strict JSON boolean; omission is normalized to `false` for the standard Overleaf default. The worker maps only `false` to the fixed latexmk `-f` behavior (continue passes after errors) and `true` to `-halt-on-error`. Non-boolean values are rejected. No raw latexmk options, shell command, rc-file path, shell-escape setting, or runtime argument is accepted; `-norc` and the fixed compiler-specific `-no-shell-escape` invocation remain enforced. Maximum 500 files, 8 MiB per file, 32 MiB total. Relative paths only; no hidden paths, empty path components, dot segments, parent traversal, absolute paths, backslashes, symlinks, or special files. No field exists for command, image, environment, Docker options, host paths or runtime arguments.

Response: HTTP 202 `{ id, state, statusUrl, outputUrl }`.

### Poll / cancel / retrieve

- `GET /v1/jobs/{id}` returns job state and a scoped status view.
- `DELETE /v1/jobs/{id}` requests cancellation; the worker observes cancellation over its lease-control endpoint and stops the container.
- `GET /v1/jobs/{id}/output.pdf` returns the validated PDF only after completion.

Status/output/cancel requests must repeat the same three `X-Overleaf-*` scope headers. Cross-user/tenant/project access returns 404.

### Worker-only endpoints

The broker only permits a worker mTLS certificate to call:

- `POST /internal/v1/claim`
- `POST /internal/v1/jobs/{id}/heartbeat`
- `GET /internal/v1/jobs/{id}/control?leaseToken=...`
- `POST /internal/v1/jobs/{id}/complete`
- `POST /internal/v1/jobs/{id}/fail`

Worker lease tokens are random, single-lease values. A broker restart invalidates old leases and requeues running jobs. An old worker must observe `LEASE_LOST` and stop its container before it can return an artifact.

## Worker host prerequisites (not provisioned by this change)

- Dedicated hardened host, separate from CT116, CT106 and the Web/CLSI runtime; no production data.
- Linux cgroup v2, user namespaces, rootless Podman, AppArmor enabled and the profile loaded, seccomp support, no public worker listener.
- Dedicated OS account `overleaf-worker` with UID/GID 1000 and rootless Podman storage. Do not grant the service Docker socket or rootful container API access.
- Install `worker.service` and `run-overleaf_compile_jobs.mount` with these exact unit filenames, then install the AppArmor and seccomp profiles. The worker fails at startup if its workspace path is not a tmpfs.
- Populate `compiler-images.json` with three reviewed, scanned, locally present immutable image digests. The checked-in example contains placeholders and is intentionally unusable.
- Issue separate mTLS client certificates for CLSI and the worker. Keep the CA, keys and server certificate in the approved secret store. Never log cert/key contents.
- Firewall the eventual broker private bind port so only the approved application-side CLSI endpoint and the dedicated worker host can connect. Worker traffic is outbound mTLS only. This is a future acceptance requirement, not an instruction to change CT116 or any existing firewall.
- Build the broker image from the Dockerfile with a reviewed Node 24 base image digest; pin the resulting broker image by immutable digest before enabling the profile.

## Fail-closed integration requirements

CLSI must keep `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` until the end-to-end worker acceptance is passed and the owner explicitly approves changing that gate. Keep `SANDBOXED_COMPILES` unset. Never fall back to in-process execution; never mount a Docker or Podman socket into Web or CLSI. If mTLS, broker, worker, compiler digest or PDF validation fails, the compile request fails closed.

CLSI integration belongs to Agent1's application/CLSI scope. The intended adapter replaces the DockerRunner engine call with this narrow protocol, maps only the trusted compile profile, and writes the returned PDF into the existing CLSI build output directory. The Web controller's existing PDF download endpoint then remains in use. No Web/CLSI source file is modified in this package.

## CT116 / PVE worker-host inventory — 2026-12-17

The read-only PVE inventory contains no VM designated as a dedicated compile worker. CT116 is the staging application host; CT106 is production and CT117 is an excluded devbox. The only VM listed in the checked PVE inventory (VM104, generic DebianKDE) is stopped and is not designated or accepted as a worker. Do not repurpose any of them. A separate non-production Linux VM must be provisioned and explicitly assigned to this service.

The CT116 runtime audit confirms that no Podman executable, compile-worker/broker systemd unit, or compile-worker/broker container is present. The broker profile is source-only. The worker's systemd units, dedicated account and tmpfs are not installed. No PKI material has been issued, no broker endpoint/firewall path is provisioned, and the example compiler allow-list still contains placeholders rather than verified image digests.

### Exact resources still missing

- A dedicated non-production Linux VM and an owner-assigned worker identity; it must not share the Web/CLSI host, CT106, CT116 or CT117.
- Linux cgroup v2, user namespaces, rootless Podman and rootless storage for OS account `overleaf-worker` (UID/GID 1000); no Docker socket or rootful container API.
- Enforcing AppArmor with this worker profile loaded, the supplied seccomp profile installed, and a private host firewall policy allowing only the required outbound mTLS connection to the broker. The worker has no public listener.
- The exact `run-overleaf_compile_jobs.mount` tmpfs at `/run/overleaf_compile_jobs` (2 GiB, 4,096 inodes), plus `worker.service` installed with its matching unit dependency and permissions. This mount must be verified as tmpfs before starting the agent.
- A separately approved private non-production broker deployment target, a reviewed Node 24 base-image digest, and the final broker image pinned to an immutable digest. CT116 is read-only for this mission and has not been provisioned or changed; no alternative broker host is assumed. The optional Compose profile, four secret files and persistent encrypted state volume are not deployed.
- A private CA plus separate server/client certificates for CLSI and worker (`overleaf-clsi`, `overleaf-compile-worker`), issued/stored outside the repository. No certificate, private key or state key is present in this checkout.
- Three locally present, reviewed and vulnerability-scanned compiler images for `pdflatex`, `xelatex` and `lualatex`, pinned to immutable digests in a root-managed `compiler-images.json`. The checked-in example is not usable.
- A dedicated adversarial test harness and results for host/LAN/metadata/DNS/Internet access, neighbouring workspace access, symlink/path traversal, environment/secret leakage, socket access, hostile archives, CPU/RAM/PID/disk/inode/log limits, timeout/cancel/crash/restart cleanup and cross-user isolation.

### Provisioning and acceptance order

1. Provision and record a new dedicated non-production VM, its owner, IP, OS release, storage, CPU/RAM, cgroup v2 and user-namespace status. Keep CT106, CT116 and CT117 out of the worker role.
2. Apply the private firewall first: no inbound worker service; allow only outbound mTLS to the broker endpoint and explicitly approved DNS/NTP dependencies. Deny routes to production, the LAN, cloud metadata and general Internet.
3. Install Podman rootless for `overleaf-worker`, enforce cgroup v2, load AppArmor/seccomp, install the systemd tmpfs and worker units, and validate the mountpoint and UID/GID without launching a TeX job.
4. Review/scan each compiler image, verify its digest independently, populate the root-owned allow-list and use pull-never. Issue and install the distinct mTLS certificates and the broker state key from the approved secret store.
5. Deploy the broker and worker only after digest, certificate, firewall and ownership reviews. Run the entire adversarial matrix, including crash/restart and cancellation cleanup, against the dedicated host. Capture before/after resource and filesystem evidence.
6. Keep `CLSI_UNTRUSTED_EXECUTION_ENABLED=false`, `SANDBOXED_COMPILES` unset and all Docker/Podman sockets absent from Web/CLSI until the full matrix and a real authenticated Overleaf Compile → broker → isolated worker → PDF download test pass, then obtain a separate explicit owner approval for any gate change.

The source suite validates protocol shape, traversal rejection, compiler allow-list, fixed runtime arguments, PDF signature, AES-GCM state protection and the read-only tmpfs guard. A separate integration suite starts the real broker process on a temporary loopback port and creates an ephemeral local PKI with OpenSSL; it tests real HTTPS/mTLS role and scope routing, schema/path/size validation, job isolation, encrypted state and PDF return, plus timeout and broker-unavailable behavior. These tests are not evidence of kernel isolation, production PKI, an installed worker host, a real TeX execution or an accepted Overleaf Compile → PDF path.

## Tests and current limits

Run the complete source and local integration suite from the repository root:

```bash
node --check deploy/staging/compile-worker/broker.mjs
node --check deploy/staging/compile-worker/broker-client.mjs
node --check deploy/staging/compile-worker/worker-agent.mjs
node --check deploy/staging/compile-worker/tmpfs-guard.mjs
node --test deploy/staging/compile-worker/*.test.mjs
bash -n tools/validate-staging-compose.sh
bash -n deploy/staging/worker-host/preflight.sh
shellcheck -S warning tools/validate-staging-compose.sh deploy/staging/worker-host/preflight.sh
git diff --check
```

The test glob includes the ten HTTPS/mTLS broker tests. These commands exercise Node source and a real local broker TLS listener with synthetic source/PDF fixtures; they do not start Podman, run a TeX compiler, load AppArmor/seccomp, or touch staging. The integration PKI exists only inside the test's temporary directory.

For a separately provisioned worker host, stage the reviewed files into the root-owned locations named at the top of `deploy/staging/worker-host/preflight.sh`, including `apparmor-profile`, `seccomp.json`, `compiler-images.json`, the broker image reference file `broker-image.ref`, and the broker CA/client certificate/key. `broker-image.ref` is only a digest-pinned reference: the broker runs on a separate approved application-side host, and its image signature, provenance and scan evidence must be verified there; the worker-host preflight does not assert those properties. The private key must be root-owned, group-readable only by the worker group, and never enter the repository. Then run:

```bash
sudo bash deploy/staging/worker-host/preflight.sh
```

This preflight is read-only: it does not install or load profiles, mount tmpfs, alter firewall rules, pull images, start services or launch a compile. It requires the worker service to remain inactive. The AppArmor syntax check uses `apparmor_parser -Q -K` (parse/check without kernel load); the separate kernel-profile query requires the profile to be loaded in enforce mode. The script checks the effective tmpfs from the worker process' own mount namespace, TLS trust/key/identity, immutable digest syntax, Podman rootless/cgroup/AppArmor/seccomp support, and a broker TLS handshake. It deliberately exits non-zero while the firewall needs manual egress review or a required artifact/host control is missing. A syntactically valid profile and a preflight PASS are not the adversarial runtime acceptance.

The read-only preflight does not create a container, so it only checks Podman's seccomp capability. After it passes on the dedicated host and the owner approves one controlled policy probe, run `sudo bash deploy/staging/worker-host/runtime-policy-probe.sh`. This starts one temporary, network-disabled container from the local digest-pinned `pdflatex` image (no TeX source, project data, or PDF), runs a positive `fork()`/clone check and a negative `getpriority(2)` syscall check (expected `EPERM` from the default-deny seccomp filter), and inspects the live host process for `Seccomp: 2` and `overleaf-compile-worker (enforce)`. It removes the probe container on exit. This is the runtime evidence step for the active filters; it is deliberately not run by this checkout because no dedicated worker host, Podman, AppArmor or verified compiler image is available.

Before enabling the worker service on that dedicated host, and only after the compiler image digests/signatures and the profile files have been approved, run a per-image tool-path audit in an isolated, non-networked inspection container. Repeat it for each compiler digest; do not use a floating tag:

```bash
for compiler in pdflatex xelatex lualatex; do
  image="$(jq -r --arg compiler "$compiler" '.[$compiler]' /etc/overleaf-compile/compiler-images.json)"
  podman run --rm --pull=never --network=none --read-only \
    --cap-drop=ALL --security-opt=no-new-privileges \
    --security-opt=seccomp=/etc/overleaf-compile/seccomp.json \
    --security-opt=apparmor=overleaf-compile-worker \
    --tmpfs=/tmp:rw,noexec,nosuid,nodev,size=64m,mode=0700 \
    --entrypoint=/bin/sh "$image" -ec '
      for tool in latexmk pdflatex xelatex lualatex pdftex xetex luatex kpsewhich mktexfmt fmtutil bibtex biber makeindex xindy dvips dvipdfmx dvisvgm extractbb epstopdf gs perl sh; do
        path="$(command -v "$tool" 2>/dev/null || true)"
        [ -n "$path" ] || continue
        printf "%s -> %s\\n" "$tool" "$(readlink -f "$path")"
      done
      printf "\nTEX paths: \\n"
      kpsewhich -var-value=TEXMFROOT
      kpsewhich -var-value=TEXMFCNF
    '
done
```

This path audit deliberately runs with the proposed AppArmor/seccomp settings and should fail closed if an executable or syscall is not permitted. Record the resolved paths and compare them to the named `ix` rules before accepting the profile. It is not a PDF compile test or an adversarial test. After that, a separately approved isolated canary compile must use a synthetic, non-secret document and verify a valid PDF, resource limits, cancellation and cleanup; it must not be used to process user-submitted/untrusted source until the full adversarial matrix and owner gate are accepted.

The source/integration suite is validated independently of GitHub's red Static/Web jobs. The final complete local run used Node `v24.18.1`, matching the CI runtime, and passed all 33 tests. In the observed run #542, Prettier stopped Static checks on the root `README.md`, so the later `validate-staging-compose.sh` step was skipped. The Web job had 67 failing test references, and baseline run #541 had the same 67 test references; Agent2 changed no application files. The error detail for a few timed-out tests varied, so this is evidence of an unchanged failure set rather than a full application validation. Do not describe skipped CI steps as having run.

Not yet proven: production mTLS certificates and service startup on their assigned hosts, provenance/signature and vulnerability review for the broker and three compiler image digests, AppArmor parser acceptance and kernel enforce loading, OCI seccomp acceptance and actual per-container enforcement, cgroup v2/rootless Podman enforcement, effective host firewall, the adversarial host/container containment matrix, worker timeout/cancel/crash/restart cleanup under runtime load, authenticated Overleaf UI login, project creation, or the actual Overleaf Compile → broker → dedicated Podman worker → PDF download path. This runner lacks `apparmor_parser`, Podman, Docker Compose, `strace` and the target compiler images, so the seccomp/AppArmor/Compose/runtime compatibility checks cannot be completed here. Do not enable CLSI or declare compilation functional until those runtime checks pass.

### Source hardening review — 2026-12-17

The broker source configures TLS client-certificate requests, rejects untrusted certificates, requires TLS 1.2 or newer, and routes the exact `overleaf-clsi` and `overleaf-compile-worker` subject CNs to separate API families. Job submission compares the trusted CLSI scope headers with the v1 payload, and subsequent status/output/cancel access checks the same tenant/user/project tuple. Inspection also fixed two reproducible broker defects: malformed `null`/array worker bodies now fail with 400 `INVALID_SCHEMA`, and heartbeat/control/complete/fail reject an expired lease even when no replacement claim has occurred. The source Base64 validator no longer applies a large backtracking/repetitive regex to multi-megabyte strings; an over-limit resource returns `RESOURCE_TOO_LARGE` instead of a `RangeError`/500. `broker-client.mjs` pins the broker origin, validates the HTTPS server certificate, presents a client certificate and key, limits response bytes, and has an explicit request timeout. `broker-mtls.integration.test.mjs` launches the actual `broker.mjs` HTTPS server on an ephemeral loopback port and creates a disposable CA, server certificate and separate CLSI/worker client certificates with OpenSSL. Its ten integration tests exercise valid CLSI and worker mTLS identities, absent client certificate, unknown CA, expired certificate, wrong EKU/CN and role/route rejection, authenticated tenant/user/project scope matching and cross-scope 404, exact request schema and source path/size limits, heartbeat/fail/cancel/complete, invalid and oversized PDF, expired and re-issued leases, timeout and broker unavailability, broker restart/state recovery, and absence of source/PDF markers in encrypted state or cross-job results. All private keys, test CA, certificates, state key and encrypted state are generated under an OS temporary directory and removed after the test; none is committed. This proves the broker's local HTTPS/mTLS protocol contract only. It does not prove a production CA, network firewall, dedicated worker-to-broker path, TeX execution or an Overleaf CLSI adapter.

The AppArmor profile contains no broad `file,` grant and no positive capability grant; unlisted file, capability, mount, ptrace and network operations remain denied. It explicitly allows read-only runtime libraries, TeX/font data and `/work`, and write access only to the per-job `/out`, `/tmp` and `/var/tmp` tmpfs mounts (plus writable `/dev/null` and `/dev/full`). Execution transitions are a named TeX/helper allow-list using `ix`, keeping children in this same profile. Only host-runtime → job receive signals and same-profile process lifecycle signals are permitted. Host secrets, `/run`, other job roots, Docker/Podman data, host home directories, kernel interfaces, mount, ptrace and network families are denied. Source tests enumerate the allowed writable paths and expected TeX/helper executables and fail on broad rules or unapproved execution. They are source assertions only: the parser and the pinned compiler image are absent here, so no profile syntax, symlink-resolved executable path, successful TeX invocation, or kernel enforcement claim is made. On the future dedicated host, inspect each image after its digest and signature are verified and run the tool-path audit below; do not broaden rules from audit output without review.

Seccomp is applied by the worker's fixed Podman arguments to the TeX job container; it is **not** installed as a system-wide filter on the host-side Node worker agent or broker. The host agent uses Node `24.18.1`; the TeX container's runtime and syscall set belong to its own pinned image. The allow-list is locked to `SCMP_ARCH_X86_64`; there is no compatibility claim for aarch64 or any other architecture. A missing syscall intentionally causes the container job to fail until the syscall is justified and the policy/test updated. The broker HTTPS integration suite tests neither OCI seccomp parsing nor a compiler process under seccomp.

The seccomp policy defaults to `SCMP_ACT_ERRNO` and explicitly allows a bounded x86_64 syscall set. Mount, `setns`, `unshare`, BPF, ptrace, kernel-module operations, sockets and other privileged/control syscalls are absent from the allow-list. `clone` is allowed only with an argument mask (`0x7e020080`) equal to zero after masking all namespace-creation flags (`CLONE_NEW*`, including `CLONE_NEWTIME`); it cannot request a new mount, cgroup, UTS, IPC, user, PID, network or time namespace. `clone3` returns `ENOSYS` to let runtimes/libc fall back to filtered `clone`. This is a conservative source policy, not a measured compiler-compatible syscall trace; Podman/crun/runc and each compiler image must be tested on the dedicated host. Any allow-list miss is an intentional failure until reviewed.

Before startup and before each job, the agent reads `/proc/self/mountinfo`, `statfs`, `lstat` and `realpath` without creating the target path. It requires exactly one non-bind tmpfs at `/run/overleaf_compile_jobs`, filesystem type tmpfs, `rw,nosuid,nodev,noexec`, exactly 2 GiB and 4,096 inodes, mount UID/GID 1000, mode 0700, matching real directory ownership/mode and process UID/GID, and no nested mount. Any missing, substituted, duplicate, or unexpected mount fails closed; the worker no longer creates a fallback directory on the root filesystem.

Run the full source/integration suite with `node --test deploy/staging/compile-worker/*.test.mjs`. The staging Compose validator also performs syntax checks on the broker, worker and tmpfs guard before it runs the same test glob. These checks do not prove that the profile is parsed/loaded by AppArmor, that seccomp is enforced by the target runtime, that the mount options are present on a real host, or that untrusted TeX is contained. The tests are not evidence of kernel isolation, a provisioned worker host or an accepted PDF path.

The systemd mount template specifies `/run/overleaf_compile_jobs`, `rw,nosuid,nodev,noexec`, `size=2G`, `nr_inodes=4096`, UID/GID 1000 and mode 0700. Source tests verify that both worker service units depend on this exact mount unit. The live mount, cgroup v2 enforcement and rootless Podman limits must still be inspected on the dedicated host.

`assertImageDigest` checks immutable-digest syntax; it does not validate image provenance, signature, vulnerability scan results or registry policy. The compiler image example still contains placeholders, and neither the Node base image nor the broker image has a reviewed, built digest recorded. No worker-host firewall, PKI, cgroup/user-namespace evidence or adversarial runtime results are available. These are explicit acceptance blockers, not implied by the source tests.
