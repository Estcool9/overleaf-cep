#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging
BASE_URL="${OVERLEAF_SMOKE_BASE_URL:-http://127.0.0.1:8080}"

: "${ESTCOOL9_DEPLOYMENT_ENV:?Set ESTCOOL9_DEPLOYMENT_ENV=staging}"
[[ "$ESTCOOL9_DEPLOYMENT_ENV" == "staging" ]] || {
  echo "Refusing smoke test outside the staging environment" >&2
  exit 78
}
[[ "${ESTCOOL9_CONFIRM_STAGING_SMOKE:-}" == "yes" ]] || {
  echo "Set ESTCOOL9_CONFIRM_STAGING_SMOKE=yes to run staging-only smoke checks." >&2
  exit 78
}
[[ -f "$ENV_FILE" ]] || {
  echo "Missing staging .env file: $ENV_FILE" >&2
  exit 66
}
for command_name in docker curl python3; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "Required command is missing: $command_name" >&2
    exit 127
  }
done

python3 - "$BASE_URL" <<'PY'
import sys
from urllib.parse import urlsplit

url = urlsplit(sys.argv[1])
allowed = {"overleaf-staging.est1.dev", "localhost", "127.0.0.1"}
if url.hostname not in allowed:
    raise SystemExit("Smoke tests are restricted to the staging hostname or loopback.")
if url.hostname == "overleaf-staging.est1.dev" and url.scheme != "https":
    raise SystemExit("The staging hostname must use HTTPS.")
if url.hostname != "overleaf-staging.est1.dev" and url.scheme != "http":
    raise SystemExit("Loopback smoke tests must use HTTP.")
if url.username or url.password or url.query or url.fragment:
    raise SystemExit("Smoke-test URL must not contain credentials, query, or fragment.")
PY

compose=(docker compose --project-name "$PROJECT_NAME" --project-directory "$STAGING_DIR" --env-file "$ENV_FILE" -f "$STAGING_DIR/compose.yaml")

container_id() {
  local service="$1" id
  id="$("${compose[@]}" ps --all -q "$service")"
  [[ -n "$id" ]] || {
    echo "Staging service has no container: $service" >&2
    exit 1
  }
  printf '%s\\n' "$id"
}

assert_healthy() {
  local service="$1" id state
  id="$(container_id "$service")"
  state="$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$id")"
  [[ "$state" == "running healthy" ]] || {
    echo "Staging service is not healthy: $service ($state)" >&2
    exit 1
  }
  printf 'PASS healthy: %s\\n' "$service"
}

assert_completed() {
  local service="$1" id state exit_code
  id="$(container_id "$service")"
  state="$(docker inspect --format '{{.State.Status}}' "$id")"
  exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$id")"
  [[ "$state" == "exited" && "$exit_code" == "0" ]] || {
    echo "Staging one-shot service failed: $service ($state, exit $exit_code)" >&2
    exit 1
  }
  printf 'PASS completed: %s\\n' "$service"
}

assert_loopback_port() {
  local service="$1" target_port="$2" published found=false
  while IFS= read -r published; do
    [[ -n "$published" ]] || continue
    [[ "$published" == 127.0.0.1:* ]] || {
      echo "Non-loopback staging port: $service:$target_port -> $published" >&2
      exit 1
    }
    found=true
  done < <("${compose[@]}" port "$service" "$target_port")
  [[ "$found" == true ]] || {
    echo "Expected published port missing: $service:$target_port" >&2
    exit 1
  }
  printf 'PASS loopback port: %s:%s\\n' "$service" "$target_port"
}

assert_http() {
  local url="$1" status
  status="$(curl --noproxy '*' --silent --show-error --output /dev/null --max-time 15 --write-out '%{http_code}' "$url")"
  [[ "$status" =~ ^(200|301|302|303|307|308)$ ]] || {
    echo "HTTP smoke failed: $url returned $status" >&2
    exit 1
  }
  printf 'PASS HTTP %s: %s\\n' "$status" "$url"
}

for service in mongo redis mailpit web; do
  assert_healthy "$service"
done
assert_completed mongo-init
assert_loopback_port web 80
assert_loopback_port mailpit 1025
assert_loopback_port mailpit 8025

web_id="$(container_id web)"
if docker inspect --format '{{range .Mounts}}{{println .Source}}{{end}}' "$web_id" | grep -Fq '/var/run/docker.sock'; then
  echo "Web container must never mount the host Docker socket" >&2
  exit 1
fi
printf 'PASS web has no Docker socket mount\\n'

assert_http "$BASE_URL/login"

echo "Checking CLSI fail-closed behavior (compilation is intentionally unavailable)."
gate="$("${compose[@]}" exec -T web printenv CLSI_UNTRUSTED_EXECUTION_ENABLED)"
[[ "$gate" == "false" ]] || {
  echo "CLSI_UNTRUSTED_EXECUTION_ENABLED must remain false" >&2
  exit 1
}
"${compose[@]}" exec -T web bash -ec '
  response_file="$(mktemp)"
  trap "rm -f \"$response_file\"" EXIT
  status="$(curl --silent --show-error --output "$response_file" --write-out "%{http_code}" \\
    --max-time 10 -X POST http://127.0.0.1:3013/project/agent2-staging-smoke/compile)"
  [[ "$status" == "503" ]] || {
    echo "Expected fail-closed CLSI HTTP 503; got $status" >&2
    cat "$response_file" >&2
    exit 1
  }
  grep -q "UNTRUSTED_EXECUTION_DISABLED" "$response_file"
'
printf 'PASS CLSI fail-closed gate\\n'

echo "Staging smoke checks passed. No project was created and no PDF compilation was executed."
