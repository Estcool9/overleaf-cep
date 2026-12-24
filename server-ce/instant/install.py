#!/usr/bin/env python3
"""Installs the PhiTeX Instant preview into the site: install.py RELEASE.zip VERSION

The official browser extension (AGPL-3.0, https://github.com/accl-kaust/PhiTeX-frontends)
runs here as part of the editor page, so nobody has to install it. shim.js stands
in for the extension functions it calls, and packages come through this site.
Each replacement below must match exactly once: a new release that changed there
stops the build instead of giving a broken preview.
"""
import pathlib
import shutil
import sys
import zipfile

release, version = sys.argv[1:]
here = pathlib.Path(__file__).parent
site = pathlib.Path('/overleaf/services/web/public/instant')


def replace(name, old, new):
    path = site / name
    text = path.read_text()
    if text.count(old) != 1:
        sys.exit(f'{name}: expected one {old!r}, found {text.count(old)}')
    path.write_text(text.replace(old, new))


shutil.rmtree(site, ignore_errors=True)
with zipfile.ZipFile(release) as archive:
    archive.extractall(site)
for unused in ('manifest.json', 'popup.html', 'dist/popup.js', 'dist/content.js', 'dist/dashboard.js', 'dist/folders.js', 'dist/background-chrome.js'):
    (site / unused).unlink()

hosts = '["https://v1.shelf.phitex.org/tl2026/", "https://shelf-phitex-v1.pages.dev/tl2026/"]'
for name in ('dist/engine-worker.js', 'dist/common/shelf.js'):
    replace(name, 'HOSTS = ' + hosts, 'HOSTS = [self.location.origin + "/instant/shelf/tl2026/"]')
replace('engine.html', '<script type="module" src="dist/engine-boot.js">', '<script src="shim.js"></script>\n<script type="module" src="dist/engine-boot.js">')

# PhiTeX looks up a figure with an accent in its name by the name's bytes, one character
# each ("PrÃ©" for "Pré"): each project file is given under that name too.
replace(
    'dist/engine-worker.js',
    """      binaries.set(file, bytes);
      for (const c of cores2()) void c.then((core) => core?.provide(file, { path: "./" + file, bytes }));""",
    """      for (const name2 of namesRead(file)) {
        binaries.set(name2, bytes);
        for (const c of cores2()) void c.then((core) => core?.provide(name2, { path: "./" + name2, bytes }));
      }""",
)
replace(
    'dist/engine-worker.js',
    """      binaries.delete(file);
      for (const c of cores2()) void c.then((core) => core?.withdraw(file));""",
    """      for (const name2 of namesRead(file)) {
        binaries.delete(name2);
        for (const c of cores2()) void c.then((core) => core?.withdraw(name2));
      }""",
)
replace(
    'dist/engine-worker.js',
    'var binaries = /* @__PURE__ */ new Map();',
    'var binaries = /* @__PURE__ */ new Map();\n'
    'var namesRead = (file) => new Set([file, String.fromCharCode(...new TextEncoder().encode(file))]);',
)

# Of the background page, keep the answers to the settings panel. Not the packages fetched ahead.
background = site / 'dist/background.js'
kept, found, _rest = background.read_text().partition("// What's new: after an update")
if not found:
    sys.exit('dist/background.js: the part to leave out was not found')
background.write_text(kept + 'const ahead = () => undefined;\n')

(site / 'shim.js').write_text((here / 'shim.js').read_text().replace('@VERSION@', version))
print(f'PhiTeX Instant {version} installed in {site}')
