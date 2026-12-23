import { expect } from 'chai'

import redis from '@overleaf/redis-wrapper'
import settings from '@overleaf/settings'
import RealTimeClient from './helpers/RealTimeClient.js'
import MockWebServer from './helpers/MockWebServer.js'
import FixturesManager from './helpers/FixturesManager.js'

const pubsub = redis.createClient(settings.redis.pubsub)
const documentUpdater = redis.createClient(settings.redis.documentupdater)
const pendingUpdateListKeys = Array.from({ length: 10 }, (_, index) =>
  index === 0 ? 'pending-updates-list' : `pending-updates-list-${index}`
)

function joinDoc(client, docId) {
  return new Promise((resolve, reject) => {
    client.emit('joinDoc', docId, (error, ...response) => {
      if (error) {
        reject(error)
      } else {
        resolve(response)
      }
    })
  })
}

function waitForEvent(client, eventName, timeoutMs = 3000) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      client.off(eventName, onEvent)
      reject(new Error(`Timed out waiting for ${eventName}`))
    }, timeoutMs)

    const onEvent = payload => {
      clearTimeout(timeout)
      resolve(payload)
    }

    client.once(eventName, onEvent)
  })
}

function emitUpdate(client, docId, update) {
  return new Promise((resolve, reject) => {
    client.emit('applyOtUpdate', docId, update, error => {
      if (error) {
        reject(error)
      } else {
        resolve()
      }
    })
  })
}

function readPendingUpdates(key) {
  return new Promise((resolve, reject) => {
    documentUpdater.lrange(key, 0, -1, (error, updates) => {
      if (error) reject(error)
      else resolve(updates)
    })
  })
}

function publishEditorEvent(channel, message) {
  return new Promise((resolve, reject) => {
    pubsub.publish(channel, JSON.stringify(message), error => {
      if (error) reject(error)
      else resolve()
    })
  })
}

async function cleanPendingUpdateKeys(projectId, docId) {
  const keys = [
    settings.redis.documentupdater.key_schema.pendingProjectUpdates({
      project_id: projectId,
    }),
    'DocsWithPendingUpdates',
    `${projectId}:${docId}`,
  ]
  await Promise.all(
    keys.map(
      key =>
        new Promise((resolve, reject) => {
          documentUpdater.del(key, error => {
            if (error) reject(error)
            else resolve()
          })
        })
    )
  )

  await Promise.all(
    pendingUpdateListKeys.map(async key => {
      const entries = await new Promise((resolve, reject) => {
        documentUpdater.lrange(key, 0, -1, (error, result) => {
          if (error) reject(error)
          else resolve(result)
        })
      })
      if (entries.includes(projectId)) {
        await new Promise((resolve, reject) => {
          documentUpdater.lrem(key, 0, projectId, error => {
            if (error) reject(error)
            else resolve()
          })
        })
      }
    })
  )
}

describe('two-user QA collaboration over WebSocket', function () {
  let projectId
  let docId
  let ownerClient
  let collaboratorClient
  let collaboratorId

  beforeEach(async function () {
    this.timeout(30000)
    const project = await new Promise((resolve, reject) => {
      FixturesManager.setUpProject(
        { privilegeLevel: 'owner', project: { name: 'Synthetic two-user QA' } },
        (error, details) => {
          if (error) reject(error)
          else resolve(details)
        }
      )
    })

    projectId = project.project_id
    collaboratorId = FixturesManager.getRandomId()
    MockWebServer.inviteUserToProject(
      projectId,
      { _id: collaboratorId, first_name: 'Synthetic', last_name: 'Collaborator' },
      'readAndWrite'
    )

    const document = await new Promise((resolve, reject) => {
      FixturesManager.setUpDoc(
        projectId,
        {
          lines: ['Synthetic collaboration document'],
          version: 1,
          ops: [],
        },
        (error, details) => {
          if (error) reject(error)
          else resolve(details)
        }
      )
    })
    docId = document.doc_id

    ownerClient = await RealTimeClient.promises.connect(projectId)
    await RealTimeClient.promises.setSession({
      user: {
        _id: collaboratorId,
        first_name: 'Synthetic',
        last_name: 'Collaborator',
      },
    })
    const collaborator = await RealTimeClient.promises.connect(projectId)
    collaboratorClient = collaborator.client

    expect(ownerClient.permissionsLevel).to.equal('owner')
    expect(collaborator.permissionsLevel).to.equal('readAndWrite')
    expect(ownerClient.client.publicId).to.not.equal(
      collaboratorClient.publicId
    )

    await joinDoc(ownerClient.client, docId)
    await joinDoc(collaboratorClient, docId)
  })

  afterEach(async function () {
    if (ownerClient?.client) ownerClient.client.disconnect()
    if (collaboratorClient) collaboratorClient.disconnect()
    if (projectId && docId) {
      await cleanPendingUpdateKeys(projectId, docId)
    }
  })

  it('propagates an edit from one authenticated user to the other user session', async function () {
    const edit = {
      op: [{ i: 'change-from-collaborator', p: 0 }],
      v: 1,
    }
    const ownerReceivesUpdate = waitForEvent(ownerClient.client, 'otUpdateApplied')
    const collaboratorReceivesAck = waitForEvent(
      collaboratorClient,
      'otUpdateApplied'
    )

    await emitUpdate(collaboratorClient, docId, edit)

    const pendingKey =
      settings.redis.documentupdater.key_schema.pendingProjectUpdates({
        project_id: projectId,
      })
    const pending = await readPendingUpdates(pendingKey)
    expect(pending).to.have.length(1)
    const storedUpdate = JSON.parse(pending[0])
    expect(storedUpdate.meta).to.include({
      source: collaboratorClient.publicId,
      user_id: collaboratorId,
    })
    expect(storedUpdate.doc).to.equal(docId)
    expect(storedUpdate.op).to.deep.equal(edit.op)

    await publishEditorEvent(`editor-events:${projectId}`, {
      project_id: projectId,
      doc_id: docId,
      message: 'otUpdateApplied',
      op: storedUpdate,
    })

    // The server removes its internal timing field before sending the update.
    const { tsRT, ...clientMeta } = storedUpdate.meta
    expect(tsRT).to.be.a('number')
    expect(await ownerReceivesUpdate).to.deep.equal({
      ...storedUpdate,
      meta: clientMeta,
    })
    expect(await collaboratorReceivesAck).to.deep.equal({
      v: storedUpdate.v,
      doc: docId,
    })
  })
})
