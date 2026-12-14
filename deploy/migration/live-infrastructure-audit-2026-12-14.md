# Agent 2 — live infrastructure revalidation

Updated: 2026-12-14 23:27 UTC+04

Overall verdict: **NO-GO**. This addendum supplements `preparation-report.md`; it does not authorize cutover.

## Scope and safeguards

- Repository: `Estcool9/overleaf-cep`; PR #120; branch `deploy/agent2-readiness-refresh-20261214-2242`; reviewed HEAD `d728323661ce908dfe010013b3f569e5537f6794`.
- PVE, CT106 and CT116 were reached through SSH with already trusted host keys. All commands were read-only diagnostics.
- No production container/service was restarted, stopped, recreated or reconfigured. No data, volume, backup or snapshot was deleted.
- NPM #50, its production upstream, and `/mcp-auth/` location were inspected only. No NPM host, DNS record, route or certificate was changed.

## Live infrastructure

- PVE: CT106 `docker`, CT116 `overleaf-staging`, and CT110 NPM are running.
- CT106: 36 vCPU, 24 GiB RAM, 108 GiB rootfs; bind mounts to ORION and ATLAS. `sharelatex` running, MongoDB 8.0 healthy, Redis 6.2 healthy, MCP auth bridge healthy. Mongo ping succeeded; Redis returned PONG.
- CT106 sampled resource use: web ~1.146 GiB, Mongo ~1.027 GiB, Redis ~8.8 MiB. Root filesystem 86/106 GiB used (~85%, ~16 GiB free). ShareLaTeX volume metadata: ~656 MiB / 3,405 files. This is a point-in-time measurement, not an integrity proof.
- CT116: non-privileged LXC, 6 vCPU, 8 GiB RAM, local-lvm rootfs 64 GiB plus 32 GiB mp0 mounted at `/srv/overleaf-data`, marked `backup=1`. Rootfs ~15% used, mp0 ~14% used. Rebuild to 32 GiB remains a proposal only; no in-place reduction was attempted.
- PVE local-lvm was active, ~63.81% used with ~311 GiB available at inspection.
- CT116 has several separate, still-running stacks: Agent2 boot, migration rehearsal, Estcool9 staging, timed/pristine/rehearsal data volumes, isolated Redis RDB audit and Portainer Agent. Nothing was removed.

## Firewall and proxy exposure

- CT116 firewall: enabled, inbound DROP, outbound ACCEPT. Observed inbound allows are SSH/ICMP from CT100 (.53), TCP/9001 from CT106 (.52), and TCP/80 from NPM CT110 (.73). No broad LAN allow rule was observed.
- NPM #50 read-only state: `overleaf.est1.dev` → CT106 .52:8050; `/mcp-auth/` → .52:8012; WebSocket enabled; TLS forced.
- NPM #90 read-only state: `overleaf-staging.est1.dev` → CT116 .151:80; TLS forced, HSTS/HTTP2, exploit blocking, WebSocket, private-range allowlist `192.168.0.0/16`, `deny all`, noindex, and `/register` returns 403.
- From a test path pinning the staging hostname to the private NPM address: `/login` HTTP 200, `/socket.io/1/` HTTP 200, `/register` HTTP 403. Requests using external DNS resolution from the admin shell returned 403, consistent with the LAN allowlist. Do not interpret that ACL response as an application outage.
- No public staging exposure was enabled.

## MongoDB, Redis, Mailpit and filestore

- MongoDB 8.0.40 on boot, migration and Estcool9 staging answered ping=1 and reported replica set `overleaf` primary.
- An attempted aggregate count without the required database credentials returned `Command count requires authentication`; no user/project count is asserted by this audit.
- Redis 7.4 on all three staging stacks returned PONG using credentials read from the mounted secret only inside the command; no secret value was displayed.
- Mailpit v1.27.8 on all three stacks returned API HTTP 200 and accepted TCP connections on SMTP.
- Current Redis `sess:*` key counts (names/values suppressed): production CT106 86; Agent2 boot 8; migration 17; Estcool9 staging 38. These are not session-parity proof and do not establish which sessions remain valid.
- Filestore metadata: production ~656 MiB / 3,405 files; boot ~573 MiB / 3,037; migration ~573 MiB / 3,037; timed ~688 MiB / 3,544; pristine ~688 MiB / 3,544; Estcool9 staging ~295 MiB / 1,621.
- The timed/pristine 3,544-file set had a prior SHA-256 manifest comparison of 3,544/3,544 with no differences. Boot/migration belong to another capture and differ from timed/pristine. Production was live during metadata collection, so these non-atomic counts are not source/target parity proof. Do not overwrite or synchronize any of these volumes; final consistency requires a controlled write freeze and fresh capture.

## Sessions, cookies and Socket.IO

- Production login response observed cookie `overleaf.sid`, HttpOnly, SameSite=Lax, host-only, Path=/; Secure was absent in this anonymous response. This does not prove all effective cookie settings or session reuse.
- Agent 3 reports runtime `secureCookie=false` on CT106 and `true` on the migration web stack. Effective session-signing secret equality (current/upcoming/fallback) remains unverified.
- Version-correct Socket.IO 0.9 handshake returned HTTP 200 on boot and through NPM #90. This proves transport negotiation only, not an authenticated browser reconnect or cookie continuity.
- Agent 3's isolated RDB audit loaded 1,303 keys, 25 expired, with 78 `sess:*` keys retaining TTL; an earlier production sample had 82. That audit Redis is network-isolated and is not the Redis connected to the boot/migration web apps.
- **Session continuity is not proven.** Staging application Redis does not contain production-equivalent session keys; do not claim zero-reconnect migration.

## PR #120 and Agent 1/3 evidence

- PR #120 HEAD check results: docs success; Application validation failure; Yarn lockfile refresh skipped.
- Application validation job 151917987129 passed YAML, Prettier, actionlint, whitespace, Compose and ShellCheck checks, then failed at `Run allow-listed workspace unit tests`.
- Retrieved test log identifies failures in SubscriptionLocator, TemplatesController/TemplatesManager, ArchiveManager, UserAuditLogHandler, UserPagesController, UserRegistrationHandler (InvalidEmail/InvalidPassword), Features and Launchpad. These are Agent 1 application-test blockers; Agent 2 changed no application code.
- ext-ce run #421 on SHA `0c80bbb8f94712fddb23044d1242befd869d86e5` also concluded failure. No green application validation on the selected release SHA or immutable GHCR digest was established.
- Several PR comments report Azure Storage `AuthenticationFailed` while retrieving Actions logs. The Actions API did return the job log in this audit. Do not rotate Azure credentials without owner-led diagnosis.

## Timings and rollback

Previously measured: CT106 snapshot 20m27s; CT116 snapshot 1m24s; encrypted Mongo stream+restore ~4.58s; filestore restore ~11.6s; manifest comparison ~4.65s; isolated smoke ~1.89s; anonymous boot smoke ~2.655s.

Not measured: final consistent sync under write freeze, authenticated application validation on the exact timed pair, proxy cutover propagation, actual rollback duration, reverse data reconciliation, and end-to-end maintenance window. No rollback has been executed. `rollback-npm50.md` exists but is not a rehearsal result; proxy rollback alone does not reconcile writes accepted by the target.

## Owner-only blockers

1. Agent 1: green Application validation on the exact selected SHA, immutable GHCR app/base digests, pullability and release artifacts.
2. Agent 3 / owner: decide session strategy (preserve/restore compatible Redis state or accept interactive relinking); provide a safe boolean-only signing-secret comparison; run authenticated synthetic-browser reconnect and multi-identity MCP acceptance.
3. Owner: explicitly authorize any final write-freeze, coherent production capture, restore rehearsal touching production consistency, or real rollback drill.
4. Owner: resolve accepted single-location age-key custody risk only if the custody policy changes. Do not retry the previously declined Bitwarden escrow action.

**Decision: NO-GO.** CT106 and NPM #50 remain untouched. No production service restart, route change, cutover, rollback or deletion occurred.
