#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
STAGING_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${STAGING_ENV_FILE:-$STAGING_DIR/.env}"
PROJECT_NAME=estcool9-overleaf-staging
ACTION="${1:-config}"

: "${ESTCOOL9_DEPLOYMENT_ENV:?Set ESTCOOL9_DEPLOYMENT_ENV=staging}"
[[ "$ESTCOOL9_DEPLOYMENT_ENV" == "staging" ]] || {
  echo "Refusing non-staging deployment environment" >&2
  exit 78
}
[[ -f "$ENV_FILE" ]] || {
  echo "Missing $ENV_FILE; copy .env.example and set verified image digests" >&2
  exit 78
}

cd "$STAGING_DIR"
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

validate_config() {
  "${compose[@]}" config --quiet
  mapfile -t image_refs < <("${compose[@]}" config --images)
  (("${#image_refs[@]}" > 0)) || {
    echo "Compose has no services or images" >&2
    exit 1
  }
  for image_ref in "${image_refs[@]}"; do
    [[ "$image_ref" =~ @sha256:[0-9a-f]{64}$ ]] || {
      echo "Image reference is not pinned to a SHA-256 digest: $image_ref" >&2
      exit 78
    }
  done
}

case "$ACTION" in
  config)
    validate_config
    echo "Staging Compose is structurally valid; no services were started."
    ;;
  up)
    [[ "${ESTCOOL9_CONFIRM_STAGING_UP:-}" == "yes" ]] || {
      echo "Refusing startup. Set ESTCOOL9_CONFIRM_STAGING_UP=yes explicitly." >&2
      exit 78
    }
    validate_config
    "${compose[@]}" up -d --wait
    "${compose[@]}" ps --all
    ;;
  ps)
    "${compose[@]}" ps --all
    ;;
  logs)
    "${compose[@]}" logs --tail=100 -f
    ;;
  stop)
    "${compose[@]}" stop
    ;;
  down)
    # Do not pass --volumes: keep synthetic staging data for inspection.
    "${compose[@]}" down
    ;;
  *)
    echo "Usage: $0 {config|up|ps|logs|stop|down}" >&2
    exit 64
    ;;
esac
