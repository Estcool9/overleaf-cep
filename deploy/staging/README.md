# CT116 staging Compose profile

This profile is intended for isolated staging and synthetic test data only. It must never target production databases, volumes, credentials, backups or user accounts.

## Structural safeguards

- MongoDB and Redis use only the internal backend network and publish no host ports.
- Mailpit is backend-only. Web is attached to the backend and a dedicated egress bridge; Compose does not implement an outbound allowlist, so host-level egress filtering is required.
- The web service has no Docker socket mount and no Docker API credential.
- Images must be pinned to immutable SHA-256 digests before startup.
- Resource limits, health checks, restart policies and no-new-privileges are configured for services.

## Important upstream limitations

The currently selected upstream CE+ revision does not recognize CLSI_UNTRUSTED_EXECUTION_ENABLED or OVERLEAF_DISABLE_TEMPLATE_GALLERY. Setting those variables in Compose does not enforce a CLSI sandbox or disable the public template gallery. They are not security controls and must not be reported as effective.

Until a supported enforcement mechanism is implemented and tested, keep staging restricted to trusted operators and synthetic data. Do not onboard untrusted users, import production identities or compile untrusted LaTeX. The web service must not receive the Docker socket as a workaround.

The application-level registration environment setting is not sufficient proof that /register is blocked. Verify the registration route through the approved staging reverse proxy; do not bypass that proxy when checking registration policy.

## Static validation

make config renders and validates Compose without creating or starting containers. The CI validator uses temporary dummy secrets and placeholder digests, then checks network isolation, loopback-only published ports, resource limits, health checks, image digest pinning, and the absence of Docker socket mounts. It does not claim that the two unsupported upstream flags are enforced.

## Runtime acceptance

A separately authorized staging operator must verify startup, service health, /login returning HTTP 200, and /register being blocked through the staging proxy. A minimal LaTeX compile is a separate acceptance test and must only be run with a known-safe synthetic document after the compile execution boundary has been reviewed. CLI presence in an image is not proof of an isolated Overleaf compile worker.

This repository change does not start, stop, deploy or otherwise modify CT116, CT106, Nginx Proxy Manager, production routing or MCP services.
