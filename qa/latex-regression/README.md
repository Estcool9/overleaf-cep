# Synthetic LaTeX regression corpus

Run all fixtures in isolated temporary directories:

```sh
python3 qa/latex-regression/run.py
```

Run selected fixtures:

```sh
python3 qa/latex-regression/run.py --fixture pdflatex-basic --fixture biber-basic
```

The runner reports PASS, FAIL, or SKIP. PASS means the fixture command returned the expected exit status and every declared artifact passed validation. SKIP means a required executable or TeX package is unavailable. FAIL means the observed behavior differed from the fixture contract. Expected timeout fixtures pass only when the configured time limit is actually exceeded.

## Fixtures

- `pdflatex-basic`: latexmk and pdfLaTeX; expects a valid `main.pdf`.
- `xelatex-basic`: latexmk, XeLaTeX and fontspec; expects a valid PDF with an explicitly selected system font.
- `lualatex-basic`: latexmk, LuaLaTeX and fontspec; expects a valid PDF with an explicitly selected system font.
- `multifile-bibtex`: latexmk, pdfLaTeX and BibTeX; expects a PDF from multiple sources and a bibliography.
- `biber-basic`: latexmk, pdfLaTeX, Biber and biblatex; expects a PDF with a citation and bibliography.
- `makeindex-basic`: latexmk, pdfLaTeX and makeindex; expects `main.pdf` and `main.ind`.
- `synctex-basic`: latexmk and pdfLaTeX with SyncTeX enabled; expects a PDF and `main.synctex.gz`.
- `custom-class-package`: latexmk and pdfLaTeX; loads a fixture-local custom class and package.
- `tikz-pgfplots-basic`: latexmk, pdfLaTeX, TikZ and PGFPlots; expects a PDF with a vector plot.
- `image-basic`: latexmk, pdfLaTeX and graphicx; embeds a generated PNG in a PDF.
- `large-project`: latexmk and pdfLaTeX; produces a 100-page synthetic PDF.
- `compile-error`: latexmk and pdfLaTeX; expects a non-zero compiler exit.
- `harness-timeout`: Python 3; expects the command to be terminated at the configured timeout.

All source content and generated images are synthetic. Each fixture runs in a fresh temporary directory that is automatically removed. The runner does not print environment variables, credentials or full compiler output on success. On failure it emits a bounded log tail with the temporary path redacted. When `pdfinfo` is installed, every PDF is also parsed and checked for page metadata; without it, the runner still checks the PDF signature and minimum size.

## Interpretation

Fixture definitions establish reproducible inputs, not compatibility claims. Compatibility is recorded only for PASS results from an actual execution. A missing executable or TeX package is SKIP, never PASS. BibTeX and Biber are separate fixtures: the presence of one does not prove that the other is installed or functioning.
