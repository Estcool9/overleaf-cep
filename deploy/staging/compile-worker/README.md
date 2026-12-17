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
  "files": [
    {
      "path": "main.tex",
      "contentBase64": "..."
    }
  ]
}
```

Allowed compiler values: `pdflatex`, `xelatex`, `lualatex`. Maximum 500 files, 8 MiB per file, 32 MiB total. Relative paths only; no hidden paths, empty path components, dot segments, parent traversal, absolute paths, backslashes, symlinks, or special files. No field exists for command, image, environment, Docker options, host paths or runtime arguments.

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
- Firewall the broker private bind port so only the CT116 application path and dedicated worker host can connect. Worker traffic is outbound mTLS only.
- Build the broker image from the Dockerfile with a reviewed Node 24 base image digest; pin the resulting broker image by immutable digest before enabling the profile.

## Fail-closed integration requirements

CLSI must keep `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` until the end-to-end worker acceptance is passed and the owner explicitly approves changing that gate. Never set `SANDBOXED_COMPILES=false`; never fall back to in-process execution; never mount `/var/run/docker.sock` into Web or CLSI. If mTLS, broker, worker, compiler digest or PDF validation fails, the compile request fails closed.

CLSI integration belongs to Agent1's application/CLSI scope. The intended adapter replaces the DockerRunner engine call with this narrow protocol, maps only the trusted compile profile, and writes the returned PDF into the existing CLSI build output directory. The Web controller's existing PDF download endpoint then remains in use. No Web/CLSI source file is modified in this package.

## CT116 / PVE worker-host inventory — 2026-12-17

The read-only PVE inventory contains no VM designated as a dedicated compile worker. CT116 is the staging application host; CT106 is production and CT117 is an excluded devbox. The only VM listed in the checked PVE inventory (VM104, generic DebianKDE) is stopped and is not designated or accepted as a worker. Do not repurpose any of them. A separate non-production Linux VM must be provisioned and explicitly assigned to this service.

The CT116 runtime audit confirms that no Podman executable, compile-worker/broker systemd unit, or compile-worker/broker container is present. The broker profile is source-only. The worker's systemd units, dedicated account and tmpfs are not installed. No PKI material has been issued, no broker endpoint/firewall path is provisioned, and the example compiler allow-list still contains placeholders rather than verified image digests.

### Exact resources still missing

- A dedicated non-production Linux VM and an owner-assigned worker identity; it must not share the Web/CLSI host, CT106, CT116 or CT117.
- Linux cgroup v2, user namespaces, rootless Podman and rootless storage for OS account `overleaf-worker` (UID/GID 1000); no Docker socket or rootful container API.
- Enforcing AppArmor with this worker profile loaded, the supplied seccomp profile installed, and a private host firewall policy allowing only the required outbound mTLS connection to the broker. The worker has no public listener.
- The exact `run-overleaf_compile_jobs.mount` tmpfs at `/run/overleaf_compile_jobs` (2 GiB, 4,096 inodes), plus `worker.service` installed with its matching unit dependency and permissions. This mount must be verified as tmpfs before starting the agent.
- A broker deployment on a private CT116 application path, built from a reviewed Node 24 base image digest and itself pinned to an immutable digest; the optional Compose profile, four secret files and persistent encrypted state volume are not deployed.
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

The current source test suite validates protocol shape, traversal rejection, compiler allow-list, fixed runtime arguments, PDF signature and AES-GCM state protection. Those tests are not evidence of kernel isolation, a provisioned worker host or an accepted PDF path.

## Tests and current limits

Run `node --test deploy/staging/compile-worker/*.test.mjs` on an isolated developer runner. Tests validate request schema, path traversal rejection, compiler allow-list, output tmpfs arguments, and AES-GCM round-trip/tamper rejection. They do not prove kernel/AppArmor behavior or hostile-TeX containment.

Not yet proven: mTLS certificates, broker/worker service startup, compiler image digests, adversarial containment, timeout/cancel/restart cleanup on the dedicated host, authenticated Overleaf UI login, project creation, or the actual Overleaf Compile → broker → PDF download path. Do not enable CLSI or declare compilation functional until those checks pass.

### Source hardening review — 2026-12-17

The broker source configures TLS client-certificate requests, rejects untrusted certificates, requires TLS 1.2 or newer, and routes the exact `overleaf-clsi` and `overleaf-compile-worker` subject CNs to separate API families. Job submission also compares the trusted CLSI scope headers with the v1 payload, and subsequent status/output/cancel access checks the same tenant/user/project tuple. These are source-code controls only: no CA, certificates, broker service or integration test PKI exists on the staging host. The current source test suite does **not** exercise the broker HTTPS listener, certificate role routing, lease lifecycle or cross-scope HTTP routes; those require a dedicated test-CA integration suite before runtime acceptance.

The AppArmor profile is deny-by-default and grants read-only access to the TeX runtime/image data, read-only project source under `/work`, and write access only to the per-job `/out`, `/tmp` and `/var/tmp` tmpfs mounts. Execution transitions are limited to named TeX tools and their build helpers using `ix`, so child programs remain in the same profile. Host secrets, `/run`, other worker job roots, Docker/Podman data, host home directories, kernel interfaces, capabilities, mount operations, ptrace and network families are denied. The exact executable and read-only data paths are provisional until the selected compiler image is pinned and exercised; missing tools should fail compilation, not broaden the profile.

The seccomp policy now uses `SCMP_ACT_ERRNO` as its default action and explicitly allows the syscall set needed by the intended x86_64 Node/TeX runtime. Mount, namespace changes, BPF, ptrace, kernel-module operations, sockets and other privileged/control syscalls are not in the allow-list. `clone3` returns `ENOSYS` so libc may fall back to the older `clone` interface. This is a conservative source policy, not a proven compiler-compatible syscall trace; Podman/crun/runc and each compiler image must be tested on the dedicated host. An allow-list miss is an intentional failure until reviewed.

Before startup and before each job, the agent reads `/proc/self/mountinfo`, `statfs`, `lstat` and `realpath` without creating the target path. It requires exactly one non-bind tmpfs at `/run/overleaf_compile_jobs`, filesystem type tmpfs, `rw,nosuid,nodev,noexec`, exactly 2 GiB and 4,096 inodes, mount UID/GID 1000, mode 0700, matching real directory ownership/mode and process UID/GID, and no nested mount. Any missing, substituted, duplicate, or unexpected mount fails closed; the worker no longer creates a fallback directory on the root filesystem.

Run the full source/integration suite with `node --test deploy/staging/compile-worker/*.test.mjs`. The staging Compose validator also performs syntax checks on the broker, worker and tmpfs guard before it runs the same test glob. These checks do not prove that the profile is parsed/loaded by AppArmor, that seccomp is enforced by the target runtime, that the mount options are present on a real host, or that untrusted TeX is contained. The tests are not evidence of kernel isolation, a provisioned worker host or an accepted PDF path.

The systemd mount template specifies `/run/overleaf_compile_jobs`, `rw,nosuid,nodev,noexec`, `size=2G`, `nr_inodes=4096`, UID/GID 1000 and mode 0700. Source tests verify that both worker service units depend on this exact mount unit. The live mount, cgroup v2 enforcement and rootless Podman limits must still be inspected on the dedicated host.

`assertImageDigest` checks immutable-digest syntax; it does not validate image provenance, signature, vulnerability scan results or registry policy. The compiler image example still contains placeholders, and neither the Node base image nor the broker image has a reviewed, built digest recorded. No worker-host firewall, PKI, cgroup/user-namespace evidence or adversarial runtime results are available. These are explicit acceptance blockers, not implied by the source tests.
