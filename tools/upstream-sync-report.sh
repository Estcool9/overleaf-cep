#!/usr/bin/env bash
# Compare one upstream branch with ext-ce and write a report. It pushes nothing and
# opens no pull request: a green pull request to ext-ce is merged automatically.
set -euo pipefail

: "${UPSTREAM_REMOTE:?UPSTREAM_REMOTE is required}"
: "${UPSTREAM_BRANCH:?UPSTREAM_BRANCH is required}"
: "${OTHER_REMOTE:?OTHER_REMOTE is required}"
: "${OTHER_BRANCH:?OTHER_BRANCH is required}"
: "${SOURCE_LABEL:?SOURCE_LABEL is required}"
: "${SOURCE_URL:?SOURCE_URL is required}"
: "${REPORT_PATH:?REPORT_PATH is required}"

base_ref="refs/remotes/origin/ext-ce"
source_ref="refs/remotes/${UPSTREAM_REMOTE}/${UPSTREAM_BRANCH}"
other_ref="refs/remotes/${OTHER_REMOTE}/${OTHER_BRANCH}"
report="$REPORT_PATH"
mkdir -p "$(dirname "$report")"

base_sha="$(git rev-parse "$base_ref")"
source_sha="$(git rev-parse "$source_ref")"
other_sha="$(git rev-parse "$other_ref")"

{
  printf '# %s upstream comparison\n\n' "$SOURCE_LABEL"
  printf -- "- Source: [%s](%s), branch \`%s\`\n" "$SOURCE_LABEL" "$SOURCE_URL" "$UPSTREAM_BRANCH"
  printf -- "- Estcool9 base: \`%s\`\n" "$base_sha"
  printf -- "- Source HEAD: \`%s\`\n" "$source_sha"
  printf -- "- Other upstream comparison: \`%s/%s\` at \`%s\`\n\n" "$OTHER_REMOTE" "$OTHER_BRANCH" "$other_sha"
  printf 'No source code is merged automatically. This report is evidence for a human-reviewed synchronization.\n\n'
} > "$report"

merge_base="$(git merge-base "$base_ref" "$source_ref" || true)"
if [[ -z "$merge_base" ]]; then
  {
    printf '## Blocker\n\n'
    printf 'No common Git ancestor was found between Estcool9/ext-ce and %s/%s. Do not construct an automatic synchronization branch.\n' "$UPSTREAM_REMOTE" "$UPSTREAM_BRANCH"
  } >> "$report"
  cat "$report" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
  echo "::error::No common ancestor with the upstream."
  exit 1
fi

source_commit_count="$(git rev-list --count "$merge_base..$source_ref")"
missing_lines="$(git cherry -v "$base_ref" "$source_ref" | awk '$1 == "+" { sub(/^\+ /, ""); print }')"
missing_count="$(printf '%s\n' "$missing_lines" | sed '/^[[:space:]]*$/d' | wc -l | tr -d ' ')"
inherited_lines="$(git cherry -v "$other_ref" "$source_ref" | awk '$1 == "-" { sub(/^- /, ""); print }')"
inherited_count="$(printf '%s\n' "$inherited_lines" | sed '/^[[:space:]]*$/d' | wc -l | tr -d ' ')"

{
  printf '## Commit comparison\n\n'
  printf -- "- Common ancestor: \`%s\`\n" "$merge_base"
  printf -- '- Source commits after common ancestor: %s\n' "$source_commit_count"
  printf -- '- Patch-distinct commits not present in Estcool9/ext-ce: %s\n' "$missing_count"
  printf -- '- Patch-equivalent commits detected in the other upstream: %s\n\n' "$inherited_count"
  printf '### Potentially inherited changes (patch-equivalent in the other upstream)\n\n'
  if [[ -n "$inherited_lines" ]]; then printf '%s\n' "$inherited_lines"; else printf -- "- None detected by \`git cherry\`.\n"; fi
  printf '\n### Source commit range\n\n'
  git log --reverse --no-merges --max-count=200 --format='- %H %s' "$merge_base..$source_ref"
  printf '\n### Potentially security-sensitive commit messages\n\n'
  security_lines="$(printf '%s\n' "$missing_lines" | while read -r sha subject; do
    [[ -z "${sha:-}" ]] && continue
    if printf '%s' "$subject" | grep -Eiq 'CVE-|security|vulnerab|auth|sandbox|isolation|permission|access control|cookie|session|oauth|dependency|upgrade|docker'; then
      printf -- '- %s %s\n' "$sha" "$subject"
    fi
  done)"
  if [[ -n "$security_lines" ]]; then printf '%s\n' "$security_lines"; else printf -- '- No security keywords found in missing commit subjects. This is not a security review.\n'; fi
  printf '\n### Changed files (three-dot comparison with ext-ce)\n\n'
  git diff --stat "$base_ref...$source_ref"
  printf '\n### File-level changes\n\n```text\n'
  git diff --name-status "$base_ref...$source_ref" | sed -n '1,500p'
  printf '```\n\n'
  printf '### Mergeability preview\n\n'
} >> "$report"

merge_tree_output="$(mktemp)"
if git merge-tree --write-tree "$base_ref" "$source_ref" > "$merge_tree_output" 2>&1; then
  printf 'Git reports a clean merge-tree preview. This is not an approval to merge.\n\n' >> "$report"
else
  {
    printf 'Git reports conflicts or a failed merge-tree preview. Review the output and resolve conflicts manually.\n\n'
    printf '```text\n'
    sed -n '1,120p' "$merge_tree_output"
    printf '\n```\n\n'
  } >> "$report"
fi
rm -f "$merge_tree_output"

{
  printf '### Upstream tags on source HEAD\n\n'
  tags="$(git tag --merged "$source_ref" --sort=-version:refname | sed -n '1,15p')"
  if [[ -n "$tags" ]]; then printf '%s\n' "$tags" | sed 's/^/- /'; else printf -- '- No tags found.\n'; fi
  printf '\n### Review requirements\n\n'
  printf '1. Read the full patch; keyword scans are not a security review.\n'
  printf '2. Confirm which changes are already inherited through the other upstream.\n'
  printf '3. Check authentication, MongoDB user/project references, permissions, compile isolation, MCP, SMTP, Nextcloud and Git/GitHub integration.\n'
  printf '4. Run the application validation workflow and required staging tests.\n'
  printf '5. Record conflicts, deferred changes and rejected commits in the pull request.\n'
} >> "$report"

cat "$report" >> "${GITHUB_STEP_SUMMARY:-/dev/null}"
