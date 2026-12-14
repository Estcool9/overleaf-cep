# CT116 staging profile

This Compose profile targets only the dedicated Debian 13 staging LXC CT116 (`overleaf-staging`, `192.168.10.151`). It is not a production deployment recipe and has **not** been started on CT116 by this change.

## Safe defaults

- MongoDB and Redis have no published ports and use only the internal Docker backend network.
- The web listener and Mailpit UI/SMTP are loopback-bound by default.
- Web is the only service with an egress network; enforce a host firewall policy that denies private LAN, Proxmox and cloud metadata destinations except explicitly required dependencies.
- Web has no Docker socket mount and no Docker API credential.
- `CLSI_UNTRUSTED_EXECUTION_ENABLED=false`, conversions off and template gallery publishing disabled.
- MongoDB replica set uses authentication/keyfile; Overleaf uses a least-privilege app user created idempotently.
- Persistent volumes have explicit names. CPU, memory, PID limits, healthchecks, restart policies and log rotation are present.
- The image placeholders in `.env.example` are intentionally invalid. Replace each with a reviewed immutable digest before startup.

## Staging network target

The user-facing staging URL is `https://overleaf-staging.est1.dev`. Production remains `https://overleaf.est1.dev`; this profile never targets or changes production.

The safe example binds web to loopback on port 8080. For the pre-existing NPM staging host (ID 90) to reach CT116, an operator must separately verify the host firewall and then set the local CT116 `.env` to bind the web listener to `192.168.10.151:80`. The firewall must allow TCP/80 from NPM CT110 (`192.168.10.73`) only. Do not edit NPM, Proxmox, Cloudflare or CT116 configuration from this repository change.

CT116 should remain a non-privileged Debian 13 LXC with the approved 6 vCPU / 8 GiB limits, a 32 GiB rootfs on `local-lvm`, and DockerRootDir `/var/lib/docker`. A full VZDump backup must be verified before any reconstruction. This repository does not perform that reconstruction or modify storage.

## Bootstrap

1. Copy `.env.example` to `.env`.
2. Replace all image values with exact SHA-256 digests from reviewed release artifacts.
3. Review the local bind and NPM firewall path.
4. Run `bin/init-secrets.sh`; keep the generated secret files local, mode 0600, and escrow them through the approved encrypted secret process. Never regenerate credentials for an existing restored database.
5. Run `make config`. This renders and validates Compose only; it does not start containers.
6. Only a separate, explicitly authorized operator action may run `ESTCOOL9_CONFIRM_STAGING_UP=yes make up`.

## Smoke checks

`make smoke` requires both `ESTCOOL9_DEPLOYMENT_ENV=staging` and `ESTCOOL9_CONFIRM_STAGING_SMOKE=yes`. It checks healthy MongoDB/Redis/web containers, the staging login endpoint, the CLSI fail-closed 503 response, and SMTP acceptance by local Mailpit using a synthetic `example.invalid` recipient. It refuses to run against `overleaf.est1.dev` or any hostname other than the dedicated staging domain/loopback.

The smoke script does not invoke a LaTeX compilation, create a project, access production data or contact real recipients. It validates the safe disabled state, not compile-worker isolation.

## Remaining acceptance

- Runtime deployment and health on CT116 after VZDump verification and firewall review.
- Authenticated two-user browser collaboration and WebSocket acceptance.
- Mailpit inbox verification and invitation flow.
- MCP per-user authenticated read/write/compile/history and revocation tests.
- Nextcloud OAuth/SSRF and Git/GitHub integration tests.
- A genuinely isolated compile worker and adversarial runtime suite.
- Encrypted off-host backup, independent complete restore and rollback rehearsal.
# Isolated staging environment

This Compose profile is for a dedicated staging host and synthetic test data only. It must not be pointed at the production database, Redis, volumes, secrets or user accounts.

## Before startup

1. Obtain verified image digests from a completed, reviewed GHCR release. The placeholders in `.env.example` are deliberately invalid and cannot be started.
2. Copy `.env.example` to `.env` and replace the image digest placeholders and staging HTTPS URL.
3. Run `./bin/init-secrets.sh` to create local-only secret files. The script preserves existing secrets and never prints their values.
4. Review the firewall: the web service is attached to a dedicated bridge network for egress; Compose does not provide an outbound allowlist. Restrict its egress at the host/network firewall before startup.
5. Confirm the web and Mailpit published ports remain bound to loopback unless a separately reviewed reverse-proxy rule is required.

## Static validation (does not start containers)

```bash
make config
```

The CI validator runs the equivalent Compose rendering with temporary dummy secrets and fake digests. It verifies all image references are digest-pinned, every published port is loopback-only, MongoDB and Redis remain on the internal backend network, the web service has no Docker socket mount, and compilation/conversions/template gallery remain disabled.

## Explicit staging startup

Startup is a separate operator action:

```bash
ESTCOOL9_DEPLOYMENT_ENV=staging ESTCOOL9_CONFIRM_STAGING_UP=yes make up
ESTCOOL9_DEPLOYMENT_ENV=staging make smoke
```

The smoke test checks container readiness, the one-shot MongoDB initializer, loopback port bindings, the local login page and Mailpit UI. It also confirms the fail-closed compilation flags and absence of a Docker socket mount. It does not run compilation tests because the isolated compile worker is not yet implemented or accepted.

To stop or remove the staging containers without deleting their volumes:

```bash
ESTCOOL9_DEPLOYMENT_ENV=staging make stop
ESTCOOL9_DEPLOYMENT_ENV=staging make down
```

The `down` action deliberately does not pass `--volumes`. Review the data-retention and backup policy before any manual volume removal.

## Security boundary and current status

- No Docker socket is mounted into the Overleaf web service.
- MongoDB and Redis are on an internal network; Mailpit is also backend-only.
- Published ports bind to `127.0.0.1` by default.
- The web service also has an egress bridge; enforce an outbound firewall allowlist on the staging host.
- `CLSI_UNTRUSTED_EXECUTION_ENABLED=false`, conversions disabled and template gallery disabled by default.
- This profile is not a production deployment and has not been started or validated against a live staging host yet.
- Do not use real users, projects, production backups or credentials in this environment.


## Authenticated browser smoke test

The existing `bin/smoke-tests.sh` performs the staging health, service, and endpoint checks. For the authenticated browser journey, use the separate Cypress wrapper below. It creates and deletes a project, verifies editor persistence, and confirms that untrusted compile execution remains disabled (HTTP 503). It does **not** test actual LaTeX compilation.

Only use a dedicated synthetic account created in staging. The wrapper and Cypress config both reject the production hostname, require explicit staging confirmation, and allow only the dedicated staging host or local loopback.

```bash
ESTCOOL9_DEPLOYMENT_ENV=staging \
ESTCOOL9_CONFIRM_STAGING_SMOKE=yes \
CYPRESS_E2E_USER_EMAIL='synthetic-staging@example.invalid' \
CYPRESS_E2E_USER_PASSWORD='use-a-staging-only-secret' \
OVERLEAF_SMOKE_BASE_URL='https://overleaf-staging.est1.dev' \
./bin/browser-smoke-tests.sh
```

Do not run this against CT106 or the production hostname. No staging container or service is started by this script; it only drives the URL supplied above.
