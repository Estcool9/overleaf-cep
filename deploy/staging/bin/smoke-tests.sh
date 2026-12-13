#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ROOT_DIR="$(cd -- "$STAGING_DIR/../.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging-ct116

: "${ESTCOOL9_DEPLOYMENT_ENV:?Set ESTCOOL9_DEPLOYMENT_ENV=staging}"
[[ "$ESTCOOL9_DEPLOYMENT_ENV" == "staging" ]] || {
  echo "Refusing to run staging smoke tests outside staging" >&2
  exit 78
}
: "${CYPRESS_BASE_URL:?Set CYPRESS_BASE_URL to the dedicated staging HTTPS URL}"
: "${CYPRESS_E2E_USER_EMAIL:?A pre-provisioned synthetic staging user is required}"
: "${CYPRESS_E2E_USER_PASSWORD:?A synthetic staging password is required}"

command -v curl >/dev/null 2>&1 || { echo "curl is required" >&2; exit 127; }
command -v python3 >/dev/null 2>&1 || { echo "python3 is required" >&2; exit 127; }
command -v docker >/dev/null 2>&1 || { echo "docker is required" >&2; exit 127; }
command -v corepack >/dev/null 2>&1 || { echo "Corepack is required for Cypress" >&2; exit 127; }

cd "$STAGING_DIR"
compose=(docker compose --project-name "$PROJECT_NAME" --project-directory "$STAGING_DIR" --env-file "$ENV_FILE" -f compose.yaml)
"${compose[@]}" ps --all

echo "[1/4] Checking the staging login endpoint"
curl --fail --silent --show-error --location --connect-timeout 5 --max-time 20 \
  --output /dev/null "${CYPRESS_BASE_URL%/}/login"

echo "[2/4] Running synthetic browser login/project/save checks and verifying compile fail-closed"
(
  cd "$ROOT_DIR"
  CYPRESS_BASE_URL="$CYPRESS_BASE_URL" \
  CYPRESS_E2E_USER_EMAIL="$CYPRESS_E2E_USER_EMAIL" \
  CYPRESS_E2E_USER_PASSWORD="$CYPRESS_E2E_USER_PASSWORD" \
  CYPRESS_VIDEO=false \
    corepack yarn workspace @overleaf/web cypress run \
      --config-file cypress.e2e.staging-smoke.config.ts \
      --spec cypress/e2e/staging-smoke.cy.ts
)

echo "[3/4] Running a trusted synthetic LaTeX fixture with native latexmk inside the web image"
web_container="$("${compose[@]}" ps -q web)"
[[ -n "$web_container" ]] || {
  echo "The staging web container is not running" >&2
  exit 1
}
tmp_dir="$(mktemp -d)"
container_dir="/tmp/estcool9-staging-smoke-$$"
cleanup() {
  docker exec "$web_container" rm -rf "$container_dir" >/dev/null 2>&1 || true
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

fixture_dir="$ROOT_DIR/qa/latex-regression/pdflatex-basic"
[[ -d "$fixture_dir" && -s "$fixture_dir/main.tex" ]] || {
  echo "The synthetic pdflatex fixture is missing" >&2
  exit 1
}
cp -a "$fixture_dir/." "$tmp_dir/"
docker exec "$web_container" mkdir -p "$container_dir"
docker cp "$tmp_dir/." "$web_container:$container_dir/"
docker exec "$web_container" bash -ec \
  "cd '$container_dir' && command -v latexmk >/dev/null && latexmk -pdf -interaction=nonstopmode -halt-on-error main.tex"
docker exec "$web_container" test -s "$container_dir/main.pdf"

echo "[4/4] Sending a synthetic SMTP message to local Mailpit and checking its API"
MAILPIT_SMTP_HOST="${MAILPIT_SMTP_HOST:-127.0.0.1}"
MAILPIT_SMTP_PORT="${MAILPIT_SMTP_PORT:-1025}"
MAILPIT_API_URL="${MAILPIT_API_URL:-http://127.0.0.1:8025}"
SMTP_SMOKE_TOKEN="estcool9-staging-smoke-$(date -u +%Y%m%dT%H%M%SZ)-$$"
export SMTP_SMOKE_TOKEN
python3 - "$MAILPIT_SMTP_HOST" "$MAILPIT_SMTP_PORT" <<'PY'
import os
import smtplib
import sys
from email.message import EmailMessage

host, port = sys.argv[1], int(sys.argv[2])
token = os.environ["SMTP_SMOKE_TOKEN"]
message = EmailMessage()
message["From"] = "no-reply@estcool9.invalid"
message["To"] = "staging-smoke@estcool9.invalid"
message["Subject"] = token
message.set_content("Synthetic staging SMTP preflight. External delivery is not configured.")

with smtplib.SMTP(host, port, timeout=15) as client:
    client.send_message(message)
PY

if ! curl --fail --silent --show-error --connect-timeout 5 --max-time 20 \
  --get --data-urlencode "query=$SMTP_SMOKE_TOKEN" \
  "$MAILPIT_API_URL/api/v1/search" | grep -Fq "$SMTP_SMOKE_TOKEN"; then
  echo "Mailpit did not return the synthetic SMTP preflight message" >&2
  exit 1
fi

unset SMTP_SMOKE_TOKEN
echo "Smoke tests passed. This does not prove that the Overleaf/CLSI compile route works: it is intentionally gated off."
