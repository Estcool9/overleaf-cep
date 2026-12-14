#!/usr/bin/env bash
# Run from a trusted admin host with age and SSH access to the PVE node.
# Restores only into a new isolated Compose project; never uses --drop.
set -Eeuo pipefail
umask 077
set +x

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
: "${PVE_SSH:=root@192.168.10.18}"
: "${CT116:=116}"
: "${AGE_IDENTITY:?Path to the protected age private identity is required}"
: "${MONGO_AGE_FILE:?Encrypted Mongo archive path on CT116 is required}"
: "${FILESTORE_AGE_FILE:?Encrypted filestore archive path on CT116 is required}"
: "${TARGET_FILESTORE_VOLUME:=overleaf-migration-20261214-filestore}"
: "${MONGO_CONTAINER:=overleaf-migration-20261214-mongo-1}"
: "${FILESTORE_IMAGE:=mongo:8.0}"
: "${REMOTE_HELPER:=/opt/overleaf-migration/isolated-20261214/bin/restore-mongo-from-stdin.sh}"

die() { echo "ERROR: $*" >&2; exit 1; }
[[ -r "$AGE_IDENTITY" ]] || die 'age identity is unreadable'
[[ "$(stat -c '%a' "$AGE_IDENTITY")" == 600 ]] || die 'age identity must have mode 0600'
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" "pct status $CT116" | grep -q 'status: running'

# Capacity and target-volume preflight before streaming/decrypting either archive.
free_kib="$(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- df -Pk /srv/overleaf-data" | awk 'NR==2 {print $4}')"
[[ "$free_kib" =~ ^[0-9]+$ ]] || die 'cannot determine CT116 free space'
(( free_kib >= 2097152 )) || die 'CT116 data volume needs at least 2 GiB free before restore'

ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker volume inspect '$TARGET_FILESTORE_VOLUME' >/dev/null"
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker run --rm --network none -v '$TARGET_FILESTORE_VOLUME:/restore:ro' '$FILESTORE_IMAGE' bash -c 'test -z \"\$(find /restore -mindepth 1 -maxdepth 1 -print -quit)\"'" \
  || die 'target file-store volume is not empty; refusing overwrite'

mongo_health="$(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker inspect '$MONGO_CONTAINER' --format '{{.State.Health.Status}}'")"
[[ "$mongo_health" == healthy ]] || die "isolated Mongo container is not healthy: $mongo_health"

# Stage the secret-safe helper on CT116 and copy it into the isolated Mongo container.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- bash -c 'mkdir -p \"$(dirname "$REMOTE_HELPER")\" && cat > \"$REMOTE_HELPER\" && chmod 0550 \"$REMOTE_HELPER\"'" \
  < "$SCRIPT_DIR/restore-mongo-from-stdin.sh"
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker cp '$REMOTE_HELPER' '$MONGO_CONTAINER:/tmp/restore-mongo-from-stdin.sh'"

# Import Mongo to the isolated, empty database only. Helper refuses non-empty DBs.
set -o pipefail
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- cat '$MONGO_AGE_FILE'" \
  | age -d -i "$AGE_IDENTITY" \
  | ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
      "pct exec $CT116 -- docker exec -i '$MONGO_CONTAINER' bash /tmp/restore-mongo-from-stdin.sh"

# Restore the encrypted file-store directly into its prechecked named volume.
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
  "pct exec $CT116 -- docker run --rm -i --network none -v '$TARGET_FILESTORE_VOLUME:/var/lib/overleaf' '$FILESTORE_IMAGE' bash -c 'mkdir -p /var/lib/overleaf/data && tar -xzf - -C /var/lib/overleaf/data'" \
  < <(ssh -o BatchMode=yes -o StrictHostKeyChecking=yes "$PVE_SSH" \
        "pct exec $CT116 -- cat '$FILESTORE_AGE_FILE'" \
      | age -d -i "$AGE_IDENTITY")

printf 'ISOLATED_RESTORE_STREAMS_COMPLETED\n'
