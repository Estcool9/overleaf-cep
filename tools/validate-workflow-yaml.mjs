#!/usr/bin/env node
import { readFileSync } from 'node:fs'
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

if (failed) {
  process.exitCode = 1
}
