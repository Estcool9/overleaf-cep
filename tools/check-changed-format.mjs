#!/usr/bin/env node
/**
 * Run Prettier only for changed files covered by the repository's existing
 * monorepo formatting task. Unchanged historical files are never checked.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import process from 'node:process'

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
}

export function selectPrettierFiles(paths) {
  return paths
    .filter((file) => {
      const normalized = file.replaceAll('\\', '/')
      const extension = path.posix.extname(normalized).toLowerCase()
      const basename = path.posix.basename(normalized)

      return (
        extension === '.md' ||
        basename === 'Jenkinsfile' ||
        /^docker-compose(?:\..*)?\.yml$/.test(basename) ||
        (normalized.startsWith('.agents/') && ['.js', '.md'].includes(extension)) ||
        (normalized.startsWith('.github/') && extension === '.md') ||
        (normalized.startsWith('google-ops/packer/jenkins/vm_config/init.groovy.d/') &&
          extension === '.groovy') ||
        (normalized.startsWith('tools/monorepo-check/') && extension === '.mjs') ||
        normalized === '.pnp.register.mjs'
      )
    })
    .sort()
}

export function getChangedFiles({ repoRoot, base, head = 'HEAD' }) {
  const output = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=ACMRT', '-z', base, head],
    { cwd: repoRoot, encoding: 'buffer' }
  )
  return output.toString('utf8').split('\0').filter(Boolean)
}

export function resolveComparisonBase({ repoRoot, eventName, baseSha, beforeSha }) {
  if (eventName === 'pull_request' && baseSha) {
    return git(['merge-base', baseSha, 'HEAD'], repoRoot)
  }

  if (beforeSha && !/^0+$/.test(beforeSha)) {
    try {
      return git(['rev-parse', '--verify', `${beforeSha}^{commit}`], repoRoot)
    } catch {
      // A force-push can make the event's previous SHA unavailable locally.
    }
  }

  try {
    return git(['rev-parse', '--verify', 'HEAD^'], repoRoot)
  } catch {
    return git(['hash-object', '-t', 'tree', '/dev/null'], repoRoot)
  }
}

export function runChangedFormatCheck({
  repoRoot = process.cwd(),
  eventName = process.env.GITHUB_EVENT_NAME ?? 'local',
  baseSha = process.env.GITHUB_BASE_SHA,
  beforeSha = /^0+$/.test(process.env.GITHUB_EVENT_BEFORE ?? '')
    ? undefined
    : process.env.GITHUB_EVENT_BEFORE,
} = {}) {
  const base = resolveComparisonBase({ repoRoot, eventName, baseSha, beforeSha })
  const changed = getChangedFiles({ repoRoot, base })
  const files = selectPrettierFiles(changed)

  if (files.length === 0) {
    process.stdout.write('No changed files in the repository Prettier scope; check skipped.\n')
    return 0
  }

  process.stdout.write(`Checking ${files.length} changed file(s) with Prettier.\n`)
  const result = spawnSync(
    'corepack',
    ['yarn', 'prettier', '--check', ...files],
    { cwd: repoRoot, env: process.env, stdio: 'inherit' }
  )

  if (result.error) {
    process.stderr.write(`Unable to launch Prettier: ${result.error.message}\n`)
    return 1
  }
  return result.status ?? 1
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runChangedFormatCheck()
}
