"""One budgeted public NOLA read; private values never printed.

Existing requests or result files stop a new online run. This prevents silent
restarts after a tool timeout. CookieJar and posted hidden fields are memory
only; the connector captures redacted bytes and distinct original hashes.
"""
from datetime import datetime, timezone
from hashlib import sha256
import http.cookiejar
import ipaddress
import json
import os
from pathlib import Path
import socket
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
BASE = ROOT / '.scratch/discovery-task-150/nola-primary-three-20261210'
PACKET = ROOT / 'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
LIMIT = 24
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from nola_public_search import ORIGIN, _norm, extract_nola_detail, read_nola_permits, document_script_url, published_document_urls
from accela_public_search import _redact
from primary_application_fields import Document


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def exclusive_json(path, value):
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        json.dump(value, handle, indent=2)
        handle.write('\n')


def main():
    os.umask(0o077)
    prior_attempts, prior_captures, published_results, recovered, document_stage = [], [], None, [], False
    if PRIVATE.exists():
        result_file = PRIVATE/'result.private.json'
        if not result_file.is_file():
            raise SystemExit('EXISTING_PRIVATE_RUN_REQUIRES_TERMINAL_REVIEW_NO_AUTOMATIC_RESTART')
        previous = json.loads(result_file.read_bytes())
        if sys.argv[1:] == ['--resume-zero-request']:
            if ((PRIVATE/'requests.private.json').exists() or (PRIVATE/'captures.private.json').exists()
                    or previous.get('reason') != 'gaierror' or previous.get('requests') != 0):
                raise SystemExit('ZERO_REQUEST_DNS_PREFLIGHT_ONLY')
            result_file.rename(PRIVATE/'zero-request-dns-preflight.private.json')
        elif sys.argv[1:] == ['--continue-published-results']:
            prior_attempts = json.loads((PRIVATE/'requests.private.json').read_bytes())
            prior_captures = json.loads((PRIVATE/'captures.private.json').read_bytes())
            if (len(prior_attempts) != 10 or previous.get('requests') != 10
                    or any(a['state'] != 'RESPONSE' or a.get('status') not in (200, 302, 404) for a in prior_attempts)
                    or any(t['outcome'] != 'RECORD_BINDING_NOT_PROVEN' for t in previous['targets'])):
                raise SystemExit('EXACT_COMPLETED_SEARCH_CAPTURE_CONTINUATION_REQUIRED')
            result_file.rename(PRIVATE/'search-only-terminal.private.json')
        elif sys.argv[1:] == ['--continue-third-only']:
            prior_attempts = json.loads((PRIVATE/'requests.private.json').read_bytes())
            prior_captures = json.loads((PRIVATE/'captures.private.json').read_bytes())
            if (len(prior_attempts) != 16 or previous.get('reason') != 'URLError'
                    or prior_attempts[-1]['state'] != 'FAILED' or prior_attempts[-1].get('status') is not None
                    or len([c for c in prior_captures if c['kind'] == 'DETAIL' and c['status'] == 200]) != 2
                    or any(a.get('status') in (401, 403, 429) for a in prior_attempts)):
                raise SystemExit('EXACT_TERMINAL_NETWORK_FAILURE_CONTINUATION_REQUIRED')
            result_file.rename(PRIVATE/'transport-failure-terminal.private.json')
        elif sys.argv[1:] == ['--read-visible-documents']:
            prior_attempts = json.loads((PRIVATE/'requests.private.json').read_bytes())
            prior_captures = json.loads((PRIVATE/'captures.private.json').read_bytes())
            if (len(prior_attempts) != 19 or previous.get('outcome') != 'DETAIL_BATCH_READ'
                    or any(t['outcome'] != 'DETAIL_READ' for t in previous['targets'])
                    or any(a.get('status') in (401, 403, 429) for a in prior_attempts)):
                raise SystemExit('EXACT_COMPLETED_DETAIL_STAGE_REQUIRED')
            document_stage = True
            result_file.rename(PRIVATE/'details-terminal.private.json')
        else:
            raise SystemExit('EXISTING_PRIVATE_RUN_REQUIRES_TERMINAL_REVIEW_NO_AUTOMATIC_RESTART')
    else:
        PRIVATE.mkdir(mode=0o700, parents=True, exist_ok=False)
    packet_bytes = PACKET.read_bytes()
    packet = json.loads(packet_bytes)
    if packet['source']['id'] != 335 or packet['source']['version'] != 1:
        raise SystemExit('EXACT_SOURCE_BINDING_REQUIRED')
    records = {record['recordId']: record for record in packet['records']}
    targets = []
    for record_id in ('1125714', '1125686', '1127554'):
        candidate = next(c for c in packet['candidates'] if c['recordId'] == record_id)
        raw = records[record_id]['rawPayload']
        if candidate['address'] != raw['address'] or candidate['unit'] is not None:
            raise SystemExit('PACKET_SITE_BINDING_CHANGED')
        targets.append({'recordId': record_id, 'permitNumber': raw['permitnumber'],
                        'address': raw['address'], 'unit': candidate['unit']})
    bound_inputs = {'packetHash': 'sha256:'+sha256(packet_bytes).hexdigest(),
                    'sourceId': 335, 'sourceVersion': 1, 'targets': targets}
    inputs_file = PRIVATE/'inputs.private.json'
    if inputs_file.exists():
        if json.loads(inputs_file.read_bytes()) != bound_inputs:
            raise SystemExit('RESUMED_INPUT_BINDING_CHANGED')
    else:
        exclusive_json(inputs_file, bound_inputs)
    if prior_captures:
        searches = [c for c in prior_captures if c['url'] == ORIGIN+'/Search.aspx' and c['status'] == 200]
        if len(searches) != len(targets):
            raise SystemExit('EXACT_SAVED_SEARCH_COUNT_REQUIRED')
        published_results = [{**c, 'body': (PRIVATE/c['bodyFile']).read_bytes(), 'recordId': t['recordId']}
                             for t, c in zip(targets, searches)]
    if sys.argv[1:] == ['--continue-third-only']:
        details = [c for c in prior_captures if c['kind'] == 'DETAIL' and c['status'] == 200]
        for target, detail, search in zip(targets[:2], details, published_results[:2]):
            body = (PRIVATE/detail['bodyFile']).read_bytes()
            root = Document(body).root
            ref = urllib.parse.parse_qs(urllib.parse.urlsplit(detail['url']).query).get('ref', [])
            if (len(ref) != 1 or not any(n.tag in ('h3', 'h4', 'h5') and n.text() == ref[0] for n in root.walk())
                    or _norm(target['address']) not in _norm(root.text())):
                raise SystemExit('RECOVERED_DETAIL_BINDING_CHANGED')
            parsed = extract_nola_detail(body, page_url=detail['url'], target=target)
            parsed.update(rawProofReady=False, originalResponseHash=detail['originalResponseHash'],
                          storedBodyHash=detail['storedBodyHash'], pageUrl=detail['url'], observedAt=detail['observedAt'],
                          extractionOrigin='RECOMPUTED_FROM_REDACTED_CAPTURE', fieldOffsetsBasis='STORED_REDACTED_CAPTURE_BYTES')
            recovered.append({**target, 'outcome': 'DETAIL_READ', 'detailsStatus': 'READ',
                              'contactsStatus': parsed['contactsStatus'], 'attachmentsStatus': parsed['attachmentsStatus'],
                              'primaryExtraction': parsed, 'binding': {'publishedItemIdExact': True,
                                  'resultSiteExact': True, 'detailPublishedRefExact': True, 'detailSiteExact': True,
                                  'searchResultStoredHash': search['storedBodyHash']}})
        targets, published_results = targets[2:], published_results[2:]
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
                                       urllib.request.HTTPSHandler(context=ssl.create_default_context()),
                                       urllib.request.HTTPCookieProcessor(jar), NoRedirect())
    attempts = list(prior_attempts)
    captures = list(prior_captures)
    stopped = False

    def update_private(path, value):
        # This run exclusively owns these two private cumulative manifests.
        with open(path, 'w') as handle:
            json.dump(value, handle, indent=2)
            handle.write('\n')

    def transport(method, url, *, form, follow_redirects, timeout_seconds, max_bytes):
        nonlocal stopped
        if stopped or len(attempts) >= LIMIT or follow_redirects:
            raise RuntimeError('REQUEST_BUDGET_OR_TERMINAL_STOP')
        parsed = urllib.parse.urlsplit(url)
        if parsed.scheme+'://'+parsed.netloc != ORIGIN or parsed.username or parsed.password:
            raise RuntimeError('ALLOWED_PUBLIC_ORIGIN_REQUIRED')
        for address in socket.getaddrinfo(parsed.hostname, 443, type=socket.SOCK_STREAM):
            if not ipaddress.ip_address(address[4][0]).is_global:
                raise RuntimeError('PUBLIC_DNS_REQUIRED')
        data = urllib.parse.urlencode(form).encode() if form is not None else None
        item = {'sequence': len(attempts)+1, 'url': url, 'method': method,
                'startedAt': datetime.now(timezone.utc).isoformat(), 'state': 'PENDING'}
        attempts.append(item)
        update_private(PRIVATE/'requests.private.json', attempts)
        time.sleep(1.1)
        request = urllib.request.Request(url, data=data, headers={
            'User-Agent': 'SignFlowSourceResearch/1.0 (+public source verification)',
            'Accept': 'text/html,application/pdf,text/plain'})
        try:
            try:
                with opener.open(request, timeout=timeout_seconds) as response:
                    status, body = response.status, response.read(max_bytes+1)
                    headers = {k: v for k, v in response.headers.items() if k.lower() in ('content-type', 'location')}
            except urllib.error.HTTPError as error:
                status, body = error.code, error.read(max_bytes+1)
                headers = {k: v for k, v in error.headers.items() if k.lower() in ('content-type', 'location')}
            observed = datetime.now(timezone.utc).isoformat()
            item.update(state='RESPONSE', status=status, bytes=len(body), observedAt=observed)
            update_private(PRIVATE/'requests.private.json', attempts)
            if status in (401, 403, 429):
                stopped = True
            print(json.dumps({'sequence': item['sequence'], 'method': method, 'path': parsed.path,
                              'status': status, 'bytes': len(body)}), flush=True)
            return {'url': url, 'status': status, 'body': body, 'headers': headers, 'observedAt': observed}
        except Exception as error:
            stopped = True
            item.update(state='FAILED', errorType=type(error).__name__)
            update_private(PRIVATE/'requests.private.json', attempts)
            raise

    def capture(value):
        stored = value['storedBody']
        name = value['storedBodyHash'].removeprefix('sha256:')+'.response'
        path = PRIVATE/name
        if not path.exists():
            with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'wb') as handle:
                handle.write(stored)
        elif path.read_bytes() != stored:
            raise RuntimeError('CAPTURE_HASH_COLLISION')
        captures.append({**{k: v for k, v in value.items() if k != 'storedBody'}, 'bodyFile': name})
        update_private(PRIVATE/'captures.private.json', captures)
        return {'captureCommitted': True, 'storedBodyHash': value['storedBodyHash']}

    try:
        if not document_stage:
            result = read_nola_permits(targets, transport=transport, capture=capture,
                                       request_limit=LIMIT-len(prior_attempts), readonly_post_authorized=True,
                                       published_results=published_results)
        else:
            result = previous
            def public_get(url, kind):
                response = transport('GET', url, form=None, follow_redirects=False, timeout_seconds=25, max_bytes=4_000_000)
                body = response['body']; stored = _redact(body) if b'<input' in body.lower() else body
                complete = len(body) <= 4_000_000
                proof = {'url': url, 'method': 'GET', 'kind': kind, 'status': response['status'],
                         'observedAt': response['observedAt'], 'storedBody': stored,
                         'storedBodyHash': 'sha256:'+sha256(stored).hexdigest(),
                         'redactedHash': 'sha256:'+sha256(stored).hexdigest(),
                         'originalResponseHash': 'sha256:'+sha256(body).hexdigest() if complete else None,
                         'capturedPrefixHash': None if complete else 'sha256:'+sha256(body).hexdigest(),
                         'bodyComplete': complete,
                         'originalBytesPersisted': complete and body == stored,
                         'rawProofReady': kind == 'ATTACHMENT' and response['status'] == 200 and complete and body == stored}
                capture(proof)
                if response['status'] in (401, 403, 429):
                    raise RuntimeError('PUBLIC_ACCESS_DENIED')
                return response, proof
            robots, _ = public_get(ORIGIN+'/robots.txt', 'ROBOTS')
            if robots['status'] not in (200, 404):
                raise RuntimeError('ROBOTS_UNAVAILABLE')
            from urllib.robotparser import RobotFileParser
            policy = RobotFileParser(); policy.parse(robots['body'].decode('utf-8', 'replace').splitlines()
                                                     if robots['status'] == 200 else ['User-agent: *', 'Disallow:'])
            current = result['targets'][1]
            detail_url = current['primaryExtraction']['pageUrl']
            if not policy.can_fetch('SignFlowSourceResearch/1.0', detail_url):
                raise RuntimeError('ROBOTS_DISALLOWED')
            detail, _ = public_get(detail_url, 'DETAIL')
            if detail['status'] != 200 or _norm(current['address']) not in _norm(Document(detail['body']).root.text()):
                raise RuntimeError('CURRENT_DOCUMENT_PARENT_NOT_PROVEN')
            script_url = document_script_url(detail['body'])
            if not script_url or not policy.can_fetch('SignFlowSourceResearch/1.0', script_url):
                raise RuntimeError('DOCUMENT_SCRIPT_NOT_PUBLISHED_OR_ALLOWED')
            script, _ = public_get(script_url, 'PUBLIC_SCRIPT')
            if script['status'] != 200:
                raise RuntimeError('DOCUMENT_SCRIPT_UNAVAILABLE')
            urls = published_document_urls(detail['body'], script_body=script['body'])
            if not urls:
                current['attachmentsStatus'] = 'NOT_RUN_PUBLISHED_ACTION_UNRESOLVED'
            for url in urls:
                if not policy.can_fetch('SignFlowSourceResearch/1.0', url):
                    raise RuntimeError('DOCUMENT_ROBOTS_DISALLOWED')
                document, proof = public_get(url, 'ATTACHMENT')
                current.setdefault('documents', []).append({k: proof[k] for k in (
                    'url', 'status', 'observedAt', 'storedBodyHash', 'originalResponseHash', 'rawProofReady')})
                current['attachmentsStatus'] = ('NOT_RUN_INCOMPLETE_DOCUMENT' if not proof['bodyComplete'] else
                                                'READ_UNPARSED_DOCUMENT' if document['status'] == 200 and document['body'].startswith(b'%PDF')
                                                else 'READ_UNPARSED_RESPONSE' if document['status'] == 200 else 'UNAVAILABLE_REDIRECT_NOT_FOLLOWED')
            result['outcome'] = 'DETAIL_BATCH_READ_DOCUMENT_STAGE_RECORDED'
    except Exception as error:
        if document_stage:
            result = {**previous, 'outcome': 'DOCUMENT_STAGE_STOPPED', 'reason': type(error).__name__}
        else:
            result = {'outcome': 'STOPPED_EXCEPTION', 'reason': type(error).__name__, 'requests': len(attempts),
                      'targets': [{**t, 'outcome': 'NOT_RUN_OR_UNCONFIRMED', 'detailsStatus': 'NOT_RUN',
                                   'contactsStatus': 'NOT_RUN', 'attachmentsStatus': 'NOT_RUN'} for t in targets]}
    finally:
        jar.clear()
    if recovered:
        result['targets'] = recovered + result['targets']
    result['requests'] = len(attempts)
    exclusive_json(PRIVATE/'result.private.json', result)
    safe_targets = []
    for target in result['targets']:
        parsed = target.get('primaryExtraction', {})
        subjects = parsed.get('subjects', [])
        safe_targets.append({'recordId': target['recordId'], 'outcome': target['outcome'],
                             'detailsStatus': target['detailsStatus'], 'contactsStatus': target['contactsStatus'],
                             'attachmentsStatus': target['attachmentsStatus'], 'binding': target.get('binding'),
                             'subjectCount': len(subjects), 'phoneFields': sum(bool(s.get('phone')) for s in subjects),
                             'emailFields': sum(bool(s.get('email')) for s in subjects),
                             'roles': [s['role'] for s in subjects], 'rawProofReady': parsed.get('rawProofReady', False),
                             'surfaceLinks': len(parsed.get('surfaceLinks', [])), 'externalSources': 'NOT_RUN'})
    summary = {'evidenceLabel': 'OBSERVED / anonymous public reads; private role candidates only',
               'readAt': datetime.now(timezone.utc).isoformat(), 'outcome': result['outcome'],
               'reason': result.get('reason'), 'requestsUsed': len(attempts), 'requestLimit': LIMIT,
               'priorPackageRequests': len(prior_attempts), 'remainingBudget': LIMIT-len(attempts), 'targets': safe_targets,
               'http': [{'sequence': a['sequence'], 'method': a['method'], 'path': urllib.parse.urlsplit(a['url']).path,
                         'state': a['state'], 'status': a.get('status')} for a in attempts],
               'opaqueStatePersisted': False, 'allCaptureFiles0600': all((PRIVATE/c['bodyFile']).stat().st_mode & 0o777 == 0o600 for c in captures),
               'privateDirectory0700': PRIVATE.stat().st_mode & 0o777 == 0o700,
               'exactOriginalCaptured': sum(c['originalBytesPersisted'] for c in captures),
               'redactedCaptured': sum(not c['originalBytesPersisted'] for c in captures),
               'databaseCalls': 0, 'gitCalls': 0, 'paidCalls': 0, 'outreach': 0, 'sourceActivation': 0,
               'archiveCommitted': False, 'publishable': False,
               'limits': ['Redacted detail bytes are not PRIMARY_ARCHIVE original proof.',
                          'No external contact search, procurement authority, reachability or supplier confirmation.']}
    BASE.with_suffix('.json').write_text(json.dumps(summary, indent=2)+'\n')
    print(json.dumps({'outcome': summary['outcome'], 'reason': summary['reason'], 'requestsUsed': len(attempts),
                      'targetOutcomes': [{'recordId': t['recordId'], 'outcome': t['outcome']} for t in safe_targets]}), flush=True)


if __name__ == '__main__':
    main()
