import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const servicePath = path.join(here, "worker.service")
const mountPath = path.join(here, "run-overleaf_compile_jobs.mount")
const agentPath = path.join(here, "worker-agent.mjs")

test("systemd mount filename, dependency, mountpoint and worker WORK_ROOT agree", async () => {
  const [service, mount, agent] = await Promise.all([
    readFile(servicePath, "utf8"),
    readFile(mountPath, "utf8"),
    readFile(agentPath, "utf8"),
  ])

  const workRoot = "/run/overleaf_compile_jobs"
  const mountUnit = "run-overleaf_compile_jobs.mount"
  assert.equal(path.basename(mountPath), mountUnit)
  assert.ok(service.includes("Requires=" + mountUnit))
  assert.ok(service.includes("After=network-online.target " + mountUnit))
  assert.ok(service.includes("ReadWritePaths=" + workRoot))
  assert.ok(mount.includes("Where=" + workRoot))
  assert.ok(mount.includes("Before=worker.service"))
  assert.ok(agent.includes('const WORK_ROOT = process.env.WORK_ROOT || "/run/overleaf_compile_jobs"'))
  assert.match(mount, /^What=tmpfs$/m)
  assert.match(mount, /size=2G,nr_inodes=4096/)
})
