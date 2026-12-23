#!/usr/bin/env python3
"""In a throwaway container without network: pdflatex against pdflatex-cached on copies of real projects.
Prints ids, times and verdicts, never document text."""
import glob, json, os, re, shutil, subprocess, sys, time, importlib.machinery, importlib.util
SRC, W, TOOL = '/src', '/tmp/w', '/eb/pdflatex-cached'
os.environ.update(SOURCE_DATE_EPOCH='1700000000', FORCE_SOURCE_DATE='1', HOME='/tmp/home', PREAMBLE_CACHE_DIR='/tmp/pc')
for d in ('/tmp/home', '/tmp/pc'): os.makedirs(d, exist_ok=True)
loader = importlib.machinery.SourceFileLoader('c', TOOL); sys.dont_write_bytecode = True
c = importlib.util.module_from_spec(importlib.util.spec_from_loader('c', loader)); loader.exec_module(c)
def main_of(d):
    f = os.path.join(d, 'output.fls')
    for l in open(f, errors='replace') if os.path.exists(f) else []:
        if l.startswith('INPUT ') and l.strip().endswith('.tex') and 'texlive' not in l:
            p = re.sub(r'^.*compiles/[^/]*/', '', l[6:].strip()); p = p[2:] if p.startswith('./') else p
            if os.path.exists(os.path.join(d, p)): return p
def lm(p, m, tool):
    s = time.time()
    try: r = subprocess.run(['latexmk', '-norc', '-cd', '-f', '-jobname=output', f'-auxdir={p}', f'-outdir={p}', '-synctex=1', '-interaction=batchmode', '-pdf', *(['-e', f'$pdflatex=q(python3 {TOOL} %O %S);'] if tool else ['-e', '$go_mode=3;']), '-e', '$go_mode=3;', f'{p}/{m}'], cwd=p, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=170); rc = r.returncode; runs = len(re.findall(rb'^Run number \d+ of .*latex', r.stdout, re.M))
    except subprocess.TimeoutExpired: rc, runs = 'timeout', 0
    return round(time.time() - s, 2), rc, runs
def settle():
    time.sleep(1)
    for _ in range(600):
        if subprocess.run(['pgrep', '-f', 'python3 ' + TOOL], stdout=subprocess.DEVNULL).returncode: return
        time.sleep(0.5)
def edit(p, m, new):
    f = os.path.join(p, m); s = open(f, 'rb').read(); i = s.rfind(b'\\end{document}'); open(f, 'wb').write(s[:i] + new + s[i:])
def verdict(a, b):
    a, b = a + '/output.pdf', b + '/output.pdf'
    if not (os.path.exists(a) and os.path.exists(b)): return 'nopdf'
    return 'same' if c.same_look(a, b) else 'DIFF'
want = sys.argv[1:]
for d in sorted(glob.glob(SRC + '/*')):
    pid = os.path.basename(d).split('-')[0][-6:]; m = main_of(d)
    if not m or (want and pid not in want): continue
    shutil.rmtree(W, ignore_errors=True); shutil.rmtree('/tmp/pc', ignore_errors=True); os.makedirs('/tmp/pc')
    a, b = W + '/a', W + '/b'
    for p in (a, b):
        shutil.copytree(d, p)
        for f in glob.glob(p + '/output.*'): os.path.isfile(f) and os.unlink(f)
    lm(a, m, 0); lm(b, m, 1); settle()
    out = dict(id=pid)
    meta = [json.load(open(f)) for f in glob.glob('/tmp/pc/*/meta.json')]
    if meta: out['pre'] = meta[0]['usable']; f = meta[0].get('figures') or {}; out['fig'] = f.get('usable'); out['why'] = f.get('reason') or meta[0].get('reason')
    for k in (1, 2):
        for p in (a, b): edit(p, m, b'\n\nMot%d ajoute.\n\n' % k)
        ta, tb = lm(a, m, 0), lm(b, m, 1)
    out.update(tex=ta, cached=tb, edit=verdict(a, b))
    if f.get('usable') if meta else False:
        # a definition changes in front of all figures: they must follow
        for p in (a, b):
            t = open(f'{p}/{m}', 'rb').read(); open(f'{p}/{m}', 'wb').write(re.sub(rb'(?m)^([^%\n]*?\\begin\s*\{document\})', lambda x: x[1] + b'\\tikzset{every picture/.append style={line width=2pt}}', t, count=1))
        lm(a, m, 0); td = lm(b, m, 1); out['define'] = [td[0], verdict(a, b)]; settle(); td = lm(b, m, 1); out['redrawn'] = [td[0], verdict(a, b)]
    out['left'] = [x for x in os.listdir(b) if 'mmz' in x or 'memo' in x]
    print(json.dumps(out), flush=True)
