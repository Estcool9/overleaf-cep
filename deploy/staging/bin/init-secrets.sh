#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SECRETS_DIR="$SCRIPT_DIR/../secrets"

command -v openssl >/dev/null 2>&1 || {
  echo "openssl is required to generate local staging secrets" >&2
  exit 127
}

umask 077
mkdir -p "$SECRETS_DIR"
chmod 0700 "$SECRETS_DIR"

create_secret() {
  local name="$1"
  local output="$SECRETS_DIR/$name"

  if [[ -L "$output" ]]; then
    echo "Refusing to overwrite a symlink secret path: $name" >&2
    exit 78
  fi
  if [[ -e "$output" ]]; then
    echo "Preserving existing secret file: $name"
    return
  fi

  case "$name" in
    mongo_keyfile) openssl rand -base64 756 > "$output" ;;
    broker_state_key) openssl rand -hex 32 > "$output" ;;
    *) openssl rand -hex 48 > "$output" ;;
  esac
  chmod 0600 "$output"
  echo "Created secret file: $name (value not displayed)"
}

create_secret mongo_root_password
create_secret mongo_app_password
create_secret mongo_keyfile
create_secret redis_password
create_secret overleaf_session_secret
create_secret overleaf_invite_token_secret
create_secret broker_state_key

echo "Staging secrets are local-only; escrow them in the approved encrypted secret store."
echo "Do not regenerate these files for an existing staging database or restore."
echo "Broker mTLS certificates/CA must be provisioned separately; no certificate is self-generated here."
