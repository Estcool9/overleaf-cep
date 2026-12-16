# CT116 staging Compose profile

This profile is intended for isolated staging and synthetic test data only. It must never target production databases, volumes, credentials, backups or user accounts.

## Structural safeguards

- MongoDB and Redis use only the internal backend network and publish no host ports.
- Mailpit is backend-only: SMTP and its UI/API are not published on the CT116 host. Web reaches Mailpit by its Compose service name on the backend network. The optional CT116 override should change only the Web bind; do not attach Mailpit to egress. Web is also attached to a dedicated egress bridge; Compose does not implement an outbound allowlist, so host-level egress filtering is required.
- The web service has no Docker socket mount and no Docker API credential.
- Images must be pinned to immutable SHA-256 digests before startup.
- Resource limits, health checks, restart policies and no-new-privileges are configured for services.

## Important upstream limitations

The selected CE+ source reads `CLSI_UNTRUSTED_EXECUTION_ENABLED` in CLSI configuration (`true` enables untrusted execution). Keep it explicitly `false`; this is the fail-closed execution gate, not evidence that an isolated worker exists. `OVERLEAF_DISABLE_TEMPLATE_GALLERY=true` is also recognized by Web settings and removes the template-gallery setting, but it is not an authentication or registration boundary. Verify `/register` through the approved staging reverse proxy.

`ALLOW_MONGO_ADMIN_CHECK_FAILURES=true` is recognized by the Web startup check: it suppresses `Unauthorized` errors for the MongoDB version and feature-compatibility-version admin reads. It does not bypass Mongo connectivity or the transaction test, but it weakens the startup compatibility check. This local override is not part of the tracked Compose manifest and must not be copied into standard staging configuration; review the Mongo application role instead.

Until a supported enforcement mechanism is implemented and tested, keep staging restricted to trusted operators and synthetic data. Do not onboard untrusted users, import production identities or compile untrusted LaTeX. The web service must not receive the Docker socket as a workaround.

The application-level registration environment setting is not sufficient proof that /register is blocked. Verify the registration route through the approved staging reverse proxy; do not bypass that proxy when checking registration policy.

## Static validation

make config renders and validates Compose without creating or starting containers. The CI validator uses temporary dummy secrets and placeholder digests, then checks network isolation, Web-only loopback host publication, Mailpit's lack of host ports, resource limits, health checks, image digest pinning, and the absence of Docker socket mounts. It does not claim that a compile worker or PDF path is deployed.


## CT116 runtime acceptance checkpoint — 2026-12-17

The active CT116 Web container was inspected without restart or recreation. Its immutable image is `overleafcep/sharelatex@sha256:c99a074842d5e14c5029d4c557489a88e74bd7aefb77748c1e30e0f8182adcb6`, with revision label `800e1e18c24b64d1ea488d5dad2ee599a7829553`. The running `/overleaf/services/clsi/app.js` does **not** import `UntrustedExecutionGate.js`, and the module is absent from that image. A compile-route probe with an intentionally missing body returned HTTP 400 from request validation rather than the expected HTTP 503 / `UNTRUSTED_EXECUTION_DISABLED`. This does not start a build, and it is **not** proof that runtime compilation is blocked. The environment value `CLSI_UNTRUSTED_EXECUTION_ENABLED=false` alone is not sufficient while the active image lacks the guard.

Therefore the CT116 runtime fail-closed gate is **FAIL / BLOCKED** until an application image containing the guard is built from the intended source and deployed under an independently approved, reversible service plan. Do not send a valid compile payload or attempt a real Overleaf compile before that acceptance. Keep the existing running service unchanged; the staging-only source changes in this PR do not deploy an application image.

## Runtime acceptance

A separately authorized staging operator must verify startup, service health, /login returning HTTP 200, and /register being blocked through the staging proxy. A minimal LaTeX compile is a separate acceptance test and must only be run with a known-safe synthetic document after the compile execution boundary has been reviewed. CLI presence in an image is not proof of an isolated Overleaf compile worker.

This repository change does not start, stop, deploy or otherwise modify CT116, CT106, Nginx Proxy Manager, production routing or MCP services.
