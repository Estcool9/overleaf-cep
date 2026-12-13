# Synthetic LaTeX regression corpus

This corpus contains synthetic documents only. It never reads application databases, user uploads, credentials, or production paths.

## Run

```sh
python3 qa/latex-regression/run.py
# Or select fixtures:
python3 qa/latex-regression/run.py --fixture pdflatex-basic --fixture multifile-bibtex
```

The runner requires `latexmk` and the engine/tools named by each fixture. It runs in a fresh temporary directory, copies only the fixture sources, captures output, and validates generated PDFs by their PDF signature and non-zero size. It does not claim that an engine is supported merely because a fixture exists: each result reports PASS, FAIL, or SKIP (missing executable).

## Fixture contract

Each directory has `fixture.json`, source files, and an expected artifact declaration. Commands are executed with a fixture-local working directory. Expected PDFs are validated; logs and auxiliary files are retained only in the temporary directory and removed automatically.

Current coverage:
- `pdflatex-basic`: pdfLaTeX, one-file PDF.
- `xelatex-basic`: XeLaTeX, one-file PDF.
- `lualatex-basic`: LuaLaTeX, one-file PDF.
- `multifile-bibtex`: latexmk + pdfLaTeX + BibTeX, multi-file bibliography.
- `compile-error`: deliberately invalid input; non-zero compile result expected.

Additional Biber, makeindex, SyncTeX, custom class/package, PGFPlots/TikZ, image/font and stress/timeout fixtures are tracked as follow-up coverage; they are not reported as validated until executable fixtures are added and run.

## Acceptance rules

A PASS means the exact fixture command completed with its expected exit status and all declared artifacts passed validation on this host. SKIP means a required executable was not installed. FAIL means the observed behavior differed from the fixture contract. Keep raw logs out of public CI artifacts if they could contain environment data; this runner prints only a bounded, sanitized tail on failure.
