import { describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  ensureUserIsSiteAdmin: vi.fn(),
  addEndpointToLoginWhitelist: vi.fn(),
}))

vi.mock('@overleaf/logger', () => ({ default: { debug: vi.fn() } }))
vi.mock('../../../app/src/UserListController.mjs', () => ({
  default: new Proxy({}, { get: () => vi.fn() }),
}))
vi.mock('../../../app/src/ProjectListController.mjs', () => ({
  default: new Proxy({}, { get: () => vi.fn() }),
}))
vi.mock('../../../app/src/AdminToolsController.mjs', () => ({
  default: new Proxy({}, { get: () => vi.fn() }),
}))
vi.mock(
  '../../../../../app/src/Features/Authorization/AuthorizationMiddleware.mjs',
  () => ({
    default: { ensureUserIsSiteAdmin: mocks.ensureUserIsSiteAdmin },
  })
)
vi.mock(
  '../../../../../app/src/Features/Authentication/AuthenticationController.mjs',
  () => ({
    default: {
      addEndpointToLoginWhitelist: mocks.addEndpointToLoginWhitelist,
    },
  })
)

const { default: AdminToolsRouter } = await import(
  '../../../app/src/AdminToolsRouter.mjs'
)

function collectRoutes() {
  const routes = []
  const webRouter = Object.fromEntries(
    ['get', 'post', 'delete'].map(method => [
      method,
      (path, ...handlers) => routes.push({ method, path, handlers }),
    ])
  )
  AdminToolsRouter.apply(webRouter)
  return routes
}

describe('AdminToolsRouter authorization', () => {
  it(
    'requires the upstream site-admin guard on every user and project admin route',
    () => {
      const routes = collectRoutes()
      const adminRoutes = routes.filter(({ path }) => path.startsWith('/admin/'))

      expect(adminRoutes.length).toBeGreaterThan(0)
      for (const route of adminRoutes) {
        expect(
          route.handlers[0],
          `${route.method.toUpperCase()} ${route.path}`
        ).toBe(mocks.ensureUserIsSiteAdmin)
      }
    }
  )

  it('protects the user and project list screens and JSON endpoints', () => {
    const routes = collectRoutes()
    const guarded = new Set(
      routes
        .filter(route => route.handlers[0] === mocks.ensureUserIsSiteAdmin)
        .map(route => `${route.method.toUpperCase()} ${route.path}`)
    )

    expect(guarded.has('GET /admin/user')).toBe(true)
    expect(guarded.has('POST /admin/users')).toBe(true)
    expect(guarded.has('GET /admin/project')).toBe(true)
    expect(guarded.has('POST /admin/projects')).toBe(true)
    expect(guarded.has('POST /admin/user/:userId/projects')).toBe(true)
  })

  it('keeps the normal account-activation page outside the admin-only route set', () => {
    const routes = collectRoutes()
    const activationRoute = routes.find(
      route => route.method === 'get' && route.path === '/user/activate'
    )

    expect(activationRoute).toBeDefined()
    expect(activationRoute.handlers).not.toContain(mocks.ensureUserIsSiteAdmin)
    expect(mocks.addEndpointToLoginWhitelist).toHaveBeenCalledWith(
      '/user/activate'
    )
  })
})
