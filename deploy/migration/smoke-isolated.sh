#!/usr/bin/env bash
# Read-only smoke checks for the private isolated migration Compose project.
# Registration policy is tested separately through the NPM staging proxy.
set -Eeuo pipefail
set +x

: "${WEB_CONTAINER:=overleaf-migration-20261214-web-1}"
: "${MAILPIT_CONTAINER:=overleaf-migration-20261214-mailpit-1}"
: "${DOCKER_NETWORK:=overleaf-migration-20261214-backend}"

die() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "missing command: $1"; }
need docker

web_state="$(docker inspect "$WEB_CONTAINER" --format '{{.State.Status}}')"
web_health="$(docker inspect "$WEB_CONTAINER" --format '{{.State.Health.Status}}')"
mailpit_state="$(docker inspect "$MAILPIT_CONTAINER" --format '{{.State.Status}}')"
mailpit_health="$(docker inspect "$MAILPIT_CONTAINER" --format '{{.State.Health.Status}}')"
[[ "$web_state" == running ]] || die "web container is not running: $web_state"
[[ "$web_health" == healthy ]] || die "web container is not healthy: $web_health"
[[ "$mailpit_state" == running ]] || die "Mailpit container is not running: $mailpit_state"
[[ "$mailpit_health" == healthy ]] || die "Mailpit container is not healthy: $mailpit_health"

login_code="$(
  docker exec "$WEB_CONTAINER" bash -lc \
    'curl --connect-timeout 4 --max-time 10 -sS -o /dev/null -w "%{http_code}" http://127.0.0.1/login'
)"
[[ "$login_code" == 200 ]] || die "internal login expected 200, got $login_code"

register_code="$(
  docker exec "$WEB_CONTAINER" bash -lc \
    'curl --connect-timeout 4 --max-time 10 -sS -o /dev/null -w "%{http_code}" http://127.0.0.1/register'
)"

docker exec "$WEB_CONTAINER" bash -lc \
  'timeout 4 bash -c "</dev/tcp/mailpit/1025"' >/dev/null 2>&1 \
  || die 'web cannot reach Mailpit SMTP on the internal backend network'

docker exec "$WEB_CONTAINER" bash -lc \
  'timeout 4 bash -c "</dev/tcp/mailpit/8025"' >/dev/null 2>&1 \
  || die 'web cannot reach Mailpit UI on the internal backend network'

network_internal="$(docker network inspect "$DOCKER_NETWORK" --format '{{.Internal}}')"
[[ "$network_internal" == true ]] || die "isolated backend network must be internal, got $network_internal"

if docker exec "$WEB_CONTAINER" bash -lc \
  'timeout 4 bash -c "</dev/tcp/1.1.1.1/443"' >/dev/null 2>&1; then
  die 'external egress unexpectedly reachable from isolated web'
fi

printf 'web=healthy mailpit=healthy login_http=%s internal_register_http=%s mailpit_smtp=ok mailpit_ui=ok network_internal=true external_egress=blocked\n' \
  "$login_code" "$register_code"
