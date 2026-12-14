À lire quand : vous préparez un build local ou un environnement de test isolé.
Résumé : les commandes ci-dessous sont héritées ; aucune image Estcool9 GHCR n’est validée.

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

## Démarrage rapide — 10 lignes

> GHCR : aucune image Estcool9 n’est publiée ou validée à ce jour. Ne substituez pas une image supposée. Ce bloc indique les prérequis, pas une commande de déploiement validée.

```dotenv
OVERLEAF_APP_NAME=Overleaf Community Edition
OVERLEAF_MONGO_URL=mongodb://mongo/sharelatex
OVERLEAF_REDIS_HOST=redis
REDIS_HOST=redis
OVERLEAF_SITE_URL=http://localhost:8080
# OVERLEAF_INVITE_TOKEN_SECRET : générer localement, ne jamais publier
# OVERLEAF_IMAGE : définir seulement après publication d’un tag GHCR vérifié
# MongoDB/Redis dédiés et volumes neufs uniquement
# Exposer le port en loopback ; ne pas monter le socket Docker dans web
```
