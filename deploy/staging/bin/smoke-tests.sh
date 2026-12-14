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
gate="$("${compose[@]}" exec -T web printenv CLSI_UNTRUSTED_EXECUTION_ENABLED)"
[[ "$gate" == "false" ]] || {
  echo "CLSI_UNTRUSTED_EXECUTION_ENABLED must remain false" >&2
  exit 1
}
"${compose[@]}" exec -T web bash -ec '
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

# This upstream CE+ revision does not enforce the CLSI-untrusted or template
# gallery environment flags. Do not treat their presence as a security control.
# This synthetic compile only verifies the image's TeX toolchain; it does not
# establish an isolation boundary for untrusted Overleaf projects.
"${compose[@]}" exec -T web bash -ec '
  set -Eeuo pipefail
  work="$(mktemp -d)"
  trap '\''rm -rf -- "$work"'\'' EXIT
  printf "%s\\n" "\\documentclass{article}" "\\begin{document}" "CE+ staging smoke test." "\\end{document}" > "$work/minimal.tex"
  for engine in pdflatex xelatex lualatex latexmk; do command -v "$engine"; done
  for engine in pdflatex xelatex lualatex; do
    mkdir -p "$work/$engine"
    "$engine" -interaction=nonstopmode -halt-on-error -output-directory="$work/$engine" "$work/minimal.tex"
    test -s "$work/$engine/minimal.pdf"
  done
  mkdir -p "$work/latexmk"
  latexmk -pdf -interaction=nonstopmode -halt-on-error -outdir="$work/latexmk" "$work/minimal.tex"
  test -s "$work/latexmk/minimal.pdf"
'
printf 'PASS synthetic TeX compilation (pdflatex, xelatex, lualatex, latexmk)\\n'

login_status="$(curl --noproxy '*' --silent --show-error --output /dev/null --max-time 10 --write-out '%{http_code}' "http://127.0.0.1:$web_port/login")"
[[ "$login_status" == "200" ]] || {
  echo "Expected /login HTTP 200, got $login_status" >&2
  exit 1
}
printf 'PASS /login HTTP 200\\n'

register_headers="$(mktemp)"
register_body="$(mktemp)"
register_status="$(curl --noproxy '*' --silent --show-error --dump-header "$register_headers" --output "$register_body" --max-time 10 --write-out '%{http_code}' "http://127.0.0.1:$web_port/register")"
case "$register_status" in
  403|404|410) ;;
  301|302|303|307|308)
    grep -Eiq '^location: *(/login|https?://[^/]+/login)' "$register_headers" || {
      echo "/register redirected, but not to /login (HTTP $register_status)" >&2
      cat "$register_headers" >&2
      exit 1
    }
    ;;
  *)
    echo "Expected /register to be blocked (403/404/410 or redirect to /login), got $register_status" >&2
    cat "$register_headers" >&2
    exit 1
    ;;
esac
rm -f "$register_headers" "$register_body"
printf 'PASS /register blocked\\n'

assert_http "http://127.0.0.1:$mailpit_port/"

echo "Staging smoke checks passed. Compilation remains intentionally disabled pending the isolated worker acceptance."
