import test from "node:test";
import assert from "node:assert/strict";
import { buildPodmanArgs } from "./worker-agent.mjs";

test("compiler profile maps to fixed latexmk args and hard runtime limits", () => {
  const args = buildPodmanArgs({
    job: {
      id: "123e4567-e89b-42d3-a456-426614174000",
      compiler: "pdflatex",
      rootResourcePath: "main.tex",
      stopOnFirstError: false,
    },
    image: "registry.example/texlive@sha256:" + "a".repeat(64),
    sourceDir: "/run/jobs/source",
  });
  for (const flag of [
    "--network=none",
    "--log-driver=none",
    "--read-only",
    "--cap-drop=ALL",
    "--pids-limit=64",
    "--userns=keep-id",
    "--memory=1g",
    "--cpus=1",
    "--user=1000:1000",
    "--security-opt=no-new-privileges",
    "--security-opt=seccomp=/etc/overleaf-compile/seccomp.json",
    "--security-opt=apparmor=overleaf-compile-worker",
    "--ulimit=fsize=67108864:67108864",
    "--ulimit=nofile=256:256",
    "-norc",
  ])
    assert.ok(args.includes(flag), "missing " + flag);
  assert.ok(
    args.some((arg) =>
      arg.includes(
        "/out:rw,noexec,nosuid,nodev,size=64m,nr_inodes=2048,uid=1000,gid=1000,mode=0700",
      ),
    ),
  );
  assert.ok(
    args.some((arg) =>
      arg.includes(
        "/tmp:rw,noexec,nosuid,nodev,size=64m,nr_inodes=2048,uid=1000,gid=1000,mode=0700",
      ),
    ),
  );
  assert.ok(
    args.some(
      (arg) =>
        arg.startsWith("-pdflatex=") &&
        arg.includes("pdflatex -no-shell-escape %O %S"),
    ),
  );
  assert.ok(
    args.includes("-f"),
    "false must match Overleaf's continue-after-error mode",
  );
  assert.ok(!args.includes("-halt-on-error"));
  assert.ok(!args.some((arg) => arg.includes("docker.sock")));
  assert.ok(!args.some((arg) => arg.includes("sh -c")));
  assert.ok(!args.some((arg) => arg.endsWith(":/out:rw")));
  assert.ok(args.includes("--volume"));
  assert.ok(args.includes("/run/jobs/source:/work:ro"));
  assert.ok(args.includes("/work/main.tex"));
  assert.ok(args.includes("-outdir=/out"));
  assert.equal(args.at(-1), "/work/main.tex");
});

test("stopOnFirstError true selects only the fixed halt-on-error flag", () => {
  const args = buildPodmanArgs({
    job: {
      id: "123e4567-e89b-42d3-a456-426614174000",
      compiler: "pdflatex",
      rootResourcePath: "main.tex",
      stopOnFirstError: true,
    },
    image: "registry.example/texlive@sha256:" + "a".repeat(64),
    sourceDir: "/run/jobs/source",
  });
  assert.ok(args.includes("-norc"));
  assert.ok(args.includes("-halt-on-error"));
  assert.ok(!args.includes("-f"));
  assert.ok(
    args.some(
      (arg) =>
        arg.startsWith("-pdflatex=") &&
        arg.includes("pdflatex -no-shell-escape %O %S"),
    ),
  );
});

test("worker command builder rejects unvalidated stopOnFirstError values", () => {
  for (const value of [undefined, null, "true", 1, []]) {
    assert.throws(() =>
      buildPodmanArgs({
        job: {
          id: "123e4567-e89b-42d3-a456-426614174000",
          compiler: "pdflatex",
          rootResourcePath: "main.tex",
          stopOnFirstError: value,
        },
        image: "registry.example/texlive@sha256:" + "a".repeat(64),
        sourceDir: "/run/jobs/source",
      }),
    );
  }
});

test("unsupported compiler profiles cannot produce a runtime command", () => {
  assert.throws(() =>
    buildPodmanArgs({
      job: {
        id: "123e4567-e89b-42d3-a456-426614174000",
        compiler: "arbitrary",
        rootResourcePath: "main.tex",
      },
      image: "registry.example/texlive@sha256:" + "a".repeat(64),
      sourceDir: "/run/jobs/source",
    }),
  );
});
