"""Bounded ordinary public-source capture for the assigned additional-city application evidence package."""
from datetime import datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'private/discovery-contact-review-20261205/next-city-application-20261211c'
HOSTS = {'data.okc.gov', 'maps.slc.gov', 'okc.maps.arcgis.com'}
UA = 'SignFlow-public-source-review/1.0'
EXTENSION_STARTED_AT = '2026-12-11T09:18:29.154440+00:00'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Controls(HTMLParser):
    def __init__(self):
        super().__init__()
        self.forms, self.controls, self.scripts = [], [], []

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == 'form':
            self.forms.append({k: a[k] for k in ('action', 'method', 'id') if k in a})
        if tag in ('input', 'select', 'button'):
            self.controls.append({'tag': tag, **{k: a[k] for k in ('name', 'id', 'type', 'placeholder') if k in a}})
        if tag == 'script' and a.get('src'):
            self.scripts.append(a['src'])


def save(path, body):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as f:
        f.write(body)


def prior_crawl_delays(rows):
    total = 0
    for row in rows:
        if row['kind'] == 'ROBOTS':
            continue
        host = urllib.parse.urlsplit(row['url']).hostname
        robot = next(r for r in rows if r['kind'] == 'ROBOTS' and urllib.parse.urlsplit(r['url']).hostname == host)
        policy = urllib.robotparser.RobotFileParser()
        policy.parse((OUT / robot['rawFile']).read_text().splitlines() if robot['status'] == 200 else ['User-agent: *', 'Disallow:'])
        total += max(1, policy.crawl_delay(UA) or 0)
    return total


def main():
    name, url, kind = sys.argv[1:]
    p = urllib.parse.urlsplit(url)
    if not re.fullmatch(r'[a-z0-9-]{1,60}', name) or p.scheme != 'https' or p.hostname not in HOSTS or p.username or p.password or p.port not in (None, 443) or p.fragment:
        raise ValueError('ALLOCATED_URL_INVALID')
    OUT.mkdir(mode=0o700, parents=True, exist_ok=True)
    manifest = OUT / 'requests.private.json'
    rows = json.loads(manifest.read_text()) if manifest.exists() else []
    spent = sum(r['durationSeconds'] for r in rows)
    package_start = datetime.fromisoformat(rows[0]['observedAt']) if rows else datetime.now(timezone.utc)
    elapsed = (datetime.now(timezone.utc) - package_start).total_seconds()
    extension_elapsed = (datetime.now(timezone.utc) - datetime.fromisoformat(EXTENSION_STARTED_AT)).total_seconds()
    if len(rows) >= 5 and (name not in ('okc-building-catalog', 'okc-construction-catalog') or p.hostname != 'okc.maps.arcgis.com' or kind != 'METADATA'):
        raise ValueError('FINAL_TWO_CATALOG_GETS_ONLY')
    if len(rows) >= 7 or spent >= 60 or extension_elapsed >= 120 or any(r['url'] == url or r['name'] == name for r in rows):
        raise ValueError('TOTAL_BUDGET_OR_REPLAY')
    own = [r for r in rows if urllib.parse.urlsplit(r['url']).hostname == p.hostname]
    if any(r.get('status') in (401, 403, 429) or r.get('status') is None or r.get('status', 0) >= 500 or r.get('blocked') for r in own):
        raise ValueError('ORIGIN_STOPPED_NO_RETRY')
    waited, delay = 0, 0
    if kind == 'ROBOTS':
        if own or p.path != '/robots.txt' or p.query:
            raise ValueError('ROBOTS_FIRST')
    else:
        robot = next((r for r in own if r['kind'] == 'ROBOTS'), None)
        if not robot or robot.get('status') not in (200, 404):
            raise ValueError('ROBOTS_UNAVAILABLE')
        policy = urllib.robotparser.RobotFileParser()
        policy.parse((OUT / robot['rawFile']).read_text().splitlines() if robot['status'] == 200 else ['User-agent: *', 'Disallow:'])
        if not policy.can_fetch(UA, url):
            raise ValueError('ROBOTS_DISALLOWED_NO_REQUEST')
        delay = max(1, policy.crawl_delay(UA) or 0)
        last = own[-1]
        interval = (datetime.now(timezone.utc) - datetime.fromisoformat(last['observedAt'])).total_seconds() - last['durationSeconds']
        wait_seconds = max(0, delay - interval)
        if extension_elapsed + wait_seconds >= 110:
            raise ValueError('TIME_BUDGET')
        wait_start = time.monotonic()
        if wait_seconds:
            time.sleep(wait_seconds)
        waited = round(time.monotonic() - wait_start, 4)
    row = {'sequence': len(rows) + 1, 'name': name, 'url': url, 'kind': kind, 'method': 'GET', 'observedAt': datetime.now(timezone.utc).isoformat()}
    row.update(requiredCrawlDelaySeconds=delay, crawlWaitSeconds=waited, elapsedSincePackageStartSeconds=round((datetime.now(timezone.utc) - package_start).total_seconds(), 4), budgetAuthority='ROOT_FINAL_EXTENSION_TWO_OKC_CATALOG_GETS_120SECONDS')
    body = b''
    start = time.monotonic()
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()), urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
        try:
            response = opener.open(urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/html,application/json,text/plain,application/javascript'}), timeout=min(10, 60-spent, 120-extension_elapsed))
        except urllib.error.HTTPError as e:
            response = e
        with response:
            body = response.read(2_000_001)
            row.update(status=response.code, contentType=response.headers.get('Content-Type', ''))
        row['outcome'] = 'NOT_ALLOWED' if row['status'] in (401, 403, 429) else 'READ' if row['status'] == 200 or kind == 'ROBOTS' and row['status'] == 404 else 'UNAVAILABLE'
        row['blocked'] = row['outcome'] != 'READ'
        if len(body) > 2_000_000:
            row.update(outcome='UNAVAILABLE', blocked=True, reason='BODY_LIMIT')
        elif kind == 'ROBOTS' and row['status'] == 200 and body.lstrip().startswith(b'<'):
            row.update(outcome='UNAVAILABLE', blocked=True, reason='ROBOTS_HTML_NOT_POLICY')
        elif kind != 'ROBOTS' and row['status'] == 200 and re.search(rb'access denied|verify you are human|captcha|login required|sign in to (view|continue)', body, re.I):
            row.update(outcome='NOT_ALLOWED', blocked=True, reason='VISIBLE_ACCESS_CONTROL')
    except OSError as e:
        row.update(outcome='UNAVAILABLE', blocked=True, reason='TRANSPORT_UNAVAILABLE', errorType=type(e).__name__)
        if isinstance(e, urllib.error.URLError):
            row['transportCauseType'] = type(e.reason).__name__
            detail = str(e.reason).lower()
            row['safeTransportCause'] = 'TLS_EOF' if isinstance(e.reason, ssl.SSLEOFError) else next((label for pattern, label in (
                ('certificate verify failed', 'TLS_CERTIFICATE_VERIFY_FAILED'),
                ('unexpected eof', 'TLS_EOF'), ('tunnel connection failed', 'PROXY_TUNNEL_FAILURE'),
                ('name or service not known', 'DNS_RESOLUTION_FAILURE'),
                ('nodename nor servname', 'DNS_RESOLUTION_FAILURE'),
                ('connection refused', 'CONNECTION_REFUSED'), ('timed out', 'TIMEOUT'),
                ('connection reset', 'CONNECTION_RESET')) if pattern in detail), 'UNCLASSIFIED_TRANSPORT_ERROR')
    row['durationSeconds'] = round(time.monotonic() - start, 4)
    row['bytes'] = len(body)
    if body:
        row['rawHash'] = 'sha256:' + sha256(body).hexdigest()
        # Hidden state is never written; the two hashes distinguish true bytes
        # from any persisted redaction. Personal source fields remain private.
        clean = re.sub(rb'(<input\b(?=[^>]*\btype\s*=\s*["\']hidden["\'])[^>]*\bvalue\s*=\s*)(["\'])(.*?)\2', rb'\1\2\2', body, flags=re.I | re.S)
        clean = re.sub(rb'(<input\b(?=[^>]*\bname\s*=\s*["\'][^"\']*(?:Token|VIEWSTATE|EVENTVALIDATION)[^"\']*["\'])[^>]*\bvalue\s*=\s*)(["\'])(.*?)\2', rb'\1\2\2', clean, flags=re.I | re.S)
        row['storedHash'] = 'sha256:' + sha256(clean).hexdigest()
        row['redactedHiddenState'] = body != clean
        row['rawFile'] = name + '.response'
        save(OUT / row['rawFile'], clean)
    rows.append(row)
    encoded = (json.dumps(rows, indent=2) + '\n').encode()
    if manifest.exists():
        manifest.write_bytes(encoded)
    else:
        save(manifest, encoded)
    print(json.dumps({k: row[k] for k in ('sequence', 'kind', 'status', 'outcome', 'reason', 'bytes', 'durationSeconds', 'rawHash', 'storedHash', 'redactedHiddenState', 'errorType', 'transportCauseType', 'safeTransportCause') if k in row}))
    if row['outcome'] == 'READ' and 'html' in row.get('contentType', '').lower():
        doc = Controls()
        doc.feed(body.decode('utf-8', errors='replace'))
        print(json.dumps({'forms': doc.forms, 'controls': doc.controls, 'scripts': doc.scripts}))


if __name__ == '__main__':
    main()
