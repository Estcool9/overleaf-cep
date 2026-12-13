# Synthetic LaTeX regression corpus

Run the fixtures in fresh temporary directories:

```sh
python3 qa/latex-regression/run.py
python3 qa/latex-regression/run.py --fixture pdflatex-basic --fixture biber-basic
```

The runner reports PASS, FAIL, or SKIP. PASS means the exact fixture command returned the expected exit status and every declared artifact passed validation. SKIP means a required executable or TeX package was unavailable. FAIL means the observed behavior differed from the fixture contract. Expected timeout fixtures pass only when the configured time limit is actually exceeded.

## Fixtures

- `pdflatex-basic`: latexmk with pdfLaTeX; expects `main.pdf`.
- `xelatex-basic`: latexmk with XeLaTeX and fontspec; expects `main.pdf`.
- `lualatex-basic`: latexmk with LuaLaTeX and fontspec; expects `main.pdf`.
- `multifile-bibtex`: latexmk, pdfLaTeX and BibTeX; expects `main.pdf`. It is skipped when BibTeX is absent.
- `biber-basic`: latexmk, pdfLaTeX, Biber and biblatex; expects `main.pdf`.
- `makeindex-basic`: latexmk, pdfLaTeX and makeindex; expects `main.pdf`.
- `synctex-basic`: latexmk with pdfLaTeX and `-synctex=1`; expects a PDF and SyncTeX source map. SyncTeX is a compiler feature, not a separate executable requirement.
- `custom-class-package`: latexmk and pdfLaTeX; expects a PDF using fixture-local class and package files.
- `tikz-pgfplots-basic`: latexmk, pdfLaTeX, TikZ and PGFPlots; expects a PDF with a generated vector plot.
- `image-basic`: latexmk, pdfLaTeX and graphicx; expects a PDF embedding a generated PNG.
- `large-project`: latexmk and pdfLaTeX; expects a multi-page PDF.
- `compile-error`: latexmk and pdfLaTeX; expects a non-zero compiler exit.
- `harness-timeout`: Python 3; expects the command to be terminated at the configured timeout.

All source content and generated images are synthetic. Each run uses a temporary working directory which is automatically removed. The runner does not print environment variables, credentials or full compiler output on success; on failure it emits a bounded tail with the temporary path redacted.

## Interpretation

Fixture definitions establish reproducible test inputs, not compatibility claims. Compatibility is recorded only for PASS results from an actual execution. A missing executable or package is SKIP, never PASS. The BibTeX and Biber fixtures are intentionally separate: a working Biber installation does not demonstrate that BibTeX is installed or functioning.
