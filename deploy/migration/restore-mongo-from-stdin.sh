#!/usr/bin/env bash
# Run only inside the isolated Mongo container. Reads its Docker secret without exposing it.
set -Eeuo pipefail
umask 077

CONFIG=/dev/shm/agent2-mongorestore.yaml
CHECK=/dev/shm/agent2-mongorestore-check.js
trap 'rm -f "$CONFIG" "$CHECK"' EXIT

password="$(< /run/secrets/mongo_root_password)"
uri="mongodb://$MONGO_INITDB_ROOT_USERNAME:$password@127.0.0.1:27017/sharelatex?authSource=admin&replicaSet=overleaf"
printf 'uri: "%s"\n' "$uri" > "$CONFIG"
chmod 0600 "$CONFIG"

# Refuse to import into a non-empty database. There is deliberately no --drop.
printf 'const c = new Mongo("%s"); const d = c.getDB("sharelatex"); const n = d.getCollectionNames(); if (n.length !== 0) { quit(42); }\n' "$uri" > "$CHECK"
chmod 0600 "$CHECK"
unset password uri
mongosh --nodb --quiet --file "$CHECK" >/dev/null
mongorestore --config="$CONFIG" --archive --gzip --stopOnError
