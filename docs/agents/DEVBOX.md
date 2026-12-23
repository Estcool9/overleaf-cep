# Disposable development environment

Install dependencies, run monorepo tests, and format code in a disposable Linux container or VM. Never do this on a relay host, a staging/production environment, or with production data/secrets.

Indicative resources: 4 vCPU, 8 GB RAM, and 40 GB disk. Node/Yarn versions are defined by `.nvmrc`, `package.json`, and `.yarnrc.yml`; follow `.github/workflows/application-validation.yml` to reproduce CI installation.

Quick checks: `bash tools/check-local.sh`. To select suites, use `WORKSPACE_CI_ONLY` with names from `tools/workspace-ci.json`.

Never reset unpublished local work. Use one worktree per task.
