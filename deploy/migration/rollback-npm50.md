# NPM #50 rollback runbook

Status: **PROCEDURE ONLY — NOT EXECUTED**  
Verdict: **NO-GO** until all migration evidence is complete and the owner explicitly authorizes the operation.

## Purpose and scope

This runbook restores the production proxy host for `overleaf.est1.dev` to CT106 after a future, explicitly authorized cutover to CT116.

This is a **routing rollback only**. It does not roll back MongoDB, filestore, Redis, sessions, or writes accepted by CT116. A proxy change must never be treated as data reconciliation.

This document intentionally contains no private IP addresses. Resolve the saved CT106 upstream from the protected NPM configuration backup or the local operator inventory. Do not infer or guess an upstream.

## Preconditions — stop unless every item is true

- The owner has given explicit written authorization for the rollback window.
- CT106 is running and its web and bridge services are healthy.
- CT116 is kept running and is not deleted, recreated, or otherwise cleaned up.
- Writes to CT116 have been frozen before changing the proxy.
- The operator has compared the CT116 write history with CT106. If CT116 accepted any writes absent from CT106, **STOP**. Reconcile or explicitly decide how those writes are preserved before routing users to CT106.
- The original NPM #50 configuration is available from the protected NPM configuration backup or operator inventory.
- The operator can test the public login, authenticated browser session, WebSocket path, and MCP authentication route.
- The rollback and reconciliation owners are present for the full window.

## Restore the proxy route

1. Open Nginx Proxy Manager and locate production Proxy Host **#50** by the public hostname `overleaf.est1.dev`. Do not edit the staging host.
2. Open the saved pre-cutover configuration and compare the host name, scheme, origin, ports, custom locations, WebSocket setting, SSL settings, and access controls.
3. Restore the exact previous CT106 web upstream from the protected configuration record, using HTTP and the saved web service port **8050**. Do not type an address from memory.
4. Restore the `/mcp-auth/` custom location to the previous CT106 bridge upstream and saved bridge port **8012**. Preserve its path handling and headers from the saved configuration.
5. Keep WebSocket support enabled. Preserve the existing public hostname, Force SSL setting, certificate selection, HTTPS redirect, access lists, custom Nginx directives, and every setting unrelated to the origin.
6. Review the complete form against the saved configuration. Save only after the comparison is exact. Record the operator, start time, save time, and NPM result.

## Validate after saving

- From an external client, request `https://overleaf.est1.dev/login`; expect HTTP 200.
- Complete an actual browser sign-in and confirm the authenticated application loads.
- Verify that an established WebSocket connection can connect and reconnect.
- Verify that the `/mcp-auth/` route reaches the CT106 bridge and that its expected authentication flow succeeds.
- Confirm CT106 remains running and its web/bridge services are healthy.
- Confirm NPM #50 now routes to the CT106 upstream and that staging Proxy Host #90 was not changed.
- Keep CT116 isolated and running. Do not delete, stop, or clean up CT116, any volume, any container, backup, or snapshot.

## Abort and data-integrity rules

- If the original origin or route configuration cannot be established from the saved configuration, do not save a guessed value.
- If CT106 is unhealthy, the public login fails, authentication fails, or the WebSocket/MCP route is not validated, keep the incident open and escalate.
- If CT116 accepted writes not present on CT106, a proxy rollback would hide those writes from users. Do not reopen writes on CT106 until data authority and reconciliation are resolved.
- A successful NPM save is not proof of a complete rollback. Declare rollback complete only after routing, authentication, WebSocket, MCP path, service health, and data authority have all been verified.

## Timing record

Record these timestamps in the migration journal during an authorized rehearsal or operation:

| Milestone                       | Timestamp (UTC) | Elapsed |
| ------------------------------- | --------------- | ------- |
| Rollback window declared        |                 |         |
| CT116 write freeze confirmed    |                 |         |
| Data divergence check passed    |                 |         |
| NPM #50 edit opened             |                 |         |
| NPM #50 save completed          |                 |         |
| First external login HTTP 200   |                 |         |
| Browser authentication passed   |                 |         |
| WebSocket reconnect passed      |                 |         |
| MCP authentication route passed |                 |         |
| Data authority confirmed        |                 |         |
| Rollback declared complete      |                 |         |

No rollback duration has been measured. Do not estimate a propagation time or use the duration of a different proxy host as a substitute.

## Current evidence

- NPM #50 has not been modified.
- No production cutover or rollback has been executed.
- CT106 has not been stopped.
- The runbook has not been rehearsed against production.
- Overall migration verdict remains **NO-GO**.
