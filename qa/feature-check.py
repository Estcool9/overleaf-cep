#!/usr/bin/env python3
"""End-to-end feature check with two throwaway accounts.

Run it inside the web container; it creates the accounts, exercises the features
over HTTP, then deletes everything it created:
  docker compose exec -T web python3 - < qa/feature-check.py
"""
import http.cookiejar, json, re, secrets, subprocess, sys, tempfile, time
import urllib.error, urllib.parse, urllib.request

BASE = 'http://127.0.0.1'
WEB = '/overleaf/services/web'
RUN = secrets.token_hex(4)
failures = []


def script(name, *args):
    out = subprocess.run(['/sbin/setuser', 'www-data', 'node', f'modules/server-ce-scripts/scripts/{name}', *args],
                         cwd=WEB, capture_output=True, text=True)
    if out.returncode:
        raise RuntimeError(f'{name}: {(out.stderr or out.stdout)[-400:]}')
    return out.stdout + out.stderr


class Client:
    def __init__(self):
        self.jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.jar))
        self.csrf = ''

    def request(self, method, path, body=None):
        headers = {'Accept': 'application/json, text/html', 'X-Csrf-Token': self.csrf}
        data = None
        if body is not None:
            data = json.dumps(body).encode()
            headers['Content-Type'] = 'application/json'
        req = urllib.request.Request(urllib.parse.urljoin(BASE, path), data, headers, method=method)
        try:
            with self.opener.open(req, timeout=200) as res:
                return res.status, res.read()
        except urllib.error.HTTPError as err:
            return err.code, err.read()

    def page(self, path):
        status, body = self.request('GET', path)
        found = re.search(rb'name="ol-csrfToken" content="([^"]+)"', body)
        if found:
            self.csrf = found.group(1).decode()
        return status, body.decode('utf-8', 'replace')

    def json(self, method, path, body=None):
        status, raw = self.request(method, path, body)
        if status >= 400:
            raise RuntimeError(f'{method} {path} -> {status} {raw[:200]!r}')
        return json.loads(raw or b'null')


def check(name):
    def run(fn):
        try:
            detail = fn()
            print(f'ok    {name}' + (f' ({detail})' if detail else ''))
        except Exception as err:  # report every feature, not only the first failure
            failures.append(name)
            print(f'FAIL  {name}: {err}')
    return run


def expect(condition, message):
    if not condition:
        raise RuntimeError(message)


def account(kind, *flags):
    email = f'check-{kind}-{RUN}@example.com'
    url = re.search(r'https?://[^\s"]+/user/activate\?token=[0-9a-f]+&user_id=[0-9a-f]{24}',
                    script('create-user.mjs', *flags, f'--email={email}')).group(0)
    client = Client()
    status, _ = client.page(urllib.parse.urlsplit(url)._replace(scheme='', netloc='').geturl())
    expect(status == 200, f'activation page {status}')
    client.page('/login')  # any page gives the CSRF token
    query = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
    fresh = secrets.token_urlsafe(18)
    client.request('POST', '/user/password/set', {'passwordResetToken': query['token'][0], 'password': fresh, 'email': email})
    client = Client()
    client.page('/login')
    client.json('POST', '/login', {'email': email, 'password': fresh})
    status, _ = client.page('/project')
    expect(status == 200, f'dashboard {status}')
    return email, client


admin_email, admin = account('admin', '--admin')
user_email, user = account('user')
print('ok    accounts, activation and login')
project = admin.json('POST', '/project/new', {'projectName': f'check {RUN}', 'template': 'example'})['project_id']
try:
    @check('compilation, PDF and SyncTeX')
    def _():
        start = time.time()
        res = admin.json('POST', f'/project/{project}/compile', {'check': 'silent', 'draft': False, 'incrementalCompilesEnabled': True})
        expect(res['status'] == 'success', res['status'])
        pdf = next(f for f in res['outputFiles'] if f['path'] == 'output.pdf')
        status, body = admin.request('GET', pdf['url'])
        expect(status == 200 and body[:4] == b'%PDF', f'pdf {status}')
        expect(any(f['path'] == 'output.synctex.gz' for f in res['outputFiles']), 'no synctex')
        return f'{len(body) // 1024} kB in {time.time() - start:.1f} s'

    @check('editor page and premium switches')
    def _():
        status, html = admin.page(f'/project/{project}')
        expect(status == 200, status)
        missing = [m for m in ('symbol', 'track') if m not in html.lower()]
        expect(not missing, f'missing {missing}')

    @check('track changes and comments')
    def _():
        status, _body = admin.request('POST', f'/project/{project}/track_changes', {'on': True})
        expect(status < 300, status)
        admin.json('GET', f'/project/{project}/threads')
        admin.json('GET', f'/project/{project}/ranges')
        admin.request('POST', f'/project/{project}/track_changes', {'on': False})

    @check('full history')
    def _():
        updates = admin.json('GET', f'/project/{project}/updates?min_count=10')['updates']
        expect(updates, 'no history entry')
        return f'{len(updates)} entries'

    @check('restore a file from the history')
    def _():
        latest = admin.json('GET', f'/project/{project}/updates?min_count=1')['updates'][0]['toV']
        restored = admin.json('POST', f'/project/{project}/revert_file', {'version': latest, 'pathname': 'main.tex'})
        expect(restored.get('type') == 'doc', restored)

    @check('LuaLaTeX finds an OpenType font by its name')
    def _():
        with tempfile.TemporaryDirectory() as tmp:
            subprocess.run(['chown', 'www-data', tmp], check=True)
            with open(f'{tmp}/a.tex', 'w') as f:
                f.write(r'\documentclass{article}\usepackage{fontspec}\setmainfont{TeX Gyre Termes}\begin{document}Ada\end{document}')
            subprocess.run(['/sbin/setuser', 'www-data', 'lualatex', '-interaction=batchmode', 'a.tex'], cwd=tmp, capture_output=True, timeout=180)
            fonts = subprocess.run(['pdffonts', 'a.pdf'], cwd=tmp, capture_output=True, text=True).stdout
        expect('Termes' in fonts, 'font not used')

    @check('isolation between accounts')
    def _():
        for path in (f'/project/{project}', f'/project/{project}/download/zip'):
            status, _body = user.request('GET', path)
            expect(status in (403, 404), f'{path} -> {status}')
        for path in ('/admin/user', '/admin/project', '/admin/instance-stats'):
            status, body = user.request('GET', path)
            expect(status in (403, 404) or b'estricted' in body, f'{path} -> {status}')

    @check('administration pages')
    def _():
        for path in ('/admin', '/admin/user', '/admin/project', '/admin/instance-stats'):
            status, _body = admin.page(path)
            expect(status == 200, f'{path} -> {status}')

    @check('Git clone and push')
    def _():
        created = admin.json('POST', '/git-bridge/personal-access-tokens', {})
        access = next(v for v in created.values() if str(v).startswith('olp_'))
        with tempfile.TemporaryDirectory() as tmp:
            def git(*args):
                out = subprocess.run(['git', '-c', 'user.name=check', '-c', f'user.email={admin_email}', *args], cwd=tmp, capture_output=True, text=True)
                expect(out.returncode == 0, out.stderr.replace(access, '***')[-300:])
            git('clone', '-q', f'http://git:{access}@127.0.0.1/git/{project}', 'p')
            with open(f'{tmp}/p/pushed.tex', 'w') as f:
                f.write('pushed through git\n')
            git('-C', 'p', 'add', '.')
            git('-C', 'p', 'commit', '-qm', 'check')
            git('-C', 'p', 'push', '-q')
        paths = [e['path'] for e in admin.json('GET', f'/project/{project}/entities')['entities']]
        expect('/pushed.tex' in paths, f'pushed file missing: {paths}')

    @check('template gallery (admin publishing only)')
    def _():
        status, _body = admin.page('/templates/all')
        expect(status == 200, status)
        status, _body = user.request('POST', f'/template/new/{project}', {})
        expect(status in (403, 404), f'plain user could publish: {status}')

    @check('Nextcloud link available')
    def _():
        status, body = admin.request('GET', '/user/nextcloud/status')
        expect(status == 200, f'{status} {body[:120]!r}')

    @check('live collaboration handshake')
    def _():
        status, body = admin.request('GET', f'/socket.io/1/?projectId={project}&t={int(time.time())}')
        expect(status == 200 and b'websocket' in body, f'{status} {body[:80]!r}')

    @check('project inspection')
    def _():
        status, body = admin.request('POST', f'/project/{project}/project-inspection/analyze', {})
        expect(status < 500, f'{status} {body[:120]!r}')
finally:
    for email in (admin_email, user_email):
        try:
            script('delete-user.mjs', f'--email={email}', '--skip-email')
        except RuntimeError as err:
            failures.append('cleanup')
            print(f'FAIL  cleanup of {email}: {err}')

print(f'{len(failures)} failure(s)' if failures else 'all features ok')
sys.exit(1 if failures else 0)
