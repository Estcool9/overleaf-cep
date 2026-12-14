#!/usr/bin/env bash
# Read-only smoke checks for the isolated migration stack.
set -Eeuo pipefail
set +x

: "\${ISOLATED_BASE_URL:=http://127.0.0.1:18080}"
: "\${MAILPIT_SMTP_PORT:=11025}"
: "\${MAILPIT_UI_PORT:=18025}"

die() { printf 'FAIL: %s\n' "$*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "missing command: $1"; }
need curl
need ss

login_code="$(curl --connect-timeout 4 --max-time 10 -sS -o /dev/null -w '%{http_code}' "$ISOLATED_BASE_URL/login")"
register_code="$(curl --connect-timeout 4 --max-time 10 -sS -o /dev/null -w '%{http_code}' "$ISOLATED_BASE_URL/register")"
[[ "$login_code" == 200 ]] || die "login expected 200, got $login_code"
[[ "$register_code" == 403 ]] || die "register expected 403, got $register_code"

ss -ltn | grep -Eq "127\.0\.0\.1:\${MAILPIT_SMTP_PORT}([[:space:]]|$)" || die 'Mailpit SMTP not loopback-bound'
ss -ltn | grep -Eq "127\.0\.0\.1:\${MAILPIT_UI_PORT}([[:space:]]|$)" || die 'Mailpit UI not loopback-bound'

printf 'login_http=%s register_http=%s mailpit_smtp=loopback mailpit_ui=loopback\n' \
  "$login_code" "$register_code"
