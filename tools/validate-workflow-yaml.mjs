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
}
import yaml from 'js-yaml'

const files = process.argv.slice(2)
if (files.length === 0) {
  throw new Error('Pass one or more workflow YAML files to validate.')
}

let failed = false
for (const file of files) {
  try {
    yaml.load(readFileSync(file, 'utf8'), { filename: file })
    console.log(`Valid YAML: ${file}`)
  } catch (error) {
    failed = true
    console.error(`Invalid YAML: ${file}`)
    console.error(error.message)
  }
}

if (failed) process.exitCode = 1
