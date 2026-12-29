#!/usr/bin/env node
// In front of overleaf-web-mcp, for an assistant that is not on the server's machine:
// view_pdf shows compiled pages as pictures, upload_content sends a file given in the call.
// The tool list and the text of the answers are made shorter: a model reads both. Tool
// names, arguments and structuredContent stay as overleaf-web-mcp defines them.
// Usage: node overleaf-mcp-extra.mjs CLI_JS serve   (needs the mupdf package beside the CLI)
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'
import { compactResult, compactTool } from './compact.mjs'

const [cli, ...args] = process.argv.slice(2)
const ROOT = process.env.OVERLEAF_LOCAL_WRITE_ROOTS
const MAX_PAGES = 5
const MAX_BYTES = 10 * 1024 * 1024
const projectId = {
  type: 'string',
  pattern: '^[0-9a-f]{24}$',
  description: 'Overleaf project id',
}

const tools = {
  view_pdf: {
    description:
      'Shows pages of the last compiled PDF as pictures, to check the layout, figures and tables. Call compile_project first. At most 5 pages per call.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId,
        pages: {
          type: 'array',
          items: { type: 'integer', minimum: 1 },
          minItems: 1,
          maxItems: MAX_PAGES,
          description: 'Page numbers, from 1. Default: the first page.',
        },
        dpi: {
          type: 'integer',
          minimum: 40,
          maximum: 200,
          description: 'Default 90',
        },
      },
      required: ['projectId'],
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: viewPdf,
  },
  upload_content: {
    description:
      'Uploads a file whose content is given in this call as base64, such as a figure (PNG, JPG, PDF) or a data file. At most 10 MB. For text you write yourself, prefer create_file or write_file.',
    inputSchema: {
      type: 'object',
      properties: {
        projectId,
        filePath: {
          type: 'string',
          minLength: 1,
          description:
            'Destination in the project, such as figures/plot.png. The folder must exist.',
        },
        base64: { type: 'string', minLength: 1 },
        overwrite: {
          type: 'boolean',
          description: 'Replace an existing file. Default false.',
        },
      },
      required: ['projectId', 'filePath', 'base64'],
    },
    annotations: {
      readOnlyHint: false,
      destructiveHint: true,
      openWorldHint: true,
    },
    run: uploadContent,
  },
}

const child = spawn(process.execPath, [cli, ...args], {
  stdio: ['pipe', 'pipe', 'inherit'],
})
const waiting = new Map()
const lists = new Set()

const send = message => process.stdout.write(JSON.stringify(message) + '\n')

function call(name, args) {
  if (child.exitCode !== null || child.signalCode)
    return Promise.resolve({
      error: { message: 'The Overleaf server stopped.' },
    })
  const id = `extra-${randomUUID()}`
  child.stdin.write(
    JSON.stringify({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name, arguments: args },
    }) + '\n'
  )
  return new Promise(resolve => waiting.set(id, resolve))
}

const problem = text => ({ isError: true, content: [{ type: 'text', text }] })

/** Runs `use` with the path of a file in a private folder, removed afterwards. */
async function withFile(name, use) {
  const folder = await fs.mkdtemp(path.join(ROOT, 'extra-'))
  try {
    return await use(path.join(folder, name))
  } finally {
    await fs.rm(folder, { recursive: true, force: true })
  }
}

function viewPdf({ projectId, pages = [1], dpi = 90 }) {
  if (
    !Array.isArray(pages) ||
    pages.length > MAX_PAGES ||
    !pages.every(Number.isInteger) ||
    !(dpi >= 40 && dpi <= 200)
  ) {
    return problem(
      `pages must be 1 to ${MAX_PAGES} page numbers, dpi 40 to 200.`
    )
  }
  return withFile('output.pdf', async file => {
    const answer = await call('download_compile_output', {
      projectId,
      localPath: file,
    })
    if (answer.result?.isError || answer.error)
      return answer.result ?? problem(answer.error.message)
    const mupdf = await import(
      pathToFileURL(createRequire(path.resolve(cli)).resolve('mupdf'))
    )
    const document = mupdf.Document.openDocument(
      await fs.readFile(file),
      'application/pdf'
    )
    const count = document.countPages()
    const shown = pages.filter(page => page >= 1 && page <= count)
    if (!shown.length) return problem(`The PDF has ${count} pages.`)
    return {
      content: [
        { type: 'text', text: `Pages ${shown.join(', ')} of ${count}` },
        ...shown.map(page => ({
          type: 'image',
          mimeType: 'image/png',
          data: Buffer.from(
            document
              .loadPage(page - 1)
              .toPixmap(
                mupdf.Matrix.scale(dpi / 72, dpi / 72),
                mupdf.ColorSpace.DeviceRGB,
                false
              )
              .asPNG()
          ).toString('base64'),
        })),
      ],
    }
  })
}

function uploadContent({ projectId, filePath, base64, overwrite = false }) {
  if (
    typeof filePath !== 'string' ||
    typeof base64 !== 'string' ||
    !/^[A-Za-z0-9+/\s]+={0,2}\s*$/.test(base64)
  ) {
    return problem('filePath and valid base64 content are required.')
  }
  const content = Buffer.from(base64, 'base64')
  if (!content.length) return problem('The file is empty.')
  if (content.length > MAX_BYTES)
    return problem('The file is larger than 10 MB.')
  const name = path.posix.basename(filePath)
  if (!name || name === '.' || name === '..')
    return problem('filePath needs a file name.')
  const folder = path.posix.dirname(filePath)
  return withFile(name, async file => {
    await fs.writeFile(file, content)
    const answer = await call('upload_file', {
      projectId,
      localPath: file,
      destinationName: name,
      overwrite,
      ...(folder === '.' || folder === '/'
        ? {}
        : { destinationFolderPath: folder }),
    })
    return answer.result ?? problem(answer.error.message)
  })
}

createInterface({ input: process.stdin })
  .on('line', async line => {
    let message
    try {
      message = JSON.parse(line)
    } catch {
      return child.stdin.write(line + '\n')
    }
    const own =
      message?.method === 'tools/call' &&
      Object.hasOwn(tools, message.params?.name) &&
      tools[message.params.name]
    if (!own) {
      if (message?.method === 'tools/list' && !message.params?.cursor)
        lists.add(message.id)
      return child.stdin.write(line + '\n')
    }
    let result
    try {
      result = await own.run(message.params.arguments ?? {})
    } catch (error) {
      result = problem(
        `${message.params.name} failed: ${error.message.replaceAll(ROOT, '')}`
      )
    }
    send({ jsonrpc: '2.0', id: message.id, result })
  })
  .on('close', () => child.stdin.end())

createInterface({ input: child.stdout }).on('line', line => {
  let message
  try {
    message = JSON.parse(line)
  } catch {
    return process.stdout.write(line + '\n')
  }
  if (waiting.has(message?.id)) {
    waiting.get(message.id)(message)
    waiting.delete(message.id)
    return
  }
  if (lists.delete(message?.id) && message.result?.tools) {
    message.result.tools = message.result.tools.map(compactTool)
    for (const [name, { run, ...tool }] of Object.entries(tools))
      message.result.tools.push({ name, ...tool })
    return send(message)
  }
  if (message?.result?.content) return send(compactResult(message))
  process.stdout.write(line + '\n')
})

for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'])
  process.on(signal, () => child.kill(signal))
child.stdin.on('error', () => {})
// Lets the calls in progress answer and remove their files before leaving.
child.on('exit', code => {
  for (const resolve of waiting.values())
    resolve({ error: { message: 'The Overleaf server stopped.' } })
  process.exitCode = code ?? 1
  process.stdin.destroy()
})
