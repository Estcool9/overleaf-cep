import { defineConfig } from 'cypress'

const baseUrl = process.env.CYPRESS_BASE_URL
if (!baseUrl) {
  throw new Error('CYPRESS_BASE_URL is required for staging smoke tests.')
}
if (
  process.env.ESTCOOL9_DEPLOYMENT_ENV !== 'staging' ||
  process.env.ESTCOOL9_CONFIRM_STAGING_SMOKE !== 'yes'
) {
  throw new Error('Set ESTCOOL9_DEPLOYMENT_ENV=staging and ESTCOOL9_CONFIRM_STAGING_SMOKE=yes.')
}
const parsedBaseUrl = new URL(baseUrl)
const allowedHosts = new Set(['overleaf-staging.est1.dev', 'localhost', '127.0.0.1'])
if (!allowedHosts.has(parsedBaseUrl.hostname)) {
  throw new Error('Refusing staging smoke tests outside the dedicated staging host or loopback.')
}
if (
  (parsedBaseUrl.hostname === 'overleaf-staging.est1.dev' && parsedBaseUrl.protocol !== 'https:') ||
  (parsedBaseUrl.hostname !== 'overleaf-staging.est1.dev' && parsedBaseUrl.protocol !== 'http:')
) {
  throw new Error('Use HTTPS for the staging hostname and HTTP only for local loopback.')
}
if (parsedBaseUrl.username || parsedBaseUrl.password || parsedBaseUrl.search || parsedBaseUrl.hash) {
  throw new Error('CYPRESS_BASE_URL must not contain credentials, query parameters, or a fragment.')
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
