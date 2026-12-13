import assert from 'node:assert/strict'
import test from 'node:test'
import { parseWorkflowDocument } from './validate-workflow-yaml.mjs'

test('accepts a GitHub Actions workflow document', () => {
  const value = parseWorkflowDocument(`name: test
on:
  push:
    branches: [main]
jobs:
  test:
    runs-on: ubuntu-latest
    steps: []
`)
  assert.deepEqual(value.on, { push: { branches: ['main'] } })
  assert.deepEqual(value.jobs, {
    test: { 'runs-on': 'ubuntu-latest', steps: [] },
  })
})

test('rejects duplicate YAML mapping keys', () => {
  assert.throws(
    () => parseWorkflowDocument('on:\n  push: {}\n  push: {}\njobs: {}\n'),
    /duplicated mapping key/i
  )
})

test('rejects workflow documents without a trigger', () => {
  assert.throws(
    () => parseWorkflowDocument('name: test\njobs:\n  test: {}\n'),
    /"on" trigger/i
  )
})

test('rejects workflow documents without jobs', () => {
  assert.throws(
    () => parseWorkflowDocument('name: test\non: push\n'),
    /at least one job/i
  )
})
