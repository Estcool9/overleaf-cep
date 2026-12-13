import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  getChangedFiles,
  resolveComparisonBase,
  selectPrettierFiles,
} from './check-changed-format.mjs'

function runGit(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

function createRepo() {
  const repoRoot = mkdtempSync(path.join(os.tmpdir(), 'overleaf-format-check-'))
  runGit(['init', '-q'], repoRoot)
  runGit(['config', 'user.name', 'CI Test'], repoRoot)
  runGit(['config', 'user.email', 'ci-test@example.invalid'], repoRoot)
  writeFileSync(path.join(repoRoot, 'old.md'), '# Old\n')
  writeFileSync(path.join(repoRoot, 'legacy.txt'), 'legacy\n')
  runGit(['add', '.'], repoRoot)
  runGit(['commit', '-qm', 'initial'], repoRoot)
  const base = runGit(['rev-parse', 'HEAD'], repoRoot)
  return { repoRoot, base }
}

test('changed formatting selection preserves spaces and only includes existing formatting scopes', () => {
  const selected = selectPrettierFiles([
    'docs/new guide.md',
    'source.js',
    'docker-compose.yml',
    'tools/monorepo-check/check.mjs',
    '.agents/helper.js',
    'tools/check-changed-format.mjs',
    'state.lock',
  ])
  assert.deepEqual(selected, [
    '.agents/helper.js',
    'docker-compose.yml',
    'docs/new guide.md',
    'tools/monorepo-check/check.mjs',
  ])
})

test('changed file selection excludes deleted files and unsupported extensions', () => {
  const { repoRoot, base } = createRepo()
  try {
    mkdirSync(path.join(repoRoot, 'docs'), { recursive: true })
    writeFileSync(path.join(repoRoot, 'docs', 'new guide.md'), '# New guide\n')
    writeFileSync(path.join(repoRoot, 'source.js'), 'export const ok = true\n')
    writeFileSync(path.join(repoRoot, 'state.lock'), 'lock\n')
    rmSync(path.join(repoRoot, 'old.md'))
    runGit(['add', '-A'], repoRoot)
    runGit(['commit', '-qm', 'changed files'], repoRoot)

    const changed = getChangedFiles({ repoRoot, base })
    assert.deepEqual(selectPrettierFiles(changed), ['docs/new guide.md'])
  } finally {
    rmSync(repoRoot, { recursive: true, force: true })
  }
})

test('pull request comparison uses the common ancestor', () => {
  const { repoRoot, base } = createRepo()
  try {
    writeFileSync(path.join(repoRoot, 'pr.yml'), 'name: test\n')
    runGit(['add', 'pr.yml'], repoRoot)
    runGit(['commit', '-qm', 'pull request change'], repoRoot)

    const resolved = resolveComparisonBase({
      repoRoot,
      eventName: 'pull_request',
      baseSha: base,
    })
    assert.equal(resolved, base)
  } finally {
    rmSync(repoRoot, { recursive: true, force: true })
  }
})

test('empty repositories use the empty tree as the comparison base', () => {
  const repoRoot = mkdtempSync(path.join(os.tmpdir(), 'overleaf-format-empty-'))
  try {
    runGit(['init', '-q'], repoRoot)
    const resolved = resolveComparisonBase({ repoRoot, eventName: 'workflow_dispatch' })
    assert.match(resolved, /^[0-9a-f]{40,64}$/)
  } finally {
    rmSync(repoRoot, { recursive: true, force: true })
  }
})
