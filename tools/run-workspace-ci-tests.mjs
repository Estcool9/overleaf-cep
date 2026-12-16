#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

export function parseWorkspaceList(output) {
  return output
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line))
    .filter((workspace) => typeof workspace.location === 'string')
    .map((workspace) => ({
      name: workspace.name,
      location: workspace.location,
    }))
}

export function resolveConfiguredTargets(
  workspaces,
  configuration,
  readManifest = (manifestPath) => JSON.parse(readFileSync(manifestPath, 'utf8'))
) {
  const entries = configuration?.workspaces
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error('tools/workspace-ci.json must contain a non-empty workspaces array.')
  }

  const available = new Map(workspaces.map((workspace) => [workspace.name, workspace]))
  const seen = new Set()

  return entries.map((entry) => {
    if (
      !entry ||
      typeof entry.name !== 'string' ||
      typeof entry.script !== 'string' ||
      !entry.name.trim() ||
      !entry.script.trim()
    ) {
      throw new Error('Each CI workspace entry must include non-empty name and script strings.')
    }
    if (seen.has(entry.name)) {
      throw new Error(`Duplicate CI workspace entry: ${entry.name}`)
    }
    seen.add(entry.name)

    const workspace = available.get(entry.name)
    if (!workspace) {
      throw new Error(`Configured CI workspace does not exist: ${entry.name}`)
    }

    const manifestPath = path.resolve(workspace.location, 'package.json')
    const manifest = readManifest(manifestPath)
    if (typeof manifest.scripts?.[entry.script] !== 'string') {
      throw new Error(
        `Configured CI script "${entry.script}" is missing from workspace ${entry.name}.`
      )
    }

    return {
      name: entry.name,
      location: workspace.location,
      script: entry.script,
    }
  })
}

function main() {
  const configuration = JSON.parse(readFileSync('tools/workspace-ci.json', 'utf8'))
  const workspaceOutput = execFileSync(
    'corepack',
    ['yarn', 'workspaces', 'list', '--json'],
    { encoding: 'utf8' }
  )
  let targets = resolveConfiguredTargets(parseWorkspaceList(workspaceOutput), configuration)
  // Optional local speed-up: WORKSPACE_CI_ONLY=@overleaf/clsi,@overleaf/web runs only these entries.
  const only = (process.env.WORKSPACE_CI_ONLY ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
  if (only.length > 0) {
    targets = targets.filter((target) => only.includes(target.name))
    if (targets.length === 0) {
      throw new Error(`WORKSPACE_CI_ONLY matches no allow-listed workspace: ${only.join(', ')}`)
    }
  }

  console.log(`Running ${targets.length} explicitly allow-listed workspace test suite(s).`)
  const failures = []

  for (const target of targets) {
    console.log(`\n--- ${target.name} (${target.location}) :: ${target.script} ---`)
    const result = spawnSync(
      'corepack',
      ['yarn', 'workspace', target.name, 'run', target.script],
      { stdio: 'inherit' }
    )
    if (result.error || result.status !== 0) {
      failures.push({
        name: target.name,
        script: target.script,
        error: result.error?.message,
        status: result.status,
      })
    }
  }

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(
        `FAILED ${failure.name} :: ${failure.script}: ${failure.error ?? `exit status ${failure.status}`}`
      )
    }
    process.exitCode = 1
    return
  }

  console.log(`\nAll ${targets.length} configured workspace test suite(s) passed.`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main()
}
