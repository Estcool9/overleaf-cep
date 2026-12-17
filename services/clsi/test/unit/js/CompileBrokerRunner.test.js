import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import https from 'node:https'
import { afterEach, describe, expect, it } from 'vitest'
import Errors from '../../../app/js/Errors.js'
import {
  createCompileBrokerRunner,
  MAX_FILES,
  MAX_FILE_BYTES,
  prepareCompileDirectoryForBroker,
  snapshotProjectSources,
  validateBrokerCompileRequest,
  validateRelativeResourcePath,
} from '../../../app/js/CompileBrokerRunner.js'

const JOB_ID = '123e4567-e89b-42d3-a456-426614174000'
const PDF = Buffer.from('%PDF-1.7\n%%EOF\n')

const makeRequest = overrides => ({
  project_id: '0123456789abcdef01234567',
  user_id: 'abcdefabcdefabcdefabcdef',
  rootResourcePath: 'main.tex',
  compiler: 'pdflatex',
  timeout: 5000,
  stopOnFirstError: true,
  flags: [],
  compileGroup: 'standard',
  metricsOpts: { method: 'standard' },
  buildId: 'clsi-build-123',
  resources: [{ path: 'main.tex' }],
  ...overrides,
})

async function createPki(directory, clientCN = 'overleaf-clsi') {
  const run = args =>
    execFileSync('openssl', args, { cwd: directory, stdio: 'ignore' })
  run([
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', 'ca.key', '-out', 'ca.crt', '-days', '1',
    '-subj', '/CN=CompileBrokerTestCA',
    '-addext', 'basicConstraints=critical,CA:TRUE',
    '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
  ])
  run([
    'req', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', 'server.key', '-out', 'server.csr',
    '-subj', '/CN=127.0.0.1',
  ])
  await fs.writeFile(
    path.join(directory, 'server.ext'),
    'subjectAltName=IP:127.0.0.1\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\n'
  )
  run([
    'x509', '-req', '-in', 'server.csr', '-CA', 'ca.crt',
    '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'server.crt',
    '-days', '1', '-extfile', 'server.ext',
  ])
  run([
    'req', '-newkey', 'rsa:2048', '-nodes',
    '-keyout', 'client.key', '-out', 'client.csr',
    '-subj', '/CN=' + clientCN,
  ])
  await fs.writeFile(
    path.join(directory, 'client.ext'),
    'extendedKeyUsage=clientAuth\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature,keyEncipherment\n'
  )
  run([
    'x509', '-req', '-in', 'client.csr', '-CA', 'ca.crt',
    '-CAkey', 'ca.key', '-CAcreateserial', '-out', 'client.crt',
    '-days', '1', '-extfile', 'client.ext',
  ])
  return {
    caFile: path.join(directory, 'ca.crt'),
    clientCertFile: path.join(directory, 'client.crt'),
    clientKeyFile: path.join(directory, 'client.key'),
    serverCert: await fs.readFile(path.join(directory, 'server.crt')),
    serverKey: await fs.readFile(path.join(directory, 'server.key')),
    ca: await fs.readFile(path.join(directory, 'ca.crt')),
  }
}

function sendJson(res, status, value) {
  const body = Buffer.from(JSON.stringify(value))
  res.writeHead(status, {
    'content-type': 'application/json',
    'content-length': body.length,
  })
  res.end(body)
}

async function startBroker(pki, handler) {
  const server = https.createServer(
    {
      key: pki.serverKey,
      cert: pki.serverCert,
      ca: [pki.ca],
      requestCert: true,
      rejectUnauthorized: true,
      minVersion: 'TLSv1.2',
    },
    (req, res) => {
      if (!req.socket.authorized) {
        res.writeHead(401).end()
        return
      }
      handler(req, res).catch(error => {
        if (!res.headersSent) sendJson(res, 500, { error: { code: 'TEST_ERROR', message: error.message } })
        else res.destroy(error)
      })
    }
  )
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  return {
    server,
    url: 'https://127.0.0.1:' + address.port,
  }
}

function config(url, pki, overrides = {}) {
  return {
    enabled: true,
    url,
    tenantId: 'staging',
    clientCertFile: pki.clientCertFile,
    clientKeyFile: pki.clientKeyFile,
    caFile: pki.caFile,
    pollIntervalMs: 1,
    ...overrides,
  }
}

async function createCompileDir() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'clsi-broker-test-'))
  tempDirs.add(directory)
  await fs.writeFile(path.join(directory, 'main.tex'), '\\documentclass{article}\\begin{document}hello\\end{document}')
  return directory
}

const tempDirs = new Set()
const servers = new Set()

afterEach(async () => {
  for (const server of servers) {
    await new Promise(resolve => server.close(resolve))
  }
  servers.clear()
  for (const directory of tempDirs) {
    await fs.rm(directory, { recursive: true, force: true })
  }
  tempDirs.clear()
})

async function tempDir() {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'clsi-broker-pki-'))
  tempDirs.add(directory)
  return directory
}

async function expectReject(promise, expected) {
  await assert.rejects(promise, error => {
    if (typeof expected === 'function') return error instanceof expected
    return Object.entries(expected).every(([key, value]) => error?.[key] === value)
  })
}

describe('CompileBrokerRunner', () => {
  it('accepts only the configured default project image and sends no image name', () => {
    const settings = {
      clsi: { docker: { image: 'registry.example.test/texlive:default' } },
    }
    expect(() =>
      validateBrokerCompileRequest(
        makeRequest({ imageName: 'registry.example.test/texlive:default' }),
        'staging',
        settings
      )
    ).not.toThrow()
    expect(() =>
      validateBrokerCompileRequest(
        makeRequest({ imageName: 'attacker.example.test/custom:latest' }),
        'staging',
        settings
      )
    ).toThrow()
  })

  it('rejects non-v1 paths, groups, compilers and unrepresentable Overleaf options', () => {
    expect(() => validateRelativeResourcePath('../secret.tex')).toThrow()
    expect(() => validateRelativeResourcePath('/etc/passwd')).toThrow()
    expect(() => validateRelativeResourcePath('folder/.secret')).toThrow()
    expect(() => validateRelativeResourcePath('latexmkrc')).toThrow()
    expect(() => validateBrokerCompileRequest(makeRequest({ user_id: '../other' }), 'staging')).toThrow()
    expect(() => validateBrokerCompileRequest(makeRequest({ compiler: 'shell' }), 'staging')).toThrow()
    expect(() => validateBrokerCompileRequest(makeRequest({ compileGroup: 'priority' }), 'staging')).toThrow()
    expect(() => validateBrokerCompileRequest(makeRequest({ syncType: 'incremental' }), 'staging')).toThrow()
    expect(() => validateBrokerCompileRequest(makeRequest(), '' )).toThrow()
  })

  it('normalizes the omitted Overleaf default and accepts only strict booleans', () => {
    const omitted = makeRequest()
    delete omitted.stopOnFirstError
    expect(() => validateBrokerCompileRequest(omitted, 'staging')).not.toThrow()
    expect(() =>
      validateBrokerCompileRequest(makeRequest({ stopOnFirstError: false }), 'staging')
    ).not.toThrow()
    expect(() =>
      validateBrokerCompileRequest(makeRequest({ stopOnFirstError: true }), 'staging')
    ).not.toThrow()

    for (const value of ['false', 'true', 0, 1, null, [], {}]) {
      expect(() =>
        validateBrokerCompileRequest(makeRequest({ stopOnFirstError: value }), 'staging')
      ).toThrow('stopOnFirstError must be a boolean when provided')
    }
  })

  it('enforces file count and per-file source byte quotas', async () => {
    const directory = await createCompileDir()
    const tooMany = Array.from({ length: MAX_FILES + 1 }, (_, index) => ({
      path: 'file-' + index + '.tex',
    }))
    await expectReject(
      prepareCompileDirectoryForBroker(directory, tooMany, {}),
      Errors.InvalidParameter
    )

    await fs.writeFile(
      path.join(directory, 'large.tex'),
      Buffer.alloc(MAX_FILE_BYTES + 1, 0x61)
    )
    await expectReject(
      snapshotProjectSources({
        compileDir: directory,
        resources: [{ path: 'large.tex' }],
        rootResourcePath: 'large.tex',
      }),
      Errors.InvalidParameter
    )
  })

  it('rejects a project symlink before source transfer', async () => {
    const directory = await createCompileDir()
    const outside = path.join(directory, 'outside.tex')
    await fs.writeFile(outside, 'private')
    await fs.symlink(outside, path.join(directory, 'linked.tex'))
    await expectReject(
      prepareCompileDirectoryForBroker(directory, [{ path: 'main.tex' }, { path: 'linked.tex' }], {}),
      Errors.InvalidParameter
    )
  })

  it('submits only server-derived scope over mTLS and writes the validated PDF atomically', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    const seen = { submit: 0, status: 0, output: 0 }
    let payload
    const broker = await startBroker(pki, async (req, res) => {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      const body = chunks.length
        ? JSON.parse(Buffer.concat(chunks).toString('utf8'))
        : null
      expect(req.headers['x-overleaf-tenant-id']).toBe('staging')
      expect(req.headers['x-overleaf-user-id']).toBe('abcdefabcdefabcdefabcdef')
      expect(req.headers['x-overleaf-project-id']).toBe('0123456789abcdef01234567')
      expect(req.socket.getPeerCertificate().subject.CN).toBe('overleaf-clsi')
      if (req.method === 'POST' && req.url === '/v1/jobs') {
        seen.submit++
        payload = body
        expect(Object.keys(body).sort()).toEqual([
          'buildId',
          'compiler',
          'files',
          'projectId',
          'rootResourcePath',
          'stopOnFirstError',
          'tenantId',
          'userId',
          'version',
        ])
        expect(body.version).toBe(1)
        expect(body.stopOnFirstError).toBe(true)
        expect(body.buildId).toMatch(/^[0-9a-f]{8}-/)
        expect(body.files.map(file => file.path)).toEqual(['main.tex'])
        sendJson(res, 202, {
          id: JOB_ID,
          state: 'queued',
          statusUrl: '/v1/jobs/' + JOB_ID,
          outputUrl: '/v1/jobs/' + JOB_ID + '/output.pdf',
        })
      } else if (req.method === 'GET' && req.url === '/v1/jobs/' + JOB_ID) {
        seen.status++
        sendJson(res, 200, {
          id: JOB_ID, state: 'completed', tenantId: 'staging',
          userId: 'abcdefabcdefabcdefabcdef',
          projectId: '0123456789abcdef01234567',
          buildId: payload.buildId, compiler: 'pdflatex',
        })
      } else if (
        req.method === 'GET' &&
        req.url === '/v1/jobs/' + JOB_ID + '/output.pdf'
      ) {
        seen.output++
        res.writeHead(200, {
          'content-type': 'application/pdf',
          'content-length': PDF.length,
        })
        res.end(PDF)
      } else {
        sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'not found' } })
      }
    })
    servers.add(broker.server)
    const request = makeRequest({
      // These untrusted-shaped values are intentionally ignored by the payload builder.
      tenantId: 'attacker-tenant',
      userId: 'attacker-user',
      projectId: 'attacker-project',
      command: ['sh', '-c', 'id'],
      shellCommand: 'id',
      latexmkOptions: ['-shell-escape', '-output-directory=/tmp/attacker'],
    })
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config(broker.url, pki) },
    })
    const result = await runner.promises.run('0123456789abcdef01234567-abcdefabcdefabcdefabcdef', {
      request,
      compileDir,
      resourceList: request.resources,
    })
    expect(result.brokerJobId).toBe(JOB_ID)
    expect(result.brokerBuildId).toBe(payload.buildId)
    expect(result.clsibuildId).toBe('clsi-build-123')
    expect(seen).toEqual({ submit: 1, status: 1, output: 1 })
    expect(await fs.readFile(path.join(compileDir, 'output.pdf'))).toEqual(PDF)
    expect((await fs.readdir(compileDir)).sort()).toEqual(['main.tex', 'output.pdf'])
  })

  it(
    'sends the effective Overleaf stopOnFirstError boolean for omitted, false and true requests',
    async () => {
      const pkiDir = await tempDir()
      const pki = await createPki(pkiDir)
      const seenModes = []
      let payload
      const broker = await startBroker(pki, async (req, res) => {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const body = chunks.length
          ? JSON.parse(Buffer.concat(chunks).toString('utf8'))
          : null
        if (req.method === 'POST' && req.url === '/v1/jobs') {
          payload = body
          seenModes.push(body.stopOnFirstError)
          expect(Object.keys(body).sort()).toEqual([
            'buildId',
            'compiler',
            'files',
            'projectId',
            'rootResourcePath',
            'stopOnFirstError',
            'tenantId',
            'userId',
            'version',
          ])
          expect(body.command).toBeUndefined()
          expect(body.shellCommand).toBeUndefined()
          expect(body.latexmkOptions).toBeUndefined()
          sendJson(res, 202, {
            id: JOB_ID,
            state: 'queued',
            statusUrl: '/v1/jobs/' + JOB_ID,
            outputUrl: '/v1/jobs/' + JOB_ID + '/output.pdf',
          })
        } else if (req.method === 'GET' && req.url === '/v1/jobs/' + JOB_ID) {
          sendJson(res, 200, {
            id: JOB_ID, state: 'completed', tenantId: 'staging',
            userId: 'abcdefabcdefabcdefabcdef',
            projectId: '0123456789abcdef01234567',
            buildId: payload.buildId, compiler: 'pdflatex',
          })
        } else if (
          req.method === 'GET' &&
          req.url === '/v1/jobs/' + JOB_ID + '/output.pdf'
        ) {
          res.writeHead(200, {
            'content-type': 'application/pdf',
            'content-length': PDF.length,
          })
          res.end(PDF)
        } else {
          sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'not found' } })
        }
      })
      servers.add(broker.server)
      const runner = createCompileBrokerRunner({
        settings: { clsiCompileBroker: config(broker.url, pki) },
      })

      for (const mode of [
        { name: 'omitted', expected: false },
        { name: 'explicit-false', expected: false },
        { name: 'explicit-true', expected: true },
      ]) {
        const request = makeRequest()
        if (mode.name === 'omitted') delete request.stopOnFirstError
        else request.stopOnFirstError = mode.expected
        request.command = ['sh', '-c', 'id']
        request.shellCommand = 'id'
        request.latexmkOptions = ['-shell-escape']
        const compileDir = await createCompileDir()
        await runner.promises.run('compile-' + mode.name, {
          request,
          compileDir,
          resourceList: request.resources,
        })
        expect(await fs.readFile(path.join(compileDir, 'output.pdf'))).toEqual(PDF)
      }

      expect(seenModes).toEqual([false, false, true])
    }
  )

  it('sends one DELETE on deadline and never resubmits an uncertain job', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    let clock = Date.now()
    const seen = { submit: 0, poll: 0, cancel: 0 }
    let payload
    const broker = await startBroker(pki, async (req, res) => {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      if (req.method === 'POST' && req.url === '/v1/jobs') {
        seen.submit++
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        sendJson(res, 202, {
          id: JOB_ID, state: 'queued',
          statusUrl: '/v1/jobs/' + JOB_ID,
          outputUrl: '/v1/jobs/' + JOB_ID + '/output.pdf',
        })
      } else if (req.method === 'GET') {
        seen.poll++
        sendJson(res, 200, {
          id: JOB_ID, state: 'running', tenantId: 'staging',
          userId: 'abcdefabcdefabcdefabcdef',
          projectId: '0123456789abcdef01234567',
          buildId: payload.buildId, compiler: 'pdflatex',
        })
      } else if (req.method === 'DELETE') {
        seen.cancel++
        sendJson(res, 200, {
          id: JOB_ID, state: 'cancelled', tenantId: 'staging',
          userId: 'abcdefabcdefabcdefabcdef',
          projectId: '0123456789abcdef01234567',
          buildId: payload.buildId, compiler: 'pdflatex',
        })
      } else {
        sendJson(res, 404, { error: { code: 'NOT_FOUND', message: 'not found' } })
      }
    })
    servers.add(broker.server)
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config(broker.url, pki, { pollIntervalMs: 500 }) },
      now: () => clock,
      sleep: async ms => { clock += ms },
    })
    await expectReject(
      runner.promises.run('compile-timeout', {
        request: makeRequest({ timeout: 1000 }),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { timedout: true }
    )
    expect(seen).toEqual({ submit: 1, poll: 2, cancel: 1 })
  })

  it('refuses cross-scope status and invalid PDF output', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    let payload
    const broker = await startBroker(pki, async (req, res) => {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      if (req.method === 'POST') {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        sendJson(res, 202, {
          id: JOB_ID, state: 'queued',
          statusUrl: '/v1/jobs/' + JOB_ID,
          outputUrl: '/v1/jobs/' + JOB_ID + '/output.pdf',
        })
      } else if (req.method === 'GET' && req.url.endsWith('/output.pdf')) {
        const bad = Buffer.from('not a pdf')
        res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': bad.length })
        res.end(bad)
      } else if (req.method === 'GET') {
        sendJson(res, 200, {
          id: JOB_ID, state: 'completed', tenantId: 'staging',
          userId: 'different-user', projectId: '0123456789abcdef01234567',
          buildId: payload.buildId, compiler: 'pdflatex',
        })
      } else {
        sendJson(res, 404, { error: { code: 'NOT_FOUND' } })
      }
    })
    servers.add(broker.server)
    const runner = createCompileBrokerRunner({ settings: { clsiCompileBroker: config(broker.url, pki) } })
    await expectReject(
      runner.promises.run('cross-scope', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      Errors.NotFoundError
    )
    expect(await fs.stat(path.join(compileDir, 'output.pdf')).catch(() => null)).toBeNull()
  })

  it('does not retry a POST whose response is lost after its body is sent', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    let submits = 0
    const broker = await startBroker(pki, async (req, res) => {
      if (req.method === 'POST' && req.url === '/v1/jobs') {
        submits++
        for await (const _chunk of req) {
          // Consume the complete POST body before simulating a lost acknowledgement.
        }
        req.socket.destroy()
        return
      }
      sendJson(res, 500, { error: { code: 'UNEXPECTED', message: 'unexpected request' } })
    })
    servers.add(broker.server)
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config(broker.url, pki) },
    })
    await expectReject(
      runner.promises.run('uncertain-submit', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { timedout: true, code: 'COMPILE_BROKER_SUBMISSION_UNKNOWN' }
    )
    expect(submits).toBe(1)
  })

  it('maps queue-full to the existing CLSI rate-limit error', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    const broker = await startBroker(pki, async (req, res) => {
      for await (const _chunk of req) {}
      sendJson(res, 429, { error: { code: 'QUEUE_FULL', message: 'full' } })
    })
    servers.add(broker.server)
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config(broker.url, pki) },
    })
    await expectReject(
      runner.promises.run('queue-full', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { code: 'COMPILE_BROKER_QUEUE_FULL' }
    )
  })

  it('rejects empty and malformed PDF bodies before writing output', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir)
    const compileDir = await createCompileDir()
    let payload
    const broker = await startBroker(pki, async (req, res) => {
      const chunks = []
      for await (const chunk of req) chunks.push(chunk)
      if (req.method === 'POST') {
        payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        sendJson(res, 202, {
          id: JOB_ID, state: 'queued',
          statusUrl: '/v1/jobs/' + JOB_ID,
          outputUrl: '/v1/jobs/' + JOB_ID + '/output.pdf',
        })
      } else if (req.method === 'GET' && req.url.endsWith('/output.pdf')) {
        const bad = Buffer.from('not pdf')
        res.writeHead(200, {
          'content-type': 'application/pdf',
          'content-length': bad.length,
        })
        res.end(bad)
      } else if (req.method === 'GET') {
        sendJson(res, 200, {
          id: JOB_ID, state: 'completed', tenantId: 'staging',
          userId: 'abcdefabcdefabcdefabcdef',
          projectId: '0123456789abcdef01234567',
          buildId: payload.buildId, compiler: 'pdflatex',
        })
      }
    })
    servers.add(broker.server)
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config(broker.url, pki) },
    })
    await expectReject(
      runner.promises.run('bad-pdf', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { code: 'COMPILE_BROKER_INVALID_PDF' }
    )
    expect(await fs.stat(path.join(compileDir, 'output.pdf')).catch(() => null)).toBeNull()
  })

  it('rejects a client certificate with the wrong CN before connecting', async () => {
    const pkiDir = await tempDir()
    const pki = await createPki(pkiDir, 'not-overleaf-clsi')
    const compileDir = await createCompileDir()
    const runner = createCompileBrokerRunner({
      settings: { clsiCompileBroker: config('https://127.0.0.1:1', pki) },
    })
    await expectReject(
      runner.promises.run('wrong-cn', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { code: 'COMPILE_BROKER_TLS_UNAVAILABLE' }
    )
  })

  it('fails closed when broker activation has no configured origin', async () => {
    const compileDir = await createCompileDir()
    const runner = createCompileBrokerRunner({
      settings: {
        clsiCompileBroker: {
          enabled: true,
          url: '',
          tenantId: 'staging',
        },
      },
    })
    await expectReject(
      runner.promises.run('missing-broker', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { code: 'COMPILE_BROKER_UNAVAILABLE' }
    )
  })

  it('refuses explicit broker activation without a broker or mTLS certificates', async () => {
    const compileDir = await createCompileDir()
    const runner = createCompileBrokerRunner({
      settings: {
        clsiCompileBroker: {
          enabled: true,
          url: 'https://127.0.0.1:1',
          tenantId: 'staging',
        },
      },
    })
    await expectReject(
      runner.promises.run('no-certificate', {
        request: makeRequest(),
        compileDir,
        resourceList: [{ path: 'main.tex' }],
      }),
      { code: 'COMPILE_BROKER_TLS_UNAVAILABLE' }
    )
  })
})
