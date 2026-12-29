#!/usr/bin/env bash
# Online backup of accounts, projects, history, sessions and configuration.
# Usage: backup.sh [destination directory]
set -Eeuo pipefail
umask 077
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

root="${BACKUP_ROOT:-/var/backups/overleaf}"
keep="${BACKUP_KEEP:-7}"
dest="${1:-$root/$(date +%Y%m%d-%H%M%S)}"
[[ ! -e "$dest" ]] || { echo "Refusing to overwrite $dest" >&2; exit 1; }
mkdir -p "$dest.partial"
trap 'rm -rf "$dest.partial"' EXIT

# Database first: files are only ever added, so the later archive covers it.
docker compose exec -T mongo mongodump --quiet --archive --gzip --db sharelatex > "$dest.partial/mongo.archive.gz"
docker compose exec -T redis sh -ec 'redis-cli --rdb /tmp/backup.rdb >/dev/null; cat /tmp/backup.rdb; rm /tmp/backup.rdb' > "$dest.partial/redis.rdb"
# tar exits 1 when a live file changes while being read, which is expected here.
docker compose exec -T web tar -C /var/lib/overleaf/data --exclude=./compiles --exclude=./cache --exclude=./output -czf - . > "$dest.partial/files.tar.gz" || [[ $? -eq 1 ]]
cp .env "$dest.partial/env"

tar -tzf "$dest.partial/files.tar.gz" >/dev/null
docker compose exec -T mongo mongorestore --quiet --dryRun --archive --gzip < "$dest.partial/mongo.archive.gz"
(cd "$dest.partial" && sha256sum -- * > SHA256SUMS)
mv "$dest.partial" "$dest"

if [[ $# -eq 0 ]]; then
  find "$root" -mindepth 1 -maxdepth 1 -type d -name '[0-9]*-[0-9]*' ! -name '*.partial' | sort -r | tail -n +"$((keep + 1))" | xargs -r rm -rf --
fi
echo "Backup written to $dest ($(du -sh "$dest" | cut -f1))"
