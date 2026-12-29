import assert from 'node:assert/strict'
import test from 'node:test'
import { compactResult, compactTool } from './compact.mjs'

test('a tool keeps its name, arguments and annotations', () => {
  const inputSchema = { type: 'object', properties: { a: {} }, required: ['a'] }
  const annotations = { destructiveHint: true }
  assert.deepEqual(
    compactTool({
      name: 'other',
      description: 'Kept',
      annotations,
      inputSchema: { ...inputSchema, $schema: 'x' },
      outputSchema: {},
    }),
    { name: 'other', description: 'Kept', annotations, inputSchema }
  )
})

test('tools that destroy something still ask for a confirmation', () => {
  for (const [name, word] of Object.entries({
    manage_tags: 'confirmName',
    sync_directory: 'confirmDeleteCount',
    manage_tracked_changes: 'confirmCount',
    manage_history: 'confirmPath',
  })) {
    const { description } = compactTool({ name, inputSchema: {} })
    assert.match(description, new RegExp(word))
    assert.match(description, /the user/)
  }
})

test('JSON text loses only its indentation, other text nothing', () => {
  const value = { text: 'a\n  b', list: [1, { c: null }] }
  const image = { type: 'image', data: 'AA==' }
  const plain = { type: 'text', text: '{\nnot json' }
  const message = compactResult({
    result: {
      content: [
        { type: 'text', text: JSON.stringify(value, null, 2) },
        plain,
        image,
      ],
      structuredContent: value,
    },
  })
  assert.equal(message.result.content[0].text, JSON.stringify(value))
  assert.equal(plain.text, '{\nnot json')
  assert.deepEqual(message.result.content[2], image)
  assert.deepEqual(message.result.structuredContent, value)
})
