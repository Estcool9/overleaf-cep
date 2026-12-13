#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const workspaceOutput = execFileSync(
  'corepack',
  ['yarn', 'workspaces', 'list', '--json'],
  { encoding: 'utf8' }
)

const workspaces = workspaceOutput
  .split(/\r?\n/)
  .filter(Boolean)
  .map((line) => JSON.parse(line))
  .filter((workspace) => typeof workspace.location === 'string')
  .map((workspace) => {
    const manifestPath = path.resolve(workspace.location, 'package.json')
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    return {
      name: manifest.name ?? workspace.name,
      location: workspace.location,
      hasCiTests: typeof manifest.scripts?.['test:ci'] === 'string',
    }
  })

const selected = workspaces.filter((workspace) => workspace.hasCiTests)
if (selected.length === 0) {
  throw new Error('No workspace declares a test:ci script; refusing to pass an empty test run.')
}

console.log(`Found ${selected.length} workspace(s) with an explicit test:ci script.`)
const failures = []
for (const workspace of selected) {
  console.log(`\n--- ${workspace.name} (${workspace.location}) ---`)
  const result = spawnSync(
    'corepack',
    ['yarn', 'workspace', workspace.name, 'run', 'test:ci'],
    { stdio: 'inherit' }
  )
  if (result.error || result.status !== 0) {
    failures.push({ name: workspace.name, error: result.error?.message, status: result.status })
  }
}

if (failures.length > 0) {
  for (const failure of failures) {
    console.error(
      `FAILED ${failure.name}: ${failure.error ?? `exit status ${failure.status}`}`
    )
  }
  process.exitCode = 1
} else {
  console.log(`\nAll ${selected.length} opted-in workspace test suites passed.`)
}
