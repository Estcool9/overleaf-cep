#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging-ct116
BASE_URL="${OVERLEAF_SMOKE_BASE_URL:-https://overleaf-staging.est1.dev}"
SMTP_PORT="${MAILPIT_SMTP_PORT:-1025}"

[[ "${ESTCOOL9_DEPLOYMENT_ENV:-}" == "staging" ]] || {
  echo "Refusing smoke test outside ESTCOOL9_DEPLOYMENT_ENV=staging" >&2
  exit 78
}
[[ "${ESTCOOL9_CONFIRM_STAGING_SMOKE:-}" == "yes" ]] || {
  echo "Set ESTCOOL9_CONFIRM_STAGING_SMOKE=yes to run staging-only smoke checks." >&2
  exit 78
}
[[ -f "$ENV_FILE" ]] || {
  echo "Missing staging .env: $ENV_FILE" >&2
  exit 66
}
command -v docker >/dev/null 2>&1 || { echo "docker is required" >&2; exit 127; }
command -v curl >/dev/null 2>&1 || { echo "curl is required" >&2; exit 127; }
command -v python3 >/dev/null 2>&1 || { echo "python3 is required" >&2; exit 127; }

python3 - "$BASE_URL" <<'PY'
import sys
from urllib.parse import urlparse

url = urlparse(sys.argv[1])
if url.hostname == "overleaf-staging.est1.dev":
    if url.scheme != "https":
        raise SystemExit("The staging hostname must use HTTPS")
elif url.hostname in {"127.0.0.1", "localhost"}:
    if url.scheme != "http":
        raise SystemExit("Loopback smoke tests must use HTTP")
else:
    raise SystemExit(
        "Smoke tests are restricted to overleaf-staging.est1.dev or loopback; "
        "production overleaf.est1.dev is not an allowed target."
    )
PY

compose=(docker compose --project-name "$PROJECT_NAME" --project-directory "$STAGING_DIR" --env-file "$ENV_FILE" -f "$STAGING_DIR/compose.yaml")

echo "Checking staging service health (no services are started by this script)."
for service in mongo redis web; do
  container_id="$("${compose[@]}" ps -q "$service")"
  [[ -n "$container_id" ]] || {
    echo "Missing staging container: $service" >&2
    exit 1
  }
  health="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}missing{{end}}' "$container_id")"
  [[ "$health" == "healthy" ]] || {
    echo "Staging service $service is not healthy: $health" >&2
    exit 1
  }
done

echo "Checking the staging login endpoint."
http_code="$(curl --silent --show-error --output /dev/null --write-out '%{http_code}' --max-time 15 "$BASE_URL/login")"
case "$http_code" in
  200|301|302|303|307|308) ;;
  *) echo "Unexpected staging login HTTP status: $http_code" >&2; exit 1 ;;
esac

echo "Checking that CLSI refuses untrusted compilation by default."
gate="$(${compose[@]} exec -T web printenv CLSI_UNTRUSTED_EXECUTION_ENABLED)"
[[ "$gate" == "false" ]] || {
  echo "CLSI_UNTRUSTED_EXECUTION_ENABLED must remain false" >&2
  exit 1
}
${compose[@]} exec -T web bash -ec '
  response_file="$(mktemp)"
  trap "rm -f \"$response_file\"" EXIT
  status="$(curl --silent --show-error --output "$response_file" --write-out "%{http_code}" \
    --max-time 10 -X POST \
    http://127.0.0.1:3013/project/estcool9-staging-smoke/compile)"
  [[ "$status" == "503" ]] || {
    echo "Expected CLSI fail-closed HTTP 503; got $status" >&2
    cat "$response_file" >&2
    exit 1
  }
  grep -q "UNTRUSTED_EXECUTION_DISABLED" "$response_file"
'

echo "Sending a synthetic message to local Mailpit only (no external SMTP)."
python3 - "$SMTP_PORT" <<'PY'
import smtplib
import sys
import uuid
from email.message import EmailMessage

port = int(sys.argv[1])
message = EmailMessage()
message["From"] = "no-reply@estcool9.invalid"
message["To"] = "staging-smoke@example.invalid"
message["Subject"] = f"Estcool9 staging smoke {uuid.uuid4()}"
message.set_content("Synthetic staging-only Mailpit delivery check.")

with smtplib.SMTP("127.0.0.1", port, timeout=10) as smtp:
    smtp.send_message(message)
print("Mailpit accepted the synthetic SMTP message.")
PY

echo "Staging smoke checks passed. No project data was created and no compilation was executed."
