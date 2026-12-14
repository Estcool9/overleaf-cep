#!/usr/bin/env bash
# Read-only smoke checks for NPM Proxy Host #90 (staging only).
set -Eeuo pipefail
set +x

: "\${STAGING_URL:=https://overleaf-staging.est1.dev}"

need() { command -v "$1" >/dev/null 2>&1 || { echo "missing command: $1" >&2; exit 1; }; }
need curl

login_code="$(
  curl --connect-timeout 4 --max-time 10 -sS \
    -o /dev/null -w '%{http_code}' \
    "\${STAGING_URL%/}/login"
)"
register_code="$(
  curl --connect-timeout 4 --max-time 10 -sS \
    -o /dev/null -w '%{http_code}' \
    "\${STAGING_URL%/}/register"
)"

[[ "$login_code" == 200 ]] || { echo "staging login expected 200, got $login_code" >&2; exit 1; }
[[ "$register_code" == 403 ]] || { echo "staging register expected 403, got $register_code" >&2; exit 1; }

printf 'npm_staging_login_http=%s npm_staging_register_http=%s\n' \
  "$login_code" "$register_code"
