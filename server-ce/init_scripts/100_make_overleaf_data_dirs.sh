#!/bin/bash
set -e

mkdir -p /var/lib/overleaf/data
chown www-data:www-data /var/lib/overleaf
chown www-data:www-data /var/lib/overleaf/data

mkdir -p /var/lib/overleaf/data/compiles
chown www-data:www-data /var/lib/overleaf/data/compiles

mkdir -p /var/lib/overleaf/data/output
chown www-data:www-data /var/lib/overleaf/data/output

mkdir -p /var/lib/overleaf/data/cache
chown www-data:www-data /var/lib/overleaf/data/cache

mkdir -p /var/lib/overleaf/data/template_files
chown www-data:www-data /var/lib/overleaf/data/template_files

mkdir -p /var/lib/overleaf/data/history
chown www-data:www-data /var/lib/overleaf/data/history

mkdir -p /var/lib/overleaf/tmp/projectHistories
chown www-data:www-data /var/lib/overleaf/tmp/projectHistories

mkdir -p /var/lib/overleaf/tmp/dumpFolder
chown www-data:www-data /var/lib/overleaf/tmp/dumpFolder

mkdir -p /var/lib/overleaf/tmp
chown www-data:www-data /var/lib/overleaf/tmp

mkdir -p /var/lib/overleaf/tmp/uploads
chown www-data:www-data /var/lib/overleaf/tmp/uploads

mkdir -p /var/lib/overleaf/tmp/dumpFolder
chown www-data:www-data /var/lib/overleaf/tmp/dumpFolder

# TeX runs as www-data. A tool run by root can create this folder first: LuaLaTeX then
# finds no OpenType font.
texmf="${TEXMFVAR:-/var/lib/overleaf/tmp/texmf-var}"
mkdir -p "$texmf"
chown -R www-data:www-data "$texmf"

# LuaTeX lists every installed font before its first document, which takes about 40 s.
# Do it once in the background, so that no user waits for it.
names="$texmf/luatex-cache/generic/names"
if command -v luaotfload-tool > /dev/null && ! compgen -G "$names/luaotfload-names.luc*" > /dev/null; then
  nice -n 15 /sbin/setuser www-data luaotfload-tool --update > /dev/null 2>&1 &
fi
