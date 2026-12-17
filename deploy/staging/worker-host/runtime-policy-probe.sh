#!/usr/bin/env bash
# Controlled, no-source runtime probe for the dedicated compile-worker host.
# This starts exactly one short-lived container from an already pinned local
# compiler image. It never pulls, compiles, mounts host paths or uses the network.
set -Eeuo pipefail

WORKER_USER="overleaf-worker"
WORKER_UID="1000"
WORKER_GID="1000"
WORKER_HOME="/var/lib/overleaf-compile-worker"
COMPILER_IMAGES_FILE="/etc/overleaf-compile/compiler-images.json"
SECCOMP_PROFILE="/etc/overleaf-compile/seccomp.json"
APPARMOR_PROFILE="overleaf-compile-worker"
PROBE_NAME="overleaf-policy-probe-$$"

fail() { printf 'FAIL  %s\n' "$*" >&2; exit 1; }
pass() { printf 'PASS  %s\n' "$*"; }
podman_worker() {
  runuser -u "$WORKER_USER" -- env \
    HOME="$WORKER_HOME" \
    XDG_RUNTIME_DIR="/run/user/$WORKER_UID" \
    PATH=/usr/bin:/bin \
    /usr/bin/podman "$@"
}
cleanup() {
  podman_worker rm -f "$PROBE_NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT INT TERM

[[ "$EUID" -eq 0 ]] || fail "run as root so the host can inspect the confined container process"
[[ "$(uname -m)" == "x86_64" ]] || fail "seccomp profile is x86_64 only"
[[ -f "$COMPILER_IMAGES_FILE" && -f "$SECCOMP_PROFILE" ]] || fail "compiler image manifest or seccomp profile missing"
[[ -r /sys/kernel/security/apparmor/profiles ]] || fail "AppArmor profiles are not exposed by the kernel"

IMAGE="$(node - "$COMPILER_IMAGES_FILE" <<'NODE'
const fs = require("node:fs")
const manifest = JSON.parse(fs.readFileSync(process.argv[2], "utf8"))
const image = manifest.pdflatex
if (typeof image !== "string" || !/^[A-Za-z0-9._:/-]+@sha256:[0-9a-f]{64}$/.test(image)) process.exit(1)
process.stdout.write(image)
NODE
)" || fail "pdflatex image is not pinned to a SHA-256 digest"

podman_worker image exists "$IMAGE" >/dev/null 2>&1 || fail "digest-pinned pdflatex image is not present locally (pull is disabled)"

# getpriority(2) is harmless for an unprivileged process and has no AppArmor
# network/filesystem mediation. It must be rejected by the seccomp default.
# fork() must succeed, proving that ordinary clone/fork operation is retained
# while clone3 can fall back to the filtered clone syscall.
PERL_PROBE='
  my $child = fork();
  die "fork/clone failed: $!" unless defined $child;
  if ($child == 0) { exit 0; }
  waitpid($child, 0);
  die "child failed" if $? != 0;
  my $priority = syscall(140, 0, 0);
  die "getpriority unexpectedly allowed by seccomp (return=$priority)" if $priority >= 0;
  die "getpriority was denied with unexpected errno=$!" unless $! == 1;
  sleep(45);
'

podman_worker run --detach --pull=never \
  --name "$PROBE_NAME" \
  --label io.estcool9.compile-worker.probe=true \
  --network=none \
  --userns=keep-id \
  --user="$WORKER_UID:$WORKER_GID" \
  --read-only \
  --cap-drop=ALL \
  --security-opt=no-new-privileges \
  --security-opt="seccomp=$SECCOMP_PROFILE" \
  --security-opt="apparmor=$APPARMOR_PROFILE" \
  --memory=256m \
  --cpus=1 \
  --pids-limit=16 \
  --entrypoint=/usr/bin/perl \
  "$IMAGE" -e "$PERL_PROBE" >/dev/null \
  || fail "Podman could not start the no-network policy-probe container with both profiles"

PID=""
for _ in $(seq 1 50); do
  PID="$(podman_worker inspect --format '{{.State.Pid}}' "$PROBE_NAME" 2>/dev/null || true)"
  [[ "$PID" =~ ^[1-9][0-9]*$ ]] && [[ -r "/proc/$PID/status" ]] && break
  sleep 0.1
done
[[ "$PID" =~ ^[1-9][0-9]*$ ]] || fail "cannot identify the probe process on the host"
kill -0 "$PID" 2>/dev/null || fail "probe process exited before host policy inspection"

seccomp_mode="$(awk '$1 == "Seccomp:" { print $2 }' "/proc/$PID/status")"
[[ "$seccomp_mode" == "2" ]] || fail "probe process Seccomp mode is '$seccomp_mode', expected 2 (filter)"
pass "host /proc/$PID/status reports Seccomp: 2"

apparmor_context="$(cat "/proc/$PID/attr/current")"
[[ "$apparmor_context" == "$APPARMOR_PROFILE (enforce)" ]] || fail "probe AppArmor context is '$apparmor_context', expected '$APPARMOR_PROFILE (enforce)'"
pass "host /proc/$PID/attr/current reports AppArmor enforce profile"

# The Perl process exits on either failed positive/negative syscall assertion.
# Keep the probe alive briefly so the host-side checks above observe the same PID.
probe_state="$(podman_worker inspect --format '{{.State.Running}}' "$PROBE_NAME")"
[[ "$probe_state" == "true" ]] || fail "Perl clone/getpriority assertions failed or the probe exited unexpectedly"
pass "inside-container fork()/clone succeeded and getpriority(2) was denied with EPERM by the filter"
printf 'Runtime policy probe passed. No TeX source was submitted and no PDF was built.\n'
