#!/usr/bin/env bash
# Checks a running stack: pages, git bridge and one real compilation.
set -Eeuo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

docker compose exec -T web curl -fsS -o /dev/null http://127.0.0.1/login
echo "ok login page"
docker compose exec -T web curl -fsS -o /dev/null http://git-bridge:8000/status
echo "ok git bridge"

project=http://127.0.0.1:3013/project/000000000000000000000000
# shellcheck disable=SC1003
result="$(docker compose exec -T web curl -fsS -H 'Content-Type: application/json' -d @- "$project/compile" <<'JSON'
{"compile":{"options":{"compiler":"pdflatex","timeout":60},"rootResourcePath":"main.tex","resources":[{"path":"main.tex","content":"\\documentclass{article}\\usepackage[french]{babel}\\usepackage{tikz,siunitx}\\begin{document}\\SI{3}{\\meter}\\tikz\\draw (0,0)--(1,1);\\end{document}"}]}}
JSON
)"
docker compose exec -T web curl -fsS -X DELETE -o /dev/null "$project" || true
[[ "$result" == *'"status":"success"'* && "$result" == *output.pdf* ]] || { echo "Compilation failed: ${result:0:600}" >&2; exit 1; }
echo "ok compilation"
