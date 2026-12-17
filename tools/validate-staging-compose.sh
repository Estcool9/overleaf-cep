#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
STAGING_DIR="$ROOT_DIR/deploy/staging"
COMPOSE_FILE="$STAGING_DIR/compose.yaml"
BROKER_COMPOSE_FILE="$STAGING_DIR/compose.compile-broker.yaml"
tmp_dir="$(mktemp -d)"
cleanup() { rm -rf "$tmp_dir"; }
trap cleanup EXIT

for secret in mongo_root_password mongo_app_password mongo_keyfile redis_password overleaf_session_secret overleaf_invite_token_secret broker_server_cert broker_server_key broker_client_ca; do
  printf 'temporary-ci-only-secret-not-for-deployment\n' > "$tmp_dir/$secret"
  chmod 0600 "$tmp_dir/$secret"
done
printf '%064d\n' 0 > "$tmp_dir/broker_state_key"
chmod 0600 "$tmp_dir/broker_state_key"

digest='sha256:0000000000000000000000000000000000000000000000000000000000000000'
cat > "$tmp_dir/compose.env" <<EOF
COMPOSE_PROJECT_NAME=estcool9-overleaf-staging-ci
OVERLEAF_IMAGE=ghcr.io/estcool9/overleaf-ce@$digest
MONGO_IMAGE=mongo:8.0@$digest
REDIS_IMAGE=redis:7.4@$digest
MAILPIT_IMAGE=axllent/mailpit:v1.27.8@$digest
OVERLEAF_SITE_URL=https://overleaf-staging.est1.dev
OVERLEAF_BIND_ADDRESS=127.0.0.1
OVERLEAF_HTTP_PORT=8080
OVERLEAF_TRUSTED_PROXY_IPS=loopback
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
COMPILE_BROKER_IMAGE=ghcr.io/estcool9/overleaf-compile-broker@$digest
COMPILE_BROKER_BIND_ADDRESS=127.0.0.1
BROKER_SERVER_CERT_FILE=$tmp_dir/broker_server_cert
BROKER_SERVER_KEY_FILE=$tmp_dir/broker_server_key
BROKER_CLIENT_CA_FILE=$tmp_dir/broker_client_ca
BROKER_STATE_KEY_FILE=$tmp_dir/broker_state_key
EOF

compose=(docker compose --project-name estcool9-staging-ci --project-directory "$STAGING_DIR" --env-file "$tmp_dir/compose.env" -f "$COMPOSE_FILE")
"${compose[@]}" config --quiet
"${compose[@]}" config --format json > "$tmp_dir/compose.json"

python3 - "$tmp_dir/compose.json" <<'PY'
import json
import re
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    config = json.load(handle)

services = config.get("services", {})
expected_services = {"mongo", "mongo-init", "redis", "mailpit", "web"}
if set(services) != expected_services:
    raise SystemExit(f"Unexpected staging services: {sorted(services)}")

networks = config.get("networks", {})
if networks.get("backend", {}).get("internal") is not True:
    raise SystemExit("Backend network must be internal")
if networks.get("egress", {}).get("driver") != "bridge":
    raise SystemExit("Expected a dedicated egress bridge")


def network_names(service):
    attached = service.get("networks", {})
    return set(attached if isinstance(attached, list) else attached.keys())


for name in ("mongo", "redis", "mailpit"):
    if network_names(services[name]) != {"backend"}:
        raise SystemExit(f"{name} must use only the internal backend network")
if network_names(services["web"]) != {"backend", "egress"}:
    raise SystemExit("Web must attach to backend and egress networks")

for name in ("mongo", "redis"):
    if services[name].get("ports"):
        raise SystemExit(f"{name} must not publish host ports")

for name, service in services.items():
    image = service.get("image", "")
    if not re.search(r"@sha256:[0-9a-f]{64}$", image):
        raise SystemExit(f"Image is not pinned to a SHA-256 digest: {name}={image!r}")
    if not service.get("mem_limit") or not service.get("cpus") or not service.get("pids_limit"):
        raise SystemExit(f"CPU, memory and PID limits are required: {name}")
    if service.get("privileged", False):
        raise SystemExit(f"Privileged container is forbidden: {name}")
    if "no-new-privileges:true" not in service.get("security_opt", []):
        raise SystemExit(f"no-new-privileges is required: {name}")
    for mount in service.get("volumes", []):
        source = mount.get("source", "") if isinstance(mount, dict) else str(mount)
        target = mount.get("target", "") if isinstance(mount, dict) else str(mount)
        if "/var/run/docker.sock" in source or "/var/run/docker.sock" in target:
            raise SystemExit(f"Docker socket mount is forbidden: {name}")

for name in ("mongo", "redis", "web"):
    if not services[name].get("healthcheck"):
        raise SystemExit(f"{name} must define a healthcheck")

published_services = {"web"}
published_ports = []
for name, service in services.items():
    for port in service.get("ports", []):
        if name not in published_services:
            raise SystemExit(f"Unexpected host port on {name}")
        host_ip = port.get("host_ip")
        if host_ip != "127.0.0.1":
            raise SystemExit(
                f"Published port on {name} must be loopback-only, got {host_ip!r}"
            )
        published_ports.append((name, port))
if not published_ports:
    raise SystemExit("Expected a loopback-only Web port")
if services["mailpit"].get("ports"):
    raise SystemExit("Mailpit must not publish host ports; use its backend service name")

environment = services["web"].get("environment", {})
required_environment = {
    "ENABLE_CONVERSIONS": "false",
    "OVERLEAF_ALLOW_PUBLIC_ACCESS": "false",
    "OVERLEAF_ALLOW_ANONYMOUS_READ_AND_WRITE_SHARING": "false",
}
for key, value in required_environment.items():
    if str(environment.get(key, "")).lower() != value:
        raise SystemExit(f"Unsafe or missing web setting {key}={value}")

print("Staging Compose structure passed; no services were created or started.")
print(
    "WARNING: this upstream revision does not enforce public template gallery "
    "or untrusted CLSI execution through the supplied environment flags."
)
PY

broker_compose=(docker compose --profile compile-worker --project-name estcool9-staging-ci --project-directory "$STAGING_DIR" --env-file "$tmp_dir/compose.env" -f "$COMPOSE_FILE" -f "$BROKER_COMPOSE_FILE")
"${broker_compose[@]}" config --quiet
"${broker_compose[@]}" config --format json > "$tmp_dir/compose-with-broker.json"

python3 - "$tmp_dir/compose-with-broker.json" <<'PY'
import json
import re
import sys

with open(sys.argv[1], encoding="utf-8") as handle:
    config = json.load(handle)

services = config.get("services", {})
broker = services.get("compile-broker")
if not broker:
    raise SystemExit("compile-worker profile did not render compile-broker")

image = broker.get("image", "")
if not re.search(r"@sha256:[0-9a-f]{64}$", image):
    raise SystemExit("Compile broker image must be pinned by immutable digest")
if "compile-worker" not in broker.get("profiles", []):
    raise SystemExit("Compile broker must remain opt-in under compile-worker profile")
if broker.get("read_only") is not True:
    raise SystemExit("Compile broker root filesystem must be read-only")
if broker.get("privileged", False):
    raise SystemExit("Privileged compile broker is forbidden")
if "ALL" not in broker.get("cap_drop", []):
    raise SystemExit("Compile broker must drop all Linux capabilities")
if "no-new-privileges:true" not in broker.get("security_opt", []):
    raise SystemExit("Compile broker requires no-new-privileges")
if not broker.get("mem_limit") or not broker.get("cpus") or not broker.get("pids_limit"):
    raise SystemExit("Compile broker requires memory, CPU and PID limits")
if not broker.get("healthcheck"):
    raise SystemExit("Compile broker must define a healthcheck")

networks = broker.get("networks", {})
network_names = set(networks if isinstance(networks, list) else networks.keys())
if network_names != {"backend"}:
    raise SystemExit("Compile broker must use only the staging internal backend network")
if config.get("networks", {}).get("backend", {}).get("internal") is not True:
    raise SystemExit("Compile broker backend network must be internal")

for mount in broker.get("volumes", []):
    source = mount.get("source", "") if isinstance(mount, dict) else str(mount)
    target = mount.get("target", "") if isinstance(mount, dict) else str(mount)
    if "/var/run/docker.sock" in source or "/var/run/docker.sock" in target:
        raise SystemExit("Compile broker must never mount the Docker socket")

secret_entries = broker.get("secrets", [])
secret_names = {
    item.get("source", "") if isinstance(item, dict) else str(item)
    for item in secret_entries
}
required_secrets = {"broker_server_cert", "broker_server_key", "broker_client_ca", "broker_state_key"}
if secret_names != required_secrets:
    raise SystemExit(f"Compile broker mTLS and encrypted state secrets are incomplete: {sorted(secret_names)}")

ports = broker.get("ports", [])
if len(ports) != 1 or ports[0].get("host_ip") != "127.0.0.1":
    raise SystemExit("CI compile broker bind must be loopback-only")

print("Compile broker Compose structure passed; no image was pulled and no service was created.")
print("Security reminder: CI uses a loopback placeholder; deployment requires a private CT116 bind and provisioned mTLS certificates.")
PY

worker_dir="$STAGING_DIR/compile-worker"
node --check "$worker_dir/broker.mjs"
node --check "$worker_dir/broker-client.mjs"
node --check "$worker_dir/worker-agent.mjs"
node --check "$worker_dir/tmpfs-guard.mjs"
node --test "$worker_dir"/*.test.mjs
