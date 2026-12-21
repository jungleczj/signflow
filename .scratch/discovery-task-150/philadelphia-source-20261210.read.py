"""Bounded GET capture for explicitly published Philadelphia open-data paths."""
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
OUT = ROOT / 'private/discovery-contact-review-20261205/task150-philadelphia-20261210'
HOSTS = {'opendataphilly.org', 'phl.carto.com', 'metadata.phila.gov', 'cityofphiladelphia.github.io', 'data.phila.gov'}
UA = 'SignFlow-public-source-review/1.0'
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from primary_application_fields import Document


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def save(path, body):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(body)
        handle.flush()
        os.fsync(handle.fileno())


def main():
    name, url, kind = sys.argv[1:]
    parsed = urllib.parse.urlsplit(url)
    if not re.fullmatch(r'[a-z0-9-]{1,60}', name) or parsed.scheme != 'https' or parsed.hostname not in HOSTS or parsed.username or parsed.password or parsed.port not in (None, 443) or parsed.fragment:
        raise ValueError('ALLOCATED_URL_INVALID')
    OUT.mkdir(mode=0o700, parents=True, exist_ok=True)
    manifest = OUT / 'requests.private.json'
    entries = json.loads(manifest.read_text()) if manifest.exists() else []
    # Two additional web documentation operations are recorded separately.
    if len(entries) >= 10 or any(e['name'] == name for e in entries):
        raise ValueError('TOTAL_BUDGET_OR_REPLAY')
    own = [e for e in entries if urllib.parse.urlsplit(e['url']).hostname == parsed.hostname]
    if any(e.get('terminal') for e in own):
        raise ValueError('ORIGIN_STOPPED_NO_RETRY')
    if kind == 'ROBOTS':
        if own or parsed.path != '/robots.txt' or parsed.query:
            raise ValueError('ROBOTS_FIRST')
    else:
        robot = next((e for e in own if e['kind'] == 'ROBOTS'), None)
        if not robot or robot.get('status') not in (200, 404):
            raise ValueError('ROBOTS_UNAVAILABLE')
        policy = urllib.robotparser.RobotFileParser()
        policy.parse((OUT / robot['rawFile']).read_text().splitlines() if robot['status'] == 200 else ['User-agent: *', 'Disallow:'])
        if not policy.can_fetch(UA, url):
            raise ValueError('ROBOTS_DISALLOWED_NO_REQUEST')
        time.sleep(max(1.1, policy.crawl_delay(UA) or 0))
    row = {'sequence': len(entries) + 1, 'name': name, 'kind': kind, 'url': url,
        'method': 'GET', 'observedAt': datetime.now(timezone.utc).isoformat()}
    body = b''
    try:
        addresses = socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM)
        if not addresses or any(not ipaddress.ip_address(a[4][0]).is_global for a in addresses):
            raise OSError('NONPUBLIC_DNS')
        opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
        request = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/json,text/plain'})
        try:
            response = opener.open(request, timeout=25)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(3_000_001)
            row.update(status=response.code, contentType=response.headers.get('Content-Type', ''), location=response.headers.get('Location'))
        row['terminal'] = row['status'] != 200 and not (kind == 'ROBOTS' and row['status'] == 404)
        row['outcome'] = 'NOT_ALLOWED' if row['status'] in (401, 403, 429) else 'UNAVAILABLE' if row['terminal'] else 'READ'
        if len(body) > 3_000_000:
            row.update(terminal=True, outcome='UNAVAILABLE', reason='BODY_LIMIT_TRUNCATED')
        elif kind == 'ROBOTS' and row['status'] == 200 and body.lstrip().startswith(b'<'):
            row.update(terminal=True, outcome='UNAVAILABLE', reason='ROBOTS_HTML_NOT_POLICY')
        elif kind != 'ROBOTS' and row['status'] == 200 and 'html' in row['contentType'].lower():
            document = Document(body).root
            challenge = any(n.tag in ('input', 'div', 'iframe') and (
                n.tag == 'input' and n.attrs.get('type', '').lower() == 'password' or
                re.search(r'g-recaptcha|hcaptcha|cf-chl|login-required|paywall', n.attrs.get('id', '') + ' ' + n.attrs.get('class', ''), re.I)) for n in document.walk())
            if challenge or re.search(r'verify you are human|access denied|login required|sign in to (?:view|continue)', document.text(), re.I):
                row.update(terminal=True, outcome='NOT_ALLOWED', reason='VISIBLE_ACCESS_CONTROL')
    except OSError as error:
        row.update(terminal=True, outcome='UNAVAILABLE', errorType=type(error).__name__, reason='TRANSPORT_UNAVAILABLE')
    row.update(bytes=len(body), httpResponseReceived='status' in row)
    if body:
        row.update(rawHash='sha256:' + sha256(body).hexdigest(), rawFile=sha256(body).hexdigest() + '.response')
        if not (OUT / row['rawFile']).exists():
            save(OUT / row['rawFile'], body)
    entries.append(row)
    encoded = (json.dumps(entries, indent=2) + '\n').encode()
    if manifest.exists():
        manifest.write_bytes(encoded)
    else:
        save(manifest, encoded)
    print(json.dumps({k: row[k] for k in ('sequence', 'kind', 'status', 'outcome', 'reason', 'bytes', 'rawHash', 'httpResponseReceived') if k in row}))


if __name__ == '__main__':
    main()
