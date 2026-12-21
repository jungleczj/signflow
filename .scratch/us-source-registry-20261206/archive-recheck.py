"""Prepare scoped, idempotent evidence archival; no DB connection or output PII."""
import hashlib
import json
import os
from pathlib import Path
import runpy
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/recheck-20261206'
build = runpy.run_path(str(ROOT / 'scripts/contacts/build-discovery-archive.py'))
insert, record, source_id, sql = (build[x] for x in ['insert', 'record', 'source_id', 'SQL'])
literal = build['literal']
json_sql = build['json_sql']
audit = json.loads((WORK / 'live-source-recheck.json').read_text())
sources = json.loads((PRIVATE / 'verified-source-pointers.local.json').read_text())
assert len(audit['items']) == 2
assert all(r['state'] == 'NO_MATCH_IN_QUERIED_PUBLIC_DATA' and r['storefrontUseStillExplicit'] for r in audit['items'])

# Fixed generic opening-news path newly verified with an exact article.
insert('source_catalog', {
    'source_key': 'contact:whatsopening', 'source_version': 1,
    'source_kind': 'CONTACT', 'channel_key': 'opening-interview',
    'provider_platform': 'OPENING-INTERVIEW', 'name': 'WhatsOpening public opening-news summaries',
    'source_url': 'https://www.whatsopening.com/',
    'access_method': 'Public article read; preserve original publisher and independence key',
    'publication_stage': 'OPENING_NEWS', 'verification': 'VERIFIED_CONTENT', 'status': 'VERIFIED',
    'permission_status': 'PUBLIC_READ', 'permission_url': 'https://www.whatsopening.com/robots.txt',
    'sample_readable': True, 'early_lead_ready': False,
    'limitations': 'Syndicated WhatNow reporting is one interview source, not an additional independent interview. No phone validation.',
    'checked_at': audit['checkedAt'],
})
insert('region_source_routes', {'purpose': 'CONTACT', 'priority': 35,
                               'coverage_scope': 'Austin published openings only; no claim of all shops or live procurement'},
       {'region_id': build['region_id']('US:TX:CITY:AUSTIN'), 'source_id': source_id('contact:whatsopening')})

for item in audit['items']:
    raw = (PRIVATE / ('pr-' + item['recordId'] + '.response')).read_bytes()
    assert 'sha256:' + hashlib.sha256(raw).hexdigest() == item['sourceHash']
    primary = record('TX-AUSTIN-PLAN-REVIEW', item['recordId'], item['sourceUrl'], raw,
                     applied_on=item['appliedOn'], source_status=item['sourceStatus'],
                     address=item['address'], city='Austin', state_code='TX',
                     unit='101' if item['recordId'] == '13803182' else None)
    evidence = dict(item['signCheck'])
    evidence['raw_query_snapshots'] = []
    for source_key, field, tag in [
        ('TX-AUSTIN-SIGN-BANNER', 'sb_query_url', 'sb'),
        ('TX-AUSTIN-ISSUED-CONSTRUCTION', 'sign_construction_query_url', 'construction-sign'),
    ]:
        url = evidence[field]
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'SignFlowReadOnlyValidation/1.0'}), timeout=40) as response:
            payload = response.read(2_000_001)
        assert len(payload) <= 2_000_000 and len(json.loads(payload)) < 500
        expected = evidence['sb_rows'] if tag == 'sb' else evidence['sign_construction_rows']
        assert len(json.loads(payload)) == expected, 'SOURCE_DRIFT_REVIEW_REQUIRED'
        p = PRIVATE / (tag + '-' + item['recordId'] + '.response')
        p.write_bytes(payload)
        os.chmod(p, 0o600)
        query_id = 'query:sign-history:' + item['recordId']
        record(source_key, query_id, url, payload, address=item['address'], unit='101' if item['recordId'] == '13803182' else None,
               city='Austin', state_code='TX')
        evidence['raw_query_snapshots'].append({'source_key': source_key, 'source_record_id': query_id,
                                                'raw_hash': 'sha256:' + hashlib.sha256(payload).hexdigest(), 'source_url': url})
    # Mutable summary advances to the new check; earlier raw evidence stays intact.
    sql.append('update private.discovery_leads set renovation_record_id=' + primary +
               ', sign_check_status=\'NO_MATCH_IN_SCOPE\', sign_checked_at=' + literal(audit['checkedAt']) +
               ', sign_check_evidence=' + json_sql(evidence) + ',updated_at=now() where lead_key=' +
               literal('US:TX:AUSTIN:PR:' + item['recordId']) + " and supplier_selection='UNKNOWN';")

lead = "(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13803182')"
phone_candidate = "(select id from private.discovery_contact_candidates where candidate_key='US:TX:AUSTIN:13803182:TABS:TENANT:PHONE')"
for source in sources['evidence']:
    raw = Path(source['rawPath']).read_bytes()
    assert 'sha256:' + hashlib.sha256(raw).hexdigest() == source['rawHash']
    if source['kind'] == 'SYNDICATED_OWNER_INTERVIEW':
        assert source['namedPersonMatches'] and source['targetStreetMatches'] and source['targetUnitMatches']
        rec = record('contact:whatsopening', 'muse-coffee-austin-tx', source['url'], raw,
                     address='1212 E 7th Street Suite 101', unit='101', city='Austin', state_code='TX')
        for claim in ['IDENTITY', 'ROLE']:
            insert('contact_evidence', {'claim_type': claim, 'first_party': False,
                                       'independence_key': 'WHATNOW:ORIGINAL-INTERVIEW',
                                       'rationale': 'Named owner and exact new unit from a summary quoting the original WhatNow interview. Same original report counted once; no telephone claim.'},
                   {'candidate_id': phone_candidate, 'record_id': rec})
        insert('contact_searches', {'search_key': '20261206:13803182:whatsopening', 'outcome': 'FOUND',
                                    'checked_at': source['observedAt'], 'result_count': 1,
                                    'notes': 'Identity/role corroboration only; not a second phone source.'},
               {'lead_id': lead, 'source_id': source_id('contact:whatsopening'), 'evidence_record_id': rec})
    if source['kind'] == 'FIRST_PARTY_BUSINESS':
        assert source['publishedBrandEmailMatches'] and not source['telephoneMatches'] and not source['namedPersonMatches']
        rec = record('contact:merchant-website', 'muse-community-resources', source['url'], raw,
                     address='1212 E 7th Street Suite 101', unit='101', city='Austin', state_code='TX')
        key = 'US:TX:AUSTIN:13803182:WEBSITE:BRAND_EMAIL'
        insert('contact_candidates', {'candidate_key': key, 'candidate_kind': 'BUSINESS_CHANNEL',
                                      'display_name': None, 'business_name': 'Muse Coffee',
                                      'role_label': 'Published brand mailbox; resource-page context, purchasing role unknown',
                                      'channel': 'EMAIL', 'contact_value': sources['brandEmailCandidate'],
                                      'identity_status': 'CANDIDATE', 'confidence_level': 'CANDIDATE',
                                      'permission_status': 'PUBLIC_BUSINESS'}, {'lead_id': lead, 'identity_record_id': rec})
        candidate = '(select id from private.discovery_contact_candidates where candidate_key=' + literal(key) + ')'
        for claim in ['IDENTITY', 'CONTACT_VALUE', 'STORE_MATCH']:
            insert('contact_evidence', {'claim_type': claim, 'first_party': True, 'independence_key': 'MUSE:WEBSITE',
                                       'rationale': 'Brand-domain mailbox published in the resource correction contact block. Business channel only; no claim that this is the named tenant or sign buyer.'},
                   {'candidate_id': candidate, 'record_id': rec})
        insert('contact_searches', {'search_key': '20261206:13803182:merchant-community', 'outcome': 'FOUND',
                                    'checked_at': source['observedAt'], 'result_count': 1,
                                    'notes': 'First-party business mailbox candidate only; cross-source validation incomplete.'},
               {'lead_id': lead, 'source_id': source_id('contact:merchant-website'), 'evidence_record_id': rec})

sql.append('commit;')
out = PRIVATE / 'archive-refresh.local.sql'
out.write_text('\n'.join(sql) + '\n')
os.chmod(out, 0o600)
summary = {'lead_keys_scoped': 2, 'contact_candidates_added_at_most': 1,
           'independent_original_interviews_added': 1, 'new_source_paths_at_most': 1,
           'automatic_contact_promotion': False, 'tenant_or_project_writes': 0,
           'sql_sha256': hashlib.sha256(out.read_bytes()).hexdigest()}
(WORK / 'refresh-import-manifest.json').write_text(json.dumps(summary, indent=2))
print(json.dumps(summary))
