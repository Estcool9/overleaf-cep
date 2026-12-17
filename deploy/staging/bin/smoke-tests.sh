#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging
STAGING_ALLOWED_BIND_IP="${STAGING_ALLOWED_BIND_IP:-127.0.0.1}"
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

python3 - "$BASE_URL" "$STAGING_ALLOWED_BIND_IP" <<'PY'
import ipaddress
import sys
from urllib.parse import urlsplit

url = urlsplit(sys.argv[1])
address = ipaddress.ip_address(sys.argv[2])
if address.version != 4 or not (address.is_loopback or address.is_private):
    raise SystemExit("STAGING_ALLOWED_BIND_IP must be a loopback/private IPv4 address")
allowed_bind = str(address)
allowed = {"overleaf-staging.est1.dev", "localhost", "127.0.0.1", allowed_bind}
if url.hostname not in allowed:
    raise SystemExit("Smoke tests are restricted to the staging hostname, loopback, or the explicit staging bind IP.")
if url.hostname == "overleaf-staging.est1.dev" and url.scheme != "https":
    raise SystemExit("The staging hostname must use HTTPS.")
if url.hostname != "overleaf-staging.est1.dev" and url.scheme != "http":
    raise SystemExit("Private/loopback smoke tests must use HTTP.")
if url.username or url.password or url.query or url.fragment:
    raise SystemExit("Smoke-test URL must not contain credentials, query, or fragment.")
PY

compose=(docker compose --project-name "$PROJECT_NAME" --project-directory "$STAGING_DIR" --env-file "$ENV_FILE" -f "$STAGING_DIR/compose.yaml")
if [[ -n "${STAGING_COMPOSE_OVERRIDE:-}" ]]; then
  [[ "$STAGING_COMPOSE_OVERRIDE" == "$(basename -- "$STAGING_COMPOSE_OVERRIDE")" ]] || {
    echo "STAGING_COMPOSE_OVERRIDE must be a file name inside deploy/staging" >&2
    exit 78
  }
  override_file="$STAGING_DIR/$STAGING_COMPOSE_OVERRIDE"
  [[ -f "$override_file" ]] || {
    echo "Requested Compose override does not exist: $override_file" >&2
    exit 66
  }
  compose+=( -f "$override_file" )
fi

container_id() {
  local service="$1" id
  id="$("${compose[@]}" ps --all -q "$service")"
  [[ -n "$id" ]] || {
    echo "Staging service has no container: $service" >&2
    exit 1
  }
  printf '%s\n' "$id"
}

assert_healthy() {
  local service="$1" id state
  id="$(container_id "$service")"
  state="$(docker inspect --format '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$id")"
  [[ "$state" == "running healthy" ]] || {
    echo "Staging service is not healthy: $service ($state)" >&2
    exit 1
  }
  printf 'PASS healthy: %s\n' "$service"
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
  printf 'PASS completed: %s\n' "$service"
}

assert_networks() {
  local service="$1" expected="$2" id networks_json
  id="$(container_id "$service")"
  networks_json="$(docker inspect --format '{{json .NetworkSettings.Networks}}' "$id")"
  python3 - "$networks_json" "$expected" "$service" <<'PY'
import json
import sys
actual = set(json.loads(sys.argv[1] or "{}").keys())
expected = set(sys.argv[2].split(","))
if actual != expected:
    raise SystemExit(sys.argv[3] + " network membership mismatch: expected " + str(sorted(expected)) + ", got " + str(sorted(actual)))
print("PASS network isolation: " + sys.argv[3] + " -> " + ",".join(sorted(actual)))
PY
}

assert_active_binding() {
  local service="$1" target_port="$2" allowed_ip="$3" id binding_json
  id="$(container_id "$service")"
  binding_json="$(docker inspect --format '{{json .NetworkSettings.Ports}}' "$id")"
  python3 - "$binding_json" "$target_port" "$allowed_ip" "$service" <<'PY'
import json
import sys
ports = json.loads(sys.argv[1] or "{}")
target = sys.argv[2] + "/tcp"
allowed_ip = sys.argv[3]
service = sys.argv[4]
bindings = ports.get(target) or []
if not bindings:
    raise SystemExit(service + ":" + target + " has no active Docker host binding")
if any(item.get("HostIp") != allowed_ip or not item.get("HostPort") for item in bindings):
    raise SystemExit(service + ":" + target + " has an unexpected active host binding")
print("PASS active host binding: " + service + ":" + target + " -> " + allowed_ip)
PY
}

assert_unpublished() {
  local service="$1" target_port="$2" id host_bindings network_bindings
  id="$(container_id "$service")"
  host_bindings="$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$id")"
  network_bindings="$(docker inspect --format '{{json .NetworkSettings.Ports}}' "$id")"
  python3 - "$host_bindings" "$network_bindings" "$target_port" "$service" <<'PY'
import json
import sys
host = json.loads(sys.argv[1] or "{}") or {}
network = json.loads(sys.argv[2] or "{}") or {}
target = sys.argv[3] + "/tcp"
service = sys.argv[4]
active = network.get(target) or []
if active:
    raise SystemExit(service + ":" + target + " has an active Docker host binding")
configured = host.get(target) or []
if configured:
    addresses = {entry.get("HostIp") for entry in configured}
    if not addresses.issubset({"127.0.0.1", "::1"}):
        raise SystemExit(service + ":" + target + " has a non-loopback requested host binding")
    print("WARN " + service + ":" + target + " has a loopback HostConfig request but no active NetworkSettings binding; it is not currently published, but Compose/container configuration is stale")
else:
    print("PASS no configured or active host publication: " + service + ":" + target)
PY
}

assert_http() {
  local url="$1" status
  status="$(curl --noproxy '*' --silent --show-error --output /dev/null --max-time 15 --write-out '%{http_code}' "$url")"
  [[ "$status" =~ ^(200|301|302|303|307|308)$ ]] || {
    echo "HTTP smoke failed: $url returned $status" >&2
    exit 1
  }
  printf 'PASS HTTP %s: %s\n' "$status" "$url"
}

for service in mongo redis mailpit web; do
  assert_healthy "$service"
done
assert_completed mongo-init
backend_network=estcool9-overleaf-staging-backend
egress_network=estcool9-overleaf-staging-egress
assert_networks mongo "$backend_network"
assert_networks redis "$backend_network"
assert_networks mailpit "$backend_network"
assert_networks web "$backend_network,$egress_network"
assert_active_binding web 80 "$STAGING_ALLOWED_BIND_IP"
assert_unpublished mailpit 1025
assert_unpublished mailpit 8025

web_id="$(container_id web)"
if docker inspect --format '{{range .Mounts}}{{println .Source}}{{end}}' "$web_id" | grep -Eq '/var/run/docker\.sock|/run/podman/podman\.sock'; then
  echo "Web container must never mount Docker or Podman sockets" >&2
  exit 1
fi
printf 'PASS Web has no Docker/Podman socket mount\n'

assert_http "$BASE_URL/login"

if [[ "${ESTCOOL9_RUN_BROWSER_SMOKE:-no}" == "yes" ]]; then
  if [[ -z "${CYPRESS_E2E_USER_EMAIL:-}" || -z "${CYPRESS_E2E_USER_PASSWORD:-}" ]]; then
    echo "BLOCKED authenticated smoke: synthetic Cypress credentials are missing" >&2
    exit 78
  fi
  export CYPRESS_BASE_URL="$BASE_URL"
  if [[ "$BASE_URL" != https://overleaf-staging.est1.dev* && "$BASE_URL" != http://localhost* && "$BASE_URL" != http://127.0.0.1* ]]; then
    echo "BLOCKED authenticated smoke: Cypress accepts only the approved staging hostname or loopback" >&2
    echo "NOT RUN authenticated session / project create-edit-reopen / source download / privacy isolation / PDF compile"
    exit 78
  fi
  if "$SCRIPT_DIR/browser-smoke-tests.sh"; then
    echo "PASS authenticated session: synthetic Cypress login"
    echo "PASS project create/edit/save/reopen: synthetic Cypress scenario"
    echo "NOT RUN source download and cross-user privacy isolation: not covered by the current Cypress scenario"
    echo "NOT RUN real Compile/PDF: the scenario verifies only the fail-closed 503 gate"
  else
    echo "FAIL authenticated/project browser smoke"
    echo "NOT RUN source download / cross-user privacy isolation / real Compile/PDF"
    exit 1
  fi
else
  echo "NOT RUN authenticated session: ESTCOOL9_RUN_BROWSER_SMOKE=yes and synthetic credentials are required"
  echo "NOT RUN project create/edit/save/reopen: requires the authenticated browser smoke"
  echo "NOT RUN source download and cross-user privacy isolation: not covered by the current Cypress scenario"
fi

gallery="$("${compose[@]}" exec -T web printenv OVERLEAF_DISABLE_TEMPLATE_GALLERY)"
[[ "$gallery" == "true" ]] || {
  echo "OVERLEAF_DISABLE_TEMPLATE_GALLERY must remain true in staging" >&2
  exit 1
}
printf 'PASS template gallery setting: disabled in Web configuration\n'

mongo_admin_override="$("${compose[@]}" exec -T web printenv ALLOW_MONGO_ADMIN_CHECK_FAILURES 2>/dev/null || true)"
if [[ "$mongo_admin_override" == "true" ]]; then
  echo "WARN ALLOW_MONGO_ADMIN_CHECK_FAILURES=true bypasses Mongo version/FCV Unauthorized checks; connectivity and transaction checks still apply"
elif [[ -z "$mongo_admin_override" ]]; then
  echo "PASS Mongo admin compatibility checks are not bypassed"
else
  echo "WARN ALLOW_MONGO_ADMIN_CHECK_FAILURES has a non-default value; review explicitly"
fi

gate="$("${compose[@]}" exec -T web printenv CLSI_UNTRUSTED_EXECUTION_ENABLED)"
[[ "$gate" == "false" ]] || {
  echo "CLSI_UNTRUSTED_EXECUTION_ENABLED must remain false until worker acceptance" >&2
  exit 1
}
if "${compose[@]}" exec -T web printenv SANDBOXED_COMPILES >/dev/null 2>&1; then
  echo "SANDBOXED_COMPILES must remain unset; sibling-container execution is not accepted" >&2
  exit 1
fi
printf 'PASS fail-closed execution settings: CLSI_UNTRUSTED_EXECUTION_ENABLED=false; SANDBOXED_COMPILES unset\n'

# shellcheck disable=SC2016 # Expansion is intentionally deferred to the Web container.
"${compose[@]}" exec -T web bash -ec '
  response_file="$(mktemp)"
  trap "rm -f \"$response_file\"" EXIT
  status="$(curl --silent --show-error --output "$response_file" --write-out "%{http_code}" --max-time 10 -X POST http://127.0.0.1:3013/project/agent2-staging-smoke/compile)"
  if [[ "$status" != "503" ]] || ! grep -q "UNTRUSTED_EXECUTION_DISABLED" "$response_file"; then
    echo "FAIL CLSI runtime guard: expected HTTP 503 with UNTRUSTED_EXECUTION_DISABLED; got HTTP $status" >&2
    echo "NOT RUN real LaTeX compilation, PDF retrieval, PDF signature/size validation, or pdfinfo."
    exit 1
  fi
'
printf 'PASS fail-closed CLSI guard (HTTP 503); this is NOT a PDF compile test\n'
echo 'NOT RUN real LaTeX compilation, PDF retrieval, PDF signature/size validation, or pdfinfo: no accepted isolated worker is deployed.'
