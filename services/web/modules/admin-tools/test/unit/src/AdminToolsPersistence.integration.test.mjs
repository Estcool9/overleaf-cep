import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import mongodb from 'mongodb-legacy'
import Settings from '@overleaf/settings'
import { User } from '../../../../../app/src/models/User.mjs'
import { UserAuditLogEntry } from '../../../../../app/src/models/UserAuditLogEntry.mjs'
import { DeletedUser } from '../../../../../app/src/models/DeletedUser.mjs'
import { Project } from '../../../../../app/src/models/Project.mjs'
import { DeletedProject } from '../../../../../app/src/models/DeletedProject.mjs'
import { ProjectAuditLogEntry } from '../../../../../app/src/models/ProjectAuditLogEntry.mjs'
import UserUpdater from '../../../../../app/src/Features/User/UserUpdater.mjs'
import UserDeleter from '../../../../../app/src/Features/User/UserDeleter.mjs'
import OneTimeTokenHandler from '../../../../../app/src/Features/Security/OneTimeTokenHandler.mjs'
import Errors from '../../../../../app/src/Features/Errors/Errors.js'
import { canUpdateEmailForUser } from '../../../app/src/UserIdentityPolicy.mjs'
import UserRegistrationHandler from '../../../../../app/src/Features/User/UserRegistrationHandler.mjs'
import { connectionPromise } from '../../../../../app/src/infrastructure/mongodb.mjs'
import ProjectGetter from '../../../../../app/src/Features/Project/ProjectGetter.mjs'
import AuthorizationManager from '../../../../../app/src/Features/Authorization/AuthorizationManager.mjs'
import AuthorizationMiddleware from '../../../../../app/src/Features/Authorization/AuthorizationMiddleware.mjs'
import AdminToolsRouter from '../../../app/src/AdminToolsRouter.mjs'

const { ObjectId } = mongodb
const previousAdminPrivilegeAvailable = Settings.adminPrivilegeAvailable
const previousAdminRolesEnabled = Settings.adminRolesEnabled

let userIds = []
let projectIds = []
let deletedProjectIds = []
let adminRoutes = []

function makeResponse() {
  return {
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code
      return this
    },
    json(body) {
      this.body = body
      this.onResponse?.()
      return this
    },
    sendStatus(code) {
      this.statusCode = code
      this.onResponse?.()
      return this
    },
    render(view, locals) {
      this.view = view
      this.locals = locals
      this.onResponse?.()
      return this
    },
  }
}

function makeRequest(userId, body = {}, params = {}) {
  return {
    session: { user: { _id: userId.toString() } },
    body,
    params,
    ip: '192.0.2.42',
    originalUrl: '/admin/users',
    accepts: () => 'json',
    i18n: { translate: key => key },
    logger: { addFields: vi.fn(), setLevel: vi.fn() },
  }
}

function runGuard(guard, req, res) {
  return new Promise((resolve, reject) => {
    res.onResponse = () => resolve('response')
    try {
      guard(req, res, () => resolve('next'))
    } catch (error) {
      reject(error)
    }
  })
}

async function runHandler(handler, req, res) {
  let handlerError
  const next = error => {
    if (error) handlerError = error
  }
  try {
    await handler(req, res, next)
  } catch (error) {
    handlerError ??= error
  }
  return handlerError
}

function getRoutes() {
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

async function createUser(isAdmin = false) {
  const _id = new ObjectId()
  const user = await User.create({
    _id,
    email: 'agent3-' + _id.toString() + '@synthetic.invalid',
    analyticsId: _id.toString(),
    isAdmin,
    hashedPassword: 'unit-test-hash',
    loginCount: 1,
    signUpDate: new Date(),
  })
  userIds.push(user._id)
  return user
}

async function createProject(ownerId, name, extra = {}) {
  const _id = new ObjectId()
  const project = await Project.create({
    _id,
    owner_ref: ownerId,
    name,
    publicAccesLevel: 'private',
    lastUpdated: new Date(),
    lastOpened: new Date(),
    ...extra,
  })
  projectIds.push(project._id)
  return project
}

async function createDeletedProject(ownerId, name, deletedById) {
  const _id = new ObjectId()
  const project = await DeletedProject.create({
    deleterData: {
      deletedProjectId: _id,
      deletedProjectOwnerId: ownerId,
      deleterId: deletedById,
      deletedAt: new Date(),
    },
    project: {
      _id,
      owner_ref: ownerId,
      name,
      publicAccesLevel: 'private',
      lastUpdated: new Date(),
      lastOpened: new Date(),
    },
  })
  deletedProjectIds.push(_id)
  return project
}

beforeAll(async () => {
  await connectionPromise
  adminRoutes = getRoutes()
})

beforeEach(async () => {
  userIds = []
  projectIds = []
  deletedProjectIds = []
  Settings.adminPrivilegeAvailable = true
  Settings.adminRolesEnabled = false
})

afterEach(async () => {
  if (projectIds.length) {
    await ProjectAuditLogEntry.deleteMany({
      projectId: { $in: projectIds },
    })
    await Project.deleteMany({ _id: { $in: projectIds } })
  }
  if (deletedProjectIds.length) {
    await DeletedProject.deleteMany({
      'project._id': { $in: deletedProjectIds },
    })
  }
  if (userIds.length) {
    await UserAuditLogEntry.deleteMany({ userId: { $in: userIds } })
    await DeletedUser.deleteMany({ 'user._id': { $in: userIds } })
    await User.deleteMany({ _id: { $in: userIds } })
  }
  Settings.adminPrivilegeAvailable = previousAdminPrivilegeAvailable
  Settings.adminRolesEnabled = previousAdminRolesEnabled
  vi.restoreAllMocks()
})

describe('admin user and project routes with persisted users and projects', () => {
  it('lets a site admin read users while a normal user receives JSON 403', async () => {
    const admin = await createUser(true)
    const normal = await createUser(false)
    const route = adminRoutes.find(
      item => item.method === 'post' && item.path === '/admin/users'
    )
    expect(route).toBeDefined()
    expect(route.handlers).toHaveLength(2)

    const deniedReq = makeRequest(normal._id, {
      sort: { by: 'email', order: 'asc' },
    })
    const deniedRes = makeResponse()
    const deniedResult = await runGuard(
      route.handlers[0],
      deniedReq,
      deniedRes
    )
    expect(deniedResult).toBe('response')
    expect(deniedRes.statusCode).toBe(403)
    expect(deniedRes.body).toEqual({ message: 'restricted' })

    const allowedReq = makeRequest(admin._id, {
      sort: { by: 'email', order: 'asc' },
    })
    const allowedRes = makeResponse()
    const allowedResult = await runGuard(
      route.handlers[0],
      allowedReq,
      allowedRes
    )
    expect(allowedResult).toBe('next')
    await runHandler(route.handlers[1], allowedReq, allowedRes)

    const listed = allowedRes.body.users.find(
      user => user.id === normal._id.toString()
    )
    expect(listed).toMatchObject({
      email: normal.email,
      isAdmin: false,
      deleted: false,
    })
    expect(listed).not.toHaveProperty('hashedPassword')
    expect(listed).not.toHaveProperty('samlIdentifiers')
  })

  it('lets an admin list only the selected owner projects, with escaped search and pagination', async () => {
    const admin = await createUser(true)
    const ownerA = await createUser(false)
    const ownerB = await createUser(false)
    const aFirst = await createProject(ownerA._id, 'A private alpha')
    const aLiteral = await createProject(ownerA._id, 'A project Special.* folder')
    await createProject(ownerB._id, 'B private project')

    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/projects'
    )
    expect(route).toBeDefined()

    const req = makeRequest(
      admin._id,
      {
        filters: { owned: true, search: 'Special.*' },
        sort: { by: 'title', order: 'asc' },
        page: { size: 20, number: 1 },
      },
      { userId: ownerA._id.toString() }
    )
    const res = makeResponse()
    expect(await runGuard(route.handlers[0], req, res)).toBe('next')
    await runHandler(route.handlers[1], req, res)

    expect(res.body.totalSize).toBe(1)
    expect(res.body.projects.map(project => project.id)).toEqual([
      aLiteral._id.toString(),
    ])
    expect(res.body.projects.some(project => project.id === aFirst._id.toString())).toBe(
      false
    )

    const pageReq = makeRequest(
      admin._id,
      {
        filters: { owned: true },
        sort: { by: 'lastUpdated', order: 'desc' },
        page: { size: 1, number: 1 },
      },
      { userId: ownerA._id.toString() }
    )
    const pageRes = makeResponse()
    expect(await runGuard(route.handlers[0], pageReq, pageRes)).toBe('next')
    await runHandler(route.handlers[1], pageReq, pageRes)

    expect(pageRes.body.totalSize).toBe(2)
    expect(pageRes.body.projects).toHaveLength(1)
    expect(
      pageRes.body.projects.every(project => String(project.owner) === ownerA._id.toString())
    ).toBe(true)

    const ordinaryReq = makeRequest(
      ownerB._id,
      {
        filters: { owned: true },
        sort: { by: 'lastUpdated', order: 'desc' },
        page: { size: 20, number: 1 },
      },
      { userId: ownerA._id.toString() }
    )
    const ordinaryRes = makeResponse()
    expect(await runGuard(route.handlers[0], ordinaryReq, ordinaryRes)).toBe(
      'response'
    )
    expect(ordinaryRes.statusCode).toBe(403)
    expect(ordinaryRes.body).toEqual({ message: 'restricted' })
  })

  it('applies the real owner and sharing permissions to private projects', async () => {
    const userA = await createUser(false)
    const userB = await createUser(false)
    const privateA = await createProject(userA._id, 'A private')
    const privateB = await createProject(userB._id, 'B private')
    const sharedEditor = await createProject(userB._id, 'Shared editor', {
      collaberator_refs: [userA._id],
    })
    const sharedReader = await createProject(userB._id, 'Shared reader', {
      readOnly_refs: [userA._id],
    })

    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userA._id.toString(),
        privateA._id.toString()
      )
    ).toBe(true)
    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userB._id.toString(),
        privateA._id.toString()
      )
    ).toBe(false)
    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userB._id.toString(),
        privateB._id.toString()
      )
    ).toBe(true)
    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userA._id.toString(),
        privateB._id.toString()
      )
    ).toBe(false)

    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userA._id.toString(),
        sharedEditor._id.toString()
      )
    ).toBe(true)
    expect(
      await AuthorizationManager.promises.canUserWriteProjectContent(
        userA._id.toString(),
        sharedEditor._id.toString()
      )
    ).toBe(true)
    expect(
      await AuthorizationManager.promises.canUserReadProject(
        userA._id.toString(),
        sharedReader._id.toString()
      )
    ).toBe(true)
    expect(
      await AuthorizationManager.promises.canUserWriteProjectContent(
        userA._id.toString(),
        sharedReader._id.toString()
      )
    ).toBe(false)

    const deniedPrivateRequest = makeRequest(
      userB._id,
      {},
      { project_id: privateA._id.toString() }
    )
    const deniedPrivateResponse = makeResponse()
    expect(
      await runGuard(
        AuthorizationMiddleware.ensureUserCanReadProject,
        deniedPrivateRequest,
        deniedPrivateResponse
      )
    ).toBe('response')
    expect(deniedPrivateResponse.statusCode).toBe(403)
    expect(deniedPrivateResponse.body).toEqual({ message: 'restricted' })

    const allowedSharedRequest = makeRequest(
      userA._id,
      {},
      { project_id: sharedReader._id.toString() }
    )
    const allowedSharedResponse = makeResponse()
    expect(
      await runGuard(
        AuthorizationMiddleware.ensureUserCanReadProject,
        allowedSharedRequest,
        allowedSharedResponse
      )
    ).toBe('next')

    const visibleToA = await ProjectGetter.promises.findAllUsersProjects(
      userA._id.toString(),
      { _id: 1, name: 1, owner_ref: 1 }
    )
    const visibleIds = new Set(
      [
        ...visibleToA.owned,
        ...visibleToA.readAndWrite,
        ...visibleToA.readOnly,
        ...visibleToA.tokenReadAndWrite,
        ...visibleToA.tokenReadOnly,
        ...visibleToA.review,
      ].map(project => project._id.toString())
    )
    expect(visibleIds.has(privateA._id.toString())).toBe(true)
    expect(visibleIds.has(privateB._id.toString())).toBe(false)
    expect(visibleIds.has(sharedEditor._id.toString())).toBe(true)
    expect(visibleIds.has(sharedReader._id.toString())).toBe(true)
  })

  it('lists deleted projects only for the selected owner and excludes them from normal project lists', async () => {
    const admin = await createUser(true)
    const ownerA = await createUser(false)
    const ownerB = await createUser(false)
    await createProject(ownerA._id, 'A active')
    const deletedA = await createDeletedProject(
      ownerA._id,
      'A deleted private',
      admin._id
    )
    await createDeletedProject(ownerB._id, 'B deleted private', admin._id)

    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/projects'
    )
    const req = makeRequest(
      admin._id,
      {
        filters: { deleted: true },
        sort: { by: 'deletedAt', order: 'desc' },
        page: { size: 20, number: 1 },
      },
      { userId: ownerA._id.toString() }
    )
    const res = makeResponse()
    expect(await runGuard(route.handlers[0], req, res)).toBe('next')
    await runHandler(route.handlers[1], req, res)
    expect(res.body.totalSize).toBe(1)
    expect(res.body.projects.map(project => project.id)).toEqual([
      deletedA.project._id.toString(),
    ])

    const ordinaryProjects = await ProjectGetter.promises.findAllUsersProjects(
      ownerA._id.toString(),
      { _id: 1, name: 1 }
    )
    const ordinaryIds = new Set(
      Object.values(ordinaryProjects)
        .flat()
        .map(project => project._id.toString())
    )
    expect(ordinaryIds.has(deletedA.project._id.toString())).toBe(false)
  })


  it('validates account creation and records its site-admin initiator', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const registrationSpy = vi
      .spyOn(UserRegistrationHandler.promises, 'registerNewUser')
      .mockResolvedValue(target)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/create'
    )
    expect(route).toBeDefined()

    const req = makeRequest(admin._id, {
      email: target.email,
      first_name: 'Synthetic',
      last_name: 'Admin-created',
      isAdmin: false,
      isExternal: true,
    })
    const res = makeResponse()
    expect(await runGuard(route.handlers[0], req, res)).toBe('next')
    await runHandler(route.handlers[1], req, res)

    expect(registrationSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        email: target.email,
        isAdmin: false,
        password: expect.any(String),
        analyticsId: expect.any(String),
      })
    )
    expect(res.body.user.id).toBe(target._id.toString())
    const audit = await UserAuditLogEntry.findOne({
      userId: target._id,
      initiatorId: admin._id,
      operation: 'admin-create-user',
    }).lean()
    expect(audit).toBeTruthy()
    expect(audit.info).toEqual({ isAdmin: false, isExternal: true })
    registrationSpy.mockRestore()

    const invalidReq = makeRequest(admin._id, {
      email: ' ',
      first_name: 'Synthetic',
      last_name: 'Invalid',
      isAdmin: false,
      isExternal: true,
      unexpectedPrivilege: true,
    })
    expect(
      await runHandler(route.handlers[1], invalidReq, makeResponse())
    ).toBeInstanceOf(Error)
  })

  it('rejects malformed identifiers on all destructive user and project endpoints', async () => {
    const admin = await createUser(true)
    const invalidUserRoutes = [
      {
        method: 'post',
        path: '/admin/user/:userId/delete',
        params: { userId: 'not-an-object-id' },
        body: { sendEmail: false, toUserId: null },
      },
      {
        method: 'delete',
        path: '/admin/user/:userId',
        params: { userId: 'not-an-object-id' },
        body: {},
      },
      {
        method: 'post',
        path: '/admin/user/:userId/restore',
        params: { userId: 'not-an-object-id' },
        body: {},
      },
      {
        method: 'post',
        path: '/admin/user/:userId/send-activation',
        params: { userId: 'not-an-object-id' },
        body: {},
      },
      {
        method: 'get',
        path: '/admin/user/:userId/info',
        params: { userId: 'not-an-object-id' },
        body: {},
      },
    ]

    for (const routeSpec of invalidUserRoutes) {
      const route = adminRoutes.find(
        item =>
          item.method === routeSpec.method && item.path === routeSpec.path
      )
      expect(route, routeSpec.path).toBeDefined()
      const error = await runHandler(
        route.handlers[1],
        makeRequest(admin._id, routeSpec.body, routeSpec.params),
        makeResponse()
      )
      expect(error, routeSpec.path).toBeInstanceOf(Error)
    }

    const invalidProjectRoutes = [
      {
        method: 'post',
        path: '/admin/project/:project_id/trash',
        params: { project_id: 'not-an-object-id' },
        body: { userId: 'not-an-object-id' },
      },
      {
        method: 'post',
        path: '/admin/project/:project_id/untrash',
        params: { project_id: 'not-an-object-id' },
        body: { userId: 'not-an-object-id' },
      },
      {
        method: 'delete',
        path: '/admin/project/:project_id',
        params: { project_id: 'not-an-object-id' },
        body: {},
      },
      {
        method: 'delete',
        path: '/admin/project/:project_id/purge',
        params: { project_id: 'not-an-object-id' },
        body: {},
      },
      {
        method: 'post',
        path: '/admin/project/:project_id/undelete',
        params: { project_id: 'not-an-object-id' },
        body: { userId: 'not-an-object-id' },
      },
    ]

    for (const routeSpec of invalidProjectRoutes) {
      const route = adminRoutes.find(
        item =>
          item.method === routeSpec.method && item.path === routeSpec.path
      )
      expect(route, routeSpec.path).toBeDefined()
      const error = await runHandler(
        route.handlers[1],
        makeRequest(admin._id, routeSpec.body, routeSpec.params),
        makeResponse()
      )
      expect(error, routeSpec.path).toBeInstanceOf(Error)
    }
  })

  it('routes strict suspend and resume updates through UserUpdater with an OAuth admin actor', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/update'
    )
    expect(route).toBeDefined()

    const suspendSpy = vi
      .spyOn(UserUpdater.promises, 'suspendUser')
      .mockResolvedValue()
    const suspendReq = makeRequest(
      admin._id,
      { suspended: true },
      { userId: target._id.toString() }
    )
    suspendReq.session = {}
    suspendReq.oauth_user = { _id: admin._id }
    const suspendRes = makeResponse()
    expect(await runGuard(route.handlers[0], suspendReq, suspendRes)).toBe('next')
    await runHandler(route.handlers[1], suspendReq, suspendRes)
    expect(suspendSpy).toHaveBeenCalledWith(target._id.toString(), {
      initiatorId: admin._id.toString(),
      ip: '192.0.2.42',
      info: { adminAction: true },
    })
    expect(suspendRes.body).toEqual({ suspended: true })
    suspendSpy.mockRestore()

    await User.updateOne({ _id: target._id }, { $set: { suspended: true } })
    const resumeSpy = vi
      .spyOn(UserUpdater.promises, 'unsuspendUser')
      .mockResolvedValue()
    const resumeReq = makeRequest(
      admin._id,
      { suspended: false },
      { userId: target._id.toString() }
    )
    resumeReq.session = {}
    resumeReq.oauth_user = { _id: admin._id }
    const resumeRes = makeResponse()
    expect(await runGuard(route.handlers[0], resumeReq, resumeRes)).toBe('next')
    await runHandler(route.handlers[1], resumeReq, resumeRes)
    expect(resumeSpy).toHaveBeenCalledWith(target._id.toString(), {
      initiatorId: admin._id.toString(),
      ip: '192.0.2.42',
      info: { adminAction: true },
    })
    expect(resumeRes.body).toEqual({ suspended: false })
    resumeSpy.mockRestore()

    const attempts = await UserAuditLogEntry.find({
      userId: target._id,
      initiatorId: admin._id,
      operation: { $in: ['admin-suspend-user-attempt', 'admin-unsuspend-user-attempt'] },
    }).lean()
    expect(attempts.map(entry => entry.operation).sort()).toEqual([
      'admin-suspend-user-attempt',
      'admin-unsuspend-user-attempt',
    ])
  })

  it('validates destructive project parameters and records admin trash events', async () => {
    const admin = await createUser(true)
    const owner = await createUser(false)
    const project = await createProject(owner._id, 'Admin audit target')
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/project/:project_id/trash'
    )
    expect(route).toBeDefined()

    const req = makeRequest(
      admin._id,
      { userId: owner._id.toString() },
      { project_id: project._id.toString() }
    )
    req.session = {}
    req.oauth_user = { _id: admin._id }
    const res = makeResponse()
    expect(await runGuard(route.handlers[0], req, res)).toBe('next')
    await runHandler(route.handlers[1], req, res)

    const updatedProject = await Project.findById(project._id).lean()
    expect(updatedProject.trashed.map(String)).toContain(owner._id.toString())
    const audit = await ProjectAuditLogEntry.findOne({
      projectId: project._id,
      initiatorId: admin._id,
      operation: 'project-trashed',
    }).lean()
    expect(audit).toBeTruthy()
    expect(audit.ipAddress).toBe('192.0.2.42')
    expect(audit.info.targetUserId).toBe(owner._id.toString())

    const untrashRoute = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/project/:project_id/untrash'
    )
    const untrashReq = makeRequest(
      admin._id,
      { userId: owner._id.toString() },
      { project_id: project._id.toString() }
    )
    untrashReq.session = {}
    untrashReq.oauth_user = { _id: admin._id }
    const untrashRes = makeResponse()
    expect(await runGuard(untrashRoute.handlers[0], untrashReq, untrashRes)).toBe('next')
    await runHandler(untrashRoute.handlers[1], untrashReq, untrashRes)
    const untrashedProject = await Project.findById(project._id).lean()
    expect(untrashedProject.trashed.map(String)).not.toContain(owner._id.toString())
    const untrashAudit = await ProjectAuditLogEntry.findOne({
      projectId: project._id,
      initiatorId: admin._id,
      operation: 'project-untrashed',
    }).lean()
    expect(untrashAudit).toBeTruthy()

    const invalidReq = makeRequest(
      admin._id,
      { userId: 'not-an-object-id' },
      { project_id: 'not-an-object-id' }
    )
    expect(
      await runHandler(route.handlers[1], invalidReq, makeResponse())
    ).toBeInstanceOf(Error)
    const unchanged = await Project.findById(project._id).lean()
    expect(unchanged.trashed.map(String)).not.toContain(owner._id.toString())
  })

  it('rejects malformed user ids and unknown update fields before mutating a user', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/update'
    )
    const invalidIdReq = makeRequest(
      admin._id,
      { isAdmin: true },
      { userId: 'not-an-object-id' }
    )
    expect(
      await runHandler(route.handlers[1], invalidIdReq, makeResponse())
    ).toBeInstanceOf(Error)

    const unknownFieldReq = makeRequest(
      admin._id,
      { isAdmin: true, isSuperAdmin: true },
      { userId: target._id.toString() }
    )
    expect(
      await runHandler(route.handlers[1], unknownFieldReq, makeResponse())
    ).toBeInstanceOf(Error)
    expect((await User.findById(target._id).lean()).isAdmin).toBe(false)
  })


  it('uses full email validation for admin updates and logs no email on service failure', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/update'
    )
    expect(route).toBeDefined()

    const changeEmailSpy = vi.spyOn(UserUpdater.promises, 'changeEmailAddress')

    const invalidReq = makeRequest(
      admin._id,
      { email: 'not@@example.invalid' },
      { userId: target._id.toString() }
    )
    const invalidRes = makeResponse()
    await runHandler(route.handlers[1], invalidReq, invalidRes)
    expect(invalidRes.statusCode).toBe(422)
    expect(changeEmailSpy).not.toHaveBeenCalled()
    expect((await User.findById(target._id).lean()).email).toBe(target.email)

    const validEmail = 'admin-change@example.org'
    changeEmailSpy.mockRejectedValueOnce(
      new Error(`mail transport failed for ${validEmail}`)
    )
    const failedReq = makeRequest(
      admin._id,
      { email: validEmail },
      { userId: target._id.toString() }
    )
    const failedRes = makeResponse()
    await runHandler(route.handlers[1], failedReq, failedRes)
    expect(changeEmailSpy).toHaveBeenCalledWith(
      target._id.toString(),
      validEmail,
      { initiatorId: admin._id.toString(), ipAddress: '192.0.2.42' }
    )
    expect(failedRes.statusCode).toBe(500)

    const loggedError = failedReq.logger.addFields.mock.calls
      .map(([fields]) => fields.err)
      .find(Boolean)
    const loggedErrorText = JSON.stringify(loggedError, (key, value) =>
      value instanceof Error
        ? {
            name: value.name,
            message: value.message,
            ...Object.fromEntries(Object.entries(value)),
          }
        : value
    )
    expect(loggedErrorText).not.toContain(validEmail)
    expect((await User.findById(target._id).lean()).email).toBe(target.email)
    changeEmailSpy.mockRestore()
  })


  it('rejects malformed public activation query parameters without a database lookup', async () => {
    const route = adminRoutes.find(
      item => item.method === 'get' && item.path === '/user/activate'
    )
    expect(route).toBeDefined()

    const invalidIdReq = {
      ...makeRequest(new ObjectId()),
      query: { user_id: 'not-an-object-id', token: 'valid-looking-token' },
    }
    const invalidIdRes = makeResponse()
    await runHandler(route.handlers[0], invalidIdReq, invalidIdRes)
    expect(invalidIdRes.statusCode).toBe(404)

    const invalidTokenReq = {
      ...makeRequest(new ObjectId()),
      query: { user_id: new ObjectId().toString(), token: ['not-a-string'] },
    }
    const invalidTokenRes = makeResponse()
    await runHandler(route.handlers[0], invalidTokenReq, invalidTokenRes)
    expect(invalidTokenRes.statusCode).toBe(404)
  })



  it('audits failed admin activation email attempts without recording email addresses', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/send-activation'
    )
    expect(route).toBeDefined()

    const tokenSpy = vi
      .spyOn(OneTimeTokenHandler.promises, 'getNewToken')
      .mockRejectedValueOnce(
        new Error(`activation failure for ${target.email}`)
      )
    const req = makeRequest(admin._id, {}, { userId: target._id.toString() })
    const res = makeResponse()
    await runHandler(route.handlers[1], req, res)

    expect(res.statusCode).toBe(422)
    const entry = await UserAuditLogEntry.findOne({
      userId: target._id,
      initiatorId: admin._id,
      operation: 'admin-send-activation-email-failed',
    }).lean()
    expect(entry?.info).toEqual({ errorName: 'Error' })
    const events = await UserAuditLogEntry.find({
      userId: target._id,
      initiatorId: admin._id,
    }).lean()
    expect(events.map(item => item.operation)).toContain(
      'admin-send-activation-email-attempt'
    )
    expect(JSON.stringify(events)).not.toContain(target.email)
    tokenSpy.mockRestore()
  })

  it('audits failed admin user purge attempts', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    await DeletedUser.create({
      user: target.toObject(),
      deleterData: {
        deletedUserId: target._id,
        deletedAt: new Date(),
      },
    })
    const route = adminRoutes.find(
      item =>
        item.method === 'delete' &&
        item.path === '/admin/user/:userId'
    )
    expect(route).toBeDefined()

    const expireSpy = vi
      .spyOn(UserDeleter.promises, 'expireDeletedUser')
      .mockRejectedValueOnce(new Error('synthetic purge failure'))
    const req = makeRequest(admin._id, {}, { userId: target._id.toString() })
    const res = makeResponse()
    await runHandler(route.handlers[1], req, res)

    expect(res.statusCode).toBe(422)
    const entries = await UserAuditLogEntry.find({
      userId: target._id,
      initiatorId: admin._id,
    }).lean()
    expect(entries.map(entry => entry.operation)).toEqual(
      expect.arrayContaining([
        'admin-purge-deleted-user-attempt',
        'admin-purge-deleted-user-failed',
      ])
    )
    expect(await DeletedUser.exists({ 'user._id': target._id })).toBeTruthy()
    expireSpy.mockRestore()
  })

  it('returns not found when restoring a user without a deleted-user record', async () => {
    const admin = await createUser(true)
    const missingUserId = new ObjectId()
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/restore'
    )
    expect(route).toBeDefined()

    const error = await runHandler(
      route.handlers[1],
      makeRequest(admin._id, {}, { userId: missingUserId.toString() }),
      makeResponse()
    )
    expect(error).toBeInstanceOf(Errors.UserNotFoundError)
    expect(await User.findById(missingUserId)).toBeNull()
  })

  it('refuses admin trash and restore requests for a non-owner without mutating data', async () => {
    const admin = await createUser(true)
    const owner = await createUser(false)
    const otherUser = await createUser(false)
    const project = await createProject(owner._id, 'Owner-isolated project')
    const trashRoute = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/project/:project_id/trash'
    )
    const deniedTrashReq = makeRequest(
      admin._id,
      { userId: otherUser._id.toString() },
      { project_id: project._id.toString() }
    )
    const deniedTrashRes = makeResponse()
    await runHandler(trashRoute.handlers[1], deniedTrashReq, deniedTrashRes)
    expect(deniedTrashRes.statusCode).toBe(403)
    expect(
      ((await Project.findById(project._id).lean()).trashed || []).map(String)
    ).not.toContain(otherUser._id.toString())

    const deletedProject = await createDeletedProject(owner._id, 'Deleted owner project', admin._id)
    const restoreRoute = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/project/:project_id/undelete'
    )
    const deniedRestoreReq = makeRequest(
      admin._id,
      { userId: otherUser._id.toString() },
      { project_id: deletedProject.deleterData.deletedProjectId.toString() }
    )
    const deniedRestoreRes = makeResponse()
    await runHandler(restoreRoute.handlers[1], deniedRestoreReq, deniedRestoreRes)
    expect(deniedRestoreRes.statusCode).toBe(403)
    expect(
      await DeletedProject.findOne({
        'deleterData.deletedProjectId': deletedProject.deleterData.deletedProjectId,
      })
    ).toBeTruthy()
    expect(await Project.findById(deletedProject.deleterData.deletedProjectId)).toBeNull()
  })


  it('blocks changes to email-based LDAP, OIDC and SAML identities', async () => {
    expect(
      canUpdateEmailForUser(
        {},
        ['ldap'],
        {}
      )
    ).toBe(false)

    expect(
      canUpdateEmailForUser(
        { thirdPartyIdentifiers: [{ providerId: 'oidc-email' }] },
        ['oidc'],
        { oidc: { providerId: 'oidc-email', attUserId: 'email' } }
      )
    ).toBe(false)

    expect(
      canUpdateEmailForUser(
        { samlIdentifiers: [{ providerId: '1' }] },
        ['saml'],
        { saml: { attUserId: 'mail', attEmail: 'mail' } }
      )
    ).toBe(false)

    expect(
      canUpdateEmailForUser(
        { samlIdentifiers: [{ providerId: '1' }] },
        ['saml'],
        { saml: { attUserId: 'persistent-id', attEmail: 'mail' } }
      )
    ).toBe(true)

    expect(
      canUpdateEmailForUser(
        { thirdPartyIdentifiers: [{ providerId: 'oidc-sub' }] },
        ['oidc'],
        { oidc: { providerId: 'oidc-sub', attUserId: 'sub' } }
      )
    ).toBe(true)
  })

  it('rejects admin email changes for an email-keyed SAML identity on the server', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const previousSamlSettings = Settings.saml
    Settings.saml = {
      ...(previousSamlSettings || {}),
      attUserId: 'mail',
      attEmail: 'mail',
    }
    await User.updateOne(
      { _id: target._id },
      { $set: { samlIdentifiers: [{ providerId: '1', externalUserId: 'stable-id' }] } }
    )
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/update'
    )
    const changeEmailSpy = vi.spyOn(UserUpdater.promises, 'changeEmailAddress')
    try {
      const req = makeRequest(
        admin._id,
        { email: 'new-identity@example.org' },
        { userId: target._id.toString() }
      )
      const res = makeResponse()
      await runHandler(route.handlers[1], req, res)
      expect(res.statusCode).toBe(403)
      expect(changeEmailSpy).not.toHaveBeenCalled()
      expect((await User.findById(target._id).lean()).email).toBe(target.email)
    } finally {
      changeEmailSpy.mockRestore()
      Settings.saml = previousSamlSettings
    }
  })

  it('enforces user self-protection and audits a permitted admin role change', async () => {
    const admin = await createUser(true)
    const target = await createUser(false)
    const route = adminRoutes.find(
      item =>
        item.method === 'post' &&
        item.path === '/admin/user/:userId/update'
    )
    expect(route).toBeDefined()

    const selfReq = makeRequest(
      admin._id,
      { isAdmin: false },
      { userId: admin._id.toString() }
    )
    const selfRes = makeResponse()
    expect(await runGuard(route.handlers[0], selfReq, selfRes)).toBe('next')
    await runHandler(route.handlers[1], selfReq, selfRes)
    expect(selfRes.statusCode).toBe(403)
    expect((await User.findById(admin._id).lean()).isAdmin).toBe(true)

    const updateReq = makeRequest(
      admin._id,
      { isAdmin: true },
      { userId: target._id.toString() }
    )
    const updateRes = makeResponse()
    expect(await runGuard(route.handlers[0], updateReq, updateRes)).toBe('next')
    await runHandler(route.handlers[1], updateReq, updateRes)

    expect(updateRes.body).toEqual({ isAdmin: true })
    expect((await User.findById(target._id).lean()).isAdmin).toBe(true)
    const audit = await UserAuditLogEntry.findOne({
      userId: target._id,
      initiatorId: admin._id,
      operation: 'admin-update-user',
    })
      .lean()
      .exec()
    expect(audit).toBeTruthy()
    expect(audit.ipAddress).toBe('192.0.2.42')
    expect(audit.info.changedFields).toContain('isAdmin')
  })
})
