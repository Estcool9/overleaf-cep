#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

cp "$ROOT_DIR/deploy/production/compose.yaml" "$tmp_dir/"
cp "$ROOT_DIR/deploy/production/.env.example" "$tmp_dir/.env"
docker compose --project-directory "$tmp_dir" -f "$tmp_dir/compose.yaml" config --quiet
echo "Production Compose structure is valid; no services were started."
