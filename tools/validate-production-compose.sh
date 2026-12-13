#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_FILE="$ROOT_DIR/deploy/production/compose.yaml"
tmp_dir="$(mktemp -d)"
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT

for secret in mongo_root_password mongo_app_password mongo_keyfile redis_password overleaf_session_secret overleaf_invite_token_secret; do
  printf 'temporary-ci-only-secret-not-for-deployment\n' > "$tmp_dir/$secret"
  chmod 0600 "$tmp_dir/$secret"
done

digest='sha256:0000000000000000000000000000000000000000000000000000000000000000'
cat > "$tmp_dir/compose.env" <<EOF
OVERLEAF_IMAGE=ghcr.io/estcool9/overleaf-ce@$digest
MONGO_IMAGE=mongo:8.0@$digest
REDIS_IMAGE=redis:7.4@$digest
MAILPIT_IMAGE=axllent/mailpit:v1.27.8@$digest
OVERLEAF_SITE_URL=https://overleaf-staging.example.invalid
OVERLEAF_BIND_ADDRESS=127.0.0.1
OVERLEAF_HTTP_PORT=8080
MAILPIT_UI_PORT=8025
MONGO_ROOT_USERNAME=overleaf_admin
OVERLEAF_MONGO_APP_USERNAME=overleaf_app
MONGO_ROOT_PASSWORD_FILE=$tmp_dir/mongo_root_password
MONGO_APP_PASSWORD_FILE=$tmp_dir/mongo_app_password
MONGO_KEYFILE_FILE=$tmp_dir/mongo_keyfile
REDIS_PASSWORD_FILE=$tmp_dir/redis_password
OVERLEAF_SESSION_SECRET_FILE=$tmp_dir/overleaf_session_secret
OVERLEAF_INVITE_TOKEN_SECRET_FILE=$tmp_dir/overleaf_invite_token_secret
EOF

docker compose --project-directory "$ROOT_DIR/deploy/production" --env-file "$tmp_dir/compose.env" -f "$COMPOSE_FILE" config --quiet
echo "Compose structure and required secret paths are valid; no services were started."
