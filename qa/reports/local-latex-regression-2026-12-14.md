# Local LaTeX regression report — 2026-12-14

## Scope and host

This report records an execution of the synthetic corpus on the isolated QA tool container on 2026-12-14. It is not a run on CT116, not a browser E2E run, and not an Overleaf staging or production run. No application accounts, projects, databases, secrets, or production endpoints were used.

Each fixture was copied into a fresh OS temporary directory, executed with its declared command, checked against its expected exit status, and cleaned up automatically. Every generated PDF was checked for its PDF signature and minimum size, then parsed by `pdfinfo`.

## Tool availability

- latexmk 4.86: installed.
- pdfLaTeX: TeX Live 2025/dev, installed.
- XeLaTeX: TeX Live 2025/dev, installed.
- LuaLaTeX: LuaHBTeX 1.18.0, installed.
- Biber 2.20: installed.
- makeindex: installed.
- SyncTeX: installed as a TeX Live compiler feature.
- pdfinfo 25.06.0: installed.
- BibTeX: not installed.
- DejaVu Serif: resolved by fontconfig.

## Results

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
- Biber, makeindex, SyncTeX, local class/package loading, TikZ/PGFPlots, generated PNG inclusion, 100-page PDF output, expected compile failure and expected timeout passed.
- BibTeX is unverified on this host and is SKIP, not PASS.
- This proves only that the synthetic fixtures work with the installed host TeX toolchain. It does not prove that the Overleaf compile broker, sandbox, editor autosave, user isolation, invitations, WebSockets, or staging deployment work.
