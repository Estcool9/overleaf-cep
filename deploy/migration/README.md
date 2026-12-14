# Agent 2 — migration rehearsal (CT106 → CT116)

This directory contains infrastructure runbooks only. It does not change application code, the MCP bridge, production NPM host #50, or any running production service.

## Operating boundary

- Execute the backup script only from the Proxmox node as root, after checking source and target capacities.
- Source operations are read-only: mongodump against the sharelatex database, and a tar stream of /var/lib/overleaf/data. The transient sharelatex.tokens collection is excluded.
- Plaintext database and file-store streams must exist only in pipes. Local artifacts and off-site objects are age-encrypted.
- The age private identity must be held separately in an approved password manager / offline recovery escrow. Never commit it, its contents, or any secret file.
- Restore only into an isolated Compose project with new, explicitly named volumes and a private backend network. Never run --drop against staging or production.
- Production routing, CT106 shutdown, and NPM host #50 are outside this runbook. No cutover command is provided. A separate written GO is required before any production change.
- Keep the CT106 and CT116 Proxmox backups; do not delete backups, snapshots, Docker volumes, or old containers.

## Required inputs (environment only; never commit a .env)

The backup script expects:

- AGE_RECIPIENT: age public recipient (not a private key).
- BACKUP_DIR: directory on CT116 for encrypted output.
- RCLONE_REMOTE: configured rclone remote name, e.g. Partage_CPI:.
- RCLONE_PATH: off-site folder below that remote.

The private age identity must be available only to the recovery operator. Record its escrow location in the operations journal, not its contents.

## Scripts

- backup-readonly.sh: read-only source dump and filestore stream, age encryption, SHA-256, off-site upload, and remote read-back SHA-256 checks.
- restore-isolated.sh: decrypts into a new isolated Mongo and file-store volume; never uses --drop.
- verify-files.sh: compares source and restored file manifests by path and content digest; prints aggregate counts only.
- smoke-isolated.sh: checks isolated web health and internal login, Mailpit reachability, internal network and blocked external egress.
- smoke-staging-proxy.sh: checks NPM Proxy Host #90 login=200 and register=403. This is separate from the isolated app's internal /register response.
- cutover-plan.sh: prints the manual NPM #50 cutover / rollback checklist. It does not change NPM or CT106.

## Important limits of the current rehearsal

A live logical dump runs while CT106 remains online; it is not a cross-service write freeze. A complete point-in-time fallback is the Proxmox snapshot archive. Full account password-hash parity, independent age-key escrow, a measured full cutover window and a functional production rollback remain mandatory before GO.
