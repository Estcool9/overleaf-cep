#!/usr/bin/env bash
# Verify the owner's Bitwarden-recreated age identity without writing plaintext.
set -Eeuo pipefail
set +x
umask 077

readonly EXPECTED_IDENTITY_SHA256='a379ecc7ba4be7463e4decdf6996e4b4dcf60d24d9e2945f6f9721fea04acebf'
readonly DEFAULT_MONGO_AGE_FILE='/opt/overleaf-migration/isolated-20261214/backup/sharelatex.archive.gz.age'

fail() {
  printf 'FAIL\n'
  exit 1
}

[[ $# -eq 1 ]] || fail
identity_file=$1
mongo_age_file=${MONGO_AGE_FILE:-$DEFAULT_MONGO_AGE_FILE}

[[ -f "$identity_file" && -r "$identity_file" ]] || fail
[[ "$(stat -c '%a' "$identity_file" 2>/dev/null)" == '600' ]] || fail
[[ -f "$mongo_age_file" && -r "$mongo_age_file" ]] || fail
command -v sha256sum >/dev/null 2>&1 || fail
command -v age >/dev/null 2>&1 || fail
command -v gzip >/dev/null 2>&1 || fail

actual_identity_sha256=$(sha256sum "$identity_file" 2>/dev/null | awk '{print $1}') || fail
[[ "$actual_identity_sha256" == "$EXPECTED_IDENTITY_SHA256" ]] || fail

if age -d -i "$identity_file" "$mongo_age_file" 2>/dev/null | gzip -t >/dev/null 2>&1; then
  printf 'PASS\n'
else
  fail
fi
