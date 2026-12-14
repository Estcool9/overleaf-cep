#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import yaml from 'js-yaml'

export function parseWorkflowDocument(source, filename = '<inline>') {
  const workflow = yaml.load(source, { filename })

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

  return workflow
}

const isCliEntryPoint =
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href

if (isCliEntryPoint) {
  const files = process.argv.slice(2)
  if (files.length === 0) {
    console.error('Usage: node tools/validate-workflow-yaml.mjs <workflow.yml> [...]')
    process.exitCode = 2
  } else {
    let failed = false

    for (const file of files) {
      try {
        parseWorkflowDocument(readFileSync(file, 'utf8'), file)
        console.log(`Valid workflow: ${file}`)
      } catch (error) {
        failed = true
        console.error(`Invalid workflow: ${file}`)
        console.error(error.message)
      }
    }

    if (failed) process.exitCode = 1
  }
}
