#!/usr/bin/env bash
set -Eeuo pipefail

read_secret() {
  local file="$1"
  if [[ ! -s "$file" ]]; then
    echo "Required Overleaf secret is missing or empty: $file" >&2
    exit 78
  fi
  cat -- "$file"
}

url_encode() {
  python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"
}

mongo_user="${OVERLEAF_MONGO_APP_USERNAME:-overleaf_app}"
mongo_password="$(read_secret /run/secrets/mongo_app_password)"
redis_password="$(read_secret /run/secrets/redis_password)"
session_secret="$(read_secret /run/secrets/overleaf_session_secret)"
invite_secret="$(read_secret /run/secrets/overleaf_invite_token_secret)"

mongo_user_encoded="$(url_encode "$mongo_user")"
mongo_password_encoded="$(url_encode "$mongo_password")"

export OVERLEAF_MONGO_URL="mongodb://${mongo_user_encoded}:${mongo_password_encoded}@mongo:27017/sharelatex?authSource=sharelatex&replicaSet=overleaf"
export OVERLEAF_REDIS_PASS="$redis_password"
export OVERLEAF_SESSION_SECRET="$session_secret"
export OVERLEAF_INVITE_TOKEN_SECRET="$invite_secret"

# Keep compilation closed until the dedicated worker and adversarial tests pass.
export CLSI_UNTRUSTED_EXECUTION_ENABLED=false
export ENABLE_CONVERSIONS=false

unset mongo_password redis_password session_secret invite_secret
exec /sbin/my_init
