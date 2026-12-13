import assert from 'node:assert/strict'
import test from 'node:test'
import yaml from 'js-yaml'

test('accepts a workflow document', () => {
test('accepts a GitHub Actions workflow document', () => {
  const value = yaml.load('on:\n  push:\n    branches: [main]\n')
  assert.deepEqual(value, { on: { push: { branches: ['main'] } } })
})

test('rejects duplicate mapping keys instead of silently keeping one', () => {
test('rejects duplicate YAML mapping keys', () => {
  assert.throws(
    () => yaml.load('on:\n  push: {}\n  push: {}\n'),
    /duplicated mapping key/i
  )
})
