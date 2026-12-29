# MCP for coding agents

[overleaf-web-mcp](https://www.npmjs.com/package/overleaf-web-mcp) gives an agent the projects, files, sections, compilation, history, comments and tracked changes of one Overleaf account. `overleaf-mcp-extra.mjs` sits in front of it and adds two tools for an agent that has no access to the server's disk:

| Tool             | Use                                                                 |
| ---------------- | ------------------------------------------------------------------- |
| `view_pdf`       | Shows pages of the last compiled PDF as pictures, 5 per call        |
| `upload_content` | Sends a file, such as a figure, given as base64 in the call (10 MB) |

It also shortens what a model has to read, with `compact.mjs`: shorter descriptions, no output schemas in the tool list, answers without indentation. The tool list goes from 110,638 to 45,713 characters. Tool names, arguments and `structuredContent` do not change.

## Install

Keep `overleaf-mcp-extra.mjs` and `compact.mjs` in the same folder.

```bash
npm install overleaf-web-mcp@2.0.0 mupdf@1
export OVERLEAF_BASE_URL=https://overleaf.example.com
export OVERLEAF_LOCAL_READ_ROOTS=/dev/shm/overleaf-mcp OVERLEAF_LOCAL_WRITE_ROOTS=/dev/shm/overleaf-mcp
export OVERLEAF_TOOLSETS=account,projects,files,sync,sections,compile,history,review
node overleaf-mcp-extra.mjs node_modules/overleaf-web-mcp/dist/cli.js serve
```

The folder must exist and be private to the account that runs the server (`mkdir -m 700`). Signing in is described in the documentation of overleaf-web-mcp.
