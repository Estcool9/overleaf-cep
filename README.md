# Overleaf CE+

A self-hosted Overleaf with the features usually reserved for paid plans, one-command updates, tested backups and first-class access for coding agents. Maintained by Estcool9, built on [Overleaf Community Edition](https://github.com/overleaf/overleaf) and [Extended CE](https://github.com/yu-i-i/overleaf-cep).

This is an independent project, not affiliated with or supported by Overleaf. See [CREDITS.md](CREDITS.md) and [LICENSE](LICENSE) (AGPL-3.0).

## What makes it different

- **⚡ Instant preview.** The page follows your typing, computed in your browser with PhiTeX Instant (experimental). The compiled PDF stays the reference.
- **Fast compilation.** Your preamble and your TikZ and PGFPlots figures are kept between compilations. On the heaviest of the projects we host, a compilation went from 12.2 s to 1.4 s. The result is checked against a full compilation before it is used.
- **Made for coding agents.** Through MCP, an agent can write, compile, look at the pages, comment and propose tracked changes. See [tools/mcp](tools/mcp/README.md).

## What you get

| Area         | Included                                                                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Writing      | Real-time collaboration, track changes, comments, full history, symbol palette, reference search, visual editor                    |
| Compilation  | Complete TeX Live 2026 with pdfLaTeX, XeLaTeX, LuaLaTeX and biber, SyncTeX, Python scripts in the browser                          |
| Projects     | Unlimited projects and collaborators, full-project search, project inspection, template gallery                                    |
| Integrations | Git clone, pull and push, Nextcloud sync; GitHub, GitLab, Gitea and Zotero with your own API keys                                  |
| Accounts     | Admin pages for users and projects, usage statistics, LDAP, SAML and OIDC sign-in                                                  |
| Agents       | Git access, a token API for comments and tracked changes, and an [MCP server](https://github.com/Estcool9/overleaf-mcp-quickstart) |
| Operations   | One Compose file, `update.sh` with automatic rollback, `backup.sh` and `restore.sh`                                                |

`qa/feature-check.py` exercises the main features of a running instance with throwaway accounts. An image is published as `-full` only after passing it, along with a backup and restore.

## Start

```bash
git clone --depth 1 https://github.com/Estcool9/overleaf-cep.git
cd overleaf-cep/deploy/production
cp .env.example .env && chmod 600 .env   # fill it in
docker compose up -d --wait && bash bin/smoke.sh
```

Requirements, first account, reverse proxy, updates, backups and moving from an existing instance: [deploy/production/README.md](deploy/production/README.md).

> [!WARNING]
> LaTeX runs inside the application container, as in Overleaf Community Edition. A malicious document could read other users' projects, so give accounts only to people you trust.

## Contributing

Branch from `ext-ce` and open a pull request: it is merged automatically once every check is green. Humans and coding agents follow the same path, described in [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md). More detail is in [docs](docs/README.md).
