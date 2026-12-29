# Feature inventory

**Checked** means that `qa/feature-check.py` or `deploy/production/bin/smoke.sh` exercised it on a running instance. **Included** means that the code ships but has no automated check here.

| Feature                                                 | Origin        | Status                                           |
| ------------------------------------------------------- | ------------- | ------------------------------------------------ |
| Accounts, activation, login, isolation between accounts | Overleaf CE   | Checked                                          |
| Editor, compilation, PDF, SyncTeX, history              | Overleaf CE   | Checked                                          |
| Track changes and comments                              | Extended CE   | Checked (routes)                                 |
| Git bridge: clone and push                              | Extended CE   | Checked                                          |
| Admin pages, instance statistics, project inspection    | Extended CE   | Checked (access and response)                    |
| Template gallery                                        | Extended CE   | Checked; publishing is limited to administrators |
| Nextcloud sync                                          | Extended CE   | Checked up to the link page; each user links it  |
| Symbol palette, reference search, Python runner         | Extended CE   | Included; run in the browser                     |
| GitHub, GitLab, Gitea sync, Zotero                      | Extended CE   | Included; need your own application keys         |
| LDAP, SAML, OIDC                                        | Extended CE   | Included; off by default                         |
| MCP server                                              | Separate repo | See [MCP compatibility](MCP-COMPATIBILITY.md)    |
| Isolated compile worker                                 | Estcool9      | Experimental, not used in production             |
| AI assistant, Dropbox, Mendeley, offline editing        | None          | Not available                                    |
