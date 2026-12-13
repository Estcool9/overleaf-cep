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
