import fs from 'node:fs'
import fsPromises from 'node:fs/promises'
import path from 'node:path'
import https from 'node:https'
import {
  createPrivateKey,
  createPublicKey,
  randomUUID,
  timingSafeEqual,
  X509Certificate,
} from 'node:crypto'
import Settings from '@overleaf/settings'
import Errors from './Errors.js'

export const MAX_FILES = 500
export const MAX_FILE_BYTES = 8 * 1024 * 1024
export const MAX_SOURCE_BYTES = 32 * 1024 * 1024
export const MAX_PDF_BYTES = 64 * 1024 * 1024
const COMPILERS = new Set(['pdflatex', 'xelatex', 'lualatex'])
const SAFE_FLAGS = new Set(['-file-line-error'])
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,95}$/
const activeJobs = new Map()

function fail(message, code = 'COMPILE_BROKER_ERROR', Type = Error) {
  const error = new Type(message)
  error.code = code
  return error
}

function unavailable(message, code = 'COMPILE_BROKER_UNAVAILABLE') {
  return fail(message, code, Errors.TooManyCompileRequestsError)
}

function timeout(message, code = 'COMPILE_BROKER_TIMEOUT', uncertain = false) {
  const error = new Errors.TimedOutError(message)
  error.timedout = true
  error.code = code
  error.requestBodyMayHaveBeenSent = uncertain
  return error
}

function cancelled() {
  const error = new Error('compilation terminated')
  error.terminated = true
  error.code = 'CANCELLED'
  return error
}

export function validateRelativeResourcePath(value) {
  if (
    typeof value !== 'string' ||
    value.length < 1 ||
    value.length > 1024 ||
    value.includes('\\') ||
    value.includes('\0') ||
    value.startsWith('/') ||
    /^[A-Za-z]:/.test(value)
  ) {
    throw new Errors.InvalidParameter('invalid broker resource path')
  }
  const parts = value.split('/')
  if (
    parts.some(
      part =>
        !part ||
        part === '.' ||
        part === '..' ||
        part.startsWith('.') ||
        part.length > 255
    )
  ) {
    throw new Errors.InvalidParameter('hidden paths and path traversal are forbidden')
  }
  return parts.join('/')
}

export function validateBrokerCompileRequest(request, tenantId) {
  if (!request || typeof request !== 'object') {
    throw new Errors.InvalidParameter('invalid broker compile request')
  }
  if (!ID.test(String(request.project_id || '')) || !ID.test(String(request.user_id || ''))) {
    throw new Errors.InvalidParameter('authenticated CLSI project and user IDs are required')
  }
  if (!ID.test(String(tenantId || ''))) {
    throw unavailable('canonical CLSI broker tenant ID is not configured', 'COMPILE_BROKER_TENANT_UNAVAILABLE')
  }
  if (!COMPILERS.has(request.compiler)) {
    throw new Errors.InvalidParameter('compiler is not allowed by broker protocol v1')
  }
  if (
    !request.rootResourcePath ||
    !request.rootResourcePath.toLowerCase().endsWith('.tex') ||
    validateRelativeResourcePath(request.rootResourcePath) === 'output.pdf'
  ) {
    throw new Errors.InvalidParameter('broker protocol v1 requires a relative TeX root resource')
  }
  if (!Number.isFinite(request.timeout) || request.timeout < 1 || request.timeout > 600000) {
    throw new Errors.InvalidParameter('broker compile deadline is outside CLSI limits')
  }
  // Current worker profile is fixed to -halt-on-error and -no-shell-escape.
  // Never silently change the request's error behavior or select an image/group.
  const group = request.metricsOpts?.method || request.compileGroup || 'standard'
  if (group !== 'standard' || (request.compileGroup && request.compileGroup !== 'standard')) {
    throw new Errors.InvalidParameter('compile group is not represented by broker protocol v1')
  }
  if (request.stopOnFirstError !== true) {
    throw new Errors.InvalidParameter('broker worker profile requires stopOnFirstError=true; protocol v1 cannot represent the default Overleaf mode')
  }
  if (
    !Array.isArray(request.flags) ||
    request.flags.some(flag => !SAFE_FLAGS.has(flag)) ||
    request.draft ||
    request.png2pdf ||
    request.enableCheckpoint ||
    request.check != null ||
    request.imageName != null ||
    request.compileFromClsiCache ||
    request.populateClsiCache ||
    request.enablePdfCaching ||
    request.isCompileFromHistory
  ) {
    throw new Errors.InvalidParameter('requested compile options are not represented by broker protocol v1')
  }
  if (!ID.test(String(request.buildId || ''))) {
    throw new Errors.InvalidParameter('a CLSI build ID is required for broker correlation')
  }
  return true
}

async function assertCompileDirectory(directory) {
  const stat = await fsPromises.lstat(directory)
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Errors.InvalidParameter('CLSI compile directory is not a real directory')
  }
  const real = await fsPromises.realpath(directory)
  if (real !== path.resolve(directory)) {
    throw new Errors.InvalidParameter('CLSI compile directory resolves through a symlink')
  }
}

async function walkSafe(directory) {
  for (const entry of await fsPromises.readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    const stat = await fsPromises.lstat(target)
    if (stat.isSymbolicLink()) {
      throw new Errors.InvalidParameter('symlinks are forbidden in broker compile directories')
    }
    if (stat.isDirectory()) {
      await walkSafe(target)
    } else if (!stat.isFile()) {
      throw new Errors.InvalidParameter('special files are forbidden in broker compile directories')
    }
  }
}

export async function prepareCompileDirectoryForBroker(directory, resources, context) {
  if (context?.cancelRequested) throw cancelled()
  if (!Array.isArray(resources) || resources.length < 1 || resources.length > MAX_FILES) {
    throw new Errors.InvalidParameter('project resource count exceeds broker protocol v1 limits')
  }
  const names = new Set()
  for (const resource of resources) {
    const name = validateRelativeResourcePath(resource?.path)
    if (name === 'output.pdf' || names.has(name)) {
      throw new Errors.InvalidParameter('duplicate or reserved CLSI project resource path')
    }
    names.add(name)
  }
  await assertCompileDirectory(directory)
  await walkSafe(directory)
  // Remove only stale generated outputs. Source resources remain owned by ResourceWriter.
  for (const name of [
    'output.pdf',
    'output.log',
    'output.aux',
    'output.fdb_latexmk',
    'output.fls',
    'output.synctex.gz',
    'output.blg',
    'output.bbl',
  ]) {
    if (names.has(name)) continue
    const target = path.join(directory, name)
    try {
      const stat = await fsPromises.lstat(target)
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new Errors.InvalidParameter('stale CLSI build output is not a regular file')
      }
      await fsPromises.unlink(target)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
  if (context?.cancelRequested) throw cancelled()
}

async function readResource(directory, relativePath) {
  const parts = relativePath.split('/')
  let parent = directory
  for (const part of parts.slice(0, -1)) {
    parent = path.join(parent, part)
    const stat = await fsPromises.lstat(parent)
    if (!stat.isDirectory() || stat.isSymbolicLink()) {
      throw new Errors.InvalidParameter('resource path contains a symlink or non-directory')
    }
  }
  const file = path.join(directory, ...parts)
  const stat = await fsPromises.lstat(file)
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > MAX_FILE_BYTES) {
    throw new Errors.InvalidParameter('only bounded regular project resources are accepted')
  }
  const realRoot = await fsPromises.realpath(directory)
  const realFile = await fsPromises.realpath(file)
  const relative = path.relative(realRoot, realFile)
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Errors.InvalidParameter('resource path escaped the CLSI compile directory')
  }
  const handle = await fsPromises.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))
  try {
    const opened = await handle.stat()
    if (!opened.isFile() || opened.size > MAX_FILE_BYTES) {
      throw new Errors.InvalidParameter('project resource exceeds the per-file quota')
    }
    return await handle.readFile()
  } finally {
    await handle.close()
  }
}

export async function snapshotProjectSources({ compileDir, resources, rootResourcePath }) {
  if (!Array.isArray(resources) || resources.length < 1 || resources.length > MAX_FILES) {
    throw new Errors.InvalidParameter('project resource count exceeds broker protocol v1 limits')
  }
  const seen = new Set()
  const files = []
  let total = 0
  for (const resource of resources) {
    const resourcePath = validateRelativeResourcePath(resource?.path)
    if (resourcePath === 'output.pdf' || seen.has(resourcePath)) {
      throw new Errors.InvalidParameter('duplicate or reserved resource path')
    }
    seen.add(resourcePath)
    const bytes = await readResource(compileDir, resourcePath)
    total += bytes.length
    if (total > MAX_SOURCE_BYTES) {
      throw new Errors.InvalidParameter('project source exceeds broker protocol v1 total size limit')
    }
    files.push({ path: resourcePath, contentBase64: bytes.toString('base64') })
  }
  if (!seen.has(rootResourcePath)) {
    throw new Errors.InvalidParameter('root resource is not present in the synchronized project snapshot')
  }
  return { files, sourceBytes: total }
}

async function readSecretFile(filename, label) {
  if (!filename || !path.isAbsolute(filename)) {
    throw unavailable('broker ' + label + ' secret mount is not configured', 'COMPILE_BROKER_TLS_UNAVAILABLE')
  }
  let handle
  try {
    handle = await fsPromises.open(filename, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size < 1 || stat.size > 1024 * 1024) {
      throw new Error('invalid secret file')
    }
    return await handle.readFile()
  } catch {
    throw unavailable('broker ' + label + ' secret is unavailable or invalid', 'COMPILE_BROKER_TLS_UNAVAILABLE')
  } finally {
    if (handle) await handle.close().catch(() => {})
  }
}

async function loadTls(config) {
  const [cert, key, ca] = await Promise.all([
    readSecretFile(config.clientCertFile, 'client certificate'),
    readSecretFile(config.clientKeyFile, 'client private key'),
    readSecretFile(config.caFile, 'CA certificate'),
  ])
  try {
    const certificate = new X509Certificate(cert)
    const caCertificate = new X509Certificate(ca)
    const privateKey = createPrivateKey(key)
    const certKey = certificate.publicKey.export({ type: 'spki', format: 'der' })
    const privatePublicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' })
    if (
      !certificate.subject.split('\n').some(line => line.trim() === 'CN=overleaf-clsi') ||
      !caCertificate.ca ||
      certKey.length !== privatePublicKey.length ||
      !timingSafeEqual(certKey, privatePublicKey) ||
      !certificate.verify(caCertificate.publicKey) ||
      Date.now() < Date.parse(certificate.validFrom) ||
      Date.now() > Date.parse(certificate.validTo)
    ) {
      throw new Error('invalid mTLS identity')
    }
    return { cert, key, ca }
  } catch {
    throw unavailable('broker mTLS client material is invalid', 'COMPILE_BROKER_TLS_UNAVAILABLE')
  }
}

function brokerUrl(config) {
  let url
  try {
    url = new URL(config.url)
  } catch {
    throw unavailable('broker URL is not configured')
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    !ID.test(config.tenantId || '')
  ) {
    throw unavailable('broker must be a private HTTPS origin and have a canonical tenant ID')
  }
  return url
}

function mapHttp(status, body) {
  const code = body?.error?.code
  if (status === 400) return fail('broker rejected protocol v1 request', 'COMPILE_BROKER_INVALID_REQUEST', Errors.InvalidParameter)
  if (status === 403 && code === 'SCOPE_MISMATCH') return new Errors.NotFoundError('broker job not found')
  if (status === 404) return new Errors.NotFoundError('broker job not found')
  if (status === 409 && ['CANCELLED', 'JOB_CANCELLED'].includes(code)) return cancelled()
  if (status === 429) return fail('compile broker queue is full', 'COMPILE_BROKER_QUEUE_FULL', Errors.TooManyCompileRequestsError)
  if (status === 504) return timeout('compile broker timed out')
  if (status >= 500) return unavailable('compile broker is unavailable')
  return fail('compile broker request was rejected', 'COMPILE_BROKER_REJECTED')
}

function requestBuffer({ baseUrl, route, method, payload, tls, scope, timeoutMs, maxBytes }) {
  const url = new URL(route, baseUrl)
  const body = payload === undefined ? null : Buffer.from(JSON.stringify(payload))
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (error, value) => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else resolve(value)
    }
    let bodyFinished = false
    const req = https.request(url, {
      method,
      ca: tls.ca,
      cert: tls.cert,
      key: tls.key,
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
      headers: {
        'X-Overleaf-Tenant-Id': scope.tenantId,
        'X-Overleaf-User-Id': scope.userId,
        'X-Overleaf-Project-Id': scope.projectId,
        ...(body
          ? { 'content-type': 'application/json', 'content-length': body.length }
          : {}),
      },
      timeout: Math.max(1, timeoutMs),
    }, res => {
      if (maxBytes === MAX_PDF_BYTES) {
        const length = Number(res.headers['content-length'])
        if (!Number.isSafeInteger(length) || length < 5 || length > MAX_PDF_BYTES) {
          res.destroy(fail('invalid PDF content-length', 'COMPILE_BROKER_INVALID_PDF'))
          return
        }
      }
      const chunks = []
      let size = 0
      res.on('data', chunk => {
        size += chunk.length
        if (size > maxBytes) {
          res.destroy(fail('broker response exceeds size limit', maxBytes === MAX_PDF_BYTES ? 'COMPILE_BROKER_INVALID_PDF' : 'COMPILE_BROKER_PROTOCOL_ERROR'))
          return
        }
        chunks.push(chunk)
      })
      res.on('end', () => finish(null, {
        statusCode: res.statusCode || 0,
        headers: res.headers,
        bytes: Buffer.concat(chunks),
      }))
      res.on('error', error => finish(error))
      res.on('aborted', () => finish(fail('broker response was interrupted', 'COMPILE_BROKER_PROTOCOL_ERROR')))
      res.on('close', () => {
        if (!res.complete) finish(fail('broker response closed before completion', 'COMPILE_BROKER_PROTOCOL_ERROR'))
      })
    })
    req.on('finish', () => { bodyFinished = Boolean(body) })
    req.on('timeout', () => req.destroy(fail('broker request timed out', 'COMPILE_BROKER_REQUEST_TIMEOUT')))
    req.on('error', error => {
      if (body && bodyFinished) error.requestBodyMayHaveBeenSent = true
      finish(error)
    })
    if (body) req.write(body)
    req.end()
  })
}

async function requestJson({ baseUrl, route, method, payload, tls, scope, timeoutMs }) {
  let response
  try {
    response = await requestBuffer({
      baseUrl, route, method, payload, tls, scope, timeoutMs,
      maxBytes: 1024 * 1024,
    })
  } catch (error) {
    if (error?.code === 'COMPILE_BROKER_REQUEST_TIMEOUT') {
      const timed = timeout('compile broker request timed out', 'COMPILE_BROKER_TIMEOUT', error.requestBodyMayHaveBeenSent === true)
      if (method !== 'POST') timed.code = 'COMPILE_BROKER_POLL_REQUEST_TIMEOUT'
      throw timed
    }
    if (error?.code === 'COMPILE_BROKER_PROTOCOL_ERROR') throw error
    const wrapped = unavailable('compile broker transport or mTLS request failed')
    wrapped.requestBodyMayHaveBeenSent = error?.requestBodyMayHaveBeenSent === true
    throw wrapped
  }
  let body
  try {
    const contentType = String(response.headers['content-type'] || '').toLowerCase()
    if (!contentType.startsWith('application/json')) throw new Error('wrong content-type')
    body = response.bytes.length ? JSON.parse(response.bytes.toString('utf8')) : null
  } catch {
    if (method === 'POST' && response.statusCode >= 200 && response.statusCode < 300) {
      throw timeout('broker submission acknowledgement is invalid; outcome unknown and not retried', 'COMPILE_BROKER_SUBMISSION_UNKNOWN')
    }
    throw fail('broker returned malformed or non-JSON response', 'COMPILE_BROKER_PROTOCOL_ERROR')
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    const error = mapHttp(response.statusCode, body)
    error.brokerResponseReceived = true
    throw error
  }
  return { statusCode: response.statusCode, body }
}

function validateAcceptedJob(response, payload) {
  const body = response.body
  if (
    response.statusCode !== 202 ||
    !body ||
    typeof body.id !== 'string' ||
    !/^[0-9a-f-]{36}$/i.test(body.id) ||
    body.state !== 'queued' ||
    body.statusUrl !== '/v1/jobs/' + body.id ||
    body.outputUrl !== '/v1/jobs/' + body.id + '/output.pdf'
  ) {
    throw timeout('broker submission acknowledgement is invalid; outcome unknown and not retried', 'COMPILE_BROKER_SUBMISSION_UNKNOWN')
  }
  return {
    id: body.id,
    statusUrl: body.statusUrl,
    outputUrl: body.outputUrl,
    buildId: payload.buildId,
  }
}

function validateStatus(status, job, scope) {
  if (
    !status ||
    status.id !== job.id ||
    status.tenantId !== scope.tenantId ||
    status.userId !== scope.userId ||
    status.projectId !== scope.projectId ||
    status.buildId !== job.buildId ||
    status.compiler !== scope.compiler ||
    !['queued', 'running', 'completed', 'failed', 'cancelled'].includes(status.state)
  ) {
    throw new Errors.NotFoundError('broker job does not match authenticated scope')
  }
  return status
}

async function prepareCompileDirectoryForBroker(directory, resources, context) {
  if (context?.cancelRequested) throw cancelled()
  if (!Array.isArray(resources) || resources.length < 1 || resources.length > MAX_FILES) {
    throw new Errors.InvalidParameter('project resource count exceeds broker protocol v1 limits')
  }
  const seen = new Set()
  for (const resource of resources) {
    const name = validateRelativeResourcePath(resource?.path)
    if (name === 'output.pdf' || seen.has(name)) {
      throw new Errors.InvalidParameter('duplicate or reserved CLSI project resource path')
    }
    seen.add(name)
  }
  await assertCompileDirectory(directory)
  await walkSafe(directory)
  if (context?.cancelRequested) throw cancelled()
}

async function cleanCompileDirectoryForBroker(directory, resourceList) {
  await assertCompileDirectory(directory)
  const resources = new Set(resourceList.map(resource => validateRelativeResourcePath(resource.path)))
  for (const name of ['output.pdf', 'output.log', 'output.aux', 'output.fdb_latexmk', 'output.fls', 'output.synctex.gz', 'output.blg', 'output.bbl']) {
    if (resources.has(name)) continue
    const target = path.join(directory, name)
    try {
      const stat = await fsPromises.lstat(target)
      if (stat.isSymbolicLink() || !stat.isFile()) throw new Errors.InvalidParameter('stale CLSI output is not a regular file')
      await fsPromises.unlink(target)
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
  }
}

async function assertCompileDirectory(directory) {
  const stat = await fsPromises.lstat(directory)
  if (!stat.isDirectory() || stat.isSymbolicLink() || await fsPromises.realpath(directory) !== path.resolve(directory)) {
    throw new Errors.InvalidParameter('CLSI compile directory is not a real directory')
  }
}

async function walkSafe(directory) {
  for (const entry of await fsPromises.readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    const stat = await fsPromises.lstat(target)
    if (stat.isSymbolicLink()) throw new Errors.InvalidParameter('symlinks are forbidden in broker compile directories')
    if (stat.isDirectory()) await walkSafe(target)
    else if (!stat.isFile()) throw new Errors.InvalidParameter('special files are forbidden in broker compile directories')
  }
}

async function writePdfAtomically(directory, pdf) {
  await assertCompileDirectory(directory)
  const output = path.join(directory, 'output.pdf')
  const temp = path.join(directory, '.broker-output-' + randomUUID() + '.tmp')
  let handle
  try {
    handle = await fsPromises.open(temp, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY | (fs.constants.O_NOFOLLOW || 0), 0o600)
    await handle.writeFile(pdf)
    await handle.sync()
    await handle.close()
    handle = null
    await fsPromises.rename(temp, output)
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    await fsPromises.unlink(temp).catch(() => {})
    throw error
  }
  return output
}

async function fetchPdf({ baseUrl, route, tls, scope, timeoutMs }) {
  let response
  try {
    response = await requestBuffer({
      baseUrl, route, method: 'GET', tls, scope, timeoutMs,
      maxBytes: MAX_PDF_BYTES,
    })
  } catch (error) {
    if (error?.code === 'COMPILE_BROKER_REQUEST_TIMEOUT') throw timeout('broker PDF retrieval timed out')
    if (error?.code === 'COMPILE_BROKER_PROTOCOL_ERROR' || error?.code === 'COMPILE_BROKER_INVALID_PDF') throw error
    throw unavailable('broker PDF retrieval failed')
  }
  if (response.statusCode < 200 || response.statusCode >= 300) {
    let body
    try { body = JSON.parse(response.bytes.toString('utf8')) } catch {}
    throw mapHttp(response.statusCode, body)
  }
  const contentType = String(response.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
  const length = Number(response.headers['content-length'])
  if (
    contentType !== 'application/pdf' ||
    (response.headers['content-encoding'] && response.headers['content-encoding'] !== 'identity') ||
    !Number.isSafeInteger(length) ||
    length < 5 ||
    length > MAX_PDF_BYTES ||
    response.bytes.length !== length ||
    response.bytes.subarray(0, 5).toString('ascii') !== '%PDF-'
  ) {
    throw fail('broker returned invalid or oversized PDF', 'COMPILE_BROKER_INVALID_PDF')
  }
  return response.bytes
}

export function createCompileBrokerRunner({ settings = Settings, httpsModule = https, now = Date.now, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  const jobs = new Map()

  function begin(name) {
    if (jobs.has(name)) throw new Errors.AlreadyCompilingError('compile already running')
    const context = { cancelRequested: false, cancelPromise: null, job: null, tls: null, baseUrl: null, scope: null }
    jobs.set(name, context)
    return context
  }

  function end(name, context) {
    if (jobs.get(name) === context) jobs.delete(name)
  }

  async function sendCancel(context) {
    if (!context.job || context.cancelPromise) return context.cancelPromise
    context.cancelPromise = requestJson({
      baseUrl: context.baseUrl,
      method: 'DELETE',
      route: context.job.statusUrl,
      tls: context.tls,
      scope: context.scope,
      timeoutMs: 5000,
    }).then(result => validateStatus(result.body, context.job, context.scope))
    return context.cancelPromise
  }

  async function cancel(name) {
    const context = jobs.get(name)
    if (!context) return false
    context.cancelRequested = true
    if (context.job) await sendCancel(context)
    return true
  }

  async function run(name, { request, compileDir, resourceList, context: suppliedContext }) {
    const config = settings.clsiCompileBroker
    if (!config?.enabled) throw fail('compile broker adapter is disabled', 'COMPILE_BROKER_DISABLED')
    let context = suppliedContext || jobs.get(name)
    let ownsContext = false
    if (!context) {
      context = begin(name)
      ownsContext = true
    } else if (jobs.get(name) !== context) {
      throw new Errors.AlreadyCompilingError('compile lifecycle context is no longer active')
    }

    try {
      if (context.cancelRequested) throw cancelled()
      validateBrokerCompileRequest(request, config.tenantId)
      const timeoutMs = Math.min(request.timeout, 600000)
      const deadline = now() + timeoutMs
      const base = brokerUrl(config)
      const scope = {
        tenantId: config.tenantId,
        userId: request.user_id,
        projectId: request.project_id,
        compiler: request.compiler,
      }
      context.scope = scope
      context.baseUrl = base
      context.tls = await loadTls(config)
      if (context.cancelRequested) throw cancelled()
      await cleanCompileDirectoryForBroker(compileDir, resourceList)
      const source = await snapshotProjectSources({
        compileDir,
        resources: resourceList,
        rootResourcePath: request.rootResourcePath,
      })
      const buildId = randomUUID()
      const payload = {
        version: 1,
        tenantId: scope.tenantId,
        userId: scope.userId,
        projectId: scope.projectId,
        buildId,
        compiler: scope.compiler,
        rootResourcePath: request.rootResourcePath,
        files: source.files,
      }
      if (context.cancelRequested) throw cancelled()

      let submitted
      try {
        submitted = await requestJson({
          baseUrl: base,
          method: 'POST',
          route: '/v1/jobs',
          payload,
          tls: context.tls,
          scope,
          timeoutMs: Math.min(30000, deadline - now()),
        })
      } catch (error) {
        if (
          error.submissionOutcomeUnknown === true ||
          (error.requestBodyMayHaveBeenSent === true && error.brokerResponseReceived !== true)
        ) {
          throw timeout('broker submission outcome is unknown; it was not retried', 'COMPILE_BROKER_SUBMISSION_UNKNOWN', true)
        }
        throw error
      }
      context.job = validateAcceptedJob(submitted, payload)
      if (context.cancelRequested) {
        await sendCancel(context)
        throw cancelled()
      }

      let completed = false
      while (!completed) {
        if (context.cancelRequested) {
          await sendCancel(context)
          throw cancelled()
        }
        const remaining = deadline - now()
        if (remaining <= 0) {
          await sendCancel(context).catch(() => {})
          throw timeout('compile broker exceeded the CLSI compile deadline')
        }
        let statusResult
        try {
          statusResult = await requestJson({
            baseUrl: base,
            method: 'GET',
            route: context.job.statusUrl,
            tls: context.tls,
            scope,
            timeoutMs: Math.min(20000, remaining),
          })
        } catch (error) {
          if (now() >= deadline || error?.timedout) {
            await sendCancel(context).catch(() => {})
            throw timeout('compile broker exceeded the CLSI compile deadline')
          }
          if (error.code === 'COMPILE_BROKER_POLL_REQUEST_TIMEOUT') {
            await sendCancel(context).catch(() => {})
            throw unavailable('compile broker status polling became unavailable', 'COMPILE_BROKER_POLL_UNAVAILABLE')
          }
          await sendCancel(context).catch(() => {})
          throw error
        }
        const status = validateStatus(statusResult.body, context.job, scope)
        if (status.state === 'completed') {
          completed = true
          break
        }
        if (status.state === 'cancelled') throw cancelled()
        if (status.state === 'failed') {
          if (status.failureCode === 'COMPILE_TIMEOUT') throw timeout('isolated compiler exceeded its execution limit')
          throw fail('isolated compiler failed', status.failureCode || 'COMPILE_FAILED')
        }
        await sleep(Math.min(Number(config.pollIntervalMs) || 250, Math.max(1, deadline - now())))
      }

      if (context.cancelRequested) throw cancelled()
      const pdf = await fetchPdf({
        baseUrl: base,
        route: context.job.outputUrl,
        tls: context.tls,
        scope,
        timeoutMs: Math.min(20000, Math.max(1, deadline - now())),
      })
      await writePdfAtomically(compileDir, pdf)
      loggerInfo(request, context.job, buildId, pdf.length)
      return {
        clsibuildId: request.buildId,
        brokerBuildId: buildId,
        brokerJobId: context.job.id,
        pdfBytes: pdf.length,
      }
    } finally {
      if (ownsContext) end(name, context)
    }
  }

  return {
    validate: request => validateBrokerCompileRequest(request, settings.clsiCompileBroker?.tenantId),
    promises: { begin, end, prepare: prepareCompileDirectoryForBroker, run, cancel },
  }
}

function loggerInfo(request, job, buildId, pdfBytes) {
  // Correlation metadata only; never log source content, headers, certs or keys.
  if (typeof console !== 'undefined') {
    console.info('CLSI broker job completed', {
      projectId: request.project_id,
      userId: request.user_id,
      clsiBuildId: request.buildId,
      brokerBuildId: buildId,
      brokerJobId: job.id,
      pdfBytes,
    })
  }
}

const CompileBrokerRunner = createCompileBrokerRunner()
export default CompileBrokerRunner
