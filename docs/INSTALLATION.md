Read this when: preparing a local build or an isolated test environment.
Summary: the commands below are inherited; no Estcool9 GHCR image has been validated.

# Installation and development setup

## Status

No Estcool9 release image or tested production Compose stack exists yet. The steps below describe a source build using the inherited CE+ instructions; they are not a production deployment recipe.

## Requirements

- Linux build host with sufficient free disk for a TeX Live base image and build cache.
- Docker Engine and BuildKit.
- Node.js >=24.18.1.
- Corepack and Yarn 4.18.0.
- A disposable test environment; never use production MongoDB, Redis, SMTP or storage.

## Source build

```bash
git clone https://github.com/Estcool9/overleaf-cep.git
cd overleaf-cep
corepack enable
corepack prepare yarn@4.18.0 --activate

cd server-ce
make build-base
make build-community
```

The commands are inherited from CE+. They have not yet been validated as a reproducible Estcool9 build. Record the resulting image IDs/digests, build arguments, source SHA and SBOM.

## First run

Use an isolated test network, fresh test-only MongoDB/Redis instances, fresh volumes and synthetic users/projects. Bind the web port to loopback or a private test network. Do not enable public registration or public file access by default. Do not mount the host Docker socket into the web container.

## Not provided yet

A fully reviewed Compose example, pinned release image digests, default TeX Live image catalogue, production reverse-proxy recipe and tested backup/restore flow are pending. Do not infer these from the upstream CE+ sample without reviewing each option.

## Quick start — 10 lines

> GHCR: no Estcool9 image has been published or validated yet. Do not substitute an assumed image. This block lists prerequisites; it is not a validated deployment command.

```dotenv
OVERLEAF_APP_NAME=Overleaf Community Edition
OVERLEAF_MONGO_URL=mongodb://mongo/sharelatex
OVERLEAF_REDIS_HOST=redis
REDIS_HOST=redis
OVERLEAF_SITE_URL=http://localhost:8080
# OVERLEAF_INVITE_TOKEN_SECRET: generate locally; never publish
# OVERLEAF_IMAGE: set only after a verified GHCR tag is published
# Use dedicated MongoDB/Redis instances and new volumes only
# Expose the port on loopback; do not mount the Docker socket into web
```
