"""Allocated Portland public GET research; same origin, robots, <=8 attempts."""
from datetime import datetime, timezone
from hashlib import sha256
import ipaddress
import json
import os
from pathlib import Path
import re
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-portland-20261210'
HOST = 'https://www.portlandmaps.com'
UA = 'SignFlow-public-source-review/1.0'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def save(path, data):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(data)
        handle.flush()
        os.fsync(handle.fileno())


def main():
    name, path, kind = sys.argv[1:]
    if not re.fullmatch(r'[a-z0-9-]{1,50}', name) or not path.startswith('/') or path.startswith('//'):
        raise ValueError('ALLOCATED_PATH_INVALID')
    parsed = urllib.parse.urlsplit(HOST + path)
    if parsed.netloc != 'www.portlandmaps.com' or parsed.username or parsed.password or parsed.fragment:
        raise ValueError('ORIGIN_INVALID')
    OUT.mkdir(mode=0o700, parents=True, exist_ok=True)
    manifest = OUT / 'requests.private.json'
    entries = json.loads(manifest.read_text()) if manifest.exists() else []
    if len(entries) >= 8 or any(e.get('terminal') for e in entries):
        raise ValueError('BUDGET_OR_TERMINAL_STOP')
    if any(e['name'] == name for e in entries):
        raise ValueError('NO_AUTOMATIC_REPLAY')
    if kind == 'ROBOTS':
        if path != '/robots.txt' or entries:
            raise ValueError('ROBOTS_FIRST_EXACT_PATH')
    else:
        robots = next((e for e in entries if e['kind'] == 'ROBOTS'), None)
        if not robots or robots.get('status') not in (200, 404):
            raise ValueError('ROBOTS_POLICY_UNAVAILABLE')
        policy = urllib.robotparser.RobotFileParser()
        policy.parse((OUT / robots['rawFile']).read_text().splitlines() if robots['status'] == 200 else ['User-agent: *', 'Disallow:'])
        if not policy.can_fetch(UA, HOST + path):
            raise ValueError('ROBOTS_DISALLOWED_NO_REQUEST')
        time.sleep(max(1.1, policy.crawl_delay(UA) or 0))
    row = {'sequence': len(entries) + 1, 'name': name, 'kind': kind,
           'url': HOST + path, 'method': 'GET', 'observedAt': datetime.now(timezone.utc).isoformat()}
    body = b''
    try:
        addresses = socket.getaddrinfo('www.portlandmaps.com', 443, type=socket.SOCK_STREAM)
        if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):
            raise OSError('NONPUBLIC_DNS')
        opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
        request = urllib.request.Request(HOST + path, headers={'User-Agent': UA,
            'Accept': 'text/html,application/json,text/plain,application/javascript'})
        try:
            response = opener.open(request, timeout=25)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(2_000_001)
            row.update(status=response.code, contentType=response.headers.get('Content-Type', ''),
                       location=response.headers.get('Location'))
        row['terminal'] = row['status'] != 200 and not (kind == 'ROBOTS' and row['status'] == 404)
        if len(body) > 2_000_000:
            row.update(terminal=True, outcome='UNAVAILABLE', reason='BODY_LIMIT_TRUNCATED')
        elif row['status'] in (401, 403, 429):
            row.update(outcome='NOT_ALLOWED', reason='HTTP_' + str(row['status']))
        elif row['terminal']:
            row.update(outcome='UNAVAILABLE', reason='HTTP_' + str(row['status']))
        elif kind == 'ROBOTS':
            if row['status'] == 200 and body.lstrip().startswith(b'<'):
                row.update(terminal=True, outcome='UNAVAILABLE', reason='ROBOTS_HTML_NOT_POLICY')
            else:
                row['outcome'] = 'READ'
        else:
            row['outcome'] = 'READ'
            if 'html' in row['contentType'].lower():
                doc = Document(body).root
                text = doc.text()
                challenge = any(n.tag in ('input', 'div', 'iframe') and (
                    n.tag == 'input' and n.attrs.get('type', '').lower() == 'password' or
                    re.search(r'g-recaptcha|hcaptcha|cf-chl|login-required|paywall', n.attrs.get('id', '') + ' ' + n.attrs.get('class', ''), re.I)) for n in doc.walk())
                if challenge or re.search(r'verify you are human|access denied|sign in to (?:view|continue)|login required', text, re.I):
                    row.update(terminal=True, outcome='NOT_ALLOWED', reason='VISIBLE_ACCESS_CONTROL')
    except OSError as error:
        row.update(terminal=True, outcome='UNAVAILABLE', errorType=type(error).__name__, reason='TRANSPORT_UNAVAILABLE')
    row.update(bytes=len(body), httpResponseReceived='status' in row)
    if body:
        row.update(rawHash='sha256:' + sha256(body).hexdigest(), rawFile=sha256(body).hexdigest() + '.response')
        if not (OUT / row['rawFile']).exists():
            save(OUT / row['rawFile'], body)
    entries.append(row)
    # This private manifest is append-only by replay; existing raw bodies never change.
    encoded = (json.dumps(entries, indent=2) + '\n').encode()
    if not manifest.exists():
        save(manifest, encoded)
    else:
        manifest.write_bytes(encoded)
    print(json.dumps({k: row[k] for k in ('sequence', 'kind', 'status', 'outcome', 'reason', 'bytes', 'rawHash', 'httpResponseReceived') if k in row}))


if __name__ == '__main__':
    main()
