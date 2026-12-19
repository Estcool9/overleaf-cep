# Branch inventory

Branch names, owners, pull requests and CI status are volatile remote state; do not commit dated snapshots or infer that a merged PR makes a branch safe to delete.

Query current heads instead:

```bash
git ls-remote --heads origin
gh api repos/Estcool9/overleaf-cep/branches --paginate --jq '.[].name'
```

Never delete or rewrite a shared branch based only on an inventory. Check current PRs, branch activity and obtain the owner’s approval before any destructive action.
