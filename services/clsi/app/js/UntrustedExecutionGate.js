import Settings from '@overleaf/settings'

const ROUTES = [
  { method: 'POST', pattern: /^\/project\/[^/]+(?:\/user\/[^/]+)?\/compile$/ },
  { method: 'GET', pattern: /^\/project\/[^/]+(?:\/user\/[^/]+)?\/wordcount$/ },
  { method: 'POST', pattern: /^\/project\/[^/]+(?:\/user\/[^/]+)?\/wordcount$/ },
  { method: 'POST', pattern: /^\/project\/[^/]+\/user\/[^/]+\/download\/project-to-document$/ },
  { method: 'POST', paths: ['/convert/docx-to-latex', '/convert/document-to-latex', '/convert/pdf-to-jpeg'] },
  { method: 'GET', paths: ['/smoke_test_force'] },
]

export function isUntrustedExecutionRequest(method, requestPath) {
  // Express routes are case-insensitive and accept a trailing slash by default.
  // Normalize both forms here so they cannot bypass this fail-closed guard.
  const pathname = requestPath.split('?')[0].toLowerCase().replace(/\/+$/, '')
  return ROUTES.some(
    route =>
      route.method === method &&
      (route.pattern?.test(pathname) || route.paths?.includes(pathname))
  )
}

export function createUntrustedExecutionGuard(
  enabled = Settings.untrustedExecutionEnabled,
  brokerEnabled = Settings.clsiCompileBroker?.enabled === true
) {
  return (req, res, next) => {
    const brokerCompileRoute =
      brokerEnabled &&
      req.method === 'POST' &&
      /^\/project\/[^/]+(?:\/user\/[^/]+)?\/compile\/?$/i.test(
        req.path.split('?')[0]
      )
    if (
      enabled ||
      brokerCompileRoute ||
      !isUntrustedExecutionRequest(req.method, req.path)
    ) {
      return next()
    }

    res.set('Cache-Control', 'no-store')
    res.set('Retry-After', '300')
    return res.status(503).json({
      error: 'UNTRUSTED_EXECUTION_DISABLED',
      message:
        'Untrusted compilation and conversion are disabled until an isolated compile worker is available.',
    })
  }
}

export default createUntrustedExecutionGuard()
