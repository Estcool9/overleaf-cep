# Start here

Entry point for maintainers and contributors. Updated 23 December 2026.

- `ext-ce` is the default branch and the only one that is released. The other long-lived branches are kept for comparison with upstream.
- Deploying, updating, backing up, releasing: [deploy/production/README.md](../deploy/production/README.md).
- Checking a running instance: `qa/feature-check.py`.
- Contribution rules: [AGENTS.md](../AGENTS.md) and [CONTRIBUTING.md](../CONTRIBUTING.md).

## Reading

1. [Architecture](ARCHITECTURE.md): services and boundaries.
2. [Features](FEATURES.md): what is included and how it was checked.
3. [Security](SECURITY.md) and [Compilation](COMPILATION.md): LaTeX runs in the application container, so accounts must be trusted. The isolated worker under `deploy/staging/compile-worker` is experimental and not used in production.
4. [MCP](MCP-COMPATIBILITY.md): identity rules for the external MCP server.
5. [Upstream sync](UPSTREAM-SYNC.md) and [Decisions](DECISIONS.md).

Documents dated 13 to 17 December 2026 describe the preparation phase and are kept as history.
