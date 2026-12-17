#!/usr/bin/env bash
# Read-only acceptance preflight for a separately provisioned compile-worker host.
# Never installs packages, changes firewall rules, loads profiles, creates mounts,
# pulls images, starts/stops services, or starts a compile job.
set -Eeuo pipefail

WORKER_USER="overleaf-worker"
WORKER_UID="1000"
WORKER_GID="1000"
WORKER_HOME="/var/lib/overleaf-compile-worker"
WORK_ROOT="/run/overleaf_compile_jobs"
INSTALL_DIR="/opt/overleaf-compile"
APPARMOR_PROFILE_NAME="overleaf-compile-worker"
APPARMOR_PROFILE_FILE="/etc/apparmor.d/overleaf-compile-worker"
SECCOMP_PROFILE="/etc/overleaf-compile/seccomp.json"
COMPILER_IMAGES_FILE="/etc/overleaf-compile/compiler-images.json"
BROKER_CA_FILE="/etc/overleaf-compile/broker-ca.pem"
WORKER_TLS_CERT_FILE="/etc/overleaf-compile/worker-client.pem"
WORKER_TLS_KEY_FILE="/etc/overleaf-compile/worker-client-key.pem"
WORKER_ENV_FILE="/etc/overleaf-compile/worker.env"
BROKER_IMAGE_REF_FILE="/etc/overleaf-compile/broker-image.ref"

FAILURES=0
WARNINGS=0
pass() { printf 'PASS  %s\n' "$*"; }
fail() { printf 'FAIL  %s\n' "$*" >&2; FAILURES=$((FAILURES + 1)); }
warn() { printf 'WARN  %s\n' "$*" >&2; WARNINGS=$((WARNINGS + 1)); }
require_cmd() {
  if command -v "$1" >/dev/null 2>&1; then pass "command present: $1"
  else fail "required command missing: $1"; return 1; fi
}
root_owned_not_writable() {
  local file="$1" mode owner
  [[ -f "$file" ]] || { fail "required file missing: $file"; return 1; }
  owner="$(stat -c '%u' "$file")"
  mode="$(stat -c '%a' "$file")"
  [[ "$owner" == 0 ]] || { fail "$file must be owned by root (uid 0), found $owner"; return 1; }
  (( (8#$mode & 0022) == 0 )) || { fail "$file must not be group/world writable (mode $mode)"; return 1; }
  pass "root-owned, not group/world writable: $file"
}
worker_readable() {
  local file="$1"
  check_as_worker test -r "$file" || { fail "worker cannot read $file"; return 1; }
  pass "worker-readable: $file"
}
check_as_worker() {
  runuser -u "$WORKER_USER" -- env HOME="$WORKER_HOME" XDG_RUNTIME_DIR="/run/user/$WORKER_UID" PATH=/usr/bin:/bin "$@"
}

printf 'Overleaf compile-worker host preflight (read-only)\n'
printf 'Host: %s | expected worker: %s (%s:%s)\n' "$(hostname -f 2>/dev/null || hostname)" "$WORKER_USER" "$WORKER_UID" "$WORKER_GID"

if [[ "$EUID" -ne 0 ]]; then
  fail "run this preflight as root; worker-specific probes require runuser"
  printf '\nResult: FAIL (%s failure(s), %s warning(s))\n' "$FAILURES" "$WARNINGS"
  exit 1
fi

for cmd in id stat runuser ss nft openssl node podman apparmor_parser systemctl timeout sed tail grep uname tr; do
  require_cmd "$cmd" || true
done

if id "$WORKER_USER" >/dev/null 2>&1; then
  actual_uid="$(id -u "$WORKER_USER")"
  actual_gid="$(id -g "$WORKER_USER")"
  [[ "$actual_uid" == "$WORKER_UID" ]] && pass "worker UID is $WORKER_UID" || fail "worker UID is $actual_uid, expected $WORKER_UID"
  [[ "$actual_gid" == "$WORKER_GID" ]] && pass "worker primary GID is $WORKER_GID" || fail "worker primary GID is $actual_gid, expected $WORKER_GID"
else
  fail "dedicated account $WORKER_USER is absent"
fi

[[ -d "$WORKER_HOME" ]] && [[ "$(stat -c '%u:%g:%a' "$WORKER_HOME")" == "$WORKER_UID:$WORKER_GID:700" ]] \
  && pass "worker HOME ownership/mode is $WORKER_UID:$WORKER_GID:0700" \
  || fail "worker HOME must exist with owner/group $WORKER_UID:$WORKER_GID and mode 0700"
[[ -d "/run/user/$WORKER_UID" ]] && [[ "$(stat -c '%u:%g:%a' "/run/user/$WORKER_UID")" == "$WORKER_UID:$WORKER_GID:700" ]] \
  && pass "rootless Podman runtime directory ownership/mode is correct" \
  || fail "/run/user/$WORKER_UID must exist with owner/group $WORKER_UID:$WORKER_GID and mode 0700"

cgroup_type="$(stat -fc '%T' /sys/fs/cgroup 2>/dev/null || true)"
[[ "$cgroup_type" == "cgroup2fs" ]] && pass "unified cgroup v2 mounted" || fail "cgroup v2 required; found ${cgroup_type:-unavailable}"
if [[ -r /sys/fs/cgroup/cgroup.controllers ]]; then
  controllers="$(cat /sys/fs/cgroup/cgroup.controllers)"
  pass "cgroup v2 controllers are exposed: $controllers"
  for controller in cpu memory pids; do
    [[ " $controllers " == *" $controller "* ]] && pass "cgroup v2 controller available: $controller" || fail "required cgroup v2 controller missing: $controller"
  done
else
  fail "/sys/fs/cgroup/cgroup.controllers missing"
fi
[[ "$(uname -m)" == "x86_64" ]] && pass "host architecture is x86_64 (matches seccomp profile)" || fail "worker host must be x86_64"
node_version="$(node --version 2>/dev/null || true)"
[[ "$node_version" == "v24.18.1" ]] && pass "Node runtime is pinned to v24.18.1" || fail "Node runtime must be v24.18.1 (found $node_version)"
max_user_ns="$(cat /proc/sys/user/max_user_namespaces 2>/dev/null || printf '0')"
[[ "$max_user_ns" =~ ^[0-9]+$ ]] && (( max_user_ns > 0 )) && pass "user namespaces enabled (max_user_namespaces=$max_user_ns)" || fail "user namespaces are disabled"

if [[ -S /var/run/docker.sock || -S /run/docker.sock ]]; then
  fail "rootful Docker socket is present on worker host"
else
  pass "no rootful Docker socket at standard paths"
fi

root_owned_not_writable "$APPARMOR_PROFILE_FILE" || true
root_owned_not_writable "$SECCOMP_PROFILE" || true
root_owned_not_writable "$COMPILER_IMAGES_FILE" || true
root_owned_not_writable "$BROKER_CA_FILE" || true
root_owned_not_writable "$WORKER_TLS_CERT_FILE" || true
root_owned_not_writable "$WORKER_ENV_FILE" || true
root_owned_not_writable "$BROKER_IMAGE_REF_FILE" || true

if [[ -f "$WORKER_TLS_KEY_FILE" ]]; then
  key_owner="$(stat -c '%u:%g:%a' "$WORKER_TLS_KEY_FILE")"
  [[ "$key_owner" == "0:$WORKER_GID:640" ]] && pass "worker client key is root:$WORKER_GID mode 0640" || fail "worker client key must be root:$WORKER_GID mode 0640"
else
  fail "worker client private key is missing"
fi

worker_readable "$BROKER_CA_FILE" || true
worker_readable "$WORKER_TLS_CERT_FILE" || true
worker_readable "$WORKER_TLS_KEY_FILE" || true

if [[ -f "$BROKER_CA_FILE" && -f "$WORKER_TLS_CERT_FILE" && -f "$WORKER_TLS_KEY_FILE" ]]; then
  openssl verify -purpose sslclient -CAfile "$BROKER_CA_FILE" "$WORKER_TLS_CERT_FILE" >/dev/null \
    && pass "worker client certificate chains to configured CA for clientAuth" \
    || fail "worker client certificate chain or extendedKeyUsage is invalid"
  openssl x509 -in "$WORKER_TLS_CERT_FILE" -noout -checkend 0 >/dev/null \
    && pass "worker client certificate is not expired" \
    || fail "worker client certificate is expired or invalid"
  openssl x509 -in "$WORKER_TLS_CERT_FILE" -noout -subject | grep -F "CN = overleaf-compile-worker" >/dev/null \
    && pass "worker certificate CN is overleaf-compile-worker" \
    || fail "worker certificate CN must be overleaf-compile-worker"
  diff -q <(openssl pkey -in "$WORKER_TLS_KEY_FILE" -pubout 2>/dev/null) \
    <(openssl x509 -in "$WORKER_TLS_CERT_FILE" -pubkey -noout 2>/dev/null) >/dev/null \
    && pass "worker private key matches the client certificate" \
    || fail "worker private key does not match the client certificate"
  openssl x509 -in "$BROKER_CA_FILE" -noout -checkend 0 >/dev/null \
    && pass "broker trust CA certificate is not expired" \
    || fail "broker trust CA certificate is expired or invalid"
fi

# Parse only the non-secret BROKER_URL value; never source the service env file.
broker_url=""
if [[ -f "$WORKER_ENV_FILE" ]]; then
  broker_url="$(sed -n 's/^BROKER_URL=//p' "$WORKER_ENV_FILE" | tail -n 1)"
fi
if [[ "$broker_url" =~ ^https://([^/:?#]+)(:([0-9]{1,5}))?$ ]]; then
  broker_host="${BASH_REMATCH[1]}"
  broker_port="${BASH_REMATCH[3]:-8090}"
  if [[ "$broker_host" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
    verify_server_name=(-verify_ip "$broker_host")
  else
    verify_server_name=(-verify_hostname "$broker_host")
  fi
  if timeout 8s openssl s_client \
    -connect "$broker_host:$broker_port" \
    -servername "$broker_host" \
    -CAfile "$BROKER_CA_FILE" \
    -cert "$WORKER_TLS_CERT_FILE" \
    -key "$WORKER_TLS_KEY_FILE" \
    -verify_return_error \
    "${verify_server_name[@]}" \
    -brief </dev/null >/dev/null 2>&1; then
    pass "outbound broker TLS handshake verifies server and presents worker client certificate"
  else
    fail "outbound mTLS handshake to configured broker failed"
  fi
else
  fail "worker.env must contain a plain HTTPS BROKER_URL with hostname/IP and optional port"
fi

if [[ -f "$SECCOMP_PROFILE" && -f "$COMPILER_IMAGES_FILE" ]]; then
  if node - "$SECCOMP_PROFILE" "$COMPILER_IMAGES_FILE" <<'NODE'
const fs = require("node:fs")
const [seccompPath, imagesPath] = process.argv.slice(2)
const policy = JSON.parse(fs.readFileSync(seccompPath, "utf8"))
const images = JSON.parse(fs.readFileSync(imagesPath, "utf8"))
const allowed = policy.syscalls
  .filter(rule => rule.action === "SCMP_ACT_ALLOW")
  .flatMap(rule => rule.names)
const forbidden = [
  "mount", "umount2", "pivot_root", "setns", "unshare", "bpf",
  "ptrace", "socket", "connect", "init_module", "finit_module", "delete_module", "getpriority",
]
const cloneRule = policy.syscalls.find(rule => rule.names?.includes("clone"))
const clone3Rule = policy.syscalls.find(rule => rule.names?.includes("clone3"))
const expectedCloneArgs = [{
  index: 0,
  value: 0x7e020080,
  valueTwo: 0,
  op: "SCMP_CMP_MASKED_EQ",
}]
const namespaceFlags = [
  0x00020000, 0x02000000, 0x04000000, 0x08000000,
  0x10000000, 0x20000000, 0x40000000, 0x00000080,
]
if (
  policy.defaultAction !== "SCMP_ACT_ERRNO" ||
  policy.defaultErrnoRet !== 1 ||
  JSON.stringify(policy.architectures) !== JSON.stringify(["SCMP_ARCH_X86_64"]) ||
  JSON.stringify(cloneRule?.args) !== JSON.stringify(expectedCloneArgs) ||
  clone3Rule?.action !== "SCMP_ACT_ERRNO" ||
  clone3Rule?.errnoRet !== 38 ||
  forbidden.some(name => allowed.includes(name)) ||
  namespaceFlags.some(flag => (flag & 0x7e020080) === 0)
) process.exit(1)
const keys = Object.keys(images).sort()
if (
  JSON.stringify(keys) !== JSON.stringify(["lualatex", "pdflatex", "xelatex"]) ||
  Object.values(images).some(value => typeof value !== "string" || !/^[A-Za-z0-9._:/-]+@sha256:[0-9a-f]{64}$/.test(value))
) process.exit(1)
NODE
  then
    pass "seccomp allow-list and compiler image manifest are structurally valid and digest-pinned"
  else
    fail "seccomp profile or compiler-images.json failed strict Node validation"
  fi
else
  fail "seccomp.json or compiler-images.json is missing"
fi


if [[ -f "$BROKER_IMAGE_REF_FILE" ]]; then
  broker_image_ref="$(tr -d '\r\n' < "$BROKER_IMAGE_REF_FILE")"
  if [[ "$broker_image_ref" =~ ^[A-Za-z0-9._:/-]+@sha256:[0-9a-f]{64}$ ]]; then
    pass "broker image reference is immutable digest-pinned (reference only; provenance verified separately)"
  else
    fail "broker image reference must be an immutable non-placeholder @sha256: digest"
  fi
else
  fail "broker image reference file is missing"
fi

if apparmor_parser -Q -K "$APPARMOR_PROFILE_FILE" >/dev/null 2>&1; then
  pass "AppArmor parser accepts the profile without loading it"
else
  fail "AppArmor profile syntax check failed (no profile was loaded by preflight)"
fi
if [[ -r /sys/kernel/security/apparmor/profiles ]] && grep -Fq "$APPARMOR_PROFILE_NAME (enforce)" /sys/kernel/security/apparmor/profiles; then
  pass "AppArmor profile is loaded in enforce mode"
else
  fail "AppArmor profile is not shown as loaded/enforcing in kernel profiles"
fi
systemctl cat run-overleaf_compile_jobs.mount >/dev/null 2>&1   && pass "systemd tmpfs mount unit is installed"   || fail "systemd tmpfs mount unit is missing"
systemctl is-active --quiet run-overleaf_compile_jobs.mount   && pass "systemd tmpfs mount unit is active"   || fail "systemd tmpfs mount unit is not active"
systemctl cat overleaf-compile-worker.service >/dev/null 2>&1   && pass "dedicated worker service unit is installed"   || fail "dedicated worker service unit is missing"
worker_requires="$(systemctl show overleaf-compile-worker.service -p Requires --value 2>/dev/null || true)"
[[ " $worker_requires " == *" run-overleaf_compile_jobs.mount "* ]] && pass "worker service requires the dedicated tmpfs mount unit" || fail "worker systemd unit does not require the exact tmpfs mount unit"
for property in "NoNewPrivileges=yes" "ProtectSystem=strict" "ProtectHome=read-only" "PrivateTmp=yes" "PrivateDevices=yes" "ProtectKernelTunables=yes" "ProtectKernelModules=yes" "ProtectControlGroups=yes" "LockPersonality=yes" "RestrictSUIDSGID=yes"; do
  property_name="${property%%=*}"
  expected_value="${property#*=}"
  actual_value="$(systemctl show overleaf-compile-worker.service -p "$property_name" --value 2>/dev/null || true)"
  [[ "$actual_value" == "$expected_value" ]] && pass "systemd worker sandbox property $property_name=$expected_value" || fail "systemd worker sandbox property $property_name expected '$expected_value', found '$actual_value'"
done
memory_max="$(systemctl show overleaf-compile-worker.service -p MemoryMax --value 2>/dev/null || true)"
[[ "$memory_max" == "2147483648" ]] && pass "systemd worker MemoryMax is 2 GiB" || fail "systemd worker MemoryMax expected 2147483648, found '$memory_max'"
tasks_max="$(systemctl show overleaf-compile-worker.service -p TasksMax --value 2>/dev/null || true)"
[[ "$tasks_max" == "256" ]] && pass "systemd worker TasksMax is 256" || fail "systemd worker TasksMax expected 256, found '$tasks_max'"
worker_state="$(systemctl is-active overleaf-compile-worker.service 2>/dev/null || true)"
if [[ "$worker_state" == "inactive" ]]; then
  pass "worker service remains stopped pending separate runtime acceptance"
else
  fail "worker service state is '$worker_state'; it must be inactive before acceptance"
fi

if [[ -f "$INSTALL_DIR/tmpfs-guard.mjs" && -x /usr/bin/node ]]; then
  if check_as_worker /usr/bin/node --input-type=module -e \
    "import('file://$INSTALL_DIR/tmpfs-guard.mjs').then(m=>m.assertWorkerTmpfsRoot({workRoot:'$WORK_ROOT',expectedUid:$WORKER_UID,expectedGid:$WORKER_GID})).then(()=>console.log('worker tmpfs verified')).catch(e=>{console.error(e.message);process.exit(1)})"; then
    pass "worker process independently verified exact tmpfs mount, options, ownership and nesting"
  else
    fail "worker tmpfs guard did not pass"
  fi
else
  fail "installed Node or tmpfs-guard.mjs is missing"
fi

if command -v podman >/dev/null 2>&1 && id "$WORKER_USER" >/dev/null 2>&1; then
  if check_as_worker test -S "/run/user/$WORKER_UID/podman/podman.sock"; then
    fail "rootless Podman API socket is present but this worker uses the CLI and must not expose an API socket"
  else
    pass "no rootless Podman API socket is exposed"
  fi
  rootless="$(check_as_worker podman info --format '{{.Host.Security.Rootless}}' 2>/dev/null || true)"
  [[ "$rootless" == "true" ]] && pass "Podman reports rootless=true" || fail "Podman does not report rootless mode for $WORKER_USER"
  podman_cgroups="$(check_as_worker podman info --format '{{.Host.CgroupsVersion}}' 2>/dev/null || true)"
  [[ "$podman_cgroups" == "v2" ]] && pass "Podman reports cgroup v2" || fail "Podman is not using cgroup v2 (found ${podman_cgroups:-unknown})"
  podman_apparmor="$(check_as_worker podman info --format '{{.Host.Security.AppArmorEnabled}}' 2>/dev/null || true)"
  [[ "$podman_apparmor" == "true" ]] && pass "Podman reports AppArmor support enabled" || fail "Podman does not report AppArmor enabled"
  podman_seccomp="$(check_as_worker podman info --format '{{.Host.Security.SeccompEnabled}}' 2>/dev/null || true)"
  [[ "$podman_seccomp" == "true" ]] && pass "Podman reports seccomp support enabled" || fail "Podman does not report seccomp enabled"
  if [[ -f "$COMPILER_IMAGES_FILE" ]]; then
    while IFS= read -r image; do
      [[ -n "$image" ]] || continue
      check_as_worker podman image exists "$image" >/dev/null 2>&1 \
        && pass "preloaded compiler image exists locally: $image" \
        || fail "compiler image is not preloaded locally: $image"
    done < <(node -e 'const fs = require("node:fs"); for (const value of Object.values(JSON.parse(fs.readFileSync(process.argv[1], "utf8")))) console.log(value)' "$COMPILER_IMAGES_FILE")
  fi
else
  fail "Podman or worker account missing; cannot prove rootless Podman runtime"
fi

if command -v nft >/dev/null 2>&1; then
  if nft list ruleset >/dev/null 2>&1; then
    pass "nftables ruleset is readable"
    warn "MANUAL REVIEW REQUIRED: prove worker egress permits only the private broker mTLS endpoint plus explicitly approved DNS/NTP; deny LAN, production, metadata and general Internet. This preflight does not infer a safe firewall policy from rule presence."
  else
    fail "cannot read nftables ruleset"
  fi
fi

if command -v ss >/dev/null 2>&1; then
  listeners="$(ss -lntH 2>/dev/null || true)"
  if grep -Eq ':(8090|8091|9090)[[:space:]]' <<<"$listeners"; then
    fail "unexpected worker/broker TCP listener appears on common service ports"
  else
    pass "no TCP listener on reserved worker/broker ports 8090/8091/9090"
  fi
fi

printf '\n'
if (( FAILURES == 0 && WARNINGS == 0 )); then
  printf 'Result: PASS — host checks passed; this is preflight only, not runtime acceptance.\n'
  exit 0
fi
printf 'Result: FAIL-CLOSED (%s failure(s), %s manual warning(s)).\n' "$FAILURES" "$WARNINGS"
exit 1
