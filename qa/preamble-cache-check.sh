#!/usr/bin/env bash
# Checks the preamble cache inside the web container:
#   docker compose exec -T -u www-data web bash -s < qa/preamble-cache-check.sh
set -Eeuo pipefail
work="$(mktemp -d)"
export PREAMBLE_CACHE_DIR="$work/cache"
trap 'rm -rf "$work"' EXIT
mkdir "$work/doc" && cd "$work/doc"

compile() { latexmk -cd -f -jobname=output -auxdir="$PWD" -outdir="$PWD" -synctex=1 -interaction=batchmode -pdf "$PWD/main.tex" > ../log 2>&1; }
cached() { grep -q 'format=preamble' ../log; }
shows() { pdftotext output.pdf - | grep -q "$1"; }
write() { printf '%s\n' '\documentclass{article}' '\usepackage[french]{babel}' '\usepackage{tikz,hyperref}' '\input{names}' '\begin{document}' "$1 \\who" '\end{document}' > main.tex; }

echo '\newcommand{\who}{Ada}' > names.tex
write Bonjour
compile
cached && { echo "FAIL first run used a cache"; exit 1; }
for _ in $(seq 1 120); do compgen -G "$PREAMBLE_CACHE_DIR/*/meta.json" > /dev/null && break; sleep 0.5; done
grep -q '"usable": true' "$PREAMBLE_CACHE_DIR"/*/meta.json || { echo "FAIL cache not usable"; cat "$PREAMBLE_CACHE_DIR"/*/meta.json; exit 1; }

write Bonsoir
compile
cached && shows 'Bonsoir Ada' || { echo "FAIL cached run"; tail -5 ../log; exit 1; }

# Another document with the same preamble starts with the format; with another loaded file it does not.
mkdir "$work/other" "$work/third" && cp main.tex names.tex "$work/other" && cp main.tex "$work/third" && echo '\newcommand{\who}{Alan}' > "$work/third/names.tex"
for _ in $(seq 1 240); do pgrep -f pdflatex-cached > /dev/null || break; sleep 0.5; done
cd "$work/other" && compile
cached && shows 'Bonsoir Ada' || { echo "FAIL preamble not shared"; tail -5 ../log; exit 1; }
cd "$work/third" && compile
! cached && shows 'Bonsoir Alan' || { echo "FAIL preamble shared although a loaded file differs"; exit 1; }
cd "$work/doc"

echo '\newcommand{\who}{Grace}' > names.tex
compile
! cached && shows 'Bonsoir Grace' || { echo "FAIL stale preamble after a change in a loaded file"; exit 1; }
echo "ok preamble cache"

# Kept figures: reused when the text changes, drawn again when a definition does.
kept() { grep -q 'format=figures' ../log; }
settled() { for _ in $(seq 1 240); do pgrep -f pdflatex-cached > /dev/null || return 0; sleep 0.5; done; }
figure() {
  printf '%s\n' '\documentclass{article}' '\usepackage{pgfplots}' '\begin{document}' "\\newcommand{\\who}{$2}" '' "$1" '' \
    '\begin{tikzpicture}\begin{axis}[title=\who]\addplot3[surf,samples=45]{x*y};\end{axis}\end{tikzpicture}' \
    '\begin{tikzpicture}\begin{axis}\addplot table{' '0 1' '2 3' '};\end{axis}\end{tikzpicture}' '\end{document}' > main.tex
}
figure Bonjour Ada
compile
settled
figure Bonsoir Ada
compile
kept && shows Bonsoir && shows Ada || { echo "FAIL figures not kept"; cat "$PREAMBLE_CACHE_DIR"/*/meta.json; tail -5 ../log; exit 1; }
figure Bonsoir Grace
compile
! kept && shows Grace || { echo "FAIL old figure after a definition changed"; exit 1; }
settled
figure Salut Grace
compile
kept && shows Salut && shows Grace || { echo "FAIL figures not kept after they were drawn again"; exit 1; }
# An error in the text: plain pdflatex reports it once, then the same error does not slow down.
figure 'Oups \unknown' Grace
compile || true
grep -q 'format=pdflatex' ../log || { echo "FAIL error not confirmed by plain pdflatex"; exit 1; }
settled
figure 'Encore \unknown' Grace
compile || true
! grep -q 'format=pdflatex' ../log && shows Encore && grep -q '^! Undefined' output.log || { echo "FAIL error compiled in full again"; exit 1; }
[[ ! -e output.mmz ]] || { echo "FAIL output.mmz left in the project"; exit 1; }
echo "ok kept figures"
