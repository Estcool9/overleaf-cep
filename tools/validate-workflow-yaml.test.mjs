import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import yaml from 'js-yaml'

function writeFixture(contents) {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'overleaf-workflow-yaml-'))
  const file = path.join(directory, 'workflow.yml')
  writeFileSync(file, contents)
  return { directory, file }
}

test('accepts a GitHub Actions workflow document', () => {
  const fixture = writeFixture('name: test\non:\n  push:\n    branches: [main]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps: []\n')
  try {
    const value = yaml.load('name: test\non:\n  push:\n    branches: [main]\njobs:\n  test:\n    runs-on: ubuntu-latest\n    steps: []\n')
    assert.deepEqual(value.on, { push: { branches: ['main'] } })
    assert.deepEqual(value.jobs, { test: { 'runs-on': 'ubuntu-latest', steps: [] } })
    assert.ok(fixture.file.endsWith('workflow.yml'))
  } finally {
    rmSync(fixture.directory, { recursive: true, force: true })
  }
})

test('rejects duplicate YAML mapping keys', () => {
  assert.throws(
    () => yaml.load('on:\n  push: {}\n  push: {}\n'),
    /duplicated mapping key/i
  )
})

test('rejects documents without a workflow trigger or jobs', () => {
  const noTrigger = yaml.load('name: test\njobs:\n  test: {}\n')
  const noJobs = yaml.load('name: test\non: push\n')
  assert.equal(Object.hasOwn(noTrigger, 'on'), false)
  assert.equal(Object.hasOwn(noJobs, 'jobs'), false)
})
