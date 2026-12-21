"""Fixed public business-license lookup; private values never printed.

Reuse existing immutable address captures first. Only uncovered addresses are
queried, with a fresh robots read and at most five GET requests. No date cutoff,
no tenant inference, no DB, no outreach, and no arbitrary search-provider use.
"""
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
from urllib.robotparser import RobotFileParser

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT/'.scratch/discovery-task-150/nola-license-three-20261211'
PRIVATE = ROOT/'private/discovery-contact-review-20261205/task150-nola-license-three-20261211'
OLD = ROOT/'private/discovery-contact-review-20261205/task150-nola-identity-sign-20261209'
PACKET = ROOT/'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
ORIGIN = 'https://data.nola.gov'
ENDPOINT = ORIGIN+'/resource/hjcd-grvu.json'
FIELDS = ['businessname','ownername','businesstype','businesslicensenumber','businessstartdate',
          'address','streetnumber','streetdirection','streetname','streetsuffix','suite','city','state','zip','phonenumber']
sys.path.insert(0, str(ROOT/'scripts/contacts'))
from nola_license_fields import parse_nola_license


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def digest(body):
    return 'sha256:'+sha256(body).hexdigest()


def write_json(path, value):
    with open(path, 'w') as handle:
        json.dump(value, handle, indent=2); handle.write('\n')


def norm(value):
    return re.sub(r'[^A-Z0-9]', '', value.upper())


def street(value):
    return re.sub(r',\s*New Orleans\s*$', '', value, flags=re.I)


def main():
    os.umask(0o077)
    if PRIVATE.exists():
        raise SystemExit('EXISTING_LICENSE_RUN_NO_AUTOMATIC_RESTART')
    PRIVATE.mkdir(parents=True, mode=0o700)
    previous_requests = json.loads((OLD/'requests.json').read_bytes())
    old = next(x for x in previous_requests if x['label'] == 'business-identity-records')
    old_body = (OLD/old['body_file']).read_bytes()
    if old['status'] != 200 or sha256(old_body).hexdigest() != old['sha256']:
        raise SystemExit('SAVED_LICENSE_CAPTURE_MISMATCH')
    saved_rows = json.loads(old_body)
    old_fields = urllib.parse.parse_qs(urllib.parse.urlsplit(old['url']).query).get('$select', [''])[0].split(',')
    packet_body = PACKET.read_bytes(); packet = json.loads(packet_body)
    targets = [{**t, 'licenseRows': [], 'searchStatus': 'NOT_RUN', 'fieldAvailability': {}}
               for t in packet['candidates'] if t['recordId'] in ('1125714','1125686','1127554')]
    if len(targets) != 3:
        raise SystemExit('EXACT_THREE_TARGETS_REQUIRED')
    for target in targets:
        matched = [row for row in saved_rows if norm(str(row.get('address', ''))) in
                   (norm(target['address']), norm(street(target['address'])))]
        if matched:
            target.update(searchStatus='REUSED_SAVED_ADDRESS_RESULTS', originalRows=matched,
                          originalRowIndexes=[i for i, row in enumerate(saved_rows) if norm(str(row.get('address',''))) in
                                              (norm(target['address']), norm(street(target['address'])))],
                          originalProvenance={'url': old['url'], 'status': 200, 'observedAt': old['observed_at'],
                                              'rawHash': digest(old_body), 'source': 'SAVED_ORIGINAL_RESPONSE'},
                          fieldAvailability={f: 'SELECTED' if f in old_fields else 'NOT_RUN_FIELD_NOT_SELECTED' for f in FIELDS})
    requests = []
    policy = None
    opener = urllib.request.build_opener(urllib.request.ProxyHandler(urllib.request.getproxies()),
                                       urllib.request.HTTPSHandler(context=ssl.create_default_context()), NoRedirect())
    stop_reason = None

    def fetch(url, kind):
        nonlocal policy
        if len(requests) >= 5:
            raise RuntimeError('REQUEST_BUDGET')
        p = urllib.parse.urlsplit(url)
        if p.scheme+'://'+p.netloc != ORIGIN or p.username or p.password:
            raise RuntimeError('PUBLIC_ORIGIN_REQUIRED')
        if kind != 'ROBOTS' and (policy is None or not policy.can_fetch('SignFlowSourceResearch/1.0', url)):
            raise RuntimeError('ROBOTS_DISALLOWED')
        for address in socket.getaddrinfo(p.hostname, 443, type=socket.SOCK_STREAM):
            if not ipaddress.ip_address(address[4][0]).is_global:
                raise RuntimeError('PUBLIC_DNS_REQUIRED')
        item = {'sequence': len(requests)+1, 'method': 'GET', 'url': url, 'kind': kind,
                'startedAt': datetime.now(timezone.utc).isoformat(), 'state': 'PENDING'}
        requests.append(item); write_json(PRIVATE/'requests.private.json', requests)
        time.sleep(1.1)
        request = urllib.request.Request(url, headers={'User-Agent': 'SignFlowSourceResearch/1.0 (+public source verification)',
                                                      'Accept': 'application/json,text/plain'})
        try:
            try:
                with opener.open(request, timeout=25) as response:
                    status = response.status; body = response.read(2_000_001)
            except urllib.error.HTTPError as error:
                status = error.code; body = error.read(2_000_001)
            name = sha256(body).hexdigest()+'.response'
            if not (PRIVATE/name).exists():
                with os.fdopen(os.open(PRIVATE/name, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600), 'wb') as handle:
                    handle.write(body)
            item.update(state='RESPONSE', status=status, observedAt=datetime.now(timezone.utc).isoformat(),
                        rawHash=digest(body), bytes=len(body), bodyFile=name, bodyComplete=len(body) <= 2_000_000)
            write_json(PRIVATE/'requests.private.json', requests)
            print(json.dumps({'sequence': item['sequence'], 'kind': kind, 'status': status, 'bytes': len(body)}), flush=True)
            if status in (401,403,429) or len(body) > 2_000_000:
                raise RuntimeError('SOURCE_ACCESS_OR_SIZE_STOP')
            if kind == 'ROBOTS':
                if status not in (200,404):
                    raise RuntimeError('ROBOTS_UNAVAILABLE')
                policy = RobotFileParser(); policy.parse(body.decode('utf-8', 'replace').splitlines()
                                                         if status == 200 else ['User-agent: *','Disallow:'])
            elif status != 200:
                raise RuntimeError('SOURCE_HTTP_STOP')
            return body, item
        except Exception as error:
            if item['state'] == 'PENDING':
                item.update(state='FAILED', errorType=type(error).__name__)
                write_json(PRIVATE/'requests.private.json', requests)
            raise

    missing = [t for t in targets if t['searchStatus'] == 'NOT_RUN']
    try:
        if missing:
            fetch(ORIGIN+'/robots.txt', 'ROBOTS')
        for target in missing:
            literal = street(target['address']).replace("'", "''").upper()
            query = {'$select': ','.join(FIELDS), '$where': "upper(address) = '"+literal+"'",
                     '$order': 'businessstartdate DESC,businesslicensenumber ASC', '$limit': 100}
            body, proof = fetch(ENDPOINT+'?'+urllib.parse.urlencode(query), 'EXACT_ADDRESS')
            rows = json.loads(body)
            if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
                raise RuntimeError('LICENSE_SCHEMA_DRIFT')
            target.update(searchStatus='FOUND' if rows else 'NOT_FOUND_IN_EXACT_QUERY', originalRows=rows,
                          originalRowIndexes=list(range(len(rows))),
                          originalProvenance={k: proof[k] for k in ('url','status','observedAt','rawHash')},
                          fieldAvailability={f: 'SELECTED' for f in FIELDS},
                          allQueryPagesComplete=len(rows) < 100)
            if not rows and len(requests) < 5:
                parts = re.fullmatch(r'([0-9]+)\s+(.+)\s+(ST|AVE|AV|BLVD|RD|DR|CT|PL|PKWY|HWY|WAY)', street(target['address']), re.I)
                if parts:
                    where = "streetnumber = '"+parts[1]+"' AND upper(streetname) = '"+parts[2].replace("'","''").upper()+"'"
                    query['$where'] = where
                    body, proof = fetch(ENDPOINT+'?'+urllib.parse.urlencode(query), 'PUBLISHED_STREET_FIELDS')
                    rows = json.loads(body)
                    if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
                        raise RuntimeError('LICENSE_SCHEMA_DRIFT')
                    target.update(searchStatus='FOUND_STREET_FIELD_CANDIDATES' if rows else 'NOT_FOUND_IN_TWO_QUERIES',
                                  originalRows=rows, originalProvenance={k: proof[k] for k in ('url','status','observedAt','rawHash')},
                                  originalRowIndexes=list(range(len(rows))),
                                  allQueryPagesComplete=len(rows) < 100)
    except Exception as error:
        stop_reason = type(error).__name__

    for target in targets:
        target['licenseRows'] = [parse_nola_license(row, target_address=target['address'], target_unit=target['unit'])
                                 for row in target.get('originalRows', [])]
        for parsed, index in zip(target['licenseRows'], target.get('originalRowIndexes', [])):
            parsed['provenance'] = {**target['originalProvenance'], 'rowSelector': f'$[{index}]',
                                    'sourceRecordId': parsed['sourceRecordId'],
                                    'independenceKey': 'city-of-new-orleans-official-license'}
    private = {'sourceDatasetId': 'hjcd-grvu', 'packetHash': digest(packet_body), 'targets': targets,
               'requests': len(requests), 'requestLimit': 5, 'stopReason': stop_reason,
               'currentTenantBinding': 'NOT_PROVEN', 'externalIndependentVerification': 'NOT_RUN',
               'whatsapp': 'NOT_RUN', 'linkedin': 'NOT_RUN', 'archiveCommitted': False, 'contactsPublished': 0}
    write_json(PRIVATE/'result.private.json', private)
    safe = {'evidenceLabel': 'OBSERVED / fixed official license candidates; no current tenant inference',
            'checkedAt': datetime.now(timezone.utc).isoformat(), 'sourceDatasetId': 'hjcd-grvu',
            'requestsUsed': len(requests), 'requestLimit': 5, 'stopReason': stop_reason,
            'http': [{k: item.get(k) for k in ('sequence','kind','status','state','rawHash','bodyComplete')} for item in requests],
            'targets': [{'recordId': t['recordId'], 'searchStatus': t['searchStatus'], 'rowCount': len(t['licenseRows']),
                         'phoneCandidates': sum(len(row['contactCandidates']) for row in t['licenseRows']),
                         'businessStartedOn': [row['businessStartedOn'] for row in t['licenseRows']],
                         'siteMatchStates': [row['siteMatch'] for row in t['licenseRows']],
                         'originalEvidenceObservedAt': t.get('originalProvenance', {}).get('observedAt'),
                         'originalEvidenceHash': t.get('originalProvenance', {}).get('rawHash'),
                         'unselectedFieldCount': sum(v != 'SELECTED' for v in t['fieldAvailability'].values()),
                         'currentTenantBinding': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
                         'whatsapp': 'NOT_RUN', 'linkedin': 'NOT_RUN'} for t in targets],
            'sourceIndependentFamily': 'CITY_OF_NEW_ORLEANS_OFFICIAL_LICENSE', 'contactPublication': 'NOT_VERIFIED',
            'databaseCalls': 0, 'gitCalls': 0, 'outreach': 0, 'sourceActivation': 0,
            'noBusinessHistoryDateCutoff': True, 'oneStopAttachmentStateUnchanged': 'NOT_RUN_INCOMPLETE_DOCUMENT'}
    BASE.with_suffix('.json').write_text(json.dumps(safe, indent=2)+'\n')
    print(json.dumps({'requestsUsed': len(requests), 'stopReason': stop_reason,
                      'targets': [{'recordId': t['recordId'], 'rows': len(t['licenseRows']),
                                   'phoneCandidates': sum(len(row['contactCandidates']) for row in t['licenseRows'])} for t in targets]}), flush=True)


if __name__ == '__main__':
    main()
