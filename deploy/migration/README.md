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
- MIN_TARGET_FREE_KIB: extra local free-space reserve (defaults to 2 GiB).
- REMOTE_RESERVE_BYTES: extra off-site quota reserve (defaults to 32 MiB).

The private age identity must be available only to the recovery operator. Record its escrow location in the operations journal, not its contents.

## Scripts

- backup-readonly.sh: read-only source dump and filestore stream, age encryption, local capacity preflight, remote quota preflight, off-site upload, and remote read-back SHA-256 checks.
- restore-isolated.sh: decrypts into a new isolated Mongo and file-store volume; checks target volume empty and Mongo healthy; never uses --drop.
- restore-mongo-from-stdin.sh: secret-safe helper invoked inside the isolated Mongo container; refuses a non-empty sharelatex database and reads the root password from Docker secrets.
- verify-files.sh: compares source and restored file manifests by path and content digest; prints aggregate counts only.
- smoke-isolated.sh: checks isolated web and Mailpit health, internal login, SMTP/UI reachability, internal network and blocked external egress.
- smoke-staging-proxy.sh: checks NPM Proxy Host #90 login=200 and register=403; supports pinned DNS resolution for private-network smoke.
- cutover-plan.sh: prints the manual NPM #50 cutover / rollback checklist. It does not change NPM or CT106.

## Important limits of the current rehearsal

A live logical dump runs while CT106 remains online; it is not a cross-service write freeze. A complete point-in-time fallback is the Proxmox snapshot archive. Full account password-hash parity, independent age-key escrow, a measured full cutover window and a functional production rollback remain mandatory before GO.

## 2026-12-15 continuation and evidence matrix

See [rehearsal-evidence-2026-12-15.md](./rehearsal-evidence-2026-12-15.md) for the read-only Mongo per-collection comparison, historical dump provenance, SHA-256 checksums, timings, PASS / FAIL / NOT RUN matrix, and exact blockers.

Consistency correction: the historical logical dump used --db sharelatex and excluded tokens, but did not use --oplog. MongoDB requires a full replica-set member dump for --oplog and explicitly disallows --db, --collection, --dumpDbUsersAndRoles and --query. The docs do not list --excludeCollection as a separate incompatible option, but it is database-scoped; validate any URI-based exclusion against the installed tools version. The historical command is incompatible with --oplog because it uses --db. Do not add --oplog to the old command. Any new backup must use a supported, explicitly authorized consistency method and respect the no-freeze/no-write CT106 boundary. The fresh backup attempt was refused before invocation; no new archive or restore target was created.

## CT117 validation and capture-consistency gate — 2026-12-15

The three migration documents were formatted and checked on CT117 from PR HEAD `9e3f9489154289afb1c4ae3df4073aa8041ff5b7`. See [rehearsal-evidence-2026-12-15.md](./rehearsal-evidence-2026-12-15.md) for the full check log, script audit, Mongo compatibility, evidence timestamps and remaining authorization requirements.

The existing `backup-readonly.sh` is a hot database-scoped dump (`--db sharelatex --excludeCollection=tokens`) plus a live filestore tar. It is read-only against CT106 but is not a proven point-in-time pair: it does not use `--oplog`, and the tar may overlap file changes. Do not describe this as a coherent snapshot or rerun it without an explicitly allow-listed invocation.

A Mongo-consistent live backup requires a full replica-set member dump with `--oplog`, followed by `mongorestore --oplogReplay` into a fresh isolated Mongo. The historical database-scoped command cannot simply gain `--oplog`; tokens can instead be excluded from a second dump made from the static restored snapshot. MongoDB documents the option restrictions at https://www.mongodb.com/docs/database-tools/mongodump/.

Mongo and filestore volumes are on the same CT106 rootfs. A single whole-container storage snapshot could align them at one block point, but any PVE snapshot/freeze/pause is prohibited in the current task. Without a verified non-pausing snapshot or application write barrier, a live tar with before/after manifests is only a bounded stability check, not an atomic Mongo/filestore point. No snapshot or freeze was attempted.
