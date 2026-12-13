# Functional acceptance tests

This folder documents the executable acceptance suites for an isolated Overleaf CE+ environment.

## Commands

From the repository root:

```sh
yarn test:e2e:acceptance
yarn workspace @overleaf/web test:acceptance:qa
yarn workspace @overleaf/real-time test:acceptance
```

The browser suite uses the Cypress dependency already installed by the web workspace. It does not install a second browser framework. The real-time suite uses the existing Socket.IO acceptance harness and its dedicated test Redis/HTTP services.

## Browser environment

Set these variables in the isolated test runner:

- `CYPRESS_BASE_URL`: isolated local URL or staging URL.
- `CYPRESS_E2E_USER_EMAIL` and `CYPRESS_E2E_USER_PASSWORD`: pre-provisioned synthetic owner account.
- `CYPRESS_E2E_COLLAB_EMAIL` and `CYPRESS_E2E_COLLAB_PASSWORD`: optional second synthetic account for the private-project boundary test.
- `CYPRESS_VIDEO=true`: retain a video; failure screenshots are enabled by default.
- `CYPRESS_RESULTS`: optional results directory.

The config refuses the production host `overleaf.est1.dev`. Registration on the current CE page is administrator-assisted, so the browser suite expects synthetic accounts to be provisioned by the isolated test environment; it never creates production accounts and never logs passwords. Every created browser project is deleted in an `afterEach` hook using the authenticated session CSRF token.

## Coverage

The Cypress browser flow exercises login, dashboard access, blank-project creation, editor input, save-after-reload, compilation, PDF signature and content type, compile log retrieval, and project history. A second account can verify that the newly created private project remains inaccessible.

The Mocha web acceptance test creates three synthetic users through the existing test-only User helper. It checks private project isolation, read-only enforcement, read-write document creation, and that collaborators cannot manage membership. It uses the isolated acceptance database and removes the synthetic users (and their owned test data) in `afterEach`.

The new real-time QA acceptance test creates two distinct session identities for the same synthetic project. It checks the owner's and collaborator's permission levels, joins both socket clients to one document, verifies that the collaborator's OT update is tagged with the collaborator's user id in the document-updater Redis queue, and checks delivery of the resulting `otUpdateApplied` event to the owner socket plus an acknowledgement to the source socket. This service-level test uses the real-time Socket.IO service with its test WebSocket/Redis infrastructure; it is not a two-browser staging run.

Existing suites provide additional API coverage:

- `AuthenticationTests.mjs`: login, logout, CSRF and authentication errors.
- `ProjectInviteTests.mjs`: invitation token lifecycle and acceptance.
- `SharingTests.mjs`: role transitions, membership and access requests.
- `HistoryTests.mjs`: project history endpoints (with the test history service).
- `CompileControllerTests.mjs`: compile routes, download routes and SyncTeX input validation. The current compile tests mock CLSI and are not proof of a real PDF build.

## Not yet proven

- Invitation delivery through a real SMTP sink has not been run.
- Two browser contexts editing the same document simultaneously have not yet been exercised on staging.
- The Mocha web acceptance, real-time acceptance and Cypress browser suites have not yet run against the rebuilt staging deployment.
- Migration and restoration fixtures have not yet been executed against an isolated copy of the current application schema.

## Staging gate

Do not run the suite against production. The staging browser suite is not accepted until CT116 has a verified backup, the staging application and backing services are deployed, an SMTP sink is configured for invitation flows, and synthetic accounts are available. Screenshots, videos and reports belong under the ignored `services/web/cypress/results` directory and must be reviewed for secrets before sharing.
