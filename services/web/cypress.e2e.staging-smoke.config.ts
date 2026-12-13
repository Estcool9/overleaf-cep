import { defineConfig } from 'cypress'

const baseUrl = process.env.CYPRESS_BASE_URL
if (!baseUrl) {
  throw new Error('CYPRESS_BASE_URL is required for staging smoke tests.')
}
const parsedBaseUrl = new URL(baseUrl)
if (parsedBaseUrl.hostname === 'overleaf.est1.dev') {
  throw new Error('Refusing to run staging smoke tests against the known production host.')
}
if (!process.env.CYPRESS_E2E_USER_EMAIL || !process.env.CYPRESS_E2E_USER_PASSWORD) {
  throw new Error('Synthetic CYPRESS_E2E_USER_EMAIL and CYPRESS_E2E_USER_PASSWORD are required.')
}

export default defineConfig({
  e2e: {
    baseUrl,
    specPattern: 'cypress/e2e/staging-smoke.cy.ts',
    supportFile: false,
    defaultCommandTimeout: 15000,
    requestTimeout: 30000,
    pageLoadTimeout: 120000,
  },
  env: {
    E2E_USER_EMAIL: process.env.CYPRESS_E2E_USER_EMAIL,
    E2E_USER_PASSWORD: process.env.CYPRESS_E2E_USER_PASSWORD,
  },
  screenshotOnRunFailure: true,
  screenshotsFolder: process.env.CYPRESS_RESULTS || 'cypress/results-staging',
  video: false,
  retries: { runMode: 1, openMode: 0 },
})
