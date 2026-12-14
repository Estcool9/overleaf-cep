const ownerEmail = Cypress.env('E2E_USER_EMAIL') as string
const ownerPassword = Cypress.env('E2E_USER_PASSWORD') as string
const createdProjectIds: string[] = []

function signIn() {
  cy.clearCookies()
  cy.visit('/login')
  cy.clearLocalStorage()
  cy.get('form[name="loginForm"]').within(() => {
    cy.get('#email').type(ownerEmail)
    cy.get('#password').type(ownerPassword, { log: false })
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

describe('Overleaf CE+ staging smoke (synthetic data only)', () => {
  afterEach(() => {
    if (createdProjectIds.length === 0) return
    const projectIds = [...createdProjectIds]
    createdProjectIds.length = 0
    signIn()
    cy.then(() => {
      for (const projectId of projectIds) removeProject(projectId)
    })
  })

  it('logs in, creates a project, saves/reloads it, and confirms compile remains fail-closed', () => {
    const projectName = `STAGING SYNTHETIC smoke ${Date.now()}`
    const marker = `ESTCOOL9_STAGING_SMOKE_${Date.now()}`

    signIn()
    createBlankProject(projectName).then(projectId => {
      createdProjectIds.push(projectId)
      cy.get('#ide-root').should('exist')
      cy.get('.cm-content[contenteditable="true"]', { timeout: 90000 })
        .should('be.visible')
        .click()
        .type('{selectall}')

      const latex = `\\documentclass{article}
\\begin{document}
Synthetic staging smoke marker: ${marker}.
\\end{document}
`
      cy.get('.cm-content[contenteditable="true"]').type(latex, {
        parseSpecialCharSequences: false,
      })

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

      cy.wait('@compile', { timeout: 60000 }).then(({ response }) => {
        expect(response, 'compile response').to.exist
        expect(response!.statusCode).to.equal(503)
        expect(JSON.stringify(response!.body)).to.include('UNTRUSTED_EXECUTION_DISABLED')
      })
    })
  })
})
