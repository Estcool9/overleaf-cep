# Estcool9 isolated Docker deployment profile

This is a staging deployment candidate, not an approved production stack. It has not been started on any operator host. It has not passed staging migration, browser acceptance, MCP acceptance, adversarial compile-worker tests or a complete restore rehearsal.

## Safety behavior

- CLSI untrusted execution and document conversions are disabled by default.
- No Docker socket or Docker API credential is mounted into Overleaf.
- MongoDB and Redis have no published ports and are reachable only on an internal Docker network.
- The Overleaf listener defaults to loopback. Mailpit's SMTP listener is private and its UI binds to host loopback.
- Image references are required variables and must be replaced with reviewed immutable digests. The sample values intentionally contain placeholders.
- Web egress is not restricted to an allowlist by Compose; apply host-level egress controls before exposing this stack to untrusted users.

## Bootstrap

1. Copy .env.example to .env.
2. Replace all image placeholders with verified immutable digests.
3. Set OVERLEAF_SITE_URL to the staging URL https://overleaf-staging.example.invalid. The final user URL remains the production URL managed in the private operator runbook; this profile does not authorize proxy or DNS changes.
4. Run bin/init-secrets.sh on a protected operator host. Secret values are never displayed.
5. Escrow secret files separately in an approved encrypted secret store. For an existing database, preserve the original MongoDB passwords, replica-set keyfile, Redis password, session secret and invite-token encryption secret. Do not generate replacements.
6. Keep OVERLEAF_BIND_ADDRESS at loopback unless the reverse-proxy source allowlist and host firewall have been reviewed.
7. Run docker compose --env-file .env -f compose.yaml config --quiet before starting anything.
8. Start only in isolated staging with synthetic data until all acceptance gates pass.

MongoDB is bootstrapped with an admin account and a separate idempotent initializer. That initializer initiates the authenticated single-member replica set and creates an application-only readWrite user on the sharelatex database. Existing application credentials are not automatically rotated.

## Backup and restore

The scripts are restricted to ESTCOOL9_DEPLOYMENT_ENV=staging and require encrypted off-host storage.

Backup prerequisites: docker compose, age, rclone, AGE_RECIPIENT and BACKUP_REMOTE. The backup script stops web writers, dumps the Overleaf database, saves Redis, stops MongoDB/Redis for a cold snapshot of the three named data volumes, encrypts the archive, uploads it and downloads it again to verify SHA-256. It restarts the stack through an exit handler.

Restore requires a separate Compose project name containing restore, a matching age identity and entirely empty target volumes. It refuses to overwrite non-empty volumes. This is a restore mechanism, not a restore proof: a complete rehearsal still needs before/after user ID and password-hash comparisons, project/file/history/collaborator parity, browser login, MCP authorization and rollback tests.

The backup archive contains personal project data and MongoDB internals. It remains encrypted. The .env and secrets/ files are not included and must be escrowed separately. In particular, the Mongo keyfile and original passwords must match the restored MongoDB files.

## Remaining acceptance

- Runtime validation of MongoDB replica-set bootstrap and role boundaries.
- Compose startup, restart and shutdown testing on isolated staging.
- Mailpit send/receive acceptance.
- A complete encrypted off-host backup and independent restore rehearsal.
- Host firewall, reverse-proxy source allowlisting and egress filtering.
- Browser session and multi-user acceptance.
- MCP per-user continuity and Nextcloud/Git integration acceptance.
- A real isolated compile worker, stronger isolation runtime and adversarial tests.
