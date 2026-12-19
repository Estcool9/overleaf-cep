#!/usr/bin/env bash
# Fast local checks that mirror CI. Run on a dev machine (DevBox), never on the bridge.
# Usage: bash tools/check-local.sh [base-ref]   (default origin/ext-ce)
# Optional: WORKSPACE_CI_ONLY=@overleaf/clsi,@overleaf/web runs only those allow-listed test suites.
set -Eeuo pipefail
cd "$(dirname "$0")/.."
base="${1:-origin/ext-ce}"

corepack yarn node tools/validate-workflow-yaml.mjs .github/workflows/*.yml
node --test tools/check-agent-context.test.mjs tools/check-changed-format.test.mjs tools/run-workspace-ci-tests.test.mjs
GITHUB_EVENT_NAME=pull_request GITHUB_BASE_SHA="$(git rev-parse "$base")" node tools/check-changed-format.mjs

if [[ -n "${WORKSPACE_CI_ONLY:-}" ]]; then
  node tools/run-workspace-ci-tests.mjs
else
  echo "Tests skipped: set WORKSPACE_CI_ONLY to the suites you changed (see tools/workspace-ci.json)."
fi
