const ownerEmail = Cypress.env('E2E_USER_EMAIL') as string
const ownerPassword = Cypress.env('E2E_USER_PASSWORD') as string
const collaboratorEmail = Cypress.env('E2E_COLLAB_EMAIL') as string
const collaboratorPassword = Cypress.env('E2E_COLLAB_PASSWORD') as string
const createdProjectIds: string[] = []

function signIn(email: string, password: string) {
  cy.clearCookies()
  cy.visit('/login')
  cy.clearLocalStorage()
  cy.get('form[name="loginForm"]').within(() => {
    cy.get('#email').type(email)
    cy.get('#password').type(password, { log: false })
    cy.root().submit()
  })
  cy.location('pathname', { timeout: 60000 }).should('not.equal', '/login')
  cy.get('#project-list-root', { timeout: 60000 }).should('exist')
}

function createBlankProject(name: string) {
  cy.get('.new-project-button').first().should('be.visible').click()
  cy.contains(/blank project/i).click()
  cy.get('#blank-project-modal').within(() => {
    cy.get('input').first().type(name)
    cy.contains('button', /^create$/i).click()
  })
  return cy.location('pathname', { timeout: 60000 }).then(pathname => {
    const match = pathname.match(/^\/project\/([a-f0-9]{24})$/i)
    expect(match, 'new project route').to.not.equal(null)
    return match![1]
  })
}

function removeProject(projectId: string) {
  cy.get('meta[name="ol-csrfToken"]')
    .invoke('attr', 'content')
    .then(token => {
      expect(token, 'CSRF token').to.be.a('string').and.not.be.empty
      cy.request({
        method: 'DELETE',
        url: `/project/${projectId}`,
        headers: { 'x-csrf-token': token as string },
        failOnStatusCode: false,
      }).then(response => {
        expect([200, 204, 404]).to.include(response.status)
      })
    })
}

describe('Overleaf CE+ browser acceptance', () => {
  afterEach(() => {
    if (createdProjectIds.length === 0) return

    const projectIds = [...createdProjectIds]
    createdProjectIds.length = 0

    signIn(ownerEmail, ownerPassword)
    cy.then(() => {
      for (const projectId of projectIds) removeProject(projectId)
    })
  })

  it('logs in, creates a project, autosaves edits, compiles a PDF, reads logs and history', () => {
    const projectName = `QA synthetic ${Date.now()}`

    signIn(ownerEmail, ownerPassword)
    createBlankProject(projectName).then(projectId => {
      createdProjectIds.push(projectId)
      cy.get('#ide-root').should('exist')
      cy.get('.cm-content[contenteditable="true"]', { timeout: 90000 })
        .should('be.visible')
        .click()
        .type('{selectall}')

      const marker = `OVERLEAF_CE_QA_${projectId}`
      const latex = `\\documentclass{article}
\\begin{document}
Functional acceptance marker: ${marker}.
\\end{document}
`
      cy.get('.cm-content[contenteditable="true"]').type(latex, {
        parseSpecialCharSequences: false,
      })

      // Wait for the editor's debounced save, then verify persistence by reloading.
      cy.wait(4000)
      cy.reload()
      cy.get('.cm-content[contenteditable="true"]', { timeout: 90000 })
        .should('contain.text', marker)

      cy.intercept('POST', `**/project/${projectId}/compile*`).as('compile')
      cy.get('button[aria-label], button[title]')
        .filter((_index, element) => {
          const label = [
            element.getAttribute('aria-label'),
            element.getAttribute('title'),
            element.textContent,
          ].join(' ')
          return /recompile|compile/i.test(label)
        })
        .first()
        .should('be.visible')
        .click()

      cy.wait('@compile', { timeout: 180000 }).then(({ response }) => {
        expect(response, 'compile response').to.exist
        expect(response!.statusCode).to.equal(200)
        expect(response!.body.status).to.match(/^success$/i)
        expect(response!.body.outputFiles).to.be.an('array')

        const buildMatch = JSON.stringify({
          prefix: response!.body.outputUrlPrefix,
          files: response!.body.outputFiles,
        }).match(/build\/([a-f0-9]+-[a-f0-9]+)(?:\/|")/i)
        expect(buildMatch, 'compiler build id').to.not.equal(null)
        const buildId = buildMatch![1]
        const clsiServerId = response!.body.clsiServerId
        const query = clsiServerId
          ? `?clsiserverid=${encodeURIComponent(clsiServerId)}`
          : ''

        cy.request({
          url: `/download/project/${projectId}/build/${buildId}/output/output.pdf${query}`,
          encoding: 'binary',
        }).then(pdf => {
          expect(pdf.status).to.equal(200)
          expect(pdf.headers['content-type']).to.include('application/pdf')
          expect(pdf.body.slice(0, 5)).to.equal('%PDF-')
        })

        const logFile = response!.body.outputFiles.find((file: { path?: string }) =>
          /\.log$/i.test(file.path || '')
        )
        expect(logFile, 'compiler log output').to.exist
        cy.request({
          url: `/project/${projectId}/build/${buildId}/output/${logFile.path}${query}`,
        }).its('status').should('equal', 200)
      })

      cy.get('button[aria-label]')
        .filter((_index, element) =>
          /history/i.test(element.getAttribute('aria-label') || '')
        )
        .first()
        .should('be.visible')
        .click()
      cy.get('.back-to-editor-btn').should('be.visible')
    })
  })

  it('keeps a private project inaccessible to a second synthetic user', function () {
    if (!collaboratorEmail || !collaboratorPassword) {
      this.skip()
    }

    const projectName = `QA private boundary ${Date.now()}`

    signIn(ownerEmail, ownerPassword)
    createBlankProject(projectName).then(projectId => {
      createdProjectIds.push(projectId)
      cy.clearCookies()
      cy.clearLocalStorage()
      signIn(collaboratorEmail, collaboratorPassword)
      cy.request({
        url: `/project/${projectId}`,
        failOnStatusCode: false,
        followRedirect: false,
      }).then(response => {
        expect([302, 401, 403, 404]).to.include(response.status)
      })
    })
  })
})
