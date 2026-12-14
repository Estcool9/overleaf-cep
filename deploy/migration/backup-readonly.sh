#!/usr/bin/env bash
# Run on the Proxmox node as root. Source operations are read-only.
set -Eeuo pipefail
umask 077
set +x

: "${AGE_RECIPIENT:?Set AGE_RECIPIENT to the age public recipient}"
: "${BACKUP_DIR:?Set BACKUP_DIR to a protected directory on CT116}"
: "${RCLONE_REMOTE:?Set RCLONE_REMOTE, including trailing colon}"
: "${RCLONE_PATH:?Set RCLONE_PATH to an off-site folder}"
MIN_TARGET_FREE_KIB="${MIN_TARGET_FREE_KIB:-2097152}"
REMOTE_RESERVE_BYTES="${REMOTE_RESERVE_BYTES:-33554432}"

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "missing command: $1"; }
need pct
need sha256sum
need awk
need grep
need python3

[[ "$EUID" -eq 0 ]] || die 'run as root on the Proxmox node'
pct status 106 | grep -q 'status: running' || die 'CT106 is not running'
pct status 116 | grep -q 'status: running' || die 'CT116 is not running'

# Confirm source services and remote without displaying any configuration.
pct exec 106 -- docker inspect sharelatex-mongo sharelatex >/dev/null
pct exec 106 -- docker exec rclone-sync rclone listremotes | grep -Fxq "$RCLONE_REMOTE" || die 'rclone remote not configured'
pct exec 106 -- docker exec rclone-sync rclone about "$RCLONE_REMOTE" >/dev/null || die 'rclone remote unavailable'

# Check source size and CT116 free space before copying anything.
source_kib="$(pct exec 106 -- du -sk /var/lib/docker/volumes/sharelatex_data/_data/data | awk '{print $1}')"
[[ "$source_kib" =~ ^[0-9]+$ ]] || die 'cannot determine source file-store size'
pct exec 116 -- mkdir -p "$BACKUP_DIR"
free_kib="$(pct exec 116 -- df -Pk "$BACKUP_DIR" | awk 'NR==2 {print $4}')"
[[ "$free_kib" =~ ^[0-9]+$ ]] || die 'cannot determine CT116 free space'
required_kib=$((source_kib + MIN_TARGET_FREE_KIB))
(( free_kib >= required_kib )) || die "CT116 free space below source size plus reserve"

stamp="${BACKUP_STAMP:-$(date -u +%Y%m%dT%H%M%SZ)}"
mongo_file="${BACKUP_DIR%/}/sharelatex-${stamp}.archive.gz.age"
files_file="${BACKUP_DIR%/}/filestore-data-${stamp}.tar.gz.age"
remote_dir="${RCLONE_REMOTE}${RCLONE_PATH#/}"
remote_dir="${remote_dir%/}/${stamp}"

# Logical Mongo backup. tokens are deliberately excluded as transient bearer tokens.
pct exec 106 -- docker exec sharelatex-mongo \
  mongodump --quiet --host 127.0.0.1 --db sharelatex \
  --excludeCollection=tokens --gzip --archive \
  | pct exec 116 -- age -r "$AGE_RECIPIENT" -o "$mongo_file"

# Persistent Overleaf filestore only; no plaintext intermediate file is created.
pct exec 106 -- tar -C /var/lib/docker/volumes/sharelatex_data/_data/data \
  --numeric-owner --xattrs --acls -czf - . \
  | pct exec 116 -- age -r "$AGE_RECIPIENT" -o "$files_file"

# Check the remote quota after local encryption but before uploading either object.
mongo_bytes="$(pct exec 116 -- stat -c '%s' "$mongo_file")"
files_bytes="$(pct exec 116 -- stat -c '%s' "$files_file")"
[[ "$mongo_bytes" =~ ^[0-9]+$ && "$files_bytes" =~ ^[0-9]+$ ]] || die 'cannot determine encrypted backup sizes'
remote_free_bytes="$(
  pct exec 106 -- docker exec rclone-sync rclone about "$RCLONE_REMOTE" --json \
    | python3 -c 'import json,sys; print(json.load(sys.stdin)["free"])'
)"
[[ "$remote_free_bytes" =~ ^[0-9]+$ ]] || die 'cannot determine remote free space'
required_remote_bytes=$((mongo_bytes + files_bytes + REMOTE_RESERVE_BYTES))
(( remote_free_bytes >= required_remote_bytes )) || die 'off-site remote has insufficient free space'

# Upload encrypted streams directly through the existing rclone-sync container.
pct exec 106 -- docker exec rclone-sync rclone mkdir "$remote_dir"
pct exec 116 -- sha256sum "$mongo_file" "$files_file"

pct exec 116 -- cat "$mongo_file" \
  | pct exec 106 -- docker exec -i rclone-sync rclone rcat \
      "$remote_dir/$(basename "$mongo_file")"
pct exec 116 -- cat "$files_file" \
  | pct exec 106 -- docker exec -i rclone-sync rclone rcat \
      "$remote_dir/$(basename "$files_file")"

# Mandatory remote read-back: compare remote SHA-256 with local encrypted file SHA-256.
for f in "$mongo_file" "$files_file"; do
  name="$(basename "$f")"
  local_sha="$(pct exec 116 -- sha256sum "$f" | awk '{print $1}')"
  remote_sha="$(
    pct exec 106 -- docker exec rclone-sync rclone cat "$remote_dir/$name" \
      | sha256sum | awk '{print $1}'
  )"
  [[ "$local_sha" == "$remote_sha" ]] || die "remote SHA-256 mismatch: $name"
  printf 'REMOTE_READBACK_OK %s %s\n' "$name" "$local_sha"
done

printf 'BACKUP_COMPLETE remote=%s\n' "$remote_dir"
