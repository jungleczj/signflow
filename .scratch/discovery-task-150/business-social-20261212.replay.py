"""Recheck two reviewed historical imports as data. No SQL execution or HTTP."""
import base64
from hashlib import sha256
import json
from pathlib import Path
import re
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from business_social_review import review_business_pages
from dynamic_source_registry import _latest_sources, _snapshot


ARCHIVE = ROOT / 'private/discovery-contact-review-20261205'
REGISTRY = ARCHIVE / 'incremental-refresh-20261212/post-sb-registry.private.json'


def require(ok):
    if not ok:
        raise ValueError('BUSINESS_SOCIAL_REPLAY_REVIEW_REQUIRED')


def replay(registry, nickname, city, receipt):
    plan = json.loads((HERE / f'{nickname}-contact-plan.json').read_bytes())
    readback = json.loads((HERE / f'{nickname}-contact-{receipt}.json').read_bytes())
    verification = next(iter(readback['rows'][0].values()))
    require(verification['allRawHashesValid'] is True)
    if nickname == 'music-city':
        require(verification['verification']['state'] == 'VERIFIED_MULTI_SOURCE'
                and verification['verification']['hasConflict'] is False)
    else:
        require(verification['highestEligibleCount'] == 1 and plan['phoneIsBusinessLine'] is True)

    # The two reviewed import artifacts have fixed column order, pinned by plan hash.
    # Read literal values only, without importing the original write commands.
    data = (ARCHIVE / f'task150-{nickname}-contact/reviewed-contact-import.local.sql').read_bytes()
    require(sha256(data).hexdigest() == plan['sqlSha256'])
    lines = data.decode().splitlines()

    def rows(table):
        for line in lines:
            if line.startswith(f'insert into private.discovery_{table} '):
                yield re.findall("'([^']*)'", line), line

    candidates = [r for r, _ in rows('contact_candidates')
                  if r[2] == 'BUSINESS_CHANNEL' and r[4] == 'PHONE']
    require(len(candidates) == 1)
    c = candidates[0]
    require(len(c) == 17 and c[1] == plan['leadKey'] and c[13] == 'VERIFIED_IDENTITY_CHANNEL')
    source = _latest_sources(registry)[c[7]]
    claims = [r for r, _ in rows('contact_evidence')
              if r[0] == c[0] and r[4] == 'CONTACT_VALUE']
    require(len({r[5] for r in claims}) >= 2)
    official = [r for r in claims if r[1] == c[7]]
    require(len(official) == 1)
    pages, provenance = [], []
    for r, line in rows('records'):
        if r[0] != c[7] or 'STORE-LOCATOR-PUBLIC-SCRIPT' in r[1]:
            continue
        require(r[6] == source['permissionUrl'])
        version = int(re.search(r'source_version\s*=\s*(\d+)', line)[1])
        payload = json.loads(r[7])
        raw = base64.b64decode(payload['body'], validate=True)
        require(len(raw) == payload['byte_count'] and payload['format'] == 'http-response-bytes-base64-v1')
        kind = 'locator' if 'PUBLIC-LOCATION-SEARCH' in r[1] else 'html'
        pages.append(dict(sourceKey=r[0], sourceVersion=version, leadKey=c[1], recordId=r[1],
                          url=r[2], observedAt=r[3], rawHash=r[4], permission=r[5], kind=kind, raw=raw))
        provenance.append(dict(recordId=r[1], observedAt=r[3], rawHash=r[4], kind=kind,
                               identityEvidence=r[4] == c[9], phoneEvidence=r[4] == official[0][3]))
    require(len(pages) == 2)
    business = dict(leadKey=c[1], candidateKind=c[2], channel=c[4], phone=c[5], identityStatus=c[6],
                    sourceKey=c[7], sourceVersion=source['version'], identityHash=c[9],
                    phoneHash=official[0][3], permission=c[14], suppression=c[15])
    result = review_business_pages(registry, business, pages)
    require(result['status'] == 'REVIEWED')
    return dict(city=city, sourceId=source['id'], sourceVersion=source['version'],
                sourceStatus=source['status'], permission=source['permission'], records=provenance,
                scope='ARCHIVED_PUBLIC_BUSINESS_LINE_ONLY', review=result)


if __name__ == '__main__':
    db = _snapshot(json.loads(REGISTRY.read_bytes()))
    results = [replay(db, 'music-city', 'Nashville', 'readback'),
               replay(db, 'dahlia', 'Seattle', 'safe-readback')]
    channels = {s['channelKey']: dict(id=s['id'], permission=s['permission'], version=s['version'])
                for s in _latest_sources(db).values()
                if s['channelKey'] in ('linkedin-company', 'linkedin-person', 'whatsapp')}
    print(json.dumps(dict(label='OBSERVED', registryCapturedAt=db['capturedAt'], results=results,
                          directPlatformCatalog=channels, networkRequests=0, databaseCalls=0,
                          tenantAuthorization='NOT_ASSESSED', outreach='NOT_AUTHORIZED',
                          limitation='Only the named historical website snapshots were checked. '
                          'No inference of account absence or occupancy at a new site.'),
                     indent=2, sort_keys=True))
