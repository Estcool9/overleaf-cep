#!/usr/bin/env bash
# Run on the Proxmox node as root. Emits aggregate counts only.
# Prefer SOURCE_MANIFEST_CT116 from a stable point-in-time source snapshot; live files may change.
set -Eeuo pipefail
umask 077
set +x

: "${TARGET_FILESTORE_VOLUME:?Set the isolated Docker volume name on CT116}"
: "${VERIFY_IMAGE:=mongo:8.0}"

MANIFEST_DIR="${MANIFEST_DIR:-/opt/overleaf-migration/verify}"
SOURCE_DATA_DIR="${SOURCE_DATA_DIR:-/var/lib/docker/volumes/sharelatex_data/_data/data}"
SOURCE_MANIFEST_CT116="${SOURCE_MANIFEST_CT116:-}"
install -d -m 0700 /tmp/agent2-verify
pct status 106 | grep -q 'status: running'
pct status 116 | grep -q 'status: running'

source_manifest="/tmp/agent2-verify/source.sha256z"
target_manifest="/tmp/agent2-verify/target.sha256z"

if [[ -n "$SOURCE_MANIFEST_CT116" ]]; then
  pct exec 116 -- cat "$SOURCE_MANIFEST_CT116" > "$source_manifest"
else
  pct exec 106 -- bash -c '
    set -euo pipefail
    cd "$1"
    export LC_ALL=C
    find . -type f -print0 | sort -z | xargs -0 -r sha256sum --zero
  ' _ "$SOURCE_DATA_DIR" > "$source_manifest"
fi

# Overleaf filestore lives under /var/lib/overleaf/data inside its named volume.
pct exec 116 -- bash -c '
  set -euo pipefail
  docker run --rm --network none \
    -v "$1:/restore/var/lib/overleaf:ro" "$2" \
    bash -c "cd /restore/var/lib/overleaf/data && export LC_ALL=C && find . -type f -print0 | sort -z | xargs -0 -r sha256sum --zero"
' _ "$TARGET_FILESTORE_VOLUME" "$VERIFY_IMAGE" > "$target_manifest"

# Transfer both private manifests into CT116 over stdin; do not assume PVE paths exist in the CT.
pct exec 116 -- bash -c '
  set -euo pipefail
  install -d -m 0700 "$1"
  cat > "$1/source.sha256z"
' _ "$MANIFEST_DIR" < "$source_manifest"

pct exec 116 -- bash -c '
  set -euo pipefail
  install -d -m 0700 "$1"
  cat > "$1/target.sha256z"
' _ "$MANIFEST_DIR" < "$target_manifest"

pct exec 116 -- python3 - "$MANIFEST_DIR/source.sha256z" "$MANIFEST_DIR/target.sha256z" <<'PY'
import sys
from collections import Counter
from pathlib import Path

def read_manifest(path: str) -> dict[bytes, bytes]:
    result = {}
    for record in Path(path).read_bytes().split(b"\0"):
        if not record:
            continue
        digest, name = record.split(b"  ", 1)
        result[name] = digest
    return result

def top_level(name: bytes) -> str:
    parts = name.lstrip(b"./").split(b"/", 1)
    return (parts[0] if parts else b".").decode("utf-8", "replace")

source = read_manifest(sys.argv[1])
target = read_manifest(sys.argv[2])
source_names, target_names = set(source), set(target)
missing_names = source_names - target_names
extra_names = target_names - source_names
changed_names = {name for name in source_names & target_names if source[name] != target[name]}
print(
    f"source_files={len(source)} target_files={len(target)} "
    f"missing={len(missing_names)} extra={len(extra_names)} content_different={len(changed_names)}"
)
if missing_names:
    print("missing_by_top_level=" + ",".join(f"{k}:{v}" for k,v in sorted(Counter(map(top_level, missing_names)).items())))
if extra_names:
    print("extra_by_top_level=" + ",".join(f"{k}:{v}" for k,v in sorted(Counter(map(top_level, extra_names)).items())))
if changed_names:
    print("changed_by_top_level=" + ",".join(f"{k}:{v}" for k,v in sorted(Counter(map(top_level, changed_names)).items())))
if missing_names or extra_names or changed_names:
    raise SystemExit(1)
PY

rm -f "$source_manifest" "$target_manifest"
