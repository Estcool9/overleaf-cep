# Upstream synchronization policy

Estcool9 tracks two code sources separately. These repositories are read-only inputs. Never push to upstream repositories.

| Logical remote | Repository | Branch | Role |
|---|---|---|---|
| `origin` | `Estcool9/overleaf-cep` | `ext-ce`, `develop`, `stable` | Repository maintained here |
| `upstream-official` | `overleaf/overleaf` | `main` | Official Community Edition source |
| `upstream-cep` | `yu-i-i/overleaf-cep` | `ext-ce` | CE+ source |

## Reference state — December 14, 2026

- Estcool9 fork, default branch `ext-ce`: `3063958ca00482723de1b300e1652492691c752f`.
- CE+ parent, `ext-ce` branch: `b6d3ac3ba2170644e9c4ef24a1a3a967e75570de`.
- Official Overleaf, `main` branch: `e039ad26c5bf5422eb57b89fc7e57c75055e631d`.
- Estcool9 `develop` line: `03a567997768b35ba21111309ba1971832429d38`.

The fork has not been detached. The separation between `develop` and `ext-ce` is a provisional governance decision, not proof that functional divergence has been resolved.

## Workflows

The workflows are defined in:
- `.github/workflows/check-upstream-official.yml`
- `.github/workflows/check-upstream-cep.yml`

They are configured to run weekly, manually, and on pushes to `develop`. They compare history, identify equivalent patches using `git cherry`, build a report, and may open a synchronization branch at an exact SHA with a PR targeting `develop`.

A synchronization PR is a review proposal, never a merge instruction. Automatic merges and pushes to upstream sources are prohibited. Successful weekly triggering and actual PR creation from a scheduled run remain to be demonstrated.

## Review procedure

1. Record the source URL, branch, SHAs, common ancestor, and date.
2. Read all patches, release notes, security advisories, and dependency changes.
3. Identify patches already inherited from the other upstream source; do not reapply them.
4. Classify each change as applicable, already present, incompatible, deferred, or rejected.
5. Review impacts on identity, authentication, permissions, compilation, MCP, Nextcloud, Git/GitHub, files, history, and email.
6. Run CI, targeted tests, and acceptance tests in isolated staging.
7. Document conflicts and exclusions in the PR.
8. Require human approval before integration.

## Branches

- `ext-ce`: current application branch and GitHub default branch.
- `develop`: separate integration/governance line; changes must be integrated explicitly through a PR.
- `stable`: reserved release branch, not yet validated.
- `feature/*`, `fix/*`, `ci/*`: isolated changes.
- `sync/upstream-official-*`, `sync/upstream-cep-*`: immutable upstream review branches pinned by SHA.

Branch protections have not yet been confirmed as active. Control workflows should become required checks only after a reliable green run and verification of the exact check name.

## Security and production

Treat upstream code, build scripts, and dependencies as untrusted until reviewed. Never put secrets, user data, or private operational inventories in public reports. No workflow deploys or touches production databases, volumes, credentials, DNS, or proxy configuration.
