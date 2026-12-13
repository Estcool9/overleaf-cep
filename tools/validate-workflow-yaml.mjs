#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { load } = require('js-yaml')

const workflowFiles = [
  '.github/workflows/application-validation.yml',
  '.github/workflows/check-upstream-official.yml',
  '.github/workflows/check-upstream-cep.yml',
]

for (const file of workflowFiles) {
  const workflow = load(readFileSync(file, 'utf8'), { filename: file })
  if (!workflow || typeof workflow !== 'object' || !workflow.jobs) {
    throw new Error(`${file} is not a valid GitHub Actions workflow`)
  }
  console.log(`Validated ${file}`)
import yaml from 'js-yaml'

const files = process.argv.slice(2)
if (files.length === 0) {
  console.error('Usage: node tools/validate-workflow-yaml.mjs <workflow.yml> [...]')
  process.exitCode = 2
} else {
  let failed = false

  for (const file of files) {
    try {
      const workflow = yaml.load(readFileSync(file, 'utf8'), { filename: file })

      if (
        !workflow ||
        typeof workflow !== 'object' ||
        Array.isArray(workflow) ||
        !Object.hasOwn(workflow, 'on') ||
        !workflow.jobs ||
        typeof workflow.jobs !== 'object' ||
        Array.isArray(workflow.jobs) ||
        Object.keys(workflow.jobs).length === 0
      ) {
        throw new Error(
          'Expected a GitHub Actions workflow with an "on" trigger and at least one job.'
        )
      }

      console.log(`Valid workflow: ${file}`)
    } catch (error) {
      failed = true
      console.error(`Invalid workflow: ${file}`)
      console.error(error.message)
    }
  }

  if (failed) process.exitCode = 1
}
