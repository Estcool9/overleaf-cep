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
