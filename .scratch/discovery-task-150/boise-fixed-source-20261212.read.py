"""Bounded Boise canonical public GET capture. No login, redirects or DB writes."""
from datetime import datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/boise-fixed-source-20261212'
UA = 'SignFlow-public-source-review/1.0'
HOST = 'permits.cityofboise.org'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Visible(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip, self.parts, self.controls, self.forms, self.error_images = 0, [], [], [], 0

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ('script', 'style'):
            self.skip += 1
        if tag == 'img' and 'error' in a.get('alt', '').lower():
            self.error_images += 1
        if tag == 'form':
            self.forms.append({k: a[k] for k in ('action', 'method', 'id') if k in a})
        if tag in ('input', 'select', 'button') and a.get('type', '').lower() != 'hidden':
            self.controls.append({'tag': tag, **{k: a[k] for k in ('name', 'id', 'type') if k in a}})

    def handle_endtag(self, tag):
        if tag in ('script', 'style'):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def save(path, body):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
        f.write(body)


def redact_hidden(body):
    def clean(match):
        tag = match[0]
        if re.search(rb'\btype\s*=\s*["\']hidden["\']', tag, re.I):
            return re.sub(rb'(\bvalue\s*=\s*)(["\'])(.*?)\2', rb'\1\2\2', tag, flags=re.I | re.S)
        return tag
    return re.sub(rb'<input\b[^>]*>', clean, body, flags=re.I | re.S)


def main():
    name, url, kind = sys.argv[1:]
    p = urllib.parse.urlsplit(url)
    if (p.scheme != 'https' or p.hostname != HOST or p.port not in (None, 443)
            or p.username or p.password or p.fragment or not re.fullmatch(r'[a-z0-9-]{1,50}', name)):
        raise ValueError('CANONICAL_SCOPE_REQUIRED')
    OUT.mkdir(mode=0o700, parents=True, exist_ok=True)
    manifest = OUT / 'requests.private.json'
    rows = json.loads(manifest.read_text()) if manifest.exists() else []
    if len(rows) >= 8 or any(r['url'] == url for r in rows):
        raise ValueError('REQUEST_LIMIT_OR_REPLAY')
    root_navigation = kind == 'ROOT_PUBLIC_POLICY_NAVIGATION' and len(rows) in (1, 2)
    if root_navigation:
        if len(rows) == 1:
            if rows[0].get('status') != 302 or url != 'https://permits.cityofboise.org/CitizenAccess':
                raise ValueError('ROOT_CANONICAL_ONLY')
        elif rows[-1].get('status') == 200:
            prior = (OUT / rows[-1]['storedFile']).read_text()
            hrefs = re.findall(r'''href\s*=\s*["']([^"']+)["']''', prior, re.I)
            if url not in [urllib.parse.urljoin(rows[-1]['url'], x) for x in hrefs]:
                raise ValueError('OBSERVED_PUBLIC_LINK_REQUIRED')
        elif url != rows[-1].get('publishedLocation'):
            raise ValueError('OBSERVED_CANONICAL_LOCATION_REQUIRED')
        if any(r.get('status') in (401, 403, 429) or r.get('reason') == 'VISIBLE_ACCESS_CONTROL' for r in rows):
            raise ValueError('ACCESS_DENIAL_STOP')
    if any(r.get('terminal') for r in rows) and not root_navigation:
        raise ValueError('ORIGIN_STOPPED')
    if kind == 'ROBOTS':
        if rows or p.path != '/robots.txt' or p.query:
            raise ValueError('ROBOTS_FIRST')
    elif not root_navigation:
        robot = next((r for r in rows if r['kind'] == 'ROBOTS'), None)
        if not robot or robot.get('status') not in (200, 404) or robot.get('terminal'):
            raise ValueError('ROBOTS_NOT_READABLE')
        policy = urllib.robotparser.RobotFileParser()
        policy.parse((OUT / robot['storedFile']).read_text().splitlines() if robot['status'] == 200 else ['User-agent: *', 'Disallow:'])
        if not policy.can_fetch(UA, url):
            raise ValueError('ROBOTS_DISALLOWED')
    row = {'sequence': len(rows) + 1, 'url': url, 'method': 'GET', 'kind': kind,
           'observedAt': datetime.now(timezone.utc).isoformat(), 'terminal': False}
    if root_navigation:
        row.update(rootAuthorizedPublicPolicyNavigation=True, robotsPolicyUnresolved=True, recordReadAuthorized=False)
    body = b''
    try:
        opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({'http': 'http://127.0.0.1:7897', 'https': 'http://127.0.0.1:7897'}),
            urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
        try:
            response = opener.open(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/json,text/plain'}), timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(2_000_001)
            row.update(status=response.code, contentType=response.headers.get('Content-Type', ''))
            if response.headers.get('Location'):
                target = urllib.parse.urljoin(url, response.headers['Location'])
                loc = urllib.parse.urlsplit(target)
                if loc.hostname == HOST and not loc.query and not loc.fragment:
                    row['publishedLocation'] = target
        row['outcome'] = 'NOT_ALLOWED' if row['status'] in (401, 403, 429) else 'READ' if row['status'] == 200 or kind == 'ROBOTS' and row['status'] == 404 else 'UNAVAILABLE'
        row['terminal'] = row['outcome'] != 'READ'
        if len(body) > 2_000_000:
            row.update(outcome='UNAVAILABLE', terminal=True, reason='BODY_LIMIT')
        elif kind == 'ROBOTS' and row['status'] == 200 and body.lstrip().startswith(b'<'):
            row.update(outcome='UNAVAILABLE', terminal=True, reason='ROBOTS_HTML_NOT_POLICY')
        elif kind != 'ROBOTS' and row['status'] == 200:
            document = Visible()
            document.feed(body.decode(errors='replace'))
            visible = ' '.join(document.parts)
            # Error-image alt text and an optional account login panel are not
            # failures. Only explicit required-access/challenge text is a gate.
            if re.search(r'access denied|verify you are human|captcha challenge|log ?in required to (?:view|continue|search)|sign in to (?:view|continue)', visible, re.I):
                row.update(outcome='NOT_ALLOWED', terminal=True, reason='VISIBLE_ACCESS_CONTROL')
            row['genericErrorImageCount'] = document.error_images
    except OSError as error:
        cause = error.reason if isinstance(error, urllib.error.URLError) else error
        row.update(outcome='UNAVAILABLE', terminal=True, reason='TRANSPORT_UNAVAILABLE',
                   errorType=type(error).__name__, transportCauseType=type(cause).__name__,
                   safeTransportCause='TLS_EOF' if isinstance(cause, ssl.SSLEOFError) else 'UNCLASSIFIED_TRANSPORT_ERROR')
    row.update(bytes=len(body), httpResponseReceived='status' in row)
    if body:
        stored = redact_hidden(body)
        row.update(rawHash='sha256:' + sha256(body).hexdigest(), storedHash='sha256:' + sha256(stored).hexdigest(),
                   storedBytes=len(stored), redactedHiddenState=body != stored, storedFile=name + '.response', rawProofReady=body == stored)
        save(OUT / row['storedFile'], stored)
    else:
        row['rawProofReady'] = False
    rows.append(row)
    encoded = (json.dumps(rows, indent=2) + '\n').encode()
    if manifest.exists():
        manifest.write_bytes(encoded)
    else:
        save(manifest, encoded)
    print(json.dumps({k: row[k] for k in ('sequence', 'kind', 'status', 'outcome', 'reason', 'bytes',
          'errorType', 'transportCauseType', 'safeTransportCause', 'redactedHiddenState', 'rawProofReady') if k in row}))


if __name__ == '__main__':
    main()
