#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/../../.." && pwd)"

: "${ESTCOOL9_DEPLOYMENT_ENV:?Set ESTCOOL9_DEPLOYMENT_ENV=staging explicitly.}"
: "${ESTCOOL9_CONFIRM_STAGING_SMOKE:?Set ESTCOOL9_CONFIRM_STAGING_SMOKE=yes explicitly.}"
: "${CYPRESS_E2E_USER_EMAIL:?Use a dedicated synthetic staging account.}"
: "${CYPRESS_E2E_USER_PASSWORD:?Use a dedicated synthetic staging account password.}"

if [[ "$ESTCOOL9_DEPLOYMENT_ENV" != "staging" || "$ESTCOOL9_CONFIRM_STAGING_SMOKE" != "yes" ]]; then
  echo "Refusing browser smoke tests without explicit staging confirmation." >&2
  exit 64
fi

BASE_URL="${CYPRESS_BASE_URL:-${OVERLEAF_SMOKE_BASE_URL:-https://overleaf-staging.est1.dev}}"
export CYPRESS_BASE_URL="$BASE_URL"

python3 - "$CYPRESS_BASE_URL" <<'PY'
import sys
from urllib.parse import urlsplit

url = urlsplit(sys.argv[1])
allowed = {"overleaf-staging.est1.dev", "localhost", "127.0.0.1"}
if url.hostname not in allowed:
    raise SystemExit("Refusing browser smoke tests outside the dedicated staging host or loopback.")
if url.hostname == "overleaf-staging.est1.dev" and url.scheme != "https":
    raise SystemExit("The staging hostname must use HTTPS.")
if url.hostname != "overleaf-staging.est1.dev" and url.scheme != "http":
    raise SystemExit("Loopback smoke tests must use HTTP.")
if url.username or url.password or url.query or url.fragment or url.path not in ("", "/"):
    raise SystemExit("CYPRESS_BASE_URL must be an origin without credentials, path, query, or fragment.")
PY

cd "$ROOT_DIR"
corepack yarn workspace @overleaf/web cypress run \
  --config-file cypress.e2e.staging-smoke.config.ts \
  --spec cypress/e2e/staging-smoke.cy.ts
