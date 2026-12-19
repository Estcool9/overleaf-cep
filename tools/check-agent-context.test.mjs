import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = fileURLToPath(new URL('../', import.meta.url))
const IGNORED_DIRS = new Set([
  '.git',
  '.yarn',
  '.cache',
  'node_modules',
  'vendor',
  'dist',
  'build',
])

function findAgentInstructionFiles(directory = ROOT, prefix = '') {
  const matches = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        matches.push(
          ...findAgentInstructionFiles(
            path.join(directory, entry.name),
            path.posix.join(prefix, entry.name)
          )
        )
      }
      continue
    }

    const relative = path.posix.join(prefix, entry.name)
    const isNamedInstruction = /^(AGENTS|CLAUDE|GEMINI)\.md$/i.test(entry.name)
    const isCursorRule =
      relative === '.cursorrules' || relative.startsWith('.cursor/rules/')
    const isSkill = [
      '.agents/skills/',
      '.claude/skills/',
      '.github/skills/',
      'skills/',
    ].some(directoryPrefix => relative.startsWith(directoryPrefix))
    const isCopilotInstruction = [
      '.github/copilot-instructions.md',
      '.github/instructions/',
      '.github/agents/',
      '.github/prompts/',
    ].some(instructionPrefix =>
      instructionPrefix.endsWith('.md')
        ? relative === instructionPrefix
        : relative.startsWith(instructionPrefix)
    )

    if (isNamedInstruction || isCursorRule || isSkill || isCopilotInstruction) {
      matches.push(relative)
    }
  }
  return matches.sort()
}

test('agent instructions have one explicit discovery point', () => {
  assert.deepEqual(findAgentInstructionFiles(), ['AGENTS.md'])
})

test('root agent context stays within its byte budget', () => {
  const content = readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8')
  assert.ok(
    Buffer.byteLength(content, 'utf8') <= 1200,
    `AGENTS.md is ${Buffer.byteLength(content, 'utf8')} bytes; maximum is 1200`
  )
  assert.doesNotMatch(
    content,
    /docs\/agents\/(?:TASKS|ROLES|PLAYBOOKS)\.md/,
    'ephemeral coordination and role ledgers must not be loaded as root policy'
  )
})
