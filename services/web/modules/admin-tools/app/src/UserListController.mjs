import Path from 'node:path'
import { fileURLToPath } from 'node:url'
import _ from 'lodash'
import crypto from 'crypto'
import Settings from '@overleaf/settings'
import logger from '@overleaf/logger'
import { User } from '../../../../app/src/models/User.mjs'
import { DeletedUser } from '../../../../app/src/models/DeletedUser.mjs'
import { DeletedProject } from '../../../../app/src/models/DeletedProject.mjs'
import { expressify, promiseMapWithLimit } from '@overleaf/promise-utils'
import SessionManager from '../../../../app/src/Features/Authentication/SessionManager.mjs'
import UserRegistrationHandler from '../../../../app/src/Features/User/UserRegistrationHandler.mjs'
import EmailHandler from '../../../../app/src/Features/Email/EmailHandler.mjs'
import OneTimeTokenHandler from '../../../../app/src/Features/Security/OneTimeTokenHandler.mjs'
import UserGetter from '../../../../app/src/Features/User/UserGetter.mjs'
import UserUpdater from '../../../../app/src/Features/User/UserUpdater.mjs'
import EmailHelper from '../../../../app/src/Features/Helpers/EmailHelper.mjs'
import { canUpdateEmailForUser } from './UserIdentityPolicy.mjs'
import UserDeleter from '../../../../app/src/Features/User/UserDeleter.mjs'
import UserSettingsHelper from '../../../../app/src/Features/Project/UserSettingsHelper.mjs'
import ProjectDeleter from '../../../../app/src/Features/Project/ProjectDeleter.mjs'
import OwnershipTransferHandler from '../../../../app/src/Features/Collaborators/OwnershipTransferHandler.mjs'
import HttpErrorHandler from '../../../../app/src/Features/Errors/HttpErrorHandler.mjs'
import ErrorController from '../../../../app/src/Features/Errors/ErrorController.mjs'
import Errors, { OError } from '../../../../app/src/Features/Errors/Errors.js'
import UserAuditLogHandler from '../../../../app/src/Features/User/UserAuditLogHandler.mjs'
import { db } from '../../../../app/src/infrastructure/mongodb.mjs'
import { parseReq, z, zz } from '../../../../app/src/infrastructure/Validation.mjs'

const __dirname = Path.dirname(fileURLToPath(import.meta.url))

const userListRequestSchema = z.object({
  body: z.strictObject({
    filters: z
      .strictObject({
        all: z.boolean().optional(),
        admin: z.boolean().optional(),
        inactive: z.boolean().optional(),
        suspended: z.boolean().optional(),
        deleted: z.boolean().optional(),
        local: z.boolean().optional(),
        saml: z.boolean().optional(),
        oidc: z.boolean().optional(),
        ldap: z.boolean().optional(),
        search: z.string().max(256).optional(),
      })
      .optional(),
    sort: z
      .strictObject({
        by: z
          .enum([
            'lastLoggedIn',
            'lastActive',
            'signUpDate',
            'deletedAt',
            'email',
            'name',
          ])
          .optional(),
        order: z.enum(['asc', 'desc']).optional(),
      })
      .optional(),
    page: z
      .strictObject({
        size: z.number().int().min(1).max(100).optional(),
        lastId: z.string().optional(),
      })
      .optional(),
  }),
})

const createUserRequestSchema = z.object({
  body: z.strictObject({
    email: z.string().trim().min(1).max(128),
    first_name: z.string().trim().max(128).optional(),
    last_name: z.string().trim().max(128).optional(),
    isAdmin: z.boolean().default(false),
    isExternal: z.boolean().default(false),
  }),
})

const userIdParamsSchema = z.object({
  params: z.object({ userId: zz.coercedObjectId() }),
})

const deleteUserRequestSchema = z.object({
  params: z.object({ userId: zz.coercedObjectId() }),
  body: z.strictObject({
    sendEmail: z.boolean().default(false),
    toUserId: z.union([zz.coercedObjectId(), z.null()]).default(null),
  }),
})

const updateUserRequestSchema = z.object({
  params: z.object({ userId: zz.coercedObjectId() }),
  body: z
    .strictObject({
      email: z.string().max(254).optional(),
      firstName: z.string().max(255).optional(),
      lastName: z.string().max(255).optional(),
      isAdmin: z.boolean().optional(),
      // The existing admin UI sends this field for suspend/resume actions.
      suspended: z.boolean().optional(),
    })
    .refine(fields => Object.keys(fields).length > 0, {
      message: 'At least one user field must be provided',
    })
    .refine(
      fields =>
        !Object.hasOwn(fields, 'suspended') || Object.keys(fields).length === 1,
      { message: 'Suspension must be updated as a separate admin action' }
    ),
})

function getAdminActorId(req) {
  return (
    SessionManager.getLoggedInUserId(req.session || {})?.toString() ||
    req.oauth_user?._id?.toString() ||
    null
  )
}

function requireAdminActor(req, res) {
  const actorUserId = getAdminActorId(req)
  if (!actorUserId) {
    HttpErrorHandler.forbidden(req, res)
    return null
  }
  return actorUserId
}

const externalAuth = process.env.EXTERNAL_AUTH ?
                     process.env.EXTERNAL_AUTH.split(/\s+/).filter(m => m && m !== 'none') : []
const availableAuthMethods = ['local', ...externalAuth]

const userIsAdminUpdatedOnLogin = Object.fromEntries(
  availableAuthMethods.map(m => [
    m,
    Boolean(Settings[m]?.attAdmin) && Boolean(Settings[m]?.valAdmin)
  ])
)
const userDetailsUpdatedOnLogin = Object.fromEntries(
  availableAuthMethods.map(m => [
    m,
    Boolean(Settings[m]?.updateUserDetailsOnLogin)
  ])
)

async function _sendActivationEmail(idString) {
  const user = await User.findById(idString, { email: 1, _id: 0 }).lean()
  if (!user) {
    throw new OError('User does not exist, cannot send activation email', { userId: idString })
  }
  const ONE_WEEK = 7 * 24 * 60 * 60 // seconds
  const token = await OneTimeTokenHandler.promises.getNewToken(
    'password',
    { user_id: idString, email: user.email },
    { expiresIn: ONE_WEEK }
  )
  const setNewPasswordUrl = `${Settings.siteUrl}/user/activate?token=${token}&user_id=${idString}`
  await EmailHandler.promises.sendEmail('registered', { to: user.email, setNewPasswordUrl })
    .catch(error => {
      throw new OError('Failed to send activation email', {
        errorName: error?.name || 'Error',
      })
    })
  return
}

function cleanupSession(req) {
  // cleanup redirects at the end of the redirect chain
  delete req.session.postCheckoutRedirect
  delete req.session.postLoginRedirect
  delete req.session.postOnboardingRedirect
}

async function manageUsersPage(req, res, next) {
  cleanupSession(req)

  const userId = SessionManager.getLoggedInUserId(req.session)
  const user = await User.findById(userId, 'ace signUpDate')

  const userSettings = await UserSettingsHelper.buildUserSettings(
    req,
    res,
    user
  )

  res.render(Path.resolve(__dirname, '../views/manage-users-react'), {
    title: 'Manage Users',
    userSettings,
    initialTheme: UserSettingsHelper.getInitialTheme(userSettings.overallTheme),
    availableAuthMethods,
    userDetailsUpdatedOnLogin,
    userIsAdminUpdatedOnLogin,
  })
}

async function registerNewUser(req, res, next) {
  const { body } = parseReq(req, createUserRequestSchema)
  const actorUserId = requireAdminActor(req, res)
  if (!actorUserId) return

  const { email, isExternal, isAdmin } = body
  const registrationData = {
    ...body,
    password: crypto.randomBytes(32).toString('hex'),
    analyticsId: crypto.randomUUID(),
  }
  delete registrationData.isExternal

 let user
 let emailIsNotSent = false
  try {
    user = await UserRegistrationHandler.promises.registerNewUser(registrationData)
  } catch (err) {
    if (err.message == 'EmailAlreadyRegistered') {
      return HttpErrorHandler.conflict(req, res, 'email_already_registered')
    }
    if (err.message === 'InvalidEmailError') {
      return HttpErrorHandler.unprocessableEntity(req, res, 'email_address_is_invalid')
    }
    if (err.message === 'InvalidPasswordError') {
      return HttpErrorHandler.unprocessableEntity(req, res, 'try_again')
    }
    throw new OError('error user registration', {
      errorName: err?.name || 'Error',
    })
  }

  try {
    const reversedHostname = user.email
      .split('@')[1]
      .split('')
      .reverse()
      .join('')
    const update = {
      $set: { isAdmin, emails: [{ email, reversedHostname, confirmedAt: Date.now() }] },
    }
    if (isExternal) {
      update.$unset = { hashedPassword: "" }
    }
    await User.updateOne({ _id: user._id }, update).exec()

    if (!isExternal) {
      try {
        await _sendActivationEmail(user._id.toString())
      } catch (error) {
        logger.warn(
          { errorName: error?.name || 'Error' },
          'failed to send activation email after admin registration'
        )
        emailIsNotSent = true
      }
    }
  } catch (err) {
    throw new OError('error finishing user registration', {
      errorName: err?.name || 'Error',
    })
  }

  const authMethods = isExternal ? [] : ['local']
  const { id, first_name, last_name, signUpDate } = user
  const newUser = { id, email, firstName: first_name, lastName: last_name, isAdmin, signUpDate, inactive: true, deleted: false, authMethods }
  await UserAuditLogHandler.promises.addEntry(
    user._id,
    'admin-create-user',
    actorUserId,
    req.ip,
    { isAdmin: Boolean(isAdmin), isExternal: Boolean(isExternal) }
  )
  res.json({ user: newUser, emailIsNotSent })
}

async function sendActivationEmail(req, res, next) {
  const { params } = parseReq(req, userIdParamsSchema)
  const actorUserId = requireAdminActor(req, res)
  if (!actorUserId) return
  const userId = params.userId.toString()
  if (!(await User.exists({ _id: userId }))) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }
  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-send-activation-email-attempt',
    actorUserId,
    req.ip,
    {}
  )
  try {
    await _sendActivationEmail(userId)
  } catch (err) {
    await UserAuditLogHandler.promises.addEntry(
      userId,
      'admin-send-activation-email-failed',
      actorUserId,
      req.ip,
      { errorName: err?.name || 'Error' }
    ).catch(auditError => {
      logger.warn(
        { userId, errorName: auditError?.name || 'Error' },
        'failed to record admin activation email failure audit event'
      )
    })
    logger.warn(
      { errorName: err?.name || 'Error' },
      'failed to send admin activation email'
    )
    return HttpErrorHandler.unprocessableEntity(req, res, 'Error sending activation email. Please check your SMTP configuration.')
  }
  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-send-activation-email',
    actorUserId,
    req.ip,
    {}
  )
  res.sendStatus(200)
}

async function getUsersJson(req, res) {
  const { body } = parseReq(req, userListRequestSchema)
  const { filters, page, sort } = body
  const usersPage = await _getUsers(filters, sort, page)
  res.json(usersPage)
}


async function activateAccountPage(req, res, next) {
  // An 'activation' is actually just a password reset on an account that
  // was set with a random password originally.
  if (req.query.user_id == null || req.query.token == null) {
    return ErrorController.notFound(req, res)
  }

  if (typeof req.query.user_id !== 'string') {
    return ErrorController.forbidden(req, res)
  }
  if (
    !/^[a-f0-9]{24}$/i.test(req.query.user_id) ||
    typeof req.query.token !== 'string' ||
    req.query.token.length === 0 ||
    req.query.token.length > 1024
  ) {
    return ErrorController.notFound(req, res)
  }

  const user = await UserGetter.promises.getUser(req.query.user_id, {
    email: 1,
  })

  if (!user) {
    return ErrorController.notFound(req, res)
  }

  req.session.doLoginAfterPasswordReset = true

  res.render(Path.resolve(__dirname, '../views/activate'), {
    title: 'activate_account',
    email: user.email,
    token: req.query.token,
  })
}

async function _getUsers(
  filters = {},
  sort = { by: 'name', order: 'asc' },
  page = { size: 20 }
) {
  const projection = {
    _id: 1,
    email: 1,
    first_name: 1,
    last_name: 1,
    lastActive: 1,
    lastLoggedIn: 1,
    signUpDate: 1,
    loginCount: 1,
    isAdmin: 1,
    hashedPassword: 1,
    samlIdentifiers: 1,
    thirdPartyIdentifiers: 1,
    suspended: 1,
  }
  const projectionDeleted = {};
  for (const key of Object.keys(projection)) {
    projectionDeleted[key] = `$user.${key}`
  }
  projectionDeleted.deletedAt = '$deleterData.deletedAt'

  const activeUsers = await UserGetter.promises.getUsers({}, projection)
  const deletedUsers = await DeletedUser.aggregate([
    { $match: { user: { $type: 'object' } } },
    { $project: projectionDeleted },
  ])

  const allUsers = [...activeUsers, ...deletedUsers]

  const formattedUsers = _formatUsers(allUsers)
  const filteredUsers = _applyFilters(formattedUsers, filters)
  const users = _sortAndPaginate(filteredUsers, sort, page)

  return {
    totalSize: filteredUsers.length,
    users,
  }
}

function _formatUsers(users) {
  const formattedUsers = []
  const yearAgo = new Date()
  yearAgo.setFullYear(yearAgo.getFullYear() - 1)

  for (const user of users) {
    formattedUsers.push(
      _formatUserInfo(user, yearAgo)
    )
  }

  return formattedUsers
}

function _applyFilters(users, filters) {
  if (!_hasActiveFilter(filters)) {
    return users
  }
  return users.filter(user => _matchesFilters(user, filters))
}

function _sortAndPaginate(users, sort, page) {
  if (
    (sort.by && !['lastLoggedIn', 'lastActive', 'signUpDate', 'email', 'name', 'deletedAt'].includes(sort.by)) ||
    (sort.order && !['asc', 'desc'].includes(sort.order))
  ) {
    throw new OError('Invalid sorting criteria', { sort })
  }

  const LAST = '\uffff'
  const sortedUsers =
    sort.by === 'name'
      ? [...users].sort((a, b) =>
          (a.lastName ?? LAST).localeCompare(b.lastName ?? LAST, undefined, { sensitivity: 'base' }) ||
          (a.firstName ?? LAST).localeCompare(b.firstName ?? LAST, undefined, { sensitivity: 'base' }) ||
          (a.email ?? LAST).localeCompare(b.email ?? LAST, undefined, { sensitivity: 'base' })
        )
      : _.orderBy(
          users,
          [u => {
            const key = sort.by || 'signUpDate'
            const value = u[key]
            return typeof value === 'string' ? (value ?? LAST).toLowerCase() : value
          }],
          [sort.order || 'desc']
        )
  return sortedUsers
}

function _formatUserInfo(user, maxDate) {
  let authMethods = []
  if (availableAuthMethods.includes('local') && user.hashedPassword) authMethods.push('local')
  if (availableAuthMethods.includes('saml') && user.samlIdentifiers?.length) authMethods.push('saml')
  if (availableAuthMethods.includes('oidc') && user.thirdPartyIdentifiers?.length) authMethods.push('oidc')
// If none of the above, mark as LDAP
  if (availableAuthMethods.includes('ldap') && authMethods.length === 0 && user.loginCount !== 0) authMethods.push('ldap')

// if not all user's authentications methods update a property on login, allow admin to update that property
  const allowUpdateDetails = authMethods.length === 0 || !authMethods.every(m => userDetailsUpdatedOnLogin[m])
  const allowUpdateIsAdmin = authMethods.length === 0 || !authMethods.every(m => userIsAdminUpdatedOnLogin[m])

  return {
    id: user._id.toString(),
    email: user.email,
    firstName: user.first_name,
    lastName: user.last_name,
    isAdmin: user.isAdmin,
    loginCount: user.loginCount,
    signUpDate: user.signUpDate,
    lastActive: user.lastActive,
    lastLoggedIn: user.lastLoggedIn,
    authMethods,
    allowUpdateDetails,
    allowUpdateIsAdmin,
    allowUpdateEmail: canUpdateEmailForUser(user, authMethods, Settings),
    ...(user.suspended && { suspended: user.suspended }),
    inactive: !user.lastActive || user.lastActive < maxDate,
    ...(user.deletedAt && { deletedAt: user.deletedAt }),
    deleted: Boolean(user.deletedAt),
  }
}

function _matchesFilters(user, filters) {
  if (
    filters.search?.length &&
    user.email.toLowerCase().indexOf(filters.search.toLowerCase()) === -1 &&
    user.firstName?.toLowerCase().indexOf(filters.search.toLowerCase()) === -1 &&
    user.lastName?.toLowerCase().indexOf(filters.search.toLowerCase()) === -1
  ) { return false }
  // Deleted users only match the 'deleted' filter
  if (user.deleted) return Boolean(filters.deleted)
  if (filters.all) return true
  if (filters.admin) return user.isAdmin
  if (filters.inactive && !user.inactive) return false
  if (filters.suspended && !user.suspended) return false
  for (const method of availableAuthMethods) {
    if (filters[method] && !user.authMethods.includes(method)) {
      return false
    }
  }
  return true
}

function _hasActiveFilter(filters) {
  return Boolean(
    filters.deleted ||
    filters.all ||
    filters.admin ||
    filters.inactive ||
    filters.suspended ||
    filters.local ||
    filters.saml ||
    filters.oidc ||
    filters.ldap ||
    filters.search?.length
  )
}

async function deleteUser(req, res, next) {
  const { params, body } = parseReq(req, deleteUserRequestSchema)
  const deleterUserId = requireAdminActor(req, res)
  if (!deleterUserId) return
  const userId = params.userId.toString()
  const toUserId = body.toUserId?.toString() ?? null
  const { sendEmail } = body

  if (userId === deleterUserId || toUserId === userId) {
    return HttpErrorHandler.forbidden(req, res)
  }
  if (!(await User.exists({ _id: userId }))) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }

  logger.debug({ deleterUserId, userId }, 'admin is trying to delete user account')

  if (toUserId) {
    try {
      await OwnershipTransferHandler.promises.transferAllProjectsToUser({
        fromUserId: userId,
        toUserId,
        ipAddress: req.ip,
        sessionUserId: deleterUserId,
      })
    } catch (err) {
      logger.warn(
        { userId, toUserId, errorName: err?.name || 'Error' },
        'failed to transfer projects before admin user deletion'
      )
      await UserAuditLogHandler.promises.addEntry(
        userId,
        'admin-delete-user-transfer-failed',
        deleterUserId,
        req.ip,
        { transferTargetId: toUserId }
      )
      const message = 'Failed to transfer projects ownership'
      return HttpErrorHandler.unprocessableEntity(req, res, message)
    }
  }

  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-delete-user-attempt',
    deleterUserId,
    req.ip,
    { transferTargetId: toUserId, sendEmail: Boolean(sendEmail) }
  )
  try {
    await UserDeleter.promises.deleteUser(userId, {
      deleterUser: { '_id': deleterUserId },
      ipAddress: req.ip,
      skipEmail: !sendEmail,
    })
  } catch (err) {
    logger.warn(
      { deleterUserId, userId, errorName: err?.name || 'Error' },
      'admin user deletion failed'
    )
    await UserAuditLogHandler.promises.addEntry(
      userId,
      'admin-delete-user-failed',
      deleterUserId,
      req.ip,
      { transferTargetId: toUserId }
    )
    if (toUserId) {
      try { // failed to delete user, try to transfer all projects back
        await OwnershipTransferHandler.promises.transferAllProjectsToUser({
          toUserId,
          fromUserId: userId,
          ipAddress: req.ip,
          sessionUserId: deleterUserId,
        })
      } catch (e) {
        logger.warn(
          { toUserId, userId, errorName: e?.name || 'Error' },
          'failed to roll back project ownership transfer after admin user deletion failure'
        )
      }
    }
    const message = 'Something went wrong. Does the account still exist?'
    return HttpErrorHandler.unprocessableEntity(req, res, message)
  }

  const deletedUser = await DeletedUser.findOne(
    { 'user._id': userId }, { 'deleterData.deletedAt': 1 }
  ).lean()

  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-delete-user-completed',
    deleterUserId,
    req.ip,
    {
      transferTargetId: toUserId,
      sendEmail: Boolean(sendEmail),
    }
  )
  res.json({ deletedAt: deletedUser.deleterData.deletedAt })
}

async function purgeDeletedUser(req, res, next) {
  const { params } = parseReq(req, userIdParamsSchema)
  const deleterUserId = requireAdminActor(req, res)
  if (!deleterUserId) return
  const userId = params.userId.toString()
  if (!(await DeletedUser.exists({ 'deleterData.deletedUserId': userId }))) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }

  logger.debug({ deleterUserId, userId }, 'admin is trying to purge deleted user account')
  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-purge-deleted-user-attempt',
    deleterUserId,
    req.ip,
    {}
  )
  try {
    await UserDeleter.promises.expireDeletedUser(userId)
  } catch (err) {
    await UserAuditLogHandler.promises.addEntry(
      userId,
      'admin-purge-deleted-user-failed',
      deleterUserId,
      req.ip,
      { errorName: err?.name || 'Error' }
    ).catch(auditError => {
      logger.warn(
        { userId, errorName: auditError?.name || 'Error' },
        'failed to record admin purge failure audit event'
      )
    })
    logger.warn(
      { deleterUserId, userId, errorName: err?.name || 'Error' },
      'admin purge of deleted user failed'
    )
    const message = 'Something went wrong. The user is already deleted?'
    return HttpErrorHandler.unprocessableEntity(req, res, message)
  }
  await UserAuditLogHandler.promises.addEntry(
    userId,
    'admin-purge-deleted-user',
    deleterUserId,
    req.ip,
    { piiRedacted: true }
  )
  res.sendStatus(200)
}

async function restoreDeletedUser(req, res, next) {
  const { params } = parseReq(req, userIdParamsSchema)
  const restorerId = requireAdminActor(req, res)
  if (!restorerId) return
  const userId = params.userId.toString()

  logger.debug({ restorerId, userId }, 'admin is trying to restore deleted user')

  const deletedEntry = await DeletedUser.findOne({ 'user._id': userId }).lean()
  const userData = deletedEntry?.user
  if (!userData) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }

  try {
    const exists = await User.findOne({ email: userData.email }, { _id: 1 }).lean()
    if (exists) {
      const message = req.i18n.translate('email_already_registered')
      return HttpErrorHandler.conflict(req, res, message)
    }

    userData.suspended = false
    // Keep an immutable attempt record in case restoration fails part-way
    // through the multi-system project restoration that follows.
    await UserAuditLogHandler.promises.addEntry(
      userData._id,
      'admin-restore-user-attempt',
      restorerId,
      req.ip,
      {}
    )
    await User.create(userData)
    await DeletedUser.deleteOne({ "user._id": userId })

  } catch (err) {
    const message = req.i18n.translate('generic_something_went_wrong')
    return HttpErrorHandler.legacyInternal(
      req, res, message,
      new OError('problem restoring deleted user', {
        userId,
        errorName: err?.name || 'Error',
      })
    )
  }

  let projectRestoreFailed = false
  try {
    const projects = await DeletedProject.find({ "project.owner_ref": userId }).exec()
    logger.info(
      { userId, projectCount: projects.length },
      'found user projects to restore'
    )
    await promiseMapWithLimit(5, projects, project =>
      ProjectDeleter.promises.undeleteProject(project.deleterData.deletedProjectId, { suffix: "" }))
  } catch (err) {
    projectRestoreFailed = true
    logger.info(
      { userId, errorName: err?.name || 'Error' },
      'failed to restore one or more user projects'
    )
    await UserAuditLogHandler.promises.addEntry(
      userData._id,
      'admin-restore-user-projects-failed',
      restorerId,
      req.ip,
      { errorName: err.name || 'Error' }
    ).catch(auditError => {
      logger.warn(
        { userId, errorName: auditError?.name || 'Error' },
        'failed to record project restore failure audit event'
      )
    })
  }

  await UserAuditLogHandler.promises.addEntry(
    userData._id,
    projectRestoreFailed ? 'admin-restore-user-partial' : 'admin-restore-user',
    restorerId,
    req.ip,
    { projectsRestored: !projectRestoreFailed }
  )

  return res.json({
    restoredId: userData._id.toString(),
    email: userData.email,
  })
}

async function updateUser(req, res, next) {
  const { params, body } = parseReq(req, updateUserRequestSchema)
  const userId = params.userId.toString()
  const actorUserId = requireAdminActor(req, res)
  if (!actorUserId) return
  req.logger?.addFields({ actorUserId })

  if (Object.hasOwn(body, 'suspended')) {
    const currentUser = await User.findById(userId, { suspended: 1 }).lean().exec()
    if (!currentUser) {
      throw new Errors.UserNotFoundError({ info: { userId } })
    }
    const requestedSuspended = body.suspended
    if (Boolean(currentUser.suspended) !== requestedSuspended) {
      await UserAuditLogHandler.promises.addEntry(
        userId,
        requestedSuspended
          ? 'admin-suspend-user-attempt'
          : 'admin-unsuspend-user-attempt',
        actorUserId,
        req.ip,
        {}
      )
      const auditLog = {
        initiatorId: actorUserId,
        ip: req.ip,
        info: { adminAction: true },
      }
      if (requestedSuspended) {
        await UserUpdater.promises.suspendUser(userId, auditLog)
      } else {
        await UserUpdater.promises.unsuspendUser(userId, auditLog)
      }
    }
    return res.json({ suspended: requestedSuspended })
  }

  const updatesInput = { ...body }
  if ('firstName' in updatesInput) {
    updatesInput.first_name = updatesInput.firstName
    delete updatesInput.firstName
  }
  if ('lastName' in updatesInput) {
    updatesInput.last_name = updatesInput.lastName
    delete updatesInput.lastName
  }

  const projection = Object.fromEntries(
    [
      ...new Set([
        '_id',
        'email',
        'isAdmin',
        'hashedPassword',
        'samlIdentifiers',
        'thirdPartyIdentifiers',
        'loginCount',
        'first_name',
        'last_name',
        ...Object.keys(updatesInput),
      ]),
    ].map(key => [key, 1])
  )
  const user = await User.findById(userId, projection).exec()

  if (!user) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }

  // UI restrictions are not authorization controls. Enforce the external
  // identity-provider policy and prevent self-promotion on the server.
  const currentUserInfo = _formatUserInfo(user, new Date(0))
  const isEditingAdminFlag = Object.hasOwn(updatesInput, 'isAdmin')
  const isEditingName =
    Object.hasOwn(updatesInput, 'first_name') ||
    Object.hasOwn(updatesInput, 'last_name')
  if (
    (isEditingAdminFlag &&
      (userId === actorUserId?.toString() || !currentUserInfo.allowUpdateIsAdmin)) ||
    (isEditingName && !currentUserInfo.allowUpdateDetails)
  ) {
    return HttpErrorHandler.forbidden(req, res)
  }

  let emailIsUpdated = false
  const requestedEmail = updatesInput.email
  const newEmail = requestedEmail == null ? null : EmailHelper.parseEmail(requestedEmail)
  if (requestedEmail != null && newEmail == null) {
    const message = req.i18n.translate('email_address_is_invalid')
    return HttpErrorHandler.unprocessableEntity(req, res, message)
  }
  if (newEmail != null && newEmail !== user.email) { // email is updated
    if (!currentUserInfo.allowUpdateEmail) {
      return HttpErrorHandler.forbidden(req, res)
    }
    const auditLog = { initiatorId: actorUserId, ipAddress: req.ip }

    try {
      await UserUpdater.promises.changeEmailAddress(userId, newEmail, auditLog)
      emailIsUpdated = true
    } catch (err) {
      if (err instanceof Errors.EmailExistsError) {
        const message = req.i18n.translate('email_already_registered')
        return HttpErrorHandler.conflict(req, res, message)
      } else {
        const message = req.i18n.translate('problem_changing_email_address')
        return HttpErrorHandler.legacyInternal(
          req, res, message,
          new OError('problem changing email address', {
            userId,
            errorName: err?.name || 'Error',
          })
        )
      }
    }
    if (userId == actorUserId) {
      SessionManager.setInSessionUser(req.session, { email: newEmail })
    }
  }

  const update = {}

  for (let [key, value] of Object.entries(updatesInput)) {
    if (key === 'email') continue

    const newValue = typeof value === 'string' ? value.trim() : value
    if (newValue === user[key]) continue

    update[key] = newValue
  }

  if (Object.keys(update).length > 0) {
    await UserAuditLogHandler.promises.addEntry(
      user._id,
      'admin-update-user-attempt',
      actorUserId,
      req.ip,
      { changedFields: Object.keys(update) }
    )
    Object.assign(user, update)
    try {
      await user.save()
    } catch {
      throw new OError('problem updating user settings', { userId })
    }

    await UserAuditLogHandler.promises.addEntry(
      user._id,
      'admin-update-user',
      actorUserId,
      req.ip,
      { changedFields: Object.keys(update) }
    )
  }

  if (userId == actorUserId) {
    const sessionUpdate = {}
    if (update.first_name != null) sessionUpdate.first_name = update.first_name
    if (update.last_name != null) sessionUpdate.last_name = update.last_name
    SessionManager.setInSessionUser(req.session, sessionUpdate)
  }

  if (emailIsUpdated) update.email = newEmail

  if (update.first_name != null) {
    update.firstName = update.first_name
    delete update.first_name
  }
  if (update.last_name != null) {
    update.lastName = update.last_name
    delete update.last_name
  }

  return res.json(update)
}

async function _getActivationLink(userId) {
  try {
    const tokenDoc = await db.tokens.findOne({
      use: 'password',
      'data.user_id': userId,
      expiresAt: { $gt: new Date() },
      usedAt: { $exists: false },
      peekCount: { $not: { $gte: OneTimeTokenHandler.MAX_PEEKS } },
    })
    if (!tokenDoc) {
      return null
    }
    return `${Settings.siteUrl}/user/activate?token=${tokenDoc.token}&user_id=${userId}`
  } catch (err) {
    logger.warn(
      { userId, errorName: err?.name || 'Error' },
      'failed to get activation link'
    )
    return null
  }
}

async function getAdditionalUserInfo(req, res, next) {
  const { params } = parseReq(req, userIdParamsSchema)
  const userId = params.userId.toString()
  if (!(await User.exists({ _id: userId }))) {
    throw new Errors.UserNotFoundError({ info: { userId } })
  }
  const activationLink = await _getActivationLink(userId)
  res.json({ activationLink })
}

export default {
  manageUsersPage: expressify(manageUsersPage),
  getUsersJson: expressify(getUsersJson),
  getAdditionalUserInfo: expressify(getAdditionalUserInfo),
  registerNewUser: expressify(registerNewUser),
  activateAccountPage: expressify(activateAccountPage),
  sendActivationEmail: expressify(sendActivationEmail),
  deleteUser: expressify(deleteUser),
  restoreDeletedUser: expressify(restoreDeletedUser),
  purgeDeletedUser: expressify(purgeDeletedUser),
  updateUser: expressify(updateUser),
}
