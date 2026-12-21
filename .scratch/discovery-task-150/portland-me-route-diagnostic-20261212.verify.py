"""Offline route evidence check, without network or shared-state mutations."""
import ast
from hashlib import sha256
import json
from pathlib import Path
import re
import stat

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / '.scratch/discovery-task-150/portland-me-route-diagnostic-20261212'
OUT = ROOT / 'private/discovery-contact-review-20261205/portland-me-route-diagnostic-20261212'
s = json.loads(BASE.with_suffix('.json').read_text())
assert stat.S_IMODE(OUT.stat().st_mode) == 0o700
for p in OUT.iterdir():
    assert p.is_file() and stat.S_IMODE(p.stat().st_mode) == 0o600
port1 = json.loads((OUT / 'port-check.private.json').read_text())
port2 = json.loads((OUT / 'port-check-authorized.private.json').read_text())
assert port1['errorType'] == 'PermissionError' and port1['tcpConnected'] is False
assert port2['tcpConnected'] is True and port2['executionPermission'] == 'require_escalated'
assert port1['readCredentials'] is port2['readCredentials'] is False
r = json.loads((OUT / 'request.private.json').read_text())
assert r == s['request']
assert r['url'] == 'https://css.portlandmaine.gov/robots.txt' and r['method'] == 'GET'
assert r['proxyConnectStatus'] == 200 and r['finalSourceHttpStatus'] is None
assert r['curlExitCode'] == 35 and r['safeErrorType'] == 'TLS_ERROR_SYSCALL'
assert r['sourceResponseComplete'] is False and r['sourceRawHash'] is None
assert r['bytes'] == 0 and (OUT / r['responseFile']).read_bytes() == b''
assert r['capturedBytesHash'] == 'sha256:' + sha256(b'').hexdigest()
assert b'SSL_ERROR_SYSCALL' in (OUT / 'curl-stderr.private.txt').read_bytes()
assert r['elapsedSeconds'] <= 15 and r['normalRequestCount'] == 1
assert r['strictTls'] is True and r['redirectsFollowed'] == 0
assert r['userAgent'] == 'SignFlow-public-source-review/1.0'
assert r['sourceAccessAccepted'] is r['continuationAllowed'] is False
assert s['budget']['initialRequestsUsed'] == 1 and s['budget']['conditionalAdditionalRequestsUsed'] == 0
assert s['recordCount'] is s['contactCount'] is None
assert all(v == 'NOT_RUN' for v in s['dataStatus'].values())
assert not any(s['configChanges'].values()) and not any(s['effects'].values())
assert s['interpretation']['directVsProxyA_BComparisonPerformed'] is False
assert s['sourceChanged'] is s['sourceActivated'] is False
for suffix in ('.md', '.json', '.read.py', '.verify.py'):
    path = BASE.with_suffix(suffix)
    content = path.read_text()
    assert content.endswith('\n') and not any(x.rstrip() != x for x in content.splitlines())
    assert not re.search(r'(?<![\w/])[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', content)
    if path.suffix == '.py':
        ast.parse(content)
print(json.dumps({'outcome': 'PASS', 'localProxyConnected': True, 'proxyConnectStatus': 200,
                  'finalSourceHttpStatus': None, 'sourceCurlExitCode': 35,
                  'normalRequests': 1, 'additionalRequests': 0, 'recordReads': 0}))
