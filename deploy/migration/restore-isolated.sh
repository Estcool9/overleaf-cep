#!/usr/bin/env bash
# Run from a trusted admin host with age and SSH access to the PVE node.
# Restores only into a new isolated Compose project; never uses --drop.
set -Eeuo pipefail
umask 077
set +x

: "\${PVE_SSH:=root@192.168.10.18}"
: "\${CT116:=116}"
: "\${AGE_IDENTITY:?Path to the protected age private identity is required}"
: "\${MONGO_AGE_FILE:?Encrypted Mongo archive path on CT116 is required}"
: "\${FILESTORE_AGE_FILE:?Encrypted filestore archive path on CT116 is required}"
: "\${COMPOSE_DIR:=/opt/overleaf-cep/deploy/staging}"
: "\${COMPOSE_FILE:=compose.yaml}"
: "\${COMPOSE_OVERRIDE:=/opt/overleaf-migration/isolated-20261214/compose.override.yaml}"
: "\${COMPOSE_PROJECT:=overleaf-migration-20261214}"
: "\${TARGET_FILESTORE_VOLUME:=overleaf-migration-20261214-filestore}"
: "\${RESTORE_IMAGE:=mongo:8.0}"

[[ -r "$AGE_IDENTITY" ]] || { echo 'age identity is unreadable' >&2; exit 1; }
[[ "$(stat -c '%a' "$AGE_IDENTITY")" == 600 ]] || {
  echo 'age identity must have mode 0600' >&2
  exit 1
}
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct status $CT116" | grep -q 'status: running'

# Confirm the Mongo service is healthy before import.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- bash -lc 'cd \"$COMPOSE_DIR\" && docker compose -p \"$COMPOSE_PROJECT\" -f \"$COMPOSE_FILE\" -f \"$COMPOSE_OVERRIDE\" ps mongo'"

# Import to the isolated database through the one-shot mongo-init service.
# The password is read from the mounted Docker secret inside the container and is never echoed.
set -o pipefail
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- cat '$MONGO_AGE_FILE'" \
  | age -d -i "$AGE_IDENTITY" \
  | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
      "pct exec $CT116 -- bash -lc 'cd \"$COMPOSE_DIR\" && docker compose -p \"$COMPOSE_PROJECT\" -f \"$COMPOSE_FILE\" -f \"$COMPOSE_OVERRIDE\" run --rm --no-deps -T --entrypoint bash mongo-init -ec '\''
        set -euo pipefail
        password=\"$(< /run/secrets/mongo_app_password)\"
        mongosh --quiet --host mongo --port 27017 \
          --username \"$OVERLEAF_MONGO_APP_USERNAME\" --password \"$password\" \
          --authenticationDatabase sharelatex \
          --eval '\''if (db.getSiblingDB(\"sharelatex\").getCollectionNames().length !== 0) { quit(42) }'\'' 
        exec mongorestore --host mongo --port 27017 \
          --username \"$OVERLEAF_MONGO_APP_USERNAME\" --password \"$password\" \
          --authenticationDatabase sharelatex --archive --gzip --stopOnError
      '\'''"

# Restore the file-store into the new named volume over an internal, networkless helper.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker volume inspect '$TARGET_FILESTORE_VOLUME' >/dev/null"
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker run --rm -i --network none -v '$TARGET_FILESTORE_VOLUME:/var/lib/overleaf' '$RESTORE_IMAGE' bash -c 'mkdir -p /var/lib/overleaf/data && tar -xzf - -C /var/lib/overleaf/data'" \
  < <(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
        "pct exec $CT116 -- cat '$FILESTORE_AGE_FILE'" \
      | age -d -i "$AGE_IDENTITY")

printf 'ISOLATED_RESTORE_STREAMS_COMPLETED\n'
