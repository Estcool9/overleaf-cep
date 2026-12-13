#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$ROOT_DIR/deploy/staging"
COMPOSE_FILE="$STAGING_DIR/compose.yaml"
tmp_dir="$(mktemp -d)"
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT

for secret in mongo_root_password mongo_app_password mongo_keyfile redis_password overleaf_session_secret overleaf_invite_token_secret; do
  printf 'temporary-ci-only-secret-not-for-deployment\n' > "$tmp_dir/$secret"
  chmod 0600 "$tmp_dir/$secret"
done

digest='sha256:0000000000000000000000000000000000000000000000000000000000000000'
cat > "$tmp_dir/compose.env" <<EOF
COMPOSE_PROJECT_NAME=estcool9-overleaf-staging-ct116
COMPOSE_PROJECT_NAME=estcool9-overleaf-staging
OVERLEAF_IMAGE=ghcr.io/estcool9/overleaf-ce@$digest
MONGO_IMAGE=mongo:8.0@$digest
REDIS_IMAGE=redis:7.4@$digest
MAILPIT_IMAGE=axllent/mailpit:v1.27.8@$digest
OVERLEAF_SITE_URL=https://overleaf-staging.est1.dev
OVERLEAF_BIND_ADDRESS=127.0.0.1
OVERLEAF_HTTP_PORT=8080
OVERLEAF_TRUSTED_PROXY_IPS=loopback
OVERLEAF_SITE_URL=https://overleaf-staging.example.invalid
OVERLEAF_BIND_ADDRESS=127.0.0.1
OVERLEAF_HTTP_PORT=8080
MAILPIT_SMTP_PORT=1025
MAILPIT_UI_PORT=8025
MONGO_ROOT_USERNAME=overleaf_admin
OVERLEAF_MONGO_APP_USERNAME=overleaf_app
MONGO_ROOT_PASSWORD_FILE=$tmp_dir/mongo_root_password
MONGO_APP_PASSWORD_FILE=$tmp_dir/mongo_app_password
MONGO_KEYFILE_FILE=$tmp_dir/mongo_keyfile
REDIS_PASSWORD_FILE=$tmp_dir/redis_password
OVERLEAF_SESSION_SECRET_FILE=$tmp_dir/overleaf_session_secret
OVERLEAF_INVITE_TOKEN_SECRET_FILE=$tmp_dir/overleaf_invite_token_secret
EOF

compose=(docker compose --project-name estcool9-staging-ci --project-directory "$STAGING_DIR" --env-file "$tmp_dir/compose.env" -f "$COMPOSE_FILE")
"${compose[@]}" config --quiet
"${compose[@]}" config --format json > "$tmp_dir/compose.json"
docker compose --project-name estcool9-overleaf-staging --project-directory "$STAGING_DIR" --env-file "$tmp_dir/compose.env" -f "$COMPOSE_FILE" config --format json > "$tmp_dir/compose.json"

python3 - "$tmp_dir/compose.json" <<'PY'
import json
import re
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    config = json.load(handle)

services = config.get("services", {})
required = {"mongo", "mongo-init", "redis", "mailpit", "web"}
missing = required - services.keys()
if missing:
    raise SystemExit(f"Missing staging services: {sorted(missing)}")

for name in ("mongo", "redis"):
    service = services[name]
    if service.get("ports"):
        raise SystemExit(f"{name} must not publish host ports")
    if service.get("networks") != ["backend"]:
        raise SystemExit(f"{name} must use only the private backend network")

networks = config.get("networks", {})
if networks.get("backend", {}).get("internal") is not True:
    raise SystemExit("The backend network must be internal")

web = services["web"]
web_networks = web.get("networks", [])
if "backend" not in web_networks or "egress" not in web_networks:
    raise SystemExit("Web must use backend and the separately documented egress network")

published_services = {"web", "mailpit"}
for name, service in services.items():
    for port in service.get("ports", []):
        if name not in published_services:
            raise SystemExit(f"Unexpected published port on service {name}")
        host_ip = port.get("host_ip", "")
        if host_ip != "127.0.0.1":
            raise SystemExit(f"{name} port must bind to loopback in the CI-safe profile, got {host_ip!r}")

for name in ("mongo", "redis", "web"):
    if not services[name].get("healthcheck"):
        raise SystemExit(f"{name} must define a healthcheck")

for name, service in services.items():
    if service.get("privileged", False):
        raise SystemExit(f"Privileged container is forbidden: {name}")
    for mount in service.get("volumes", []):
        source = mount.get("source", "") if isinstance(mount, dict) else str(mount)
        target = mount.get("target", "") if isinstance(mount, dict) else str(mount)
        if "/var/run/docker.sock" in source or "/var/run/docker.sock" in target:
            raise SystemExit(f"Docker socket mount is forbidden: {name}")

env = web.get("environment", {})
required_env = {
    "CLSI_UNTRUSTED_EXECUTION_ENABLED": "false",
    "ENABLE_CONVERSIONS": "false",
    "OVERLEAF_DISABLE_TEMPLATE_GALLERY": "true",
    "OVERLEAF_ENABLE_REGISTER_PAGE": "false",
    "OVERLEAF_ALLOW_ANONYMOUS_READ_AND_WRITE_SHARING": "false",
}
for key, value in required_env.items():
    if str(env.get(key, "")).lower() != value:
        raise SystemExit(f"Unsafe or missing web environment setting {key}={value}")
expected = {"mongo", "mongo-init", "redis", "mailpit", "web"}
if set(services) != expected:
    raise SystemExit(f"Unexpected staging services: {sorted(services)}")

for name, service in services.items():
    image = service.get("image", "")
    if not re.search(r"@sha256:[0-9a-f]{64}$", image):
        raise SystemExit(f"Image is not pinned to a SHA-256 digest: {name}={image!r}")
    if not service.get("mem_limit") or not service.get("pids_limit"):
        raise SystemExit(f"Memory and PID limits are required: {name}")

for name in ("mongo", "redis", "web"):
    if service := services[name]:
        if not service.get("cpus"):
            raise SystemExit(f"CPU quota is required: {name}")

print("Staging Compose structural/security checks passed; no services were started.")
        raise SystemExit(f"{name} image is not pinned to a SHA-256 digest")
    if service.get("privileged", False):
        raise SystemExit(f"{name} must not run privileged")
    if "no-new-privileges:true" not in service.get("security_opt", []):
        raise SystemExit(f"{name} is missing no-new-privileges")
    for volume in service.get("volumes", []):
        if "/var/run/docker.sock" in str(volume):
            raise SystemExit(f"{name} must not mount the Docker socket")

web = services["web"]
environment = web.get("environment", {})
for key in ("CLSI_UNTRUSTED_EXECUTION_ENABLED", "ENABLE_CONVERSIONS"):
    if str(environment.get(key, "")).lower() != "false":
        raise SystemExit(f"{key} must remain explicitly false")
if str(environment.get("OVERLEAF_DISABLE_TEMPLATE_GALLERY", "")).lower() != "true":
    raise SystemExit("Template gallery must remain disabled in staging")

ports = [
    (service_name, port)
    for service_name, service in services.items()
    for port in service.get("ports", [])
]
if not ports:
    raise SystemExit("No host ports found in staging Compose")
for service_name, port in ports:
    host_ip = port.get("host_ip")
    if host_ip != "127.0.0.1":
        raise SystemExit(
            f"Published port for {service_name} is not loopback-only: {host_ip!r}"
        )

networks = config.get("networks", {})
if networks.get("backend", {}).get("internal") is not True:
    raise SystemExit("Backend network must be internal")
if networks.get("egress", {}).get("driver") != "bridge":
    raise SystemExit("Expected a dedicated egress bridge")
if not {"backend", "egress"}.issubset(set(web.get("networks", {}))):
    raise SystemExit("Web must attach to backend and egress networks")
if set(services["mongo"].get("networks", {})) != {"backend"}:
    raise SystemExit("MongoDB must remain on the internal backend network")
if set(services["redis"].get("networks", {})) != {"backend"}:
    raise SystemExit("Redis must remain on the internal backend network")
if set(services["mailpit"].get("networks", {})) != {"backend"}:
    raise SystemExit("Mailpit must remain on the internal backend network")

print("Staging Compose structure, image pins, loopback ports and fail-closed flags are valid.")
print("No containers were created or started.")
PY
