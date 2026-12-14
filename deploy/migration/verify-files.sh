#!/usr/bin/env bash
# Run on the Proxmox node as root. Emits aggregate counts only.
set -Eeuo pipefail
umask 077
set +x

: "\${TARGET_FILESTORE_VOLUME:?Set the isolated Docker volume name on CT116}"
: "\${VERIFY_IMAGE:=mongo:8.0}"

MANIFEST_DIR="\${MANIFEST_DIR:-/opt/overleaf-migration/verify}"
SOURCE_DATA_DIR="\${SOURCE_DATA_DIR:-/var/lib/docker/volumes/sharelatex_data/_data/data}"
install -d -m 0700 /tmp/agent2-verify
pct status 106 | grep -q 'status: running'
pct status 116 | grep -q 'status: running'

source_manifest="/tmp/agent2-verify/source.sha256z"
target_manifest="/tmp/agent2-verify/target.sha256z"

# NUL-terminated sha256sum records handle filenames containing whitespace/newlines.
pct exec 106 -- bash -c '
  set -euo pipefail
  cd "$1"
  export LC_ALL=C
  find . -type f -print0 | sort -z | xargs -0 -r sha256sum --zero
' _ "$SOURCE_DATA_DIR" | cat > "$source_manifest"

pct exec 116 -- bash -c '
  set -euo pipefail
  docker run --rm --network none \
    -v "$1:/restore:ro" "$2" \
    bash -c "cd /restore && export LC_ALL=C && find . -type f -print0 | sort -z | xargs -0 -r sha256sum --zero"
' _ "$TARGET_FILESTORE_VOLUME" "$VERIFY_IMAGE" > "$target_manifest"

pct exec 116 -- install -d -m 0700 "$MANIFEST_DIR"
pct exec 116 -- install -m 0600 "$source_manifest" "$MANIFEST_DIR/source.sha256z"
pct exec 116 -- install -m 0600 "$target_manifest" "$MANIFEST_DIR/target.sha256z"

pct exec 116 -- python3 - "$MANIFEST_DIR/source.sha256z" "$MANIFEST_DIR/target.sha256z" <<'PY'
import sys
from pathlib import Path

def read_manifest(path: str) -> dict[bytes, bytes]:
    result = {}
    for record in Path(path).read_bytes().split(b"\0"):
        if not record:
            continue
        digest, name = record.split(b"  ", 1)
        result[name] = digest
    return result

source = read_manifest(sys.argv[1])
target = read_manifest(sys.argv[2])
source_names, target_names = set(source), set(target)
missing = len(source_names - target_names)
extra = len(target_names - source_names)
changed = sum(source[name] != target[name] for name in source_names & target_names)
print(
    f"source_files={len(source)} target_files={len(target)} "
    f"missing={missing} extra={extra} content_different={changed}"
)
if missing or extra or changed:
    raise SystemExit(1)
PY

rm -f "$source_manifest" "$target_manifest"
