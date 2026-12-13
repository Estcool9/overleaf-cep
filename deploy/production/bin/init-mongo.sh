#!/usr/bin/env bash
set -Eeuo pipefail

: "${MONGO_ROOT_USERNAME:?MONGO_ROOT_USERNAME is required}"
: "${OVERLEAF_MONGO_APP_USERNAME:?OVERLEAF_MONGO_APP_USERNAME is required}"

ROOT_PASSWORD_FILE=/run/secrets/mongo_root_password
APP_PASSWORD_FILE=/run/secrets/mongo_app_password
[[ -s "$ROOT_PASSWORD_FILE" && -s "$APP_PASSWORD_FILE" ]] || {
  echo "MongoDB bootstrap secrets are missing or empty" >&2
  exit 78
}

ROOT_PASSWORD="$(< "$ROOT_PASSWORD_FILE")"
OVERLEAF_MONGO_APP_PASSWORD="$(< "$APP_PASSWORD_FILE")"
export OVERLEAF_MONGO_APP_PASSWORD

mongo_cli=(
  mongosh --quiet --host mongo --port 27017
  --username "$MONGO_ROOT_USERNAME"
  --password "$ROOT_PASSWORD"
  --authenticationDatabase admin
)

# The official image creates the first admin user before its final replSet start.
"${mongo_cli[@]}" --eval '
  try {
    rs.status()
    print("Replica set already initialized")
  } catch (error) {
    if (error.codeName !== "NotYetInitialized" && error.code !== 94) {
      throw error
    }
    const result = rs.initiate({
      _id: "overleaf",
      members: [{ _id: 0, host: "mongo:27017" }]
    })
    if (result.ok !== 1 && result.codeName !== "AlreadyInitialized") {
      printjson(result)
      quit(1)
    }
  }
'

primary_ready=false
for ((attempt = 0; attempt < 60; attempt++)); do
  if "${mongo_cli[@]}" --eval 'quit(db.hello().isWritablePrimary ? 0 : 1)' >/dev/null 2>&1; then
    primary_ready=true
    break
  fi
  if (( attempt % 15 == 0 )); then
    printf 'Waiting for MongoDB primary election (%s/60)\n' "$attempt" >&2
  if (( attempt % 10 == 0 )); then
    printf 'Waiting for MongoDB primary election (attempt %s/60)\n' "$attempt" >&2
  fi
  sleep 2
done

if [[ "$primary_ready" != true ]]; then
  echo "MongoDB replica set did not elect a primary within 120 seconds" >&2
  exit 1
fi

# Never reset an existing database credential automatically.
"${mongo_cli[@]}" sharelatex --eval '
  const appDb = db.getSiblingDB("sharelatex")
  const username = process.env.OVERLEAF_MONGO_APP_USERNAME
  const password = process.env.OVERLEAF_MONGO_APP_PASSWORD
  if (!username || !password) {
    throw new Error("Overleaf MongoDB application credentials are missing")
  }
  if (!appDb.getUser(username)) {
    appDb.createUser({
      user: username,
      pwd: password,
      roles: [{ role: "readWrite", db: "sharelatex" }]
    })
    print("Created least-privilege Overleaf MongoDB user")
  } else {
    print("Overleaf MongoDB user exists; existing credentials left unchanged")
  }
'
