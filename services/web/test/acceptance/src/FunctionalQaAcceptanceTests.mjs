import { expect } from 'chai'
import UserHelper from './helpers/User.mjs'

const User = UserHelper.promises

describe('Functional QA multi-user project access', function () {
  let owner
  let collaborator
  let stranger
  let projectId
  let rootFolderId

  beforeEach(async function () {
    this.timeout(60000)
    owner = new User()
    collaborator = new User()
    stranger = new User()

    await owner.login()
    await collaborator.login()
    await stranger.login()

    projectId = await owner.createProject('synthetic QA collaboration project')
    const project = await owner.getProject(projectId)
    rootFolderId = project.rootFolder[0]._id.toString()
    await owner.createDocInProject(projectId, rootFolderId, 'private-owner-doc.tex')
  })

  afterEach(async function () {
    const users = [owner, collaborator, stranger].filter(Boolean)
    await Promise.all(users.map(user => user.fullDeleteUser(user.email)))
  })

  it('enforces private, read-only, and read-write project access', async function () {
    let strangerOpenError
    try {
      await stranger.openProject(projectId)
    } catch (error) {
      strangerOpenError = error
    }
    expect(strangerOpenError, 'private project access must be denied').to.exist
    expect(strangerOpenError.message).to.match(/status=(403|404)\b/)

    await owner.addUserToProject(projectId, collaborator, 'readOnly')
    await collaborator.openProject(projectId)

    const deniedWrite = await collaborator.doRequest('POST', {
      url: `/project/${projectId}/doc`,
      json: {
        name: 'must-not-be-created.tex',
        parent_folder_id: rootFolderId,
      },
    })
    expect(deniedWrite.response.statusCode).to.equal(403)

    await owner.setCollaboratorInfo(projectId, collaborator._id, {
      privilegeLevel: 'readAndWrite',
    })

    const allowedWrite = await collaborator.doRequest('POST', {
      url: `/project/${projectId}/doc`,
      json: {
        name: 'collaborator-write.tex',
        parent_folder_id: rootFolderId,
      },
    })
    expect(allowedWrite.response.statusCode).to.equal(200)
    expect(allowedWrite.body._id).to.exist

    let membershipUpdateError
    try {
      await collaborator.setCollaboratorInfo(projectId, collaborator._id, {
        privilegeLevel: 'readOnly',
      })
    } catch (error) {
      membershipUpdateError = error
    }
    expect(membershipUpdateError, 'collaborator membership management must be denied').to.exist
    expect(membershipUpdateError.message).to.match(/status=(403|404)\b/)
  })
})
