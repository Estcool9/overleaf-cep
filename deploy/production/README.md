# Production deployment

One host with Docker Compose runs the whole service: application and compiler, Git bridge, MongoDB and Redis. Plan 4 CPU cores, 8 GB of memory and 40 GB of disk.

> LaTeX runs inside the application container, as in Overleaf Community Edition. Give accounts only to people you trust.

## Install

```bash
git clone --depth 1 https://github.com/Estcool9/overleaf-cep.git
cd overleaf-cep/deploy/production
cp .env.example .env && chmod 600 .env   # then fill it in
docker compose up -d --wait
bash bin/smoke.sh
docker compose exec -w /overleaf/services/web web \
  node modules/server-ce-scripts/scripts/create-user.mjs --admin --email=you@example.com
```

Put an HTTPS reverse proxy with WebSocket support in front of `OVERLEAF_BIND`, and add its address to `OVERLEAF_TRUSTED_PROXY_IPS`.

## Operate

| Task                | Command                                                            |
| ------------------- | ------------------------------------------------------------------ |
| Update              | `bash bin/update.sh ghcr.io/estcool9/overleaf-ce:<release>-full`   |
| Back up             | `bash bin/backup.sh` (`BACKUP_ROOT`, keeps the last `BACKUP_KEEP`) |
| Restore             | `bash bin/restore.sh <backup>`, with `FORCE=1` to replace data     |
| Quick check         | `bash bin/smoke.sh`                                                |
| Check every feature | `docker compose exec -T web python3 - < ../../qa/feature-check.py` |

`update.sh` backs up first, tests the new version and returns to the previous image if a test fails. A backup contains accounts, projects, history, sessions and `.env`, so keep it private and copy it to another machine.

## Move from an existing Overleaf CE

Stop the old application with a long timeout, so that it writes open documents to disk (`docker stop -t 180 sharelatex`). Then build a backup directory with the same four files as `bash bin/backup.sh`:

- `mongo.archive.gz`: `mongodump --archive --gzip --db sharelatex`
- `redis.rdb`: `redis-cli --rdb <file>`
- `files.tar.gz`: the content of `/var/lib/overleaf/data` without `compiles`, `cache` and `output`
- `SHA256SUMS`: checksums of the three files

Keep the old `OVERLEAF_INVITE_TOKEN_SECRET`. To keep people logged in, use the old `/etc/container_environment/CRYPTO_RANDOM` value as `OVERLEAF_SESSION_SECRET`. Run `bash bin/restore.sh <directory>`, check the result, then switch the reverse proxy. Keep the old instance stopped but intact until you are satisfied.

## Coding agents and MCP

- Git: create a token in Account settings, then `git clone https://<host>/git/<project id>`.
- Comments and tracked changes: `GET https://<host>/api/v1` returns the API description and accepts the same token.
- MCP: [overleaf-mcp-quickstart](https://github.com/Estcool9/overleaf-mcp-quickstart) connects to the public URL, with one Overleaf account per MCP user.

## Changing and releasing

1. Open a PR against `ext-ce`. It is merged once every check is green.
2. Run the workflow `release-images.yml` with a new `release_tag`, for example `v6.3.4-estcool9.2`.
3. Run `full-image.yml` with the same tag. It adds TeX Live, starts this stack, runs every feature check and publishes `<release_tag>-full` only if they pass.
4. On the host: `git pull`, then `bash bin/update.sh ghcr.io/estcool9/overleaf-ce:<release_tag>-full`.
