#!/usr/bin/env bash
set -Eeuo pipefail

KEYFILE_SOURCE=/run/secrets/mongo_keyfile
KEYFILE_TARGET=/tmp/estcool9-mongo-keyfile

if [[ ! -s "$KEYFILE_SOURCE" ]]; then
  echo "Required MongoDB replica-set keyfile is missing or empty" >&2
  exit 78
fi

install -o mongodb -g mongodb -m 0400 "$KEYFILE_SOURCE" "$KEYFILE_TARGET"
exec /usr/local/bin/docker-entrypoint.sh "$@"
