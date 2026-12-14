#!/usr/bin/env bash
# Deliberately inert: this script prints a checklist and never calls the NPM API.
set -Eeuo pipefail

cat <<'PLAN'
MANUAL CUTOVER CHECKLIST — NOT EXECUTED

Hard gate:
  1. Obtain the owner's explicit written "GO" in the operations chat.
  2. Confirm a fresh CT106 vzdump exists and passed zstd/tar verification.
  3. Confirm encrypted logical backup is present off-site and SHA-256 read-back matches.
  4. Confirm the age private key has independent recovery escrow outside PVE/CT116.
  5. Confirm exact parity for users (_id + password-hash digest), projects, documents,
     project history, collaborators/invites, and the file-store manifest.
  6. Confirm Agent 1's approved immutable GHCR digest is deployed and smoke-tested.
  7. Confirm egress remains blocked, registration returns 403, and SMTP/Mailpit are loopback-only.
  8. Record the current NPM #50 upstream and export a protected NPM configuration backup.

Planned NPM change (manual UI operation only, after GO):
  Proxy Host ID: 50
  Domain:        overleaf.est1.dev
  Upstream:      CT116 / 192.168.10.151
  Port:          80
  Scheme:        http

Validation after the manual route change:
  - Verify TLS, login, existing account authentication and access to representative projects.
  - Verify project files, history, collaborators, compile/save/open workflows.
  - Verify no mail escapes Mailpit or the internal relay.
  - Keep CT106 intact and running until the functional validation is signed off.
  - Stop CT106 only at the separately authorized point in the GO procedure.

Rollback plan (manual UI operation only):
  - Restore the exact pre-change NPM #50 upstream tuple from the protected NPM backup.
  - Keep CT116 online and preserve all CT116 data for investigation.
  - If CT106 was stopped under GO, start CT106; do not restore over it.
  - Re-run login, project-open and file-read smoke checks against the restored route.
  - Never delete or prune either environment, volumes, backups, snapshots, or containers.

No route edits, CT106 stop, database writes, or service restarts are performed by this script.
PLAN
