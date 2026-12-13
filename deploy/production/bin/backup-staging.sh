#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/../compose.yaml"
ENV_FILE="$SCRIPT_DIR/../.env"
OUTPUT_DIR="${BACKUP_OUTPUT_DIR:-$SCRIPT_DIR/../backups}"

[[ "${ESTCOOL9_DEPLOYMENT_ENV:-}" == "staging" ]] || {
  echo "Refusing backup: set ESTCOOL9_DEPLOYMENT_ENV=staging explicitly" >&2
  exit 64
}
: "${AGE_RECIPIENT:?Set AGE_RECIPIENT to the off-host age recipient}"
: "${BACKUP_REMOTE:?Set BACKUP_REMOTE to an independent rclone destination}"

for command_name in docker age rclone sha256sum; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "Required command is missing: $command_name" >&2
    exit 127
  }
done
[[ -f "$ENV_FILE" ]] || {
  echo "Missing .env; copy .env.example and set immutable image digests" >&2
  exit 66
}

compose=(docker compose --project-directory "$SCRIPT_DIR/.." --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
filename="estcool9-staging-$timestamp.tar.age"
mkdir -p "$OUTPUT_DIR"
chmod 0700 "$OUTPUT_DIR"
tmp_dir="$(mktemp -d)"
web_stopped=false

restart_stack() {
  local exit_code=$?
  if [[ "$web_stopped" == true ]]; then
    "${compose[@]}" up -d mongo redis >/dev/null 2>&1 || true
    "${compose[@]}" up -d web >/dev/null 2>&1 || true
  fi
  rm -rf "$tmp_dir"
  return "$exit_code"
}
trap restart_stack EXIT

mkdir -p "$tmp_dir/package"
echo "Stopping Overleaf web writers for a consistent application snapshot"
"${compose[@]}" stop web
web_stopped=true

echo "Creating an authenticated logical dump of the Overleaf database"
"${compose[@]}" exec -T mongo bash -ec '
  exec mongodump     --host 127.0.0.1     --username "$MONGO_INITDB_ROOT_USERNAME"     --password "$(cat /run/secrets/mongo_root_password)"     --authenticationDatabase admin     --db sharelatex --archive --gzip
' > "$tmp_dir/package/mongo-sharelatex.archive.gz"

echo "Persisting Redis before the cold volume snapshot"
"${compose[@]}" exec -T redis sh -ec '
  redis-cli --no-auth-warning --pass "$(cat /run/secrets/redis_password)" SAVE >/dev/null
'

echo "Stopping MongoDB and Redis for a cold, file-consistent volume snapshot"
"${compose[@]}" stop mongo redis
"${compose[@]}" run --rm --no-deps backup-helper > "$tmp_dir/package/data-volumes.tar.gz"

source_sha=unknown
if git -C "$SCRIPT_DIR/../../.." rev-parse --verify HEAD >/dev/null 2>&1; then
  source_sha="$(git -C "$SCRIPT_DIR/../../.." rev-parse HEAD)"
fi
cat > "$tmp_dir/package/manifest.txt" <<EOF
backup_timestamp_utc=$timestamp
deployment_environment=staging
source_commit=$source_sha
overleaf_image=$(grep '^OVERLEAF_IMAGE=' "$ENV_FILE" | cut -d= -f2-)
mongo_image=$(grep '^MONGO_IMAGE=' "$ENV_FILE" | cut -d= -f2-)
redis_image=$(grep '^REDIS_IMAGE=' "$ENV_FILE" | cut -d= -f2-)
EOF

(
  cd "$tmp_dir/package"
  sha256sum mongo-sharelatex.archive.gz data-volumes.tar.gz > SHA256SUMS
  tar -cf "$tmp_dir/backup.tar" .
)

encrypted_file="$OUTPUT_DIR/$filename"
age -r "$AGE_RECIPIENT" -o "$encrypted_file" "$tmp_dir/backup.tar"
chmod 0600 "$encrypted_file"
sha256sum "$encrypted_file" > "$encrypted_file.sha256"

remote_file="${BACKUP_REMOTE%/}/$filename"
rclone copyto "$encrypted_file" "$remote_file"
rclone copyto "$encrypted_file.sha256" "$remote_file.sha256"
rclone copyto "$remote_file" "$tmp_dir/remote-verification.age"

expected_hash="$(cut -d' ' -f1 "$encrypted_file.sha256")"
actual_hash="$(sha256sum "$tmp_dir/remote-verification.age" | cut -d' ' -f1)"
[[ "$expected_hash" == "$actual_hash" ]] || {
  echo "Off-host backup checksum verification failed" >&2
  exit 1
}

echo "Encrypted staging backup uploaded and SHA-256 verified: $remote_file"
