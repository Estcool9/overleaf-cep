# Synthetic LaTeX regression corpus

Run the fixtures in fresh temporary directories:

```sh
python3 qa/latex-regression/run.py
python3 qa/latex-regression/run.py --fixture pdflatex-basic --fixture biber-basic
```

The runner reports PASS, FAIL, or SKIP. PASS means the exact fixture command returned the expected exit status and every declared artifact passed validation. SKIP means a required executable or TeX package was unavailable. FAIL means the observed behavior differed from the fixture contract. Expected timeout fixtures pass only when the configured time limit is actually exceeded.

## Fixtures

| Fixture               | Toolchain                          | Expected artifact or behavior          |
| --------------------- | ---------------------------------- | -------------------------------------- |
| `pdflatex-basic`       | latexmk, pdfLaTeX                  | `main.pdf`                               |
| `xelatex-basic`        | latexmk, XeLaTeX, fontspec         | `main.pdf`                               |
| `lualatex-basic`       | latexmk, LuaLaTeX, fontspec        | `main.pdf`                               |
| `multifile-bibtex`     | latexmk, pdfLaTeX, BibTeX          | `main.pdf`; SKIP when BibTeX is absent |
| `biber-basic`          | latexmk, pdfLaTeX, Biber, biblatex | `main.pdf`                               |
| `makeindex-basic`      | latexmk, pdfLaTeX, makeindex       | `main.pdf`                               |
| `synctex-basic`        | latexmk, pdfLaTeX                  | PDF and SyncTeX source map              |
| `custom-class-package` | latexmk, pdfLaTeX                  | PDF using fixture-local class and package |
| `tikz-pgfplots-basic`  | latexmk, pdfLaTeX, TikZ, PGFPlots  | PDF with generated vector plot         |
| `image-basic`          | latexmk, pdfLaTeX, graphicx        | PDF embedding a generated PNG          |
| `large-project`        | latexmk, pdfLaTeX                  | Multi-page PDF                          |
| `compile-error`        | latexmk, pdfLaTeX                  | Non-zero compiler exit is expected     |
| `harness-timeout`      | Python 3                           | Command is terminated at the configured timeout |

All source content and generated images are synthetic. Each run uses a temporary working directory which is automatically removed. The runner does not print environment variables, credentials or full compiler output on success; on failure it emits a bounded tail with the temporary path redacted.

## Interpretation

Fixture definitions establish reproducible test inputs, not compatibility claims. Compatibility is recorded only for PASS results from an actual execution. A missing executable/package is SKIP, never PASS. The BibTeX and Biber fixtures are intentionally separate: a working Biber installation does not demonstrate that BibTeX is installed or functioning.
