import test from "node:test"
import assert from "node:assert/strict"
import { buildPodmanArgs } from "./worker-agent.mjs"

test("compiler profile maps to fixed latexmk arguments", () => {
  const args = buildPodmanArgs({
    job: { id: "123e4567-e89b-42d3-a456-426614174000", compiler: "pdflatex", rootResourcePath: "main.tex" },
    image: "registry.example/texlive@sha256:" + "a".repeat(64),
    sourceDir: "/run/jobs/source",
    outputDir: "/run/jobs/output",
  })
  assert.ok(args.includes("--network=none"))
  assert.ok(args.includes("--read-only"))
  assert.ok(args.includes("--cap-drop=ALL"))
  assert.ok(args.includes("--pids-limit=64"))
  assert.ok(args.includes("--userns=keep-id"))
  assert.ok(args.includes("-norc"))
  assert.ok(args.some(arg => arg.startsWith("-pdflatex=") && arg.includes("pdflatex -no-shell-escape %O %S")))
  assert.ok(!args.some(arg => arg.includes("docker.sock")))
  assert.ok(!args.some(arg => arg.includes("sh -c")))
})

test("unsupported compiler profiles cannot produce a runtime command", () => {
  assert.throws(() => buildPodmanArgs({
    job: { id: "123e4567-e89b-42d3-a456-426614174000", compiler: "arbitrary", rootResourcePath: "main.tex" },
    image: "registry.example/texlive@sha256:" + "a".repeat(64),
    sourceDir: "/run/jobs/source",
    outputDir: "/run/jobs/output",
  }))
})
