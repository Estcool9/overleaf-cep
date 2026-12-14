import { defineConfig } from 'cypress'

const baseUrl = process.env.CYPRESS_BASE_URL
if (!baseUrl) {
  throw new Error(
    'CYPRESS_BASE_URL is required. Point this suite at an isolated local or staging deployment.'
  )
}

const parsedBaseUrl = new URL(baseUrl)
if (parsedBaseUrl.hostname === 'overleaf.est1.dev') {
  throw new Error('Refusing to run acceptance tests against production.')
}

if (!process.env.CYPRESS_E2E_USER_EMAIL || !process.env.CYPRESS_E2E_USER_PASSWORD) {
  throw new Error(
    'CYPRESS_E2E_USER_EMAIL and CYPRESS_E2E_USER_PASSWORD are required synthetic test credentials.'
  )
}

export default defineConfig({
  e2e: {
    baseUrl,
    specPattern: 'cypress/e2e/**/*.cy.ts',
    supportFile: false,
    defaultCommandTimeout: 15000,
    requestTimeout: 30000,
    pageLoadTimeout: 120000,
  },
  env: {
    E2E_USER_EMAIL: process.env.CYPRESS_E2E_USER_EMAIL,
    E2E_USER_PASSWORD: process.env.CYPRESS_E2E_USER_PASSWORD,
    E2E_COLLAB_EMAIL: process.env.CYPRESS_E2E_COLLAB_EMAIL,
    E2E_COLLAB_PASSWORD: process.env.CYPRESS_E2E_COLLAB_PASSWORD,
  },
  screenshotOnRunFailure: true,
  screenshotsFolder: process.env.CYPRESS_RESULTS || 'cypress/results',
  videosFolder: process.env.CYPRESS_RESULTS || 'cypress/results',
  video: process.env.CYPRESS_VIDEO === 'true',
  videoUploadOnPasses: false,
  retries: {
    runMode: 2,
    openMode: 0,
  },
})
