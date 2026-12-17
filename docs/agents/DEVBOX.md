# Dev machine for agents (DevBox)

Heavy work (`yarn install`, unit tests, formatting of the Overleaf monorepo) must run on a separate, disposable Linux container or VM, never on the machine that only relays agent commands (the bridge). A full install can use more than 1 GB of RAM and has already crashed a 2 GB bridge.

## Requirements

- Debian or Ubuntu, 4 vCPU, 8 GB RAM, 40 GB disk, IPv4 reachable (disable IPv6 if the network drops it; Node tries IPv6 first and times out).
- Node `24.18.1` (see `.nvmrc`), verified against the official `SHASUMS256.txt`.
- Corepack with Yarn `4.18.0`, plus Yarn Classic `1.22.22` for the four Git dependencies.
- `git`, `shellcheck`, `build-essential`.
- No secrets, no production access, no self-hosted GitHub runner (this repository is public).

## Install dependencies like CI does

Git dependencies need a wrapper that runs Yarn Classic with its own cache. Copy the "Install locked dependencies" step of `.github/workflows/application-validation.yml`, with `CHILD_CONCURRENCY=1` and `NODE_OPTIONS=--dns-result-order=ipv4first`. Measured on 4 vCPU: about 2 min 20 s.

## Fast checks

```bash
bash tools/check-local.sh                       # workflow YAML, tool tests, Prettier scope: ~2 s
WORKSPACE_CI_ONLY=@overleaf/clsi bash tools/check-local.sh    # plus one test suite
```

`WORKSPACE_CI_ONLY` takes a comma-separated list of names from `tools/workspace-ci.json`. Always run only the suites you changed before pushing; CI runs all of them.

## Rules

- Run long commands in the background with a log file and read the log.
- One task, one worktree. Never reset work that is not pushed.
