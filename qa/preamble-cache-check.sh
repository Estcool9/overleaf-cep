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

echo '\newcommand{\who}{Grace}' > names.tex
compile
! cached && shows 'Bonsoir Grace' || { echo "FAIL stale preamble after a change in a loaded file"; exit 1; }
echo "ok preamble cache"
