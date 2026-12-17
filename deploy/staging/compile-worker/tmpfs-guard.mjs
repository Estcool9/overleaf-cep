import { lstat, readFile, realpath, statfs } from "node:fs/promises"

export const WORK_ROOT = "/run/overleaf_compile_jobs"
export const TMPFS_MAGIC = 0x01021994
export const WORK_ROOT_SIZE_BYTES = 2 * 1024 * 1024 * 1024
export const WORK_ROOT_INODES = 4096

function decodeMountField(value) {
  return value.replace(/\\([0-7]{3})/g, (_match, octal) => String.fromCharCode(Number.parseInt(octal, 8)))
}

function parseMountInfo(mountInfo) {
  if (typeof mountInfo !== "string") throw new Error("mountinfo is unavailable")
  return mountInfo.split("\n").filter(Boolean).map(line => {
    const [left, right] = line.split(" - ")
    if (!left || !right) throw new Error("mountinfo contains a malformed record")
    const before = left.trim().split(/\s+/)
    const after = right.trim().split(/\s+/)
    if (before.length < 6 || after.length < 3) throw new Error("mountinfo contains an incomplete record")
    return {
      root: decodeMountField(before[3]),
      mountPoint: decodeMountField(before[4]),
      mountOptions: new Set(before[5].split(",")),
      fsType: after[0],
      source: decodeMountField(after[1]),
      superOptions: new Map(after[2].split(",").map(option => {
        const index = option.indexOf("=")
        return index === -1 ? [option, true] : [option.slice(0, index), option.slice(index + 1)]
      })),
    }
  })
}

function parseBytes(value) {
  if (typeof value !== "string") return null
  const match = value.match(/^(\d+)([kmgt])?b?$/i)
  if (!match) return null
  const powers = { "": 1, k: 1024, m: 1024 ** 2, g: 1024 ** 3, t: 1024 ** 4 }
  return Number(match[1]) * powers[(match[2] || "").toLowerCase()]
}

function optionMode(value) {
  if (typeof value !== "string" || !/^[0-7]{3,4}$/.test(value)) return null
  return Number.parseInt(value, 8)
}

export function verifyTmpfsMount({
  workRoot = WORK_ROOT,
  statfsType,
  entry,
  realPath,
  mountInfo,
  processUid,
  processGid,
  expectedUid = 1000,
  expectedGid = 1000,
  expectedSizeBytes = WORK_ROOT_SIZE_BYTES,
  expectedInodes = WORK_ROOT_INODES,
} = {}) {
  if (workRoot !== WORK_ROOT) {
    throw new Error("WORK_ROOT must be the fixed dedicated tmpfs mountpoint")
  }
  if (Number(statfsType) !== TMPFS_MAGIC) throw new Error("WORK_ROOT filesystem type is not tmpfs")
  if (!entry || entry.isSymbolicLink || !entry.isDirectory) {
    throw new Error("WORK_ROOT must be a real directory, not a symlink")
  }
  if (realPath !== WORK_ROOT) throw new Error("WORK_ROOT resolved path does not match the required mountpoint")
  if (Number(entry.uid) !== expectedUid || Number(entry.gid) !== expectedGid) {
    throw new Error("WORK_ROOT ownership does not match the worker UID/GID")
  }
  if ((Number(entry.mode) & 0o777) !== 0o700) throw new Error("WORK_ROOT mode must be exactly 0700")
  if (Number(processUid) !== expectedUid || Number(processGid) !== expectedGid) {
    throw new Error("Worker process UID/GID does not match the dedicated account")
  }

  const records = parseMountInfo(mountInfo)
  const exact = records.filter(record => record.mountPoint === WORK_ROOT)
  if (exact.length !== 1) throw new Error("Expected exactly one mount at WORK_ROOT")
  const mount = exact[0]
  if (mount.fsType !== "tmpfs" || mount.source !== "tmpfs" || mount.root !== "/") {
    throw new Error("WORK_ROOT must be a dedicated tmpfs mount, not a bind or substituted mount")
  }
  if (mount.mountOptions.has("ro")) throw new Error("WORK_ROOT must be writable for the worker")
  for (const option of ["rw", "nosuid", "nodev", "noexec"]) {
    if (!mount.mountOptions.has(option)) throw new Error("WORK_ROOT mount is missing required option: " + option)
  }

  const sizeBytes = parseBytes(mount.superOptions.get("size"))
  if (sizeBytes !== expectedSizeBytes) throw new Error("WORK_ROOT tmpfs size does not match the 2 GiB limit")
  if (Number(mount.superOptions.get("nr_inodes")) !== expectedInodes) {
    throw new Error("WORK_ROOT tmpfs inode limit does not match the 4096 inode limit")
  }
  if (Number(mount.superOptions.get("uid")) !== expectedUid || Number(mount.superOptions.get("gid")) !== expectedGid) {
    throw new Error("WORK_ROOT tmpfs mount ownership options do not match the worker UID/GID")
  }
  if (optionMode(mount.superOptions.get("mode")) !== 0o700) {
    throw new Error("WORK_ROOT tmpfs mount mode must be exactly 0700")
  }
  const nested = records.find(record => record.mountPoint.startsWith(WORK_ROOT + "/"))
  if (nested) throw new Error("Unexpected nested mount exists inside WORK_ROOT")
  return true
}

export async function assertWorkerTmpfsRoot({
  workRoot = WORK_ROOT,
  expectedUid = 1000,
  expectedGid = 1000,
  statfsFn = statfs,
  lstatFn = lstat,
  realpathFn = realpath,
  readMountInfoFn = () => readFile("/proc/self/mountinfo", "utf8"),
  processUid = typeof process.getuid === "function" ? process.getuid() : null,
  processGid = typeof process.getgid === "function" ? process.getgid() : null,
} = {}) {
  // Deliberately do not mkdir the mountpoint: absence must not create a fallback
  // directory on the worker host's root filesystem.
  const [filesystem, entryStat, realPath, mountInfo] = await Promise.all([
    statfsFn(workRoot),
    lstatFn(workRoot),
    realpathFn(workRoot),
    readMountInfoFn(),
  ])
  const entry = {
    isDirectory: entryStat.isDirectory(),
    isSymbolicLink: entryStat.isSymbolicLink(),
    uid: entryStat.uid,
    gid: entryStat.gid,
    mode: entryStat.mode,
  }
  return verifyTmpfsMount({
    workRoot,
    statfsType: filesystem.type,
    entry,
    realPath,
    mountInfo,
    processUid,
    processGid,
    expectedUid,
    expectedGid,
  })
}
