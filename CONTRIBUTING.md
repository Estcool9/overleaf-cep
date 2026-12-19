# Contributing

Thank you for contributing to this independent community distribution of Overleaf CE+.

## Coordination and scope

- Use the issue and pull request as the source of truth. Claim exact paths in the issue before working in parallel.
- Contribution base: `ext-ce`. Keep each pull request focused, with an explicit subject and scope.
- Any change to authentication, migrations, Docker/Compose, deployment, MCP, CI, or releases requires human review.

## Validation

- Run `bash tools/check-local.sh`, then the relevant suites through `WORKSPACE_CI_ONLY` (`tools/workspace-ci.json`).
- Report the commands actually run, their results, and any checks skipped. Never present an unrun test as passing.
- Use an isolated environment and synthetic data for integration and migration tests.

## Security and licensing

- Do not commit secrets, tokens, `.env` files, cookies, dumps, user data, or private configuration. Do not access production.
- Preserve AGPL-3.0, upstream attribution, and third-party licenses.
- Report vulnerabilities according to `SECURITY.md`, never in a public issue.

## MCP

MCP integrations remain outside the core application. See [docs/INTEGRATIONS-MCP.md](docs/INTEGRATIONS-MCP.md) and the [overleaf-mcp-quickstart repository](https://github.com/Estcool9/overleaf-mcp-quickstart).
