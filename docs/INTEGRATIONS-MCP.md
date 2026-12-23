Read this when: designing or maintaining an MCP client/server for Overleaf.
Summary: MCP is an optional external integration; the Overleaf core must remain self-contained.

# MCP integrations — project boundary

## Architecture decision

- MCP integrations live outside the Overleaf core.
- The reference integration repository is [overleaf-mcp-quickstart](https://github.com/Estcool9/overleaf-mcp-quickstart).
- The Overleaf web server does not become an MCP server and does not depend on MCP to start.
- A deployment may add an integration using the optional Compose profile `mcp` when a compatible Compose file is published.
- The integration must not introduce secrets, cookies, or shared identities into the core.

## Compatibility contract

1. The standard Overleaf API is available without MCP.
2. MCP is disabled by default and optional at deployment time.
3. Authentication and authorization remain tied to each user's identity.
4. Cookie jars must never be shared between users.
5. MCP errors must not prevent the editor from working.
6. API versions, tools, and schemas are documented in the MCP repository.
7. Automated compatibility tests run whenever the contract changes.
8. Tests use at least two isolated synthetic identities.

## Verification

- The Overleaf repository must not import the MCP runtime into its startup path.
- CI must verify the optional profile in a dedicated job.
- The default profile must work without an MCP service.
- Tests must use synthetic accounts and projects only.
- Results and versions are recorded in `docs/MCP-COMPATIBILITY.md`.

## Limitations

This document describes a desired boundary, not proof of validated compatibility. Do not add production configuration, private URLs, host identifiers, tokens, or cookies. Changes under `mcp/**`, Docker, or Compose are outside the `docs/` scope and require a separate pull request with human approval.
