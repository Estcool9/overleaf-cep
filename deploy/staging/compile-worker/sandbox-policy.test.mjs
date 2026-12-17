import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const profilePath = path.join(here, "apparmor-profile")
const seccompPath = path.join(here, "seccomp.json")

const readProfile = () => readFile(profilePath, "utf8")
const readSeccomp = async () => JSON.parse(await readFile(seccompPath, "utf8"))

test("AppArmor has no broad file or directory permission grants", async () => {
  const profile = await readProfile()
  assert.doesNotMatch(profile, /^\s*file\s*,\s*$/m)
  assert.doesNotMatch(profile, /^\s*\/\*\*\s+[rwa]+\s*,\s*$/m)
  assert.doesNotMatch(profile, /^\s*\/\s+rw/m)
  assert.match(profile, /^\s*\/work\/\*\* r,\s*$/m)
  assert.match(profile, /^\s*\/out\/\*\* rwk,\s*$/m)
  assert.match(profile, /^\s*\/tmp\/\*\* rwk,\s*$/m)
  assert.match(profile, /^\s*\/var\/tmp\/\*\* rwk,\s*$/m)
})

test("AppArmor denies host secrets, other jobs, host control surfaces and networking", async () => {
  const profile = await readProfile()
  for (const rule of [
    "deny /etc/shadow r,",
    "deny /etc/gshadow r,",
    "deny /etc/ssh/** r,",
    "deny /run/** rwklx,",
    "deny /run/overleaf_compile_jobs/** rwklx,",
    "deny /var/lib/overleaf/** rwklx,",
    "deny /var/lib/overleaf-broker/** rwklx,",
    "deny /var/lib/containers/** rwklx,",
    "deny /root/** rwklx,",
    "deny /home/** rwklx,",
    "deny /sys/** rwklx,",
    "deny mount,",
    "deny capability,",
    "deny ptrace,",
    "deny network inet,",
    "deny network inet6,",
    "deny network unix,",
  ]) assert.ok(profile.includes(rule), "missing AppArmor restriction: " + rule)
})

test("AppArmor execution is an explicit TeX tool allow-list, not a path wildcard", async () => {
  const profile = await readProfile()
  const execRules = profile.split("\n").filter(line => /\s+ix,\s*$/.test(line))
  assert.ok(execRules.length >= 20)
  assert.ok(execRules.every(line => /^\s*\/(?:usr\/bin|bin|usr\/local\/texlive\/\*\/bin\/x86_64-linux)\/[A-Za-z0-9._*-]+ ix,\s*$/.test(line)))
  assert.doesNotMatch(profile, /^\s*\/usr\/\*\* ix/m)
  assert.doesNotMatch(profile, /^\s*\/usr\/local\/texlive\/\*\/bin\/x86_64-linux\/\*\* ix/m)
})

test("seccomp defaults to errno and allows only an explicit syscall list", async () => {
  const policy = await readSeccomp()
  assert.equal(policy.defaultAction, "SCMP_ACT_ERRNO")
  assert.equal(policy.defaultErrnoRet, 1)
  assert.deepEqual(policy.architectures, ["SCMP_ARCH_X86_64"])
  const allow = policy.syscalls.filter(rule => rule.action === "SCMP_ACT_ALLOW").flatMap(rule => rule.names)
  assert.ok(allow.includes("execve"))
  assert.ok(allow.includes("openat"))
  assert.ok(allow.includes("read"))
  assert.ok(allow.includes("write"))
  assert.ok(allow.includes("clone"))
  for (const syscall of [
    "mount", "umount2", "pivot_root", "chroot", "setns", "unshare", "bpf",
    "ptrace", "open_by_handle_at", "init_module", "finit_module", "delete_module",
    "keyctl", "add_key", "request_key", "kexec_load", "reboot", "socket",
    "socketpair", "connect", "bind", "listen", "accept", "accept4",
  ]) assert.ok(!allow.includes(syscall), "dangerous syscall unexpectedly allowed: " + syscall)
  const clone3 = policy.syscalls.find(rule => rule.names?.includes("clone3"))
  assert.equal(clone3?.action, "SCMP_ACT_ERRNO")
  assert.equal(clone3?.errnoRet, 38)
  assert.ok(policy.syscalls.every(rule => Array.isArray(rule.names) && rule.names.length > 0))
})
