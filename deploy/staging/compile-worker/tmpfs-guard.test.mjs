import test from "node:test";
import assert from "node:assert/strict";
import {
  assertWorkerTmpfsRoot,
  WORK_ROOT,
  TMPFS_MAGIC,
  WORK_ROOT_SIZE_BYTES,
  WORK_ROOT_INODES,
  verifyTmpfsMount,
} from "./tmpfs-guard.mjs";

const goodEntry = {
  isDirectory: true,
  isSymbolicLink: false,
  uid: 1000,
  gid: 1000,
  mode: 0o700,
};
const goodMount =
  "42 25 0:42 / " +
  WORK_ROOT +
  " rw,nosuid,nodev,noexec,relatime - tmpfs tmpfs rw,size=2097152k,nr_inodes=4096,uid=1000,gid=1000,mode=700";
const base = () => ({
  workRoot: WORK_ROOT,
  statfsType: TMPFS_MAGIC,
  entry: { ...goodEntry },
  realPath: WORK_ROOT,
  mountInfo: goodMount,
  processUid: 1000,
  processGid: 1000,
});

test("accepts only the dedicated 2 GiB/4096-inode hardened tmpfs", () => {
  assert.equal(verifyTmpfsMount(base()), true);
});

test("fails closed when the mountpoint is missing, substituted or symlinked", () => {
  assert.throws(
    () => verifyTmpfsMount({ ...base(), mountInfo: "" }),
    /exactly one mount/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), workRoot: "/tmp/jobs" }),
    /fixed dedicated tmpfs/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), realPath: "/run/other" }),
    /resolved path/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        entry: { ...goodEntry, isDirectory: false, isSymbolicLink: true },
      }),
    /real directory/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo:
          goodMount +
          "\n43 25 0:43 / " +
          WORK_ROOT +
          " rw - tmpfs tmpfs rw,size=2G,nr_inodes=4096,uid=1000,gid=1000,mode=700",
      }),
    /exactly one mount/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount.replace(WORK_ROOT, WORK_ROOT + "/../escape"),
      }),
    /exactly one mount/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount + "\nmalformed mount record",
      }),
    /malformed record/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo:
          goodMount +
          "\n43 42 0:43 / " +
          WORK_ROOT +
          "/job rw - tmpfs tmpfs rw,size=64m,nr_inodes=2048,uid=1000,gid=1000,mode=700",
      }),
    /nested mount/,
  );
});

test("rejects filesystem types, bind mounts, and mountpoint path substitutions", () => {
  assert.throws(
    () => verifyTmpfsMount({ ...base(), statfsType: 0xef53 }),
    /filesystem type/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount.replace("tmpfs tmpfs", "ext4 /dev/vda1"),
      }),
    /dedicated tmpfs/,
  );
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount.replace(
          "/ /run/overleaf_compile_jobs",
          "/subdir /run/overleaf_compile_jobs",
        ),
      }),
    /bind or substituted/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), workRoot: WORK_ROOT + "/" }),
    /fixed dedicated tmpfs/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), realPath: WORK_ROOT + "/job" }),
    /resolved path/,
  );
});

test("rejects every missing safety mount option", () => {
  for (const option of ["rw", "nosuid", "nodev", "noexec"]) {
    const altered = goodMount.replace(option + ",", "");
    assert.throws(
      () => verifyTmpfsMount({ ...base(), mountInfo: altered }),
      new RegExp("missing required option: " + option),
    );
  }
  assert.throws(
    () =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount
          .replace("rw,nosuid", "ro,nosuid")
          .replace("tmpfs rw,", "tmpfs ro,"),
      }),
    /writable/,
  );
});

test("rejects incorrect size, inode, uid, gid and mount mode", () => {
  const cases = [
    ["size=2097152k", "size=1024m"],
    ["nr_inodes=4096", "nr_inodes=8192"],
    ["uid=1000", "uid=0"],
    ["gid=1000", "gid=0"],
    ["mode=700", "mode=755"],
  ];
  for (const [find, replace] of cases)
    assert.throws(() =>
      verifyTmpfsMount({
        ...base(),
        mountInfo: goodMount.replace(find, replace),
      }),
    );
  assert.equal(WORK_ROOT_SIZE_BYTES, 2 * 1024 * 1024 * 1024);
  assert.equal(WORK_ROOT_INODES, 4096);
  assert.throws(
    () => verifyTmpfsMount({ ...base(), entry: { ...goodEntry, uid: 0 } }),
    /ownership/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), entry: { ...goodEntry, gid: 0 } }),
    /ownership/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), entry: { ...goodEntry, mode: 0o755 } }),
    /mode/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), processUid: 0 }),
    /process UID\/GID/,
  );
  assert.throws(
    () => verifyTmpfsMount({ ...base(), processGid: 0 }),
    /process UID\/GID/,
  );
});

test("async startup guard does not create a fallback directory and rejects failed probes", async () => {
  const probes = [];
  await assert.rejects(
    assertWorkerTmpfsRoot({
      statfsFn: async () => {
        probes.push("statfs");
        return { type: 0xef53 };
      },
      lstatFn: async () => {
        probes.push("lstat");
        throw Object.assign(new Error("missing mount"), { code: "ENOENT" });
      },
      realpathFn: async () => {
        probes.push("realpath");
        return WORK_ROOT;
      },
      readMountInfoFn: async () => {
        probes.push("mountinfo");
        return "";
      },
    }),
  );
  assert.deepEqual(probes.sort(), ["lstat", "mountinfo", "realpath", "statfs"]);
});
