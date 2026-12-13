#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging

: "${ESTCOOL9_DEPLOYMENT_ENV:?Set ESTCOOL9_DEPLOYMENT_ENV=staging}"
[[ "$ESTCOOL9_DEPLOYMENT_ENV" == "staging" ]] || {
  echo "Refusing smoke test outside the staging environment" >&2
  exit 78
}
[[ -f "$ENV_FILE" ]] || {
  echo "Missing staging .env file" >&2
  exit 78
}
for command_name in docker curl; do
  command -v "$command_name" >/dev/null 2>&1 || {
    echo "Required command is missing: $command_name" >&2
    exit 127
  }
done

compose=(docker compose --project-name "$PROJECT_NAME" --project-directory "$STAGING_DIR" --env-file "$ENV_FILE" -f "$STAGING_DIR/compose.yaml")

container_id() {
  local service="$1"
  local id
  id="$("${compose[@]}" ps --all -q "$service")"
  [[ -n "$id" ]] || {
    echo "Staging service has no container: $service" >&2
    exit 1
  }
  printf '%s\n' "$id"
}

assert_running() {
  local service="$1"
  local id state
  id="$(container_id "$service")"
  state="$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}' "$id")"
  [[ "$state" == running\ healthy || "$state" == running\ none ]] || {
    echo "Staging service is not ready: $service ($state)" >&2
    exit 1
  }
  printf 'PASS service readiness: %s\n' "$service"
}

assert_completed() {
  local service="$1"
  local id state exit_code
  id="$(container_id "$service")"
  state="$(docker inspect --format '{{.State.Status}}' "$id")"
  exit_code="$(docker inspect --format '{{.State.ExitCode}}' "$id")"
  [[ "$state" == exited && "$exit_code" == 0 ]] || {
    echo "Staging one-shot service failed: $service ($state, exit $exit_code)" >&2
    exit 1
  }
  printf 'PASS one-shot service: %s\n' "$service"
}

assert_loopback_port() {
  local service="$1"
  local target_port="$2"
  local published
  local found=false
  while IFS= read -r published; do
    [[ -n "$published" ]] || continue
    [[ "$published" == 127.0.0.1:* ]] || {
      echo "Staging port is not bound to loopback: $service $target_port -> $published" >&2
      exit 1
    }
    found=true
  done < <("${compose[@]}" port "$service" "$target_port")
  [[ "$found" == true ]] || {
    echo "Expected staging port is not published: $service:$target_port" >&2
    exit 1
  }
  printf 'PASS loopback-only port: %s:%s\n' "$service" "$target_port"
}

assert_http() {
  local url="$1"
  local status
  status="$(curl --noproxy '*' --silent --show-error --output /dev/null --max-time 10 --write-out '%{http_code}' "$url")"
  [[ "$status" =~ ^(200|301|302|303|307|308)$ ]] || {
    echo "Staging HTTP smoke test failed: $url returned $status" >&2
    exit 1
  }
  printf 'PASS HTTP endpoint (%s): %s\n' "$status" "$url"
}

assert_running mongo
assert_running redis
assert_running mailpit
assert_running web
assert_completed mongo-init

assert_loopback_port web 80
assert_loopback_port mailpit 1025
assert_loopback_port mailpit 8025

web_port="$("${compose[@]}" port web 80 | sed -n '1s/.*://p')"
mailpit_port="$("${compose[@]}" port mailpit 8025 | sed -n '1s/.*://p')"
[[ "$web_port" =~ ^[0-9]+$ && "$mailpit_port" =~ ^[0-9]+$ ]] || {
  echo "Unable to determine loopback staging ports" >&2
  exit 1
}

web_id="$(container_id web)"
if docker inspect --format '{{range .Mounts}}{{println .Source}}{{end}}' "$web_id" | grep -Fq '/var/run/docker.sock'; then
  echo "Staging web container must never mount the host Docker socket" >&2
  exit 1
fi

"${compose[@]}" exec -T web bash -ec '
  [[ "${CLSI_UNTRUSTED_EXECUTION_ENABLED:-false}" == "false" ]]
  [[ "${ENABLE_CONVERSIONS:-false}" == "false" ]]
  [[ "${OVERLEAF_DISABLE_TEMPLATE_GALLERY:-false}" == "true" ]]
'
printf 'PASS fail-closed compilation, conversions and template gallery flags\n'

assert_http "http://127.0.0.1:$web_port/login"
assert_http "http://127.0.0.1:$mailpit_port/"

echo "Staging smoke checks passed. Compilation remains intentionally disabled pending the isolated worker acceptance."
