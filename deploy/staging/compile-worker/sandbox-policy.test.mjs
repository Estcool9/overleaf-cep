import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const profilePath = path.join(here, "apparmor-profile");
const seccompPath = path.join(here, "seccomp.json");

const readProfile = () => readFile(profilePath, "utf8");
const readSeccomp = async () => JSON.parse(await readFile(seccompPath, "utf8"));

test("AppArmor has no broad file or directory permission grants", async () => {
  const profile = await readProfile();
  assert.doesNotMatch(profile, /^\s*file\s*,\s*$/m);
  assert.doesNotMatch(profile, /^\s*\/\*\*\s+[rwa]+\s*,\s*$/m);
  assert.doesNotMatch(profile, /^\s*\/\s+rw/m);
  assert.match(profile, /^\s*\/work\/\*\* r,\s*$/m);
  assert.doesNotMatch(
    profile,
    /^\s*capability\s+/m,
    "there must be no AppArmor capability allow rule",
  );
  assert.match(profile, /^\s*deny capability sys_admin,\s*$/m);
  assert.match(profile, /^\s*signal \(receive\) peer=unconfined,\s*$/m);
  assert.match(
    profile,
    /^\s*signal \(send,receive\) peer=@\{profile_name\},\s*$/m,
  );
  assert.match(profile, /^\s*\/out\/\*\* rwk,\s*$/m);
  assert.match(profile, /^\s*\/tmp\/\*\* rwk,\s*$/m);
  assert.match(profile, /^\s*\/var\/tmp\/\*\* rwk,\s*$/m);
});

test("AppArmor denies host secrets, other jobs, host control surfaces and networking", async () => {
  const profile = await readProfile();
  for (const rule of [
    "deny /etc/shadow r,",
    "deny /etc/gshadow r,",
    "deny /etc/ssh/** r,",
    "deny /etc/ssl/private/** r,",
    "deny /etc/pki/private/** r,",
    "deny /run/secrets/** rwklx,",
    "deny /etc/overleaf-compile/** rwklx,",
    "deny /run/** rwklx,",
    "deny /run/overleaf_compile_jobs/** rwklx,",
    "deny /var/lib/overleaf/** rwklx,",
    "deny /var/lib/overleaf-broker/** rwklx,",
    "deny /var/lib/overleaf-compile-worker/** rwklx,",
    "deny /var/lib/containers/** rwklx,",
    "deny /root/** rwklx,",
    "deny /home/** rwklx,",
    "deny /sys/** rwklx,",
    "deny mount,",
    "deny ptrace,",
    "deny network inet,",
    "deny network inet6,",
    "deny network unix,",
  ])
    assert.ok(profile.includes(rule), "missing AppArmor restriction: " + rule);
});

test("AppArmor execution is an explicit TeX tool allow-list, not a path wildcard", async () => {
  const profile = await readProfile();
  const execRules = profile
    .split("\n")
    .filter((line) => /\s+ix,\s*$/.test(line));
  assert.ok(execRules.length >= 20);
  assert.ok(
    execRules.every((line) =>
      /^\s*\/(?:usr\/bin|bin|usr\/local\/texlive\/\*\/bin\/x86_64-linux)\/[A-Za-z0-9._*-]+ ix,\s*$/.test(
        line,
      ),
    ),
  );
  for (const executable of [
    "latexmk",
    "pdflatex",
    "xelatex",
    "lualatex",
    "pdftex",
    "xetex",
    "luatex",
    "kpsewhich",
    "perl",
    "sh",
  ]) {
    assert.ok(
      execRules.some(
        (line) =>
          line.trim().startsWith("/usr/bin/" + executable + " ") ||
          line.trim().startsWith("/bin/" + executable + " "),
      ),
      "required executable is not in explicit allow-list: " + executable,
    );
  }
  for (const executable of [
    "python3",
    "curl",
    "wget",
    "ssh",
    "nc",
    "socat",
    "node",
  ]) {
    assert.ok(
      !execRules.some((line) => line.includes("/" + executable + " ")),
      "unexpected executable is allowed: " + executable,
    );
  }
  assert.doesNotMatch(profile, /^\s*\/usr\/\*\*\s+r,/m);
  assert.doesNotMatch(profile, /^\s*\/usr\/\*\* ix/m);
  assert.doesNotMatch(profile, /^\s*\/sbin\/\*\* r,/m);
  assert.doesNotMatch(
    profile,
    /^\s*\/usr\/local\/texlive\/\*\/bin\/x86_64-linux\/\*\* ix/m,
  );
  const writableRules = profile
    .split("\n")
    .filter((line) => !/^\s*deny\s/.test(line) && /\s+rwk?,?\s*$/.test(line))
    .map((line) => line.trim().split(/\s+/)[0]);
  assert.deepEqual(
    writableRules.sort(),
    [
      "/dev/full",
      "/dev/null",
      "/out/",
      "/out/**",
      "/tmp/",
      "/tmp/**",
      "/var/tmp/",
      "/var/tmp/**",
    ].sort(),
    "only scratch/output tmpfs paths and inert null/full devices may be writable",
  );
});

test("seccomp defaults to errno and allows only an explicit syscall list", async () => {
  const policy = await readSeccomp();
  assert.equal(policy.defaultAction, "SCMP_ACT_ERRNO");
  assert.equal(policy.defaultErrnoRet, 1);
  assert.deepEqual(policy.architectures, ["SCMP_ARCH_X86_64"]);
  const allow = policy.syscalls
    .filter((rule) => rule.action === "SCMP_ACT_ALLOW" && !rule.args)
    .flatMap((rule) => rule.names);
  assert.ok(allow.includes("execve"));
  assert.ok(allow.includes("openat"));
  assert.ok(allow.includes("read"));
  assert.ok(allow.includes("write"));
  assert.ok(
    !allow.includes("clone"),
    "clone must never be allowed without an argument mask",
  );
  for (const syscall of [
    "mount",
    "umount2",
    "pivot_root",
    "chroot",
    "setns",
    "unshare",
    "bpf",
    "ptrace",
    "open_by_handle_at",
    "init_module",
    "finit_module",
    "delete_module",
    "keyctl",
    "add_key",
    "request_key",
    "kexec_load",
    "reboot",
    "getpriority",
    "socket",
    "socketpair",
    "connect",
    "bind",
    "listen",
    "accept",
    "accept4",
  ])
    assert.ok(
      !allow.includes(syscall),
      "dangerous syscall unexpectedly allowed: " + syscall,
    );
  const cloneRule = policy.syscalls.find((rule) =>
    rule.names?.includes("clone"),
  );
  assert.equal(cloneRule?.action, "SCMP_ACT_ALLOW");
  assert.deepEqual(cloneRule?.args, [
    {
      index: 0,
      value: 2114060416,
      valueTwo: 0,
      op: "SCMP_CMP_MASKED_EQ",
    },
  ]);
  const namespaceMask = 0x7e020080;
  const namespaceFlags = [
    0x00020000, // CLONE_NEWNS
    0x02000000, // CLONE_NEWCGROUP
    0x04000000, // CLONE_NEWUTS
    0x08000000, // CLONE_NEWIPC
    0x10000000, // CLONE_NEWUSER
    0x20000000, // CLONE_NEWPID
    0x40000000, // CLONE_NEWNET
    0x00000080, // CLONE_NEWTIME
  ];
  for (const flag of namespaceFlags) {
    assert.notEqual(
      (flag & namespaceMask) >>> 0,
      0,
      "mask must include namespace flag 0x" + flag.toString(16),
    );
    assert.notEqual(
      (flag & namespaceMask) >>> 0,
      cloneRule.args[0].valueTwo,
      "namespace flag must be rejected",
    );
  }
  const ordinaryThreadFlags =
    0x00000100 | 0x00000200 | 0x00000400 | 0x00000800 | 0x00010000;
  assert.equal(
    (ordinaryThreadFlags & namespaceMask) >>> 0,
    0,
    "ordinary thread clone flags remain permitted",
  );
  const clone3 = policy.syscalls.find((rule) => rule.names?.includes("clone3"));
  assert.equal(clone3?.action, "SCMP_ACT_ERRNO");
  assert.equal(clone3?.errnoRet, 38);
  assert.ok(
    policy.syscalls.every(
      (rule) => Array.isArray(rule.names) && rule.names.length > 0,
    ),
  );
});
