#!/usr/bin/env bash
# Restores a directory written by backup.sh, on this host or on a new one.
# Usage: restore.sh <backup directory>   (FORCE=1 replaces existing data)
set -Eeuo pipefail
src="$(cd -- "${1:?Usage: restore.sh <backup directory>}" && pwd)"
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
[[ -f .env ]] || { echo "Create .env first ($src/env is the saved copy)" >&2; exit 1; }
(cd "$src" && sha256sum --check --quiet SHA256SUMS)

docker compose up -d --wait mongo redis
users="$(docker compose exec -T mongo mongosh --quiet sharelatex --eval 'db.users.countDocuments()')"
if [[ "$users" != 0 && "${FORCE:-0}" != 1 ]]; then
  echo "This instance already has $users accounts. Set FORCE=1 to replace all its data." >&2
  exit 1
fi
docker compose stop web git-bridge

docker compose exec -T mongo mongosh --quiet sharelatex --eval 'quit(db.dropDatabase().ok ? 0 : 1)'
docker compose exec -T mongo mongorestore --quiet --archive --gzip < "$src/mongo.archive.gz"

docker compose stop redis
# Load the snapshot without AOF, then let Redis write the AOF it needs to start.
# shellcheck disable=SC2016
docker compose run --rm --no-deps -T --entrypoint sh redis -ec '
  find /data -mindepth 1 -delete
  cat > /data/dump.rdb
  redis-server --dir /data --appendonly no --daemonize yes >/dev/null
  until redis-cli ping 2>/dev/null | grep -q PONG; do sleep 0.5; done
  redis-cli config set appendonly yes >/dev/null
  until redis-cli info persistence | tr -d "\r" | grep -qx "aof_rewrite_in_progress:0" && [ -s /data/appendonly.aof ]; do sleep 0.5; done
  echo "Redis keys restored: $(redis-cli dbsize)"
  redis-cli shutdown save
' < "$src/redis.rdb"

docker compose run --rm --no-deps -T --entrypoint sh web -ec '
  mkdir -p /var/lib/overleaf/data
  find /var/lib/overleaf/data -mindepth 1 -delete
  tar -C /var/lib/overleaf/data -xzf -
  chown www-data:www-data /var/lib/overleaf /var/lib/overleaf/data
' < "$src/files.tar.gz"

docker compose up -d --wait --wait-timeout 420
echo "Restore finished. Run bash bin/smoke.sh to check it."
