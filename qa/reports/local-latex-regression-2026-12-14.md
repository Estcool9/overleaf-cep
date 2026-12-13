# Local LaTeX regression report — 2026-12-14

## Scope and host

This report records an execution of the synthetic corpus on the isolated QA tool container on 2026-12-14. It is not a run on CT116, not a browser E2E run, and not an Overleaf staging or production run. No application accounts, projects, databases, secrets, or production endpoints were used.

The runner copied each fixture into a fresh OS temporary directory, executed the declared command, checked the expected exit status, validated declared artifacts, removed the temporary directory, and parsed PDFs with `pdfinfo` (installed on this host).

## Tool availability

| Tool | Observed availability |
| --- | --- |
| latexmk | Installed (4.86) |
| pdfLaTeX | Installed (TeX Live 2025/dev) |
| XeLaTeX | Installed (TeX Live 2025/dev) |
| LuaLaTeX | Installed (LuaHBTeX 1.18.0) |
| Biber | Installed (2.20) |
| makeindex | Installed |
| SyncTeX | Installed |
| pdfinfo | Installed (25.06.0) |
| BibTeX | Not installed |
| DejaVu Serif font | Resolved by fontconfig |

## Result

```text
PASS biber-basic
PASS compile-error
PASS custom-class-package
PASS harness-timeout: timed out as expected
PASS image-basic
PASS large-project
PASS lualatex-basic
PASS makeindex-basic
SKIP multifile-bibtex: missing executable(s): bibtex
PASS pdflatex-basic
PASS synctex-basic
PASS tikz-pgfplots-basic
PASS xelatex-basic
SUMMARY PASS=12 FAIL=0 SKIP=1
```

## Interpretation

- pdfLaTeX, XeLaTeX and LuaLaTeX generated PDFs that passed signature, non-empty artifact and `pdfinfo` parsing checks.
- Biber, makeindex, SyncTeX, local class/package loading, TikZ/PGFPlots, generated PNG inclusion, 100-page PDF output, expected compile failure, and expected timeout passed.
- BibTeX is unverified on this host and is SKIP, not PASS.
- This proves only that these synthetic TeX fixtures work with the installed host toolchain. It does not prove that the Overleaf compile broker, sandbox, editor autosave, user isolation, invitations, WebSockets, or staging deployment work.
