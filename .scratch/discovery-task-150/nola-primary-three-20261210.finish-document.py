"""Use exactly the last authorized request for the observed public PDF.

The first 4MB prefix remains immutable. Its mistaken complete-body metadata is
superseded by an explicit correction, never treated as original-byte proof.
"""
from datetime import datetime, timezone
from hashlib import sha256
import ipaddress
import json
import os
from pathlib import Path
import socket
import ssl
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
BASE = ROOT/'.scratch/discovery-task-150/nola-primary-three-20261210'
os.umask(0o077)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def save(path, value):
    with open(path, 'w') as handle:
        json.dump(value, handle, indent=2)
        handle.write('\n')


attempts = json.loads((PRIVATE/'requests.private.json').read_bytes())
captures = json.loads((PRIVATE/'captures.private.json').read_bytes())
result = json.loads((PRIVATE/'result.private.json').read_bytes())
if len(attempts) != 23 or attempts[-1].get('status') != 200 or attempts[-1].get('bytes') != 4_000_001:
    raise SystemExit('EXACT_TERMINAL_23_REQUEST_PREFIX_CAPTURE_REQUIRED')
prior = captures[-1]
if prior['kind'] != 'ATTACHMENT' or urllib.parse.urlsplit(prior['url']).path != '/GetDocument.aspx':
    raise SystemExit('OBSERVED_PUBLIC_DOCUMENT_REQUIRED')
correction = {'supersedesCaptureSequence': 23, 'storedBodyHash': prior['storedBodyHash'],
              'bodyComplete': False, 'originalResponseHash': None, 'capturedPrefixHash': prior['storedBodyHash'],
              'originalBytesPersisted': False, 'rawProofReady': False,
              'reason': 'FIRST_READ_REACHED_4000000_BYTE_LIMIT_PLUS_ONE_SENTINEL'}
with os.fdopen(os.open(PRIVATE/'capture-corrections.private.json', os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600), 'w') as handle:
    json.dump([correction], handle, indent=2); handle.write('\n')
target = result['targets'][1]
target['documents'][-1].update(originalResponseHash=None, capturedPrefixHash=prior['storedBodyHash'],
                               bodyComplete=False, rawProofReady=False)
target['attachmentsStatus'] = 'NOT_RUN_INCOMPLETE_DOCUMENT'
save(PRIVATE/'result.private.json', result)

url = prior['url']; parsed = urllib.parse.urlsplit(url)
if parsed.scheme != 'https' or parsed.netloc != 'onestopapp.nola.gov' or parsed.username or parsed.password:
    raise SystemExit('EXACT_PUBLIC_ORIGIN_REQUIRED')
for address in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM):
    if not ipaddress.ip_address(address[4][0]).is_global:
        raise SystemExit('PUBLIC_DNS_REQUIRED')
attempt = {'sequence': 24, 'url': url, 'method': 'GET', 'startedAt': datetime.now(timezone.utc).isoformat(),
           'state': 'PENDING', 'maximumBytes': 32_000_000, 'reason': 'COMPLETE_PREVIOUS_SIZE_LIMITED_PUBLISHED_DOCUMENT'}
attempts.append(attempt); save(PRIVATE/'requests.private.json', attempts)
opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
                                   urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
try:
    request = urllib.request.Request(url, headers={'User-Agent': 'SignFlowSourceResearch/1.0 (+public source verification)',
                                                  'Accept': 'application/pdf'})
    try:
        with opener.open(request, timeout=40) as response:
            status = response.status; body = response.read(32_000_001)
            declared = response.headers.get('Content-Length')
    except urllib.error.HTTPError as error:
        status = error.code; body = error.read(32_000_001); declared = error.headers.get('Content-Length')
    observed = datetime.now(timezone.utc).isoformat(); digest = 'sha256:'+sha256(body).hexdigest()
    complete = len(body) <= 32_000_000 and (declared is None or declared.isdigit() and int(declared) == len(body))
    name = digest.removeprefix('sha256:')+'.response'
    with os.fdopen(os.open(PRIVATE/name, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600), 'wb') as handle:
        handle.write(body)
    proof = {'url': url, 'method': 'GET', 'kind': 'ATTACHMENT', 'status': status, 'observedAt': observed,
             'storedBodyHash': digest, 'bodyFile': name, 'bytes': len(body), 'bodyComplete': complete,
             'originalResponseHash': digest if complete else None, 'capturedPrefixHash': None if complete else digest,
             'originalBytesPersisted': complete, 'rawProofReady': status == 200 and complete and body.startswith(b'%PDF')}
    captures.append(proof); save(PRIVATE/'captures.private.json', captures)
    attempt.update(state='RESPONSE', status=status, bytes=len(body), bodyComplete=complete, observedAt=observed)
    target['documents'].append(proof)
    target['attachmentsStatus'] = ('READ_UNPARSED_DOCUMENT' if proof['rawProofReady'] else 'NOT_RUN_INCOMPLETE_OR_NONPDF_DOCUMENT')
except Exception as error:
    attempt.update(state='FAILED', errorType=type(error).__name__)
save(PRIVATE/'requests.private.json', attempts)
result['requests'] = 24
result['outcome'] = 'DETAIL_BATCH_READ_DOCUMENT_BUDGET_EXHAUSTED'
save(PRIVATE/'result.private.json', result)
safe = json.loads(BASE.with_suffix('.json').read_bytes())
safe.update(requestsUsed=24, remainingBudget=0, outcome=result['outcome'],
            capturedPrefixCorrection={'sequence': 23, 'bodyComplete': False, 'rawProofReady': False},
            attachmentLastRequest={'sequence': 24, 'status': attempt.get('status'), 'state': attempt['state'],
                                   'bodyComplete': attempt.get('bodyComplete'), 'bytes': attempt.get('bytes')})
safe['targets'][1]['attachmentsStatus'] = target['attachmentsStatus']
safe['exactOriginalCaptured'] -= 1
safe['http'].append({k: attempt.get(k) for k in ('sequence', 'method', 'state', 'status')})
save(BASE.with_suffix('.json'), safe)
print(json.dumps({'sequence': 24, 'path': parsed.path, 'status': attempt.get('status'), 'state': attempt['state'],
                  'bodyComplete': attempt.get('bodyComplete'), 'bytes': attempt.get('bytes'), 'remainingBudget': 0}))
