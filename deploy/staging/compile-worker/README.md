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

## Tests and current limits

Run `node --test deploy/staging/compile-worker/*.test.mjs` on an isolated developer runner. Tests validate request schema, path traversal rejection, compiler allow-list, output tmpfs arguments, and AES-GCM round-trip/tamper rejection. They do not prove kernel/AppArmor behavior or hostile-TeX containment.

Not yet proven: mTLS certificates, broker/worker service startup, compiler image digests, adversarial containment, timeout/cancel/restart cleanup on the dedicated host, authenticated Overleaf UI login, project creation, or the actual Overleaf Compile → broker → PDF download path. Do not enable CLSI or declare compilation functional until those checks pass.
