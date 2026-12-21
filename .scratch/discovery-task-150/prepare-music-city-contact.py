"""Saved public bytes -> a bounded archive plan. No network or cloud writes.

Contact values exist only in ignored 0600 output, never stdout or fixtures.
This is a store routing phone, not a person or confirmed sign buyer.
"""
from pathlib import Path
from html import unescape
import base64
import hashlib
import json
import os
import re
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
BASE = ROOT / 'private/discovery-contact-review-20261205/task150-music-city-contact'
WORK = ROOT / '.scratch/discovery-task-150'
ACTOR = 'system:task150:music-city-contact:20261206'
INTENT = 'task150:music-city-contact:20261206'
REGION = 'US:TN:CITY:NASHVILLE_AND_DAVIDSON_COUNTY'
LEAD = 'US:TN:NASHVILLE:APPLICATION:T2026098509'
FIRST = 'contact:music-city-thrift-official'
DIRECTORY = 'contact:thriftstores-directory'
entries = {row['name']: row for row in json.loads((BASE / 'manifest.local.json').read_text())}


def checked(name):
    entry = entries[name]
    path = Path(entry['rawPath'])
    raw = (path if path.is_absolute() else ROOT / path).read_bytes()
    assert entry['httpStatus'] == 200
    assert entry['rawHash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
    return entry, raw


for name, page in [('robots-buythrift.com', 'https://buythrift.com/stores/'),
                   ('robots-www.thriftstores.net', 'https://www.thriftstores.net/store/9573/music-city-thrift/')]:
    entry, raw = checked(name)
    policy = urllib.robotparser.RobotFileParser(entry['url'])
    policy.parse(raw.decode().splitlines())
    assert policy.can_fetch('SignFlow-public-source-review', page)
    if 'buythrift' in page:
        assert policy.can_fetch('SignFlow-public-source-review', entries['public-location-search']['url'])

location_entry, location_raw = checked('public-location-search')
location_rows = json.loads(location_raw)
matches = [row for row in location_rows if
           'music city thrift' in str(row.get('store', '')).lower()
           and '3780' in str(row.get('address', ''))
           and 'nolensville' in str(row.get('address', '')).lower()
           and str(row.get('city', '')).lower() == 'nashville'
           and str(row.get('state', '')).upper() in ('TN', 'TENNESSEE')
           and str(row.get('zip', '')).startswith('37211')]
assert len(matches) == 1
digits = re.sub(r'\D', '', str(matches[0]['phone']))
digits = digits[1:] if len(digits) == 11 and digits.startswith('1') else digits
assert re.fullmatch(r'[2-9]\d{2}[2-9]\d{6}', digits)
directory_entry, directory_raw = checked('page-2')
directory_html = unescape(directory_raw.decode())
assert all(token in directory_html.lower() for token in ('music city thrift', '3780', 'nolensville', 'nashville'))
tels = [re.sub(r'\D', '', value) for value in re.findall(r'href=["\']tel:([^"\']+)', directory_html, re.I)]
assert any(value == digits or value == '1' + digits for value in tels)
# No source attribution to a common upstream provider was observed in the
# captured directory. These are distinct publishers, not two directory mirrors.
assert not any(token in directory_html.lower() for token in ('data from google', 'data provided by yelp', 'powered by yelp'))
phone = '+1' + digits
candidate_key = 'task150:music-city:business-phone:' + hashlib.sha256((LEAD + phone).encode()).hexdigest()[:20]


def q(value):
    return 'null' if value is None else "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, sort_keys=True)) + '::jsonb'


def sid(key, version):
    return '(select id from private.discovery_source_catalog where source_key=' + q(key) + ' and source_version=' + str(version) + ')'


lid = '(select id from private.discovery_leads where lead_key=' + q(LEAD) + ')'
cid = '(select id from private.discovery_contact_candidates where candidate_key=' + q(candidate_key) + ')'
sql = ['begin;', "set local lock_timeout='5s';", "set local statement_timeout='30s';",
       'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));']


def insert(table, values):
    sql.append('insert into private.discovery_' + table + ' (' + ','.join(values) + ') values (' + ','.join(values.values()) + ') on conflict do nothing;')


sql.append("do $$ begin if (select count(*) from private.discovery_leads where lead_key=" + q(LEAD) + " and lower(business_name)='music city thrift' and address ~* '3780.*NOLENSVILLE')<>1 then raise exception 'MUSIC_CITY_LEAD_SCOPE_CHANGED'; end if; if not exists(select 1 from private.discovery_source_catalog where source_key=" + q(FIRST) + " and source_version=2 and configuration->>'reviewIntent'=" + q(INTENT) + ") and (select max(source_version) from private.discovery_source_catalog where source_key=" + q(FIRST) + ")<>1 then raise exception 'MUSIC_CITY_SOURCE_VERSION_CHANGED'; end if; if exists(select 1 from private.discovery_source_catalog where source_key=" + q(DIRECTORY) + " and configuration->>'reviewIntent' is distinct from " + q(INTENT) + ") then raise exception 'MUSIC_CITY_DIRECTORY_VERSION_CHANGED'; end if; end; $$;")

configuration = {
    'reviewIntent': INTENT, 'autoRefresh': False, 'contactKind': 'BUSINESS_CHANNEL',
    'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
    'frontendPage': 'https://buythrift.com/stores/',
    'publicAction': 'store_search', 'requestBudget': {'maxResults': 10, 'radiusMiles': 10},
    'publicScriptHash': checked('store-locator-public-script')[0]['rawHash'],
    'robotsHash': checked('robots-buythrift.com')[0]['rawHash'],
    'noCredentialsOrNonce': True,
}
sql.append('insert into private.discovery_source_catalog (source_key,source_version,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) values (' + ','.join([
    q(FIRST), '2', q('CONTACT'), q('merchant-website'), q('MERCHANT-WEBSITE'), q('Music City Thrift official public store locator'),
    q('https://buythrift.com/stores/'), q('https://buythrift.com/wp-admin/admin-ajax.php'),
    q('Anonymous first-party public store-search GET published in the store locator script; bounded query, no credentials or nonce'),
    q('EXACT_EXISTING_STORE_PUBLIC_PHONE_NOT_BUYER'), q('SAMPLE_READ'), q('VERIFIED'), q('PUBLIC_READ'),
    q('https://buythrift.com/robots.txt'), 'true', 'false',
    q('Store routing phone only. Does not establish a personal direct line, reachability, sign buyer, supplier selection or a new opening.'),
    j(configuration), q(location_entry['observedAt']), q(ACTOR)]) + ') on conflict(source_key,source_version) do nothing;')
insert('source_catalog', dict(
    source_key=q(DIRECTORY), source_version='1', source_kind=q('CONTACT'), channel_key=q('business-directory'),
    provider_platform=q('THRIFTSTORES.NET'), name=q('ThriftStores.net public business directory'),
    source_url=q('https://www.thriftstores.net/'), access_method=q('Saved anonymous exact-store page; robots permits retrieval; business facts only'),
    publication_stage=q('EXISTING_STORE_DIRECTORY_NOT_BUYER'), verification=q('SAMPLE_READ'), status=q('DISCOVERED'),
    permission_status=q('PUBLIC_READ'), permission_url=q('https://www.thriftstores.net/robots.txt'), sample_readable='true', early_lead_ready='false',
    limitations=q('Independent public store identity and phone corroboration; no personal authority or deliverability claim. New channel stays DISCOVERED, never auto ACTIVE.'),
    configuration=j({'reviewIntent': INTENT, 'autoRefresh': False, 'robotsHash': checked('robots-www.thriftstores.net')[0]['rawHash']}),
    checked_at=q(directory_entry['observedAt']), actor_key=q(ACTOR)))
for key, version in [(FIRST, 2), (DIRECTORY, 1)]:
    insert('region_source_routes', dict(region_id='(select id from private.discovery_regions where region_key=' + q(REGION) + ')',
        source_id=sid(key, version), purpose=q('CONTACT'), priority='25',
        coverage_scope=q('Exact Nashville Music City Thrift storefront; not a nationwide buyer-identity claim'), actor_key=q(ACTOR)))

refs = {}
for name, key, version in [('page-0', FIRST, 2), ('store-locator-public-script', FIRST, 2),
                           ('public-location-search', FIRST, 2), ('page-2', DIRECTORY, 1)]:
    entry, raw = checked(name)
    record = 'TASK150:' + name.upper() + ':20261206'
    permission = 'https://buythrift.com/robots.txt' if key == FIRST else 'https://www.thriftstores.net/robots.txt'
    insert('records', dict(source_id=sid(key, version), source_record_id=q(record), source_url=q(entry['url']),
        observed_at=q(entry['observedAt']), raw_hash=q(entry['rawHash']), permission_status=q('PUBLIC_READ'),
        permission_url=q(permission), raw_payload=j({'format': 'http-response-bytes-base64-v1', 'body': base64.b64encode(raw).decode(), 'byte_count': len(raw)}), actor_key=q(ACTOR)))
    refs[name] = '(select id from private.discovery_records where source_id=' + sid(key, version) + ' and source_record_id=' + q(record) + ' and raw_hash=' + q(entry['rawHash']) + ')'

insert('contact_candidates', dict(candidate_key=q(candidate_key), lead_id=lid, candidate_kind=q('BUSINESS_CHANNEL'), display_name='null',
    business_name=q('Music City Thrift'), role_label='null', channel=q('PHONE'), contact_value=q(phone),
    identity_status=q('VERIFIED'), identity_record_id=refs['public-location-search'], authority_status=q('UNKNOWN'),
    buyer_authority=q('UNKNOWN'), reachability=q('UNKNOWN'), confidence_level=q('VERIFIED_IDENTITY_CHANNEL'),
    permission_status=q('PUBLIC_BUSINESS'), suppression_status=q('CLEAR'), actor_key=q(ACTOR)))
for name, first_party, group in [('public-location-search', True, 'merchant:buythrift.com'), ('page-2', False, 'directory:thriftstores.net')]:
    for claim in ['IDENTITY', 'STORE_MATCH', 'CONTACT_VALUE']:
        insert('contact_evidence', dict(candidate_id=cid, record_id=refs[name], claim_type=q(claim), first_party=str(first_party).lower(),
            independence_key=q(group), rationale=q('Exact Music City Thrift brand, 3780 Nolensville Pike, Nashville; public store phone matches independent original publishers. Business channel only; no individual buyer or reachability claim.'), actor_key=q(ACTOR)))
    key, version = (FIRST, 2) if first_party else (DIRECTORY, 1)
    insert('contact_searches', dict(search_key=q(INTENT + ':' + name), lead_id=lid, source_id=sid(key, version), outcome=q('FOUND'),
        checked_at=q(entries[name]['observedAt']), evidence_record_id=refs[name], result_count='1',
        notes=q('Matched a public existing-store business phone across first-party locator and independent directory. Buyer authority, reachability, supplier selection, personal direct line and social-account ownership remain unknown.'), actor_key=q(ACTOR)))
sql.append('do $$ begin if (select count(*) from private.discovery_contact_evidence where candidate_id=' + cid + ")<>6 then raise exception 'MUSIC_CITY_EVIDENCE_COUNT'; end if; if (select count(*) from private.discovery_records where actor_key=" + q(ACTOR) + ")<>4 then raise exception 'MUSIC_CITY_RAW_COUNT'; end if; end; $$;")
sql.append('commit;')
content = '\n'.join(sql) + '\n'
out = BASE / 'reviewed-contact-import.local.sql'
if out.exists():
    assert out.read_text() == content
else:
    fd = os.open(out, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, 'w') as file:
        file.write(content)
plan = {'cloudTarget': 'cqgahycxekkmjgowwldo', 'actor': ACTOR, 'idempotencyKey': INTENT,
    'organization': None, 'sharedPublicResearchArchive': True, 'leadKey': LEAD,
    'maxNewSourceVersions': 2, 'maxNewRecords': 4, 'maxNewCandidates': 1, 'maxNewEvidence': 6, 'maxNewSearches': 2,
    'newContactKind': 'BUSINESS_CHANNEL', 'newPeople': 0, 'schemaChanged': False, 'sourceAutoactivated': False,
    'sqlBytes': len(content.encode()), 'sqlSha256': hashlib.sha256(content.encode()).hexdigest(),
    'firstPartyAndIndependentPhoneMatch': True, 'newDirectoryStatus': 'DISCOVERED',
    'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN'}
(WORK / 'music-city-contact-plan.json').write_text(json.dumps(plan, indent=2) + '\n')
print(json.dumps(plan))
