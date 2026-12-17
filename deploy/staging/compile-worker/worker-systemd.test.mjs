import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const servicePath = path.join(here, "worker.service");
const mountPath = path.join(here, "run-overleaf_compile_jobs.mount");
const hostServicePath = path.resolve(
  here,
  "../worker-host/overleaf-compile-worker.service",
);
const agentPath = path.join(here, "worker-agent.mjs");

test("all systemd worker units, mount filename and agent WORK_ROOT agree", async () => {
  const [service, hostService, mount, agent] = await Promise.all([
    readFile(servicePath, "utf8"),
    readFile(hostServicePath, "utf8"),
    readFile(mountPath, "utf8"),
    readFile(agentPath, "utf8"),
  ]);

  const workRoot = "/run/overleaf_compile_jobs";
  const mountUnit = "run-overleaf_compile_jobs.mount";
  assert.equal(path.basename(mountPath), mountUnit);
  assert.ok(service.includes("Requires=" + mountUnit));
  assert.ok(service.includes("After=network-online.target " + mountUnit));
  assert.ok(service.includes("ReadWritePaths=" + workRoot));
  assert.ok(hostService.includes("Requires=" + mountUnit));
  assert.ok(hostService.includes("After=network-online.target " + mountUnit));
  assert.ok(hostService.includes("ReadWritePaths=" + workRoot));
  assert.ok(mount.includes("Where=" + workRoot));
  assert.ok(
    mount.includes("Before=worker.service overleaf-compile-worker.service"),
  );
  assert.doesNotMatch(
    hostService,
    /overleaf-compile-jobs|run-overleaf\\x2dcompile/,
  );
  assert.ok(
    agent.includes(
      'import { assertWorkerTmpfsRoot, WORK_ROOT } from "./tmpfs-guard.mjs"',
    ),
  );
  assert.match(
    agent,
    /await assertWorkerTmpfsRoot\(\{\s*workRoot: WORK_ROOT,\s*expectedUid: WORKER_UID,\s*expectedGid: WORKER_GID,?\s*\}\)/,
  );
  assert.equal((agent.match(/await assertWorkerTmpfsRoot\(/g) || []).length, 2);
  assert.ok(
    agent.indexOf("await assertWorkerTmpfsRoot(") <
      agent.indexOf("const images = await loadCompilerImages()"),
  );
  assert.ok(
    agent.indexOf("async function processJob") <
      agent.indexOf(
        "await assertWorkerTmpfsRoot(",
        agent.indexOf("async function processJob"),
      ),
  );
  assert.match(
    agent,
    /const request = validateJobPayload\(payload\);\s*await assertWorkerTmpfsRoot\(/,
  );
  assert.match(mount, /^What=tmpfs$/m);
  assert.match(mount, /size=2G,nr_inodes=4096/);
});
