#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$ROOT_DIR/deploy/staging"
COMPOSE_FILE="$STAGING_DIR/compose.yaml"
TMP_DIR="$(mktemp -d)"
cleanup() { rm -rf "$TMP_DIR"; }
trap cleanup EXIT

for secret in mongo_root_password mongo_app_password mongo_keyfile redis_password overleaf_session_secret overleaf_invite_token_secret; do
  printf 'temporary-ci-only-secret-not-for-deployment\n' > "$TMP_DIR/$secret"
  chmod 0600 "$TMP_DIR/$secret"
done

digest='sha256:0000000000000000000000000000000000000000000000000000000000000000'
cat > "$TMP_DIR/compose.env" <<EOF
OVERLEAF_IMAGE=ghcr.io/estcool9/overleaf-ce@$digest
MONGO_IMAGE=mongo:8.0@$digest
REDIS_IMAGE=redis:7.4@$digest
MAILPIT_IMAGE=axllent/mailpit:v1.27.8@$digest
OVERLEAF_SITE_URL=https://overleaf-staging.example.invalid
OVERLEAF_BIND_ADDRESS=127.0.0.1
OVERLEAF_HTTP_PORT=8080
OVERLEAF_TRUSTED_PROXY_IPS=loopback
MAILPIT_SMTP_PORT=1025
MAILPIT_UI_PORT=8025
MONGO_ROOT_USERNAME=overleaf_admin
OVERLEAF_MONGO_APP_USERNAME=overleaf_app
MONGO_ROOT_PASSWORD_FILE=$TMP_DIR/mongo_root_password
MONGO_APP_PASSWORD_FILE=$TMP_DIR/mongo_app_password
MONGO_KEYFILE_FILE=$TMP_DIR/mongo_keyfile
REDIS_PASSWORD_FILE=$TMP_DIR/redis_password
OVERLEAF_SESSION_SECRET_FILE=$TMP_DIR/overleaf_session_secret
OVERLEAF_INVITE_TOKEN_SECRET_FILE=$TMP_DIR/overleaf_invite_token_secret
EOF

compose=(docker compose --project-name estcool9-overleaf-staging-ct116 --project-directory "$STAGING_DIR" --env-file "$TMP_DIR/compose.env" -f "$COMPOSE_FILE")
"${compose[@]}" config --quiet
rendered="$("${compose[@]}" config)"

if grep -Fq '/var/run/docker.sock' <<< "$rendered"; then
  echo "The staging compose must not mount the Docker socket" >&2
  exit 1
fi
grep -Fq 'CLSI_UNTRUSTED_EXECUTION_ENABLED: "false"' <<< "$rendered"
grep -Fq 'OVERLEAF_DISABLE_TEMPLATE_GALLERY: "true"' <<< "$rendered"
grep -Fq 'name: estcool9-overleaf-staging-ct116-backend' <<< "$rendered"
grep -Fq 'name: estcool9-overleaf-staging-ct116-mongo' <<< "$rendered"

while IFS= read -r image_ref; do
  [[ "$image_ref" =~ @sha256:[0-9a-f]{64}$ ]] || {
    echo "Unpinned staging image in Compose render: $image_ref" >&2
    exit 1
  }
done < <("${compose[@]}" config --images)

echo "Staging Compose structure, digest pins, dedicated network/volume names and fail-closed flags are valid; no services were started."
