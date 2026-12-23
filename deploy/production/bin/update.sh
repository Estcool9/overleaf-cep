#!/usr/bin/env bash
# Backs up, switches to another image, tests it and goes back if it fails.
# Usage: update.sh ghcr.io/estcool9/overleaf-ce:<release>-full
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
new="${1:?Usage: update.sh <image>}"
[[ "$new" =~ ^[A-Za-z0-9./:@_-]+$ ]] || { echo "Invalid image name" >&2; exit 1; }
old="$(sed -n "s/^OVERLEAF_IMAGE='\{0,1\}\([^']*\)'\{0,1\}$/\1/p" .env)"
[[ -n "$old" ]] || { echo "OVERLEAF_IMAGE not found in .env" >&2; exit 1; }

set_image() { sed -i "s|^OVERLEAF_IMAGE=.*|OVERLEAF_IMAGE='$1'|" .env; }

docker image inspect "$new" >/dev/null 2>&1 || docker pull "$new"
bash bin/backup.sh
set_image "$new"
if docker compose up -d --wait --wait-timeout 420 && bash bin/smoke.sh; then
  echo "Now running $new (previous image: $old)"
  exit 0
fi

echo "Update failed, going back to $old" >&2
set_image "$old"
docker compose up -d --wait --wait-timeout 420
bash bin/smoke.sh
echo "Previous version is back. If its data looks wrong, restore the backup made above with FORCE=1 bash bin/restore.sh" >&2
exit 1
