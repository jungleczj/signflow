"""Saved public evidence -> scoped reviewed SQL; no network or database writes.

Actual founder/contact values are read privately and written only to ignored
0600 SQL. Public stdout contains counts, hashes and claim limitations only.
"""
from pathlib import Path
from html.parser import HTMLParser
import base64
import hashlib
import json
import os
import re
import urllib.parse
import urllib.robotparser

ROOT = Path(__file__).resolve().parents[2]
PRIVATE = ROOT / 'private/discovery-contact-review-20261205'
WORK = ROOT / '.scratch/discovery-task-150'
BASE = PRIVATE / 'task150-dahlia-contact'
BASE.mkdir(mode=0o700, exist_ok=True)
ACTOR = 'system:task150:dahlia-contact:20261207'
INTENT = 'task150:dahlia-multisource-v1:20261207'
LEAD = 'US:WA:SEATTLE:BUILDING:7170560-CN'
REGION = 'US:WA:CITY:SEATTLE'
FIRST = 'contact:dahliapress-official'
INTERVIEW = 'contact:ohso-maker-interviews'
DIRECTORY = 'contact:overture-places'


class Visible(HTMLParser):
    def __init__(self):
        super().__init__(); self.skip = 0; self.parts = []; self.links = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ('script', 'style', 'noscript'):
            self.skip += 1
        if tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])

    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript'):
            self.skip = max(0, self.skip - 1)

    def handle_data(self, text):
        if not self.skip and text.strip():
            self.parts.append(text.strip())


def http(group, name):
    folder = PRIVATE / 'task150-public-form-review' / group
    entries = {x['name']: x for x in json.loads((folder / 'requests.json').read_text())}
    entry = entries[name]
    raw = (ROOT / entry['path']).read_bytes()
    assert entry['status'] == 200 and entry['bytes'] == len(raw)
    assert entry['rawHash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
    parser = Visible(); parser.feed(raw.decode())
    robots = entries['robots']
    policy = urllib.robotparser.RobotFileParser(robots['url'])
    robots_raw = (ROOT / robots['path']).read_bytes()
    assert robots['rawHash'] == 'sha256:' + hashlib.sha256(robots_raw).hexdigest()
    policy.parse(robots_raw.decode().splitlines())
    assert policy.can_fetch('SignFlow-public-source-review', entry['url'])
    return {**entry, 'format': 'http-response-bytes-base64-v1', 'permissionUrl': robots['url']}, raw, parser


home, home_raw, home_parser = http('dahlia', 'home')
contact, contact_raw, contact_parser = http('dahlia', 'contact')
editorial, editorial_raw, editorial_parser = http('ohso', 'maker-interview')
home_text = ' '.join(home_parser.parts)
contact_text = ' '.join(contact_parser.parts)
editorial_text = ' '.join(editorial_parser.parts)
names = list(dict.fromkeys(re.findall(r'Founded by\s+([A-Z][A-Za-z’-]+\s+[A-Z][A-Za-z’-]+)', home_text)))
assert len(names) == 1 and names[0].casefold() in editorial_text.casefold()
assert 'dahlia press' in editorial_text.casefold()
assert any('dahliapress.com' in url for url in editorial_parser.links)
normalize = lambda value: re.sub(r'\D', '', str(value))[-10:]
phones = list(dict.fromkeys(normalize(value) for value in re.findall(
    r'(?<!\d)(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]+\d{3}[ .-]+\d{4}(?!\d)', contact_text)))
assert len(phones) == 1 and re.fullmatch(r'[2-9]\d{2}[2-9]\d{6}', phones[0])

overture = PRIVATE / 'task150-dahlia-overture'
summary = json.loads((overture / 'summary.local.json').read_text())
assert summary['outcome'] == 'FOUND_CANDIDATE'
directory_records = {}
for label in ('identities', 'contacts'):
    entry = summary[label]
    raw = (ROOT / entry['path']).read_bytes()
    assert len(raw) == entry['bytes'] and entry['rawHash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
    data = json.loads(raw)
    assert data['format'] == 'selected-overture-features-v1'
    assert data['metadata']['provider'] == 'OVERTURE' and data['metadata']['version'] == '2026-11-18.0'
    assert len(data['features']) == 1
    feature = data['features'][0]
    url = feature['properties']['_sourceFile']
    assert re.fullmatch(r'https://overturemaps-us-west-2\.s3\.amazonaws\.com/release/2026-11-18\.0/theme=places/type=place/[A-Za-z0-9._-]+\.parquet', url)
    directory_records[label] = ({**entry, 'url': url, 'observedAt': data['metadata']['observedAt'],
        'permissionUrl': 'https://docs.overturemaps.org/attribution/', 'format': data['format'],
        'recordId': feature['id'] + ':' + label}, raw, data)
identity = directory_records['identities'][2]['features'][0]
values = directory_records['contacts'][2]['features'][0]
assert identity['id'] == values['id']
assert identity['properties']['names']['primary'].casefold() == 'dahlia press'
assert any(normalize(value) == phones[0] for value in values['properties']['phones'])
assert any(urllib.parse.urlsplit(value).hostname in ('dahliapress.com', 'www.dahliapress.com')
           for value in values['properties']['websites'])
assert any('2917' in a.get('freeform', '') and 'fuhrman' in a.get('freeform', '').casefold()
           for a in identity['properties']['addresses'])
assert '2917' in home_text + contact_text and 'fuhrman' in (home_text + contact_text).casefold()
assert any(s.get('dataset') == 'meta' and s.get('property') == '' and s.get('license') == 'CDLA-Permissive-2.0'
           for s in values['properties']['sources'])
phone = '+1' + phones[0]
socials = []
for url in home_parser.links + contact_parser.links:
    parsed = urllib.parse.urlsplit(url)
    channel = {'facebook.com': 'FACEBOOK', 'www.facebook.com': 'FACEBOOK',
               'instagram.com': 'INSTAGRAM', 'www.instagram.com': 'INSTAGRAM'}.get(parsed.hostname)
    if channel and parsed.scheme == 'https' and parsed.path not in ('', '/'):
        assert not any(token in parsed.path.lower() for token in ('sharer', 'login', '/share'))
        if (channel, url) not in socials:
            socials.append((channel, url))
assert len(socials) == 1  # Only actual HTTPS links; do not invent an HTTPS Instagram URL.


def q(value):
    return 'null' if value is None else "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, sort_keys=True)) + '::jsonb'


def sid(key):
    return '(select id from private.discovery_source_catalog where source_key=' + q(key) + ' and source_version=1)'


lid = '(select id from private.discovery_leads where lead_key=' + q(LEAD) + ')'
reno = '(select renovation_record_id from private.discovery_leads where lead_key=' + q(LEAD) + ')'
sql = ['begin;', "set local lock_timeout='5s';", "set local statement_timeout='30s';",
       'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));']
counts = {}


def insert(table, values):
    counts[table] = counts.get(table, 0) + 1
    sql.append('insert into private.discovery_' + table + ' (' + ','.join(values) + ') values (' + ','.join(values.values()) + ') on conflict do nothing;')


sql.append("do $$ begin if (select count(*) from private.discovery_leads where lead_key=" + q(LEAD)
    + " and business_name='Dahlia Press' and address='83 COLUMBIA ST' and actor_key='system:task150:seattle-nj-reviewed:20261207')<>1 then raise exception 'DAHLIA_LEAD_SCOPE_CHANGED'; end if; if exists(select 1 from private.discovery_source_catalog where source_key in ("
    + ','.join(q(x) for x in (FIRST, INTERVIEW, DIRECTORY)) + ') and actor_key<>' + q(ACTOR)
    + ") then raise exception 'DAHLIA_SOURCE_SCOPE_CHANGED'; end if; end; $$;")
common = {'reviewIntent': INTENT, 'autoRefresh': False, 'supplierSelection': 'UNKNOWN',
    'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'phoneScope': 'PUBLISHED_BUSINESS_LINE_NOT_PERSONAL_DIRECT',
    'futurePermitAddress': '83 COLUMBIA ST', 'directoryAndCurrentWebsiteAddress': 'Existing Fuhrman Avenue location',
    'newSiteLink': 'Exact named merchant in original official renovation; not a claim that directories already list the new site',
    'organizationSuppression': 'RECHECK_REQUIRED_BY_MEMBER_RPC; shared archive review is not tenant clearance'}
source_defs = [
    (FIRST, 'MERCHANT-WEBSITE', 'merchant-website', 'Dahlia Press official business website', home['url'], home['permissionUrl'], home['observedAt'],
     'Bounded robots-permitted public homepage and contact page, saved original HTTP bytes',
     {'founderRole': 'CURRENT_FIRST_PARTY_FOUNDED_BY_NOT_CURRENT_PROCUREMENT_AUTHORITY', 'socialProfiles': 'Official outbound links only; profiles not independently read'}),
    (INTERVIEW, 'OH_SO_BEAUTIFUL_PAPER', 'maker-interviews', 'Oh So Beautiful Paper original maker interviews', editorial['url'], editorial['permissionUrl'], editorial['observedAt'],
     'Original publicly accessible 2018 maker interview; exact full founder name and merchant domain link',
     {'articleYear': 2018, 'historicalIdentityOnly': True, 'notCurrentBuyerAuthority': True}),
    (DIRECTORY, 'OVERTURE', 'open-directory', 'Overture Places public source-specific licensed data',
     'https://docs.overturemaps.org/guides/places/', 'https://docs.overturemaps.org/attribution/', directory_records['contacts'][0]['observedAt'],
     'Pinned public S3 Places release; bounded named Seattle query; contact columns only for returned GERS ID',
     {'release': '2026-11-18.0', 'bounds': summary['bounds'], 'rawSnapshotFormat': 'selected-overture-features-v1',
      'rawIsNotHttpOrParquetBytes': True, 'upstreamContactFamily': 'meta', 'upstreamLicense': 'CDLA-Permissive-2.0',
      'derivedConfidenceAndOperatingStatusAreNotIndependentSources': True}),
]
for key, provider, channel, title, url, permission, observed, access, extra in source_defs:
    insert('source_catalog', dict(source_key=q(key), source_version='1', source_kind=q('CONTACT'), channel_key=q(channel),
        provider_platform=q(provider), name=q(title), source_url=q(url), access_method=q(access),
        publication_stage=q('PUBLIC_BUSINESS_IDENTITY_OR_CHANNEL_NOT_PROCUREMENT_AUTHORITY'), verification=q('SAMPLE_READ'),
        status=q('DISCOVERED'), permission_status=q('PUBLIC_READ'), permission_url=q(permission), sample_readable='true',
        early_lead_ready='false', limitations=q('Business identity and channel evidence only; no personal direct line, current procurement authority, live reachability or open supplier decision. New channels never auto ACTIVE.'),
        configuration=j({**common, **extra}), checked_at=q(observed), actor_key=q(ACTOR)))
    insert('region_source_routes', dict(region_id='(select id from private.discovery_regions where region_key=' + q(REGION) + ')',
        source_id=sid(key), purpose=q('CONTACT'), priority='25', coverage_scope=q('Named Dahlia Press evidence chain only; source review is not nationwide coverage or automated activation'), actor_key=q(ACTOR)))
for key, fields in [(FIRST, [('visible:Founded by', 'display_name', 'Full founder name; not a current sign-buying assertion'),
        ('visible:business phone', 'contact_value', 'Published business line; not a personal direct number'),
        ('anchor:official social link', 'social_profile_url', 'Candidate link only; account and messaging reachability unverified')]),
        (INTERVIEW, [('article:full maker name', 'display_name', 'Historical original identity corroboration; publisher independent of merchant')]),
        (DIRECTORY, [('id', 'source_record_id', 'Pinned release GERS ID'), ('phones', 'contact_value', 'Source-specific Meta family; derived records do not add families'),
        ('addresses', 'business_address', 'Existing store address; do not replace future renovation address'), ('sources', 'provenance', 'Per-record property and license attribution preserved')])]:
    for field, canonical, semantics in fields:
        insert('field_mappings', dict(source_id=sid(key), source_field=q(field), canonical_field=q(canonical),
            data_type=q('text'), semantics=q(semantics), actor_key=q(ACTOR)))

refs = {}
records = [('home', FIRST, home, home_raw), ('contact', FIRST, contact, contact_raw),
    ('interview', INTERVIEW, editorial, editorial_raw)] + [(label, DIRECTORY, entry, raw)
        for label, (entry, raw, _) in directory_records.items()]
for label, key, entry, raw in records:
    record = entry.get('recordId', 'TASK150:DAHLIA:' + label.upper() + ':20261207')
    payload = {'format': entry['format'], 'body': base64.b64encode(raw).decode(), 'byte_count': len(raw)}
    if key == DIRECTORY:
        payload['selection'] = {'pinnedRelease': '2026-11-18.0', 'GERS': identity['id'],
            'projection': label, 'sourceFileUrl': entry['url'], 'sourceSpecificLicense': 'CDLA-Permissive-2.0',
            'snapshotIsSelectedFieldsJsonNotParquetOrHttp': True}
    insert('records', dict(source_id=sid(key), source_record_id=q(record), source_url=q(entry['url']),
        observed_at=q(entry['observedAt']), raw_hash=q(entry['rawHash']), permission_status=q('PUBLIC_READ'),
        permission_url=q(entry['permissionUrl']), raw_payload=j(payload), actor_key=q(ACTOR)))
    refs[label] = '(select id from private.discovery_records where source_id=' + sid(key) + ' and source_record_id=' + q(record) + ' and raw_hash=' + q(entry['rawHash']) + ')'

candidates = [('PERSON', 'PHONE', phone, names[0], 'Founder · published business line', True),
    ('BUSINESS_CHANNEL', 'PHONE', phone, None, None, True)] + [('BUSINESS_CHANNEL', channel, value, None, None, False) for channel, value in socials]
for kind, channel, value, name, role, corroborated in candidates:
    candidate_key = 'task150:dahlia:' + kind.lower() + ':' + channel.lower() + ':' + hashlib.sha256((LEAD + value).encode()).hexdigest()[:20]
    cid = '(select id from private.discovery_contact_candidates where candidate_key=' + q(candidate_key) + ')'
    insert('contact_candidates', dict(candidate_key=q(candidate_key), lead_id=lid, candidate_kind=q(kind),
        display_name=q(name), business_name=q('Dahlia Press'), role_label=q(role), channel=q(channel), contact_value=q(value),
        identity_status=q('VERIFIED'), identity_record_id=refs['home'], authority_status=q('UNKNOWN'),
        buyer_authority=q('UNKNOWN'), reachability=q('UNKNOWN'), confidence_level=q('VERIFIED_IDENTITY_CHANNEL' if corroborated else 'CANDIDATE'),
        permission_status=q('PUBLIC_BUSINESS'), suppression_status=q('CLEAR' if corroborated else 'UNASSESSED'), actor_key=q(ACTOR)))
    claims = [('home', 'IDENTITY', True, 'merchant:dahliapress.com')]
    if kind == 'PERSON':
        claims += [('interview', 'IDENTITY', False, 'publisher:ohsobeautifulpaper.com'),
            ('home', 'ROLE', True, 'merchant:dahliapress.com')]
    else:
        claims += [('identities', 'IDENTITY', False, 'upstream:meta')]
    claims += [('contact' if channel == 'PHONE' else 'home', 'CONTACT_VALUE', True, 'merchant:dahliapress.com')]
    if corroborated:
        claims += [('contacts', 'CONTACT_VALUE', False, 'upstream:meta')]
    for label, claim, first_party, independence in claims:
        insert('contact_evidence', dict(candidate_id=cid, record_id=refs[label], claim_type=q(claim),
            first_party=str(first_party).lower(), independence_key=q(independence),
            rationale=q('Exact merchant and full founder identity are distinct from a published business routing line. Existing-store directory is not the future permit address. Founder is not confirmed current sign buyer. Social outbound links are unverified accounts; no WhatsApp account inference.'), actor_key=q(ACTOR)))
    if corroborated:
        insert('contact_evidence', dict(candidate_id=cid, record_id=reno, claim_type=q('STORE_MATCH'), first_party='false',
            independence_key=q('government:seattle-sdci'), rationale=q('Original 7170560-CN explicitly names retail DAHLIA PRESS at83 Columbia. Matches merchant brand, not individual personal identity or procurement authority.'), actor_key=q(ACTOR)))

for label, key in [('contact', FIRST), ('interview', INTERVIEW), ('contacts', DIRECTORY)]:
    entry = next(e for n, _, e, _ in records if n == label)
    insert('contact_searches', dict(search_key=q(INTENT + ':' + label), lead_id=lid, source_id=sid(key), outcome=q('FOUND'),
        checked_at=q(entry['observedAt']), evidence_record_id=refs[label], result_count='1',
        notes=q('Full founder name matches first-party homepage and independent original interview; business phone matches first-party contact and one Meta upstream directory family. Official HTTPS Facebook link retained as unverified account candidate only; the HTTP Instagram link stays in original website evidence without invented scheme normalization. Social profiles/LinkedIn/WhatsApp account verification NOT_RUN. TownHub prohibited reuse is not evidence and is excluded.'), actor_key=q(ACTOR)))
sql.append("update private.discovery_leads set identity_status='VERIFIED',identity_record_id=" + refs['home'] + ',website_url=' + q(home['url']) + ',website_record_id=' + refs['home']
    + ",updated_at=now() where lead_key=" + q(LEAD) + " and actor_key='system:task150:seattle-nj-reviewed:20261207' and business_name='Dahlia Press' and address='83 COLUMBIA ST' and identity_status in ('CANDIDATE','VERIFIED');")
for table, count in counts.items():
    sql.append('do $$ begin if (select count(*) from private.discovery_' + table + ' where actor_key=' + q(ACTOR) + ')<>' + str(count) + " then raise exception 'DAHLIA_REVIEWED_COUNT'; end if; end; $$;")
sql.append('commit;')
content = '\n'.join(sql) + '\n'
path = BASE / 'reviewed-contact-import.local.sql'
if path.exists():
    assert path.read_text() == content
else:
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as file:
        file.write(content)
plan = {'cloudTarget': 'cqgahycxekkmjgowwldo', 'actor': ACTOR, 'idempotencyKey': INTENT,
    'organization': None, 'sharedPublicResearchArchive': True, 'insertCounts': counts, 'maxLeadUpdates': 1,
    'leadKey': LEAD, 'sqlSha256': hashlib.sha256(content.encode()).hexdigest(), 'sqlBytes': len(content.encode()),
    'expectedPhoneScores': {'PERSON': 100, 'BUSINESS_CHANNEL': 90}, 'officialSocialCandidates': len(socials),
    'socialAccountsIndependentlyVerified': False, 'phoneIsBusinessLine': True, 'buyerAuthority': 'UNKNOWN',
    'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN', 'newSourcesAutoActivated': 0,
    'schemaAuthTenantProjectOrOutreachChanged': False, 'crossSourceFounderAndPhoneMatch': True,
    'directorySnapshotFormat': 'selected-overture-features-v1', 'forbiddenDirectoryDataIncluded': False}
(WORK / 'dahlia-contact-plan.json').write_text(json.dumps(plan, indent=2) + '\n')
print(json.dumps(plan))
