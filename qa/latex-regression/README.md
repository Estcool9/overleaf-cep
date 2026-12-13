# Synthetic LaTeX regression corpus

Run the fixtures in fresh temporary directories:

```sh
python3 qa/latex-regression/run.py
python3 qa/latex-regression/run.py --fixture pdflatex-basic --fixture biber-basic
```

The runner reports PASS, FAIL, or SKIP. PASS means the exact fixture command returned the expected exit status and every declared artifact passed validation. SKIP means a required executable or TeX package was unavailable. FAIL means the observed behavior differed from the fixture contract. Expected timeout fixtures pass only when the configured time limit is actually exceeded.

## Fixtures

| Fixture                | Toolchain                          | Expected artifact or behavior     |
| ---------------------- | ---------------------------------- | --------------------------------- |
| `pdflatex-basic`       | latexmk, pdfLaTeX                  | `main.pdf`                        |
| `xelatex-basic`        | latexmk, XeLaTeX, fontspec         | `main.pdf`, explicit system font  |
| `lualatex-basic`       | latexmk, LuaLaTeX, fontspec        | `main.pdf`, explicit system font  |
| `multifile-bibtex`     | latexmk, pdfLaTeX, BibTeX          | `main.pdf`; SKIP if BibTeX absent |
| `biber-basic`          | latexmk, pdfLaTeX, Biber, biblatex | `main.pdf`                        |
| `makeindex-basic`      | latexmk, pdfLaTeX, makeindex       | `main.pdf` and `main.ind`         |
| `synctex-basic`        | latexmk, pdfLaTeX, SyncTeX         | PDF and SyncTeX source map        |
| `custom-class-package` | latexmk, pdfLaTeX                  | PDF using local class and package |
| `tikz-pgfplots-basic`  | latexmk, pdfLaTeX, TikZ, PGFPlots  | PDF with generated vector plot    |
| `image-basic`          | latexmk, pdfLaTeX, graphicx        | PDF embedding a generated PNG     |
| `large-project`        | latexmk, pdfLaTeX                  | 100-page synthetic PDF            |
| `compile-error`        | latexmk, pdfLaTeX                  | Non-zero compiler exit expected   |
| `harness-timeout`      | Python 3                           | Command terminated at timeout     |

All source content and generated images are synthetic. Each run uses a temporary working directory which is automatically removed. The runner does not print environment variables, credentials or full compiler output on success; on failure it emits a bounded tail with the temporary path redacted. When `pdfinfo` is installed, every PDF is also parsed and checked for a page count; otherwise the runner still checks the PDF signature and minimum size.

## Interpretation

Fixture definitions establish reproducible test inputs, not compatibility claims. Compatibility is recorded only for PASS results from an actual execution. A missing executable or TeX package is SKIP, never PASS. The BibTeX and Biber fixtures are intentionally separate: a working Biber installation does not demonstrate that BibTeX is installed or functioning.
