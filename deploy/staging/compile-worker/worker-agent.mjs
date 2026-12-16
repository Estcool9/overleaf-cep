import https from "node:https"
import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { constants as fsConstants } from "node:fs"
import { mkdir, open, chmod, lstat, readFile, readdir, rm, statfs } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { validateJobPayload, MAX_PDF_BYTES, ProtocolError } from "./protocol.mjs"

const execFileAsync = promisify(execFile)
const BROKER_URL = process.env.BROKER_URL
const BROKER_CA_FILE = process.env.WORKER_TLS_CA_FILE
const WORKER_CERT_FILE = process.env.WORKER_TLS_CERT_FILE
const WORKER_KEY_FILE = process.env.WORKER_TLS_KEY_FILE
const COMPILER_IMAGES_FILE = process.env.COMPILER_IMAGES_FILE || "/etc/overleaf-compile/compiler-images.json"
const WORK_ROOT = process.env.WORK_ROOT || "/run/overleaf-compile-jobs"
const PODMAN_BIN = process.env.PODMAN_BIN || "/usr/bin/podman"
const SECCOMP_PROFILE = process.env.SECCOMP_PROFILE || "/etc/overleaf-compile/seccomp.json"
const APPARMOR_PROFILE = process.env.APPARMOR_PROFILE || "overleaf-compile-worker"
const WORKER_UID = Number(process.env.WORKER_UID || 1000)
const WORKER_GID = Number(process.env.WORKER_GID || 1000)
const JOB_TIMEOUT_MS = Number(process.env.JOB_TIMEOUT_MS || 180_000)
const HEARTBEAT_MS = 10_000
const POLL_MS = 3_000
const TMPFS_MAGIC = 0x01021994

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))

function assertImageDigest(image) {
  if (typeof image !== "string" || !/^[A-Za-z0-9._:/-]+@sha256:[0-9a-f]{64}$/.test(image)) {
    throw new Error("Every compiler image must be pinned by immutable digest")
  }
  return image
}

export function buildPodmanArgs({ job, image, sourceDir, containerUid = WORKER_UID, containerGid = WORKER_GID }) {
  const tmpfsOptions = "rw,noexec,nosuid,nodev,size=64m,nr_inodes=2048,uid=" + containerUid + ",gid=" + containerGid + ",mode=0700"
  const varTmpOptions = "rw,noexec,nosuid,nodev,size=32m,nr_inodes=1024,uid=" + containerUid + ",gid=" + containerGid + ",mode=0700"
  const profile = {
    pdflatex: ["-pdf", "-pdflatex=pdflatex -no-shell-escape %O %S"],
    xelatex: ["-xelatex", "-xelatex=xelatex -no-shell-escape %O %S"],
    lualatex: ["-lualatex", "-lualatex=lualatex -no-shell-escape %O %S"],
  }[job.compiler]
  if (!profile) throw new Error("Unsupported compiler profile")
  return [
    "run", "--detach",
    "--name", "overleaf-compile-" + job.id,
    "--label", "io.estcool9.compile-worker=true",
    "--label", "io.estcool9.compile-job=" + job.id,
    "--pull=never",
    "--log-driver=none",
    "--network=none",
    "--userns=keep-id",
    "--user=" + containerUid + ":" + containerGid,
    "--read-only",
    "--cap-drop=ALL",
    "--security-opt=no-new-privileges",
    "--security-opt=seccomp=" + SECCOMP_PROFILE,
    "--security-opt=apparmor=" + APPARMOR_PROFILE,
    "--memory=1g",
    "--cpus=1",
    "--pids-limit=64",
    "--ulimit=fsize=67108864:67108864",
    "--ulimit=nofile=256:256",
    "--tmpfs=/tmp:" + tmpfsOptions,
    "--tmpfs=/var/tmp:" + varTmpOptions,
    "--tmpfs=/out:" + tmpfsOptions,
    "--env=HOME=/tmp",
    "--env=TEXMFVAR=/tmp/texmf-var",
    "--env=TEXMFCONFIG=/tmp/texmf-config",
    "--volume", sourceDir + ":/work:ro",
    "--workdir=/work",
    image,
    "latexmk", "-norc", ...profile,
    "-interaction=nonstopmode", "-halt-on-error", "-file-line-error",
    "-outdir=/out", "/work/" + job.rootResourcePath,
  ]
}

async function brokerRequest(method, route, payload = undefined) {
  if (!BROKER_URL || !BROKER_CA_FILE || !WORKER_CERT_FILE || !WORKER_KEY_FILE) {
    throw new Error("Worker mTLS configuration is incomplete")
  }
  const url = new URL(route, BROKER_URL)
  const [ca, cert, key] = await Promise.all([
    readFile(BROKER_CA_FILE), readFile(WORKER_CERT_FILE), readFile(WORKER_KEY_FILE),
  ])
  const body = payload === undefined ? null : Buffer.from(JSON.stringify(payload))
  return await new Promise((resolve, reject) => {
    const request = https.request(url, {
      method, ca, cert, key, minVersion: "TLSv1.2",
      headers: body ? { "content-type": "application/json", "content-length": body.length } : {},
      timeout: 20_000,
    }, response => {
      const chunks = []
      let size = 0
      response.on("data", chunk => {
        size += chunk.length
        if (size > 90 * 1024 * 1024) {
          response.destroy(new Error("Broker response exceeds limit"))
          return
        }
        chunks.push(chunk)
      })
      response.on("end", () => {
        const bytes = Buffer.concat(chunks)
        let data = null
        if (bytes.length) {
          try { data = JSON.parse(bytes.toString("utf8")) } catch { data = { raw: bytes.toString("utf8") } }
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          const error = new Error(data?.error?.code || "BROKER_REQUEST_FAILED")
          error.statusCode = response.statusCode
          error.code = data?.error?.code || "BROKER_REQUEST_FAILED"
          reject(error)
        } else resolve({ statusCode: response.statusCode, data, bytes })
      })
    })
    request.on("timeout", () => request.destroy(new Error("Broker request timed out")))
    request.on("error", reject)
    if (body) request.write(body)
    request.end()
  })
}

async function execPodman(args, timeout = 30_000) {
  const result = await execFileAsync(PODMAN_BIN, args, {
    encoding: "utf8", timeout, maxBuffer: 128 * 1024, windowsHide: true,
  })
  return result.stdout.trim()
}

async function ensureTmpfsRoot() {
  await mkdir(WORK_ROOT, { recursive: true, mode: 0o700 })
  const info = await statfs(WORK_ROOT)
  if (Number(info.type) !== TMPFS_MAGIC) throw new Error("WORK_ROOT must be a dedicated tmpfs mount")
  const st = await lstat(WORK_ROOT)
  if (!st.isDirectory() || st.isSymbolicLink()) throw new Error("WORK_ROOT must be a real directory")
  if (typeof process.getuid === "function" && process.getuid() !== WORKER_UID) {
    throw new Error("Worker UID does not match the rootless Podman UID")
  }
}

async function removeOwnedContainers() {
  const output = await execPodman(["ps", "-aq", "--filter", "label=io.estcool9.compile-worker=true"])
  const ids = output.split(/\s+/).filter(Boolean)
  if (ids.length) await execPodman(["rm", "-f", ...ids], 30_000)
}

async function removeStaleWorkspaces() {
  const entries = await readdir(WORK_ROOT, { withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isDirectory() || !/^[0-9a-f-]{36}$/i.test(entry.name)) continue
    const target = path.join(WORK_ROOT, entry.name)
    const st = await lstat(target)
    if (st.isDirectory() && !st.isSymbolicLink()) await rm(target, { recursive: true, force: true })
  }
}

async function writeSourceFiles(sourceDir, files) {
  for (const file of files) {
    const target = path.resolve(sourceDir, ...file.path.split("/"))
    if (!target.startsWith(sourceDir + path.sep)) throw new ProtocolError("INVALID_PATH", "Resource path escaped workspace")
    const parent = path.dirname(target)
    await mkdir(parent, { recursive: true, mode: 0o700 })
    const parentStat = await lstat(parent)
    if (!parentStat.isDirectory() || parentStat.isSymbolicLink()) throw new ProtocolError("INVALID_PATH", "Invalid resource directory")
    const bytes = Buffer.from(file.contentBase64, "base64")
    const handle = await open(target, fsConstants.O_CREAT | fsConstants.O_EXCL | fsConstants.O_WRONLY | fsConstants.O_NOFOLLOW, 0o600)
    try { await handle.writeFile(bytes) } finally { await handle.close() }
    await chmod(target, 0o444)
  }
  async function seal(directory) {
    const entries = await readdir(directory, { withFileTypes: true })
    for (const entry of entries) {
      const target = path.join(directory, entry.name)
      const st = await lstat(target)
      if (st.isSymbolicLink()) throw new ProtocolError("INVALID_PATH", "Symlinks are not accepted")
      if (st.isDirectory()) await seal(target)
      else if (!st.isFile()) throw new ProtocolError("INVALID_RESOURCE", "Only regular files are accepted")
    }
    await chmod(directory, 0o555)
  }
  await seal(sourceDir)
}

async function measureOutput(directory) {
  let files = 0
  let bytes = 0
  async function visit(current) {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      const st = await lstat(full)
      if (st.isSymbolicLink()) throw new Error("Compiler output contains a symlink")
      if (st.isDirectory()) await visit(full)
      else if (st.isFile()) {
        files += 1
        bytes += st.size
        if (files > 2048 || bytes > MAX_PDF_BYTES) throw new Error("Compiler output quota exceeded")
      } else throw new Error("Compiler output contains a special file")
    }
  }
  await visit(directory)
  return { files, bytes }
}

async function stopAndRemove(containerName) {
  try { await execPodman(["stop", "--time", "2", containerName], 10_000) } catch {}
  try { await execPodman(["rm", "-f", containerName], 10_000) } catch {}
}

async function waitForJob(containerName, job) {
  const deadline = Date.now() + JOB_TIMEOUT_MS
  const waitPromise = execPodman(["wait", containerName], JOB_TIMEOUT_MS + 15_000)
    .then(stdout => ({ done: true, exitCode: Number(stdout) }))
    .catch(error => ({ done: true, error }))
  while (Date.now() < deadline) {
    const outcome = await Promise.race([waitPromise, delay(HEARTBEAT_MS).then(() => ({ done: false }))])
    if (outcome.done) {
      if (outcome.error) throw outcome.error
      return outcome.exitCode
    }
    try {
      await brokerRequest("POST", "/internal/v1/jobs/" + job.id + "/heartbeat", { leaseToken: job.leaseToken })
      const control = await brokerRequest("GET", "/internal/v1/jobs/" + job.id + "/control?leaseToken=" + encodeURIComponent(job.leaseToken))
      if (control.data?.state === "cancelled") {
        await stopAndRemove(containerName)
        const error = new Error("Compile job cancelled")
        error.code = "CANCELLED"
        throw error
      }
    } catch (error) {
      await stopAndRemove(containerName)
      if (error.code === "CANCELLED") throw error
      const lost = new Error("Worker lease lost or broker unavailable")
      lost.code = error.code === "LEASE_LOST" ? "LEASE_LOST" : "BROKER_UNAVAILABLE"
      throw lost
    }
  }
  await stopAndRemove(containerName)
  const error = new Error("Compile deadline exceeded")
  error.code = "COMPILE_TIMEOUT"
  throw error
}

async function processJob(job, images) {
  const { sourceBytes: _sourceBytes, ...payload } = job.request
  const request = validateJobPayload(payload)
  const image = assertImageDigest(images[request.compiler])
  const workspace = path.join(WORK_ROOT, job.id)
  const sourceDir = path.join(workspace, "source")
  const outputDir = path.join(workspace, "output")
  const containerName = "overleaf-compile-" + job.id
  try {
    await mkdir(workspace, { mode: 0o700 })
    await mkdir(sourceDir, { mode: 0o700 })
    await mkdir(outputDir, { mode: 0o700 })
    await writeSourceFiles(sourceDir, request.files)
    await execPodman(["image", "exists", image], 15_000)
    const args = buildPodmanArgs({ job: { ...request, id: job.id }, image, sourceDir })
    await execPodman(args, 30_000)
    const exitCode = await waitForJob(containerName, job)
    if (exitCode !== 0) {
      const error = new Error("Compiler returned a non-zero exit code")
      error.code = "COMPILE_FAILED"
      throw error
    }
    const pdfName = path.basename(request.rootResourcePath).replace(/\.tex$/i, ".pdf")
    const hostPdfPath = path.join(outputDir, pdfName)
    await execPodman(["cp", containerName + ":/out/" + pdfName, hostPdfPath], 30_000)
    await measureOutput(outputDir)
    const st = await lstat(hostPdfPath)
    if (!st.isFile() || st.isSymbolicLink() || st.size < 5 || st.size > MAX_PDF_BYTES) {
      throw new Error("Compiler output is not a bounded regular PDF file")
    }
    const pdf = await readFile(hostPdfPath)
    if (pdf.subarray(0, 5).toString("ascii") !== "%PDF-") throw new Error("Compiler output has no PDF signature")
    await brokerRequest("POST", "/internal/v1/jobs/" + job.id + "/complete", {
      leaseToken: job.leaseToken, pdfBase64: pdf.toString("base64"),
    })
  } catch (error) {
    if (!["LEASE_LOST", "BROKER_UNAVAILABLE"].includes(error.code)) {
      const failureCode = error.code === "COMPILE_TIMEOUT" ? "COMPILE_TIMEOUT"
        : error.code === "CANCELLED" ? "CANCELLED"
        : "COMPILE_FAILED"
      try {
        await brokerRequest("POST", "/internal/v1/jobs/" + job.id + "/fail", {
          leaseToken: job.leaseToken, failureCode,
        })
      } catch {}
    }
  } finally {
    await stopAndRemove(containerName)
    await rm(workspace, { recursive: true, force: true })
  }
}

async function loadCompilerImages() {
  const parsed = JSON.parse(await readFile(COMPILER_IMAGES_FILE, "utf8"))
  for (const compiler of ["pdflatex", "xelatex", "lualatex"]) assertImageDigest(parsed[compiler])
  return parsed
}

async function main() {
  if (!BROKER_URL || !BROKER_CA_FILE || !WORKER_CERT_FILE || !WORKER_KEY_FILE) {
    throw new Error("Worker mTLS configuration is incomplete")
  }
  if (!BROKER_URL.startsWith("https://")) throw new Error("BROKER_URL must use HTTPS")
  await ensureTmpfsRoot()
  const images = await loadCompilerImages()
  await removeOwnedContainers()
  await removeStaleWorkspaces()
  console.log("compile worker ready; processing one job at a time")
  while (true) {
    try {
      const claim = await brokerRequest("POST", "/internal/v1/claim", {})
      if (!claim.data?.id || !claim.data?.leaseToken || !claim.data?.request) {
        await delay(POLL_MS)
        continue
      }
      await processJob(claim.data, images)
    } catch (error) {
      console.error("worker loop error:", error?.code || error?.name || "Error")
      await delay(POLL_MS)
    }
  }
}

const thisFile = process.argv[1] ? path.resolve(process.argv[1]) : null
if (thisFile && fileURLToPath(import.meta.url) === thisFile) {
  main().catch(error => {
    console.error("compile worker startup failed:", error?.message || "configuration error")
    process.exitCode = 1
  })
}
