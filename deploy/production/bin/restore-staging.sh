#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
COMPOSE_FILE="$SCRIPT_DIR/../compose.yaml"
ENV_FILE="$SCRIPT_DIR/../.env"
BACKUP_FILE="${1:-}"

[[ "${ESTCOOL9_DEPLOYMENT_ENV:-}" == "staging" ]] || {
  echo "Refusing restore: ESTCOOL9_DEPLOYMENT_ENV must be staging" >&2
  exit 64
}
[[ -n "$BACKUP_FILE" && -f "$BACKUP_FILE" ]] || {
  echo "Usage: ESTCOOL9_DEPLOYMENT_ENV=staging AGE_IDENTITY_FILE=... $0 backup.tar.age" >&2
  exit 64
}
: "${AGE_IDENTITY_FILE:?Set AGE_IDENTITY_FILE to the matching age identity file}"
: "${ESTCOOL9_RESTORE_PROJECT:?Set a new, isolated restore project name}"
[[ "$ESTCOOL9_RESTORE_PROJECT" == *restore* ]] || {
  echo "Restore project name must contain 'restore' to prevent accidental targeting" >&2
  exit 64
}
[[ -f "$ENV_FILE" && -f "$AGE_IDENTITY_FILE" ]] || {
  echo "Missing Compose .env or age identity file" >&2
  exit 66
}

for command_name in docker age sha256sum tar python3; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "Required command is missing: $command_name" >&2
    exit 127
  }
done

compose=(docker compose --project-name "$ESTCOOL9_RESTORE_PROJECT" --project-directory "$SCRIPT_DIR/.." --env-file "$ENV_FILE" -f "$COMPOSE_FILE")
tmp_dir="$(mktemp -d)"
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT

if [[ -f "$BACKUP_FILE.sha256" ]]; then
  expected_hash="$(cut -d' ' -f1 "$BACKUP_FILE.sha256")"
  actual_hash="$(sha256sum "$BACKUP_FILE" | cut -d' ' -f1)"
  [[ "$expected_hash" == "$actual_hash" ]] || {
    echo "Encrypted backup checksum mismatch" >&2
    exit 1
  }
fi

age -d -i "$AGE_IDENTITY_FILE" -o "$tmp_dir/backup.tar" "$BACKUP_FILE"

# Validate an archive completely before extracting any member. The outer
# archive is untrusted until its paths and entry types have passed this check.
validate_tar_archive() {
  python3 - "$1" <<'PY'
import pathlib
import sys
import tarfile

archive_name = sys.argv[1]
with tarfile.open(archive_name, "r:*") as archive:
    count = 0
    for member in archive:
        count += 1
        if count > 500_000:
            raise SystemExit(f"Archive contains too many entries: {archive_name}")

        path = pathlib.PurePosixPath(member.name)
        if path.is_absolute() or ".." in path.parts:
            raise SystemExit(
                f"Unsafe archive path in {archive_name}: {member.name!r}"
            )
        if not path.parts and member.name not in (".", "./"):
            raise SystemExit(
                f"Empty archive path is not accepted in {archive_name}"
            )
        if member.issym() or member.islnk():
            raise SystemExit(
                f"Links are not accepted in backup archives: {member.name!r}"
            )
        if not (member.isdir() or member.isfile()):
            raise SystemExit(
                f"Special archive entry is not accepted: {member.name!r}"
            )
PY
}

validate_tar_archive "$tmp_dir/backup.tar"

mkdir -p "$tmp_dir/package"
tar --no-same-owner --no-same-permissions -xf "$tmp_dir/backup.tar" -C "$tmp_dir/package"
(
  cd "$tmp_dir/package"
  sha256sum -c SHA256SUMS
)
[[ -f "$tmp_dir/package/data-volumes.tar.gz" ]] || {
  echo "Backup is missing the persistent volume snapshot" >&2
  exit 1
}

# The data-volume archive is a second independent input and must pass the
# same path/type checks before the backup-helper ever extracts it.
validate_tar_archive "$tmp_dir/package/data-volumes.tar.gz"

"${compose[@]}" config --quiet

# The backup-helper service entrypoint is ["bash", "-ec"]. Supply the script as
# its command; passing another "-c" would make Bash parse the wrong argument.
"${compose[@]}" run --rm --no-deps backup-helper '
  for directory in /data/mongo /data/redis /data/overleaf; do
    if find "$directory" -mindepth 1 -maxdepth 1 -print -quit | grep -q .; then
      echo "Restore target volume is not empty: $directory" >&2
      exit 65
    fi
  done
'

echo "Restoring persistent volumes into the new, empty Compose project"
"${compose[@]}" run --rm --no-deps backup-helper 'tar --no-same-owner --no-same-permissions -xzf - -C /data' < "$tmp_dir/package/data-volumes.tar.gz"

echo "Starting the restored staging database, Redis, Mailpit and Overleaf"
"${compose[@]}" up -d mongo redis mailpit
"${compose[@]}" up -d web
"${compose[@]}" ps

echo "Restore applied to isolated project $ESTCOOL9_RESTORE_PROJECT."
echo "User IDs, password hashes, files, history, collaborators and MCP parity still require acceptance tests."
