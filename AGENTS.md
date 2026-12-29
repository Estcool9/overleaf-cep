# Agent guide

- Change flow: branch from `ext-ce`, open a PR, let CI finish. n8n merges it once every check is green. Never force-push shared history or weaken a check.
- Test and ship: see `deploy/production/README.md` ("Changing and releasing"). `qa/feature-check.py` exercises a running stack end to end.
- Never read or print secrets or user content. Tests use throwaway accounts and projects only.
- Production changes only on the owner's request, and only through `deploy/production/bin/update.sh`: it backs up, tests and rolls back.
- Ask the owner before changing authentication, data migrations or the CI security gates.
- Report only what you ran. Separate what exists, what was tested and what is planned.
