import assert from 'node:assert/strict'
import test from 'node:test'
import { parseWorkspaceList, resolveConfiguredTargets } from './run-workspace-ci-tests.mjs'

test('workspace list parser accepts JSON lines and ignores empty lines', () => {
  const output = [
    JSON.stringify({ name: '@overleaf/clsi', location: 'services/clsi' }),
    '',
    JSON.stringify({ name: '@overleaf/web', location: 'services/web' }),
  ].join('\n')

  assert.deepEqual(parseWorkspaceList(output), [
    { name: '@overleaf/clsi', location: 'services/clsi' },
    { name: '@overleaf/web', location: 'services/web' },
  ])
})

test('only explicitly configured workspaces are selected', () => {
  const workspaces = [
    { name: '@overleaf/clsi', location: 'services/clsi' },
    { name: '@overleaf/settings', location: 'libraries/settings' },
    { name: '@overleaf/redis-wrapper', location: 'libraries/redis-wrapper' },
  ]
  const configuration = {
    workspaces: [{ name: '@overleaf/clsi', script: 'test:unit' }],
  }

  const targets = resolveConfiguredTargets(workspaces, configuration, (manifestPath) => ({
    scripts: { 'test:unit': 'vitest run' },
  }))

  assert.deepEqual(targets, [
    {
      name: '@overleaf/clsi',
      location: 'services/clsi',
      script: 'test:unit',
    },
  ])
})

test('missing configured workspace fails closed', () => {
  assert.throws(
    () =>
      resolveConfiguredTargets(
        [],
        { workspaces: [{ name: '@overleaf/not-present', script: 'test:unit' }] },
        () => ({ scripts: { 'test:unit': 'vitest run' } })
      ),
    /does not exist/
  )
})

test('missing configured script fails closed', () => {
  assert.throws(
    () =>
      resolveConfiguredTargets(
        [{ name: '@overleaf/clsi', location: 'services/clsi' }],
        { workspaces: [{ name: '@overleaf/clsi', script: 'test:ci' }] },
        () => ({ scripts: { 'test:unit': 'vitest run' } })
      ),
    /is missing/
  )
})

test('duplicate configured workspace fails closed', () => {
  assert.throws(
    () =>
      resolveConfiguredTargets(
        [{ name: '@overleaf/clsi', location: 'services/clsi' }],
        {
          workspaces: [
            { name: '@overleaf/clsi', script: 'test:unit' },
            { name: '@overleaf/clsi', script: 'test:unit' },
          ],
        },
        () => ({ scripts: { 'test:unit': 'vitest run' } })
      ),
    /Duplicate/
  )
})
