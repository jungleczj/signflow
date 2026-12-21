"""Two real, bounded review runs; no activation, DB write or checkpoint.

The recipe is a review proposal for the registered Seattle v2 source. It must
be versioned into the DB catalogue before any production worker can use it.
Raw rows stay private; stdout and the public result contain only counts/hash.
"""
from pathlib import Path
from datetime import date, datetime, timezone
from hashlib import sha256
import ipaddress
import json
import os
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import certifi

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from fixed_source_scan import scan_source, registered_source, ScanError
from seattle_storefront import review_storefront_application

DB_REGISTRY = Path(sys.argv[1]) if len(sys.argv) == 2 else None
OUT = ROOT / 'private/discovery-contact-review-20261205' / ('task150-seattle-repeatable-db-20261207' if DB_REGISTRY else 'task150-seattle-repeatable-20261207')
OUT.mkdir(parents=True, exist_ok=True, mode=0o700)
MAN = OUT / 'requests.json'
entries = json.loads(MAN.read_text()) if MAN.exists() else []
if entries:
    raise SystemExit('EXISTING_REVIEW_NOT_OVERWRITTEN')
host = 'https://data.seattle.gov'
endpoint = host + '/resource/76t5-zqzr.json'
source = {
    'key': 'WA-SEATTLE-BUILDING-PERMITS', 'version': 2,
    'status': 'VERIFIED', 'permission': 'PUBLIC_READ', 'endpoint': endpoint,
    'configuration': {'scanRecipe': {
        'version': 1, 'platform': 'SOCRATA', 'stream': 'APPLICATIONS',
        'idField': 'permitnum', 'dateField': 'applieddate',
        'dateMode': 'NOMINAL_ISO', 'idMode': 'TEXT',
        'select': ['permitnum', 'permitclassmapped', 'permittypemapped', 'permittypedesc',
                   'description', 'applieddate', 'issueddate', 'completeddate', 'statuscurrent',
                   'originaladdress1', 'originalcity', 'originalstate', 'originalzip', 'link', 'latitude', 'longitude'],
        'baseWhere': "permitclassmapped = 'Non-Residential' AND permittypemapped = 'Building' AND permittypedesc = 'Addition/Alteration'",
    }},
}
if DB_REGISTRY:
    snapshot = json.loads(DB_REGISTRY.read_text())['rows'][0]['registry']
    source = registered_source(snapshot, region_key='US:WA:CITY:SEATTLE', source_key='WA-SEATTLE-BUILDING-PERMITS')
else:
    proposal = {'sourceKey': source['key'], 'basisSourceVersion': 2, 'status': 'LOCAL_REVIEW_PROPOSAL_NOT_DB_CONFIG', 'scanRecipe': source['configuration']['scanRecipe']}
    (ROOT / '.scratch/discovery-task-150/seattle-scan-recipe-proposal.json').write_text(json.dumps(proposal, indent=2))

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

opener = urllib.request.build_opener(
    urllib.request.ProxyHandler({'https': 'http://127.0.0.1:7897'}),
    urllib.request.HTTPSHandler(context=ssl.create_default_context(cafile=certifi.where())), NoRedirect())
robots = None

def save(capture):
    body = capture.pop('body')
    digest = sha256(body).hexdigest()
    path = OUT / (digest + '.response')
    if not path.exists():
        with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
            handle.write(body)
    elif path.read_bytes() != body:
        raise ValueError('RAW_HASH_COLLISION')
    entries.append({**capture, 'rawHash': 'sha256:' + digest, 'bytes': len(body), 'rawPath': str(path.relative_to(ROOT))})
    if not MAN.exists():
        os.close(os.open(MAN, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600))
    MAN.write_text(json.dumps(entries, indent=2))

def read(url):
    if len(entries) >= 12 or any(row.get('status') in (401, 403, 429) for row in entries):
        raise ScanError('REVIEW_STOPPED_REQUEST_BUDGET_OR_DENIAL')
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme != 'https' or parsed.netloc != 'data.seattle.gov' or parsed.username or parsed.password:
        raise ScanError('REVIEW_ORIGIN_MISMATCH')
    if robots is not None and not robots.can_fetch('SignFlow-public-source-review', url):
        raise ScanError('ROBOTS_DISALLOWED')
    for address in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM):
        if not ipaddress.ip_address(address[4][0]).is_global:
            raise ScanError('PRIVATE_DNS_ADDRESS')
    time.sleep(1.1)
    request = urllib.request.Request(url, headers={'User-Agent': 'SignFlow-public-source-review/1.0', 'Accept': 'application/json,text/plain'})
    try:
        with opener.open(request, timeout=25) as response:
            body, status = response.read(8_000_001), response.status
    except urllib.error.HTTPError as error:
        body, status = error.read(100_001), error.code
    return {'status': status, 'body': body, 'observedAt': datetime.now(timezone.utc).isoformat()}

result = {'status': 'RUNNING', 'sourceKey': source['key'], 'sourceVersion': source['version'],
          'recipeInDatabase': bool(DB_REGISTRY), 'sourceActivated': False, 'cloudWrites': 0,
          'since': '2026-11-08', 'throughExclusive': '2026-12-08', 'runs': []}
try:
    robot_response = read(host + '/robots.txt')
    save({**robot_response, 'url': host + '/robots.txt', 'kind': 'ROBOTS'})
    if robot_response['status'] not in (200, 404):
        raise ScanError('ROBOTS_UNAVAILABLE')
    robots = urllib.robotparser.RobotFileParser()
    robots.parse(robot_response['body'].decode('utf-8').splitlines() if robot_response['status'] == 200 else ['User-agent: *', 'Disallow:'])
    if not robots.can_fetch('SignFlow-public-source-review', endpoint):
        raise ScanError('ROBOTS_DISALLOWED')
    fingerprints = []
    for run in (1, 2):
        start = len(entries)
        scanned = scan_source(source, region_key='US:WA:CITY:SEATTLE', since=date(2026, 11, 8), through=date(2026, 12, 8),
                              read=read, capture=save, mode='REVIEW', page_size=100, max_pages=5)
        candidates = [(row, review_storefront_application(row, date(2026, 11, 8), date(2026, 12, 8))) for row in scanned['records']]
        candidates = [(row, facts) for row, facts in candidates if facts]
        fingerprint = sha256(json.dumps(scanned['records'], sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        fingerprints.append(fingerprint)
        result['runs'].append({'run': run, 'outcome': scanned['outcome'], 'pages': len(entries)-start,
                               'recordCount': scanned['recordCount'], 'candidateCount': len(candidates),
                               'rowSetHash': fingerprint, 'allPagesComplete': scanned['allPagesComplete'],
                               'archiveCommitted': False})
        print(json.dumps(result['runs'][-1]), flush=True)
    result.update(status='PASS' if all(row['allPagesComplete'] for row in result['runs']) else 'PARTIAL',
                  identicalSourceRows=fingerprints[0] == fingerprints[1], requests=len(entries))
except Exception as error:
    result.update(status='STOPPED', reason=str(error) if isinstance(error, ScanError) else type(error).__name__, requests=len(entries))
finally:
    (ROOT / ('.scratch/discovery-task-150/seattle-repeatable-db-result.json' if DB_REGISTRY else '.scratch/discovery-task-150/seattle-repeatable-review-result.json')).write_text(json.dumps(result, indent=2))
    print(json.dumps(result), flush=True)
