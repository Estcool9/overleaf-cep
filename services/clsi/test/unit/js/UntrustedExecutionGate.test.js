import { describe, expect, it, vi } from 'vitest'
import {
  createUntrustedExecutionGuard,
  isUntrustedExecutionRequest,
} from '../../../app/js/UntrustedExecutionGate.js'

describe('UntrustedExecutionGate', () => {
  it.each([
    ['POST', '/project/123/compile'],
    ['POST', '/project/123/user/456/compile'],
    ['GET', '/project/123/wordcount'],
    ['POST', '/project/123/wordcount'],
    ['POST', '/project/123/user/456/download/project-to-document'],
    ['POST', '/convert/docx-to-latex'],
    ['POST', '/convert/document-to-latex'],
    ['POST', '/convert/pdf-to-jpeg'],
    ['GET', '/smoke_test_force'],
    ['POST', '/PROJECT/123/COMPILE/'],
    ['GET', '/PROJECT/123/WORDCOUNT/'],
    ['GET', '/SMOKE_TEST_FORCE/'],
  ])('recognizes the untrusted execution route %s %s', (method, path) => {
    expect(isUntrustedExecutionRequest(method, path)).toBe(true)
  })

  it.each([
    ['GET', '/status'],
    ['GET', '/health_check'],
    ['GET', '/project/123/sync/code'],
    ['POST', '/project/123/compile/stop'],
    ['DELETE', '/project/123'],
  ])('does not block a non-execution route %s %s', (method, path) => {
    expect(isUntrustedExecutionRequest(method, path)).toBe(false)
  })

  it('fails closed without invoking the route when execution is disabled', () => {
    const next = vi.fn()
    const res = {
      set: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    }
    const guard = createUntrustedExecutionGuard(false)

    guard({ method: 'POST', path: '/project/123/compile' }, res, next)

    expect(next).not.toHaveBeenCalled()
    expect(res.set).toHaveBeenCalledWith('Cache-Control', 'no-store')
    expect(res.set).toHaveBeenCalledWith('Retry-After', '300')
    expect(res.status).toHaveBeenCalledWith(503)
    expect(res.json).toHaveBeenCalledWith({
      error: 'UNTRUSTED_EXECUTION_DISABLED',
      message:
        'Untrusted compilation and conversion are disabled until an isolated compile worker is available.',
    })
  })

  it('allows execution routes only when the explicit flag is enabled', () => {
    const next = vi.fn()
    const res = {
      set: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    }
    const guard = createUntrustedExecutionGuard(true)

    guard({ method: 'POST', path: '/project/123/compile' }, res, next)

    expect(next).toHaveBeenCalledOnce()
    expect(res.status).not.toHaveBeenCalled()
  })

  it('does not block status routes while execution is disabled', () => {
    const next = vi.fn()
    const res = {
      set: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn(),
    }
    const guard = createUntrustedExecutionGuard(false)

    guard({ method: 'GET', path: '/status' }, res, next)

    expect(next).toHaveBeenCalledOnce()
    expect(res.status).not.toHaveBeenCalled()
  })
})
