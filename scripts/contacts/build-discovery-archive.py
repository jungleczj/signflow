"""Build a bounded, reviewable private SQL import. Never print contact values.

Input research files are retained; output is mode 0600 beneath private/. No DB
connection, credentials, outreach, paid APIs or automatic source activation.
"""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import urllib.request
import urllib.error
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
WORK = ROOT / '.scratch/us-source-registry-20261205'
OUT = ROOT / 'private/discovery-contact-review-20261205'
ACTOR = 'system:reviewed-public-discovery:20261205'
NOW = datetime.now(timezone.utc).isoformat()


def literal(value):
    if value is None:
        return 'null'
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def json_sql(value):
    return literal(json.dumps(value, ensure_ascii=False)) + '::jsonb'


def region_id(key):
    return '(select id from private.discovery_regions where region_key=' + literal(key) + ')'


def source_id(key):
    return '(select id from private.discovery_source_catalog where source_key=' + literal(key) + ' and source_version=1)'


SQL = ["begin;", "set local statement_timeout = '30s';", "select pg_advisory_xact_lock(hashtextextended('discovery-reference-import-20261205',0));"]

# Canonical research-channel catalogue. A catalog entry is a fixed research
# path, not a promise of API access. Shared by the reviewed Muse import and by
# the task-150 registered-source scan so both search the same channel list.
CHANNELS = [
    ('state-business-registry', 'IDENTITY', 'https://www.nass.org/business-services/corporate-registration', 'State corporate registration; registered agent is not automatically the operator.'),
    ('texas-sales-tax', 'IDENTITY', 'https://data.texas.gov/resource/3kx8-uryv.json', 'Exact business location/name; Texas taxpayer ID is not an EIN.'),
    ('texas-franchise-status', 'IDENTITY', 'https://mycpa.cpa.state.tx.us/coa/', 'Entity status/management evidence, not automatic purchasing authority.'),
    ('travis-dba', 'IDENTITY', 'https://countyclerk.traviscountytx.gov/departments/recording/assumed-names-dbas/', 'Local DBA; actual record access and current ownership must be checked.'),
    ('tdlr-tenant', 'IDENTITY', 'https://www.tdlr.texas.gov/TABS/Search', 'Separate TENANT from property OWNER, design firm and RAS.'),
    ('merchant-website', 'CONTACT', 'https://schema.org/Organization', 'Per-merchant first-party URL from verified entity; directory URL is not a merchant endpoint.'),
    ('merchant-team-page', 'CONTACT', 'https://schema.org/Person', 'First-party team/owner page after exact entity resolution.'),
    ('brand-store-locator', 'CONTACT', 'https://schema.org/LocalBusiness', 'Location-specific franchise/operator; corporate support is not local buyer.'),
    ('facebook', 'CONTACT', 'https://www.facebook.com/', 'Exact business/owner identity first; public pages only, no login bypass.'),
    ('instagram', 'CONTACT', 'https://www.instagram.com/', 'Identity and location corroboration; no fabricated direct email.'),
    ('linkedin-company', 'CONTACT', 'https://www.linkedin.com/', 'Company/operator roles; respect access controls.'),
    ('linkedin-person', 'CONTACT', 'https://www.linkedin.com/', 'Current role and business affiliation separately verified.'),
    ('whatsapp', 'CONTACT', 'https://www.whatsapp.com/', 'Only merchant-published business number/link; no phone-derived account assumption.'),
    ('google-business', 'CONTACT', 'https://www.google.com/business/', 'Business shared channel; API/license review required before storage.'),
    ('apple-business', 'CONTACT', 'https://businessconnect.apple.com/', 'Identity and business channel; not owner authority.'),
    ('bing-places', 'CONTACT', 'https://www.bingplaces.com/', 'Business channel; source/API terms still require review.'),
    ('yelp', 'CONTACT', 'https://www.yelp.com/', 'Public business listing; restrictions and stale listing checks.'),
    ('chamber-directory', 'CONTACT', 'https://www.uschamber.com/co/chambers', 'Local chamber directory after region resolution.'),
    ('mall-tenant-directory', 'CONTACT', 'https://www.icsc.com/', 'Exact shopping center tenant directory; tenant identity only until verified.'),
    ('franchisee-disclosure', 'IDENTITY', 'https://www.ftc.gov/business-guidance/resources/franchise-rule-compliance-guide', 'Official franchisee disclosures, branch/company relationship required.'),
    ('food-health-permit', 'IDENTITY', 'https://www.austintexas.gov/department/environmental-health-services', 'Food business operator identity, current site and date required.'),
    ('alcohol-license', 'IDENTITY', 'https://www.tabc.texas.gov/public-information/', 'Licensed operator; not universally present or a purchasing decision maker.'),
    ('opening-interview', 'CONTACT', 'https://whatnow.com/austin/', 'Original reporting/interview with named operator; copied reporting not independent.'),
    ('merchant-linktree', 'CONTACT', 'https://linktr.ee/', 'First-party cross-linked profile; verify merchant ownership.'),
    ('osm', 'CONTACT', 'https://www.openstreetmap.org/', 'Open geographic/business channels, not owner proof.'),
    ('nppes', 'IDENTITY', 'https://npiregistry.cms.hhs.gov/', 'Healthcare organizations only; office line is not purchasing authority.'),
]


def insert(table, values, sql_values=None, conflict='do nothing'):
    data = dict(values)
    data['actor_key'] = ACTOR
    rendered = {k: literal(v) for k, v in data.items()}
    rendered.update(sql_values or {})
    SQL.append('insert into private.discovery_' + table + ' (' + ','.join(rendered) + ') values (' + ','.join(rendered.values()) + ') on conflict ' + conflict + ';')


def fetch(url, filename):
    req = urllib.request.Request(url, headers={'User-Agent': 'SignFlow-public-evidence-review/1.0'})
    with urllib.request.urlopen(req, timeout=35) as response:
        data = response.read(2_500_001)
        if len(data) > 2_500_000:
            raise ValueError('EVIDENCE_SIZE_LIMIT')
    p = OUT / filename
    p.write_bytes(data)
    os.chmod(p, 0o600)
    return data


def record(key, record_key, url, raw, payload_format='http-response-bytes-base64-v1', **extra):
    digest = 'sha256:' + hashlib.sha256(raw).hexdigest()
    # Byte-exact source response; base64 avoids lossy decoding in the archive.
    payload = {'format': payload_format, 'body': base64.b64encode(raw).decode(), 'byte_count': len(raw)}
    insert('records', {'source_record_id': record_key, 'source_url': url,
                      'observed_at': NOW, 'raw_hash': digest,
                      'permission_status': 'PUBLIC_READ', 'permission_url': url, **extra},
           {'source_id': source_id(key), 'raw_payload': json_sql(payload)})
    return '(select id from private.discovery_records where source_id=' + source_id(key) + ' and source_record_id=' + literal(record_key) + ' and raw_hash=' + literal(digest) + ')'


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    states = []
    for f in sorted(WORK.glob('states*.json')):
        data = json.loads(f.read_text())
        states.extend(data['states'] if isinstance(data, dict) else data)
    assert len(states) == len({s['state_code'] for s in states}) == 51
    insert('regions', {'region_key': 'US', 'region_type': 'COUNTRY', 'name': 'United States',
                      'official_url': 'https://www.usa.gov/', 'coverage_status': 'PARTIAL',
                      'coverage_notes': 'State directory only; not nationwide municipal ingestion.'})
    source_seen = set()
    city_seen = set()
    for state in states:
        state_key = 'US:' + state['state_code']
        insert('regions', {'region_key': state_key, 'region_type': 'STATE', 'state_code': state['state_code'],
                          'name': state['state_name'], 'official_url': state['official_url'],
                          'coverage_status': 'PARTIAL', 'coverage_notes': state['coverage_finding'],
                          'checked_at': NOW}, {'parent_id': region_id('US')})
        for s in state['sources']:
            assert s['source_id'] not in source_seen
            source_seen.add(s['source_id'])
            city_key = state_key
            if s['level'] in ('CITY', 'COUNTY'):
                suffix = re.sub('[^A-Z0-9]+', '_', s['jurisdiction_name'].upper()).strip('_')
                city_key = state_key + ':' + s['level'] + ':' + suffix
                if city_key not in city_seen:
                    insert('regions', {'region_key': city_key, 'region_type': s['level'], 'state_code': state['state_code'],
                                      'name': s['jurisdiction_name'], 'official_url': s['url'], 'coverage_status': 'PARTIAL',
                                      'coverage_notes': s.get('reason_not_ready')}, {'parent_id': region_id(state_key)})
                    city_seen.add(city_key)
            insert('source_catalog', {'source_key': s['source_id'], 'source_version': 1,
                                     'source_kind': s['category'], 'provider_platform': s['provider_platform'],
                                     'name': s['jurisdiction_name'], 'source_url': s['url'], 'api_endpoint': s.get('api_endpoint'),
                                     'access_method': s['access_method'], 'publication_stage': s['publication_stage'],
                                     'update_frequency': s.get('update_frequency'),
                                     'verification': 'SAMPLE_READ' if s['ingestion_ready'] else s['verification'],
                                     'status': 'VERIFIED' if s['verification'] == 'VERIFIED_CONTENT' else 'DISCOVERED',
                                     'sample_readable': bool(s['ingestion_ready']), 'early_lead_ready': False,
                                     'permission_status': 'REVIEW_REQUIRED', 'limitations': s.get('reason_not_ready'),
                                     'checked_at': NOW}, {'configuration': json_sql(s)})
            purpose = {'APPLICATION': 'DISCOVER', 'SIGN_APPLICATION': 'SIGN_EXCLUSION', 'ISSUED_PERMIT': 'DIRECTORY'}.get(s['category'], 'DIRECTORY')
            insert('region_source_routes', {'purpose': purpose, 'priority': 10 if s['level'] == 'STATE' else 20,
                                           'coverage_scope': s['jurisdiction_name'] + '; no extrapolation beyond verified jurisdiction'},
                   {'region_id': region_id(city_key), 'source_id': source_id(s['source_id'])})

    channels = CHANNELS
    for key, kind, url, note in channels:
        sampled = key in ('texas-sales-tax', 'tdlr-tenant')
        insert('source_catalog', {'source_key': 'contact:' + key, 'source_version': 1, 'source_kind': kind,
                                 'channel_key': key, 'provider_platform': key.upper(), 'name': key,
                                 'source_url': url, 'access_method': 'PUBLIC_RESEARCH_CATALOG; merchant-specific evidence URL required',
                                 'publication_stage': 'IDENTITY_OR_CONTACT',
                                 'verification': 'SAMPLE_READ' if sampled else 'UNVERIFIED',
                                 'status': 'VERIFIED' if sampled else 'DISCOVERED', 'sample_readable': sampled,
                                 'permission_status': 'REVIEW_REQUIRED', 'limitations': note, 'checked_at': NOW if sampled else None})
        scoped = key in ('texas-sales-tax','texas-franchise-status','tdlr-tenant','food-health-permit','alcohol-license','travis-dba')
        region = 'US:TX:CITY:AUSTIN' if key in ('food-health-permit','travis-dba') else 'US:TX' if scoped else 'US'
        insert('region_source_routes', {'purpose': kind, 'priority': 10 if kind == 'IDENTITY' else 30,
                                       'coverage_scope': 'Research path only; resolve exact local/merchant endpoint before request.'},
               {'region_id': region_id(region), 'source_id': source_id('contact:' + key)})

    mappings = {'folderrsn': ('source_record_id','text','Austin PR application ID'),
                'permit_number': ('permit_number','text','Source permit number including PR suffix'),
                'applied_date': ('applied_on','date','Actual application calendar date, no invented timezone'),
                'issued_date': ('issued_on','date','Issuance is not application'),
                'status_current': ('source_status','text','Includes pending/in-review'),
                'folder_description': ('planned_use','text','Original scope, manual storefront qualification'),
                'project_name': ('source_project_name','text','May contain address only; not automatically merchant name')}
    for field, (canonical, dtype, meaning) in mappings.items():
        insert('field_mappings', {'source_field': field, 'canonical_field': canonical, 'data_type': dtype, 'semantics': meaning},
               {'source_id': source_id('TX-AUSTIN-PLAN-REVIEW')})

    cohort = json.loads((ROOT / '.scratch/austin-early-storefront-20261205/verified-candidates.json').read_text())
    lead_ids = {}
    for c in cohort['candidates']:
        raw = fetch(c['source_url'], 'pr-' + c['project_id'] + '.response')
        rows = json.loads(raw)
        assert len(rows) == 1 and str(rows[0]['folderrsn']) == c['project_id']
        assert rows[0]['applied_date'][:10] == c['applied_date'][:10]
        assert rows[0]['status_current'] == c['status'], 'SOURCE_DRIFT_REVIEW_REQUIRED'
        rec = record('TX-AUSTIN-PLAN-REVIEW', c['project_id'], c['source_url'], raw,
                     applied_on=c['applied_date'][:10], source_status=c['status'], address=c['address'],
                     city='Austin', state_code='TX', unit='101' if c['project_id']=='13803182' else None,
                     source_time_text=c['applied_date'])
        key = 'US:TX:AUSTIN:PR:' + c['project_id']
        insert('leads', {'lead_key': key, 'address': c['address'], 'unit': '101' if c['project_id']=='13803182' else None,
                         'planned_use': c['store_use_review'], 'applied_on': c['applied_date'][:10],
                         'sign_check_status': 'NO_MATCH_IN_SCOPE', 'sign_checked_at': cohort['checked_at'],
                         'qualification_version': 'austin-pr-storefront-reviewed-v1'},
               {'region_id': region_id('US:TX:CITY:AUSTIN'), 'renovation_record_id': rec,
                'sign_check_evidence': json_sql(c['sign_check'])})
        lead_ids[c['project_id']] = '(select id from private.discovery_leads where lead_key=' + literal(key) + ')'

    private = json.loads((OUT / 'seventh-candidates.json').read_text())
    c = private['candidates'][0]
    tabs_url = c['source_url']
    raw_tabs = fetch(tabs_url, 'muse-tabs.response')
    text = raw_tabs.decode('utf-8', errors='replace')
    assert c['name'].lower() in text.lower()
    assert re.sub(r'\D','',c['phone']) in re.sub(r'\D','',text)
    assert '1212' in text and '101' in text and 'Muse Coffee' in text
    tabs = record('contact:tdlr-tenant', 'TABS2027003554', tabs_url, raw_tabs, address='1212 E 7th Street Suite 101', unit='101', city='Austin', state_code='TX')
    # Update only this newly reviewed public lead, never arbitrary tenant rows.
    SQL.append("update private.discovery_leads set business_name='Muse Coffee', identity_status='VERIFIED', identity_record_id=" + tabs + ", updated_at=now() where lead_key='US:TX:AUSTIN:PR:13803182' and identity_status='UNKNOWN';")
    insert('contact_candidates', {'candidate_key': 'US:TX:AUSTIN:13803182:TABS:TENANT:PHONE',
                                  'candidate_kind': 'PERSON', 'display_name': c['name'], 'business_name': c['business'],
                                  'role_label': 'TDLR TENANT; sign purchasing authority unconfirmed',
                                  'channel': 'PHONE', 'contact_value': c['phone'], 'identity_status': 'VERIFIED',
                                  'confidence_level': 'CORROBORATED', 'permission_status': 'PUBLIC_BUSINESS'},
           {'lead_id': lead_ids['13803182'], 'identity_record_id': tabs})
    candidate = "(select id from private.discovery_contact_candidates where candidate_key='US:TX:AUSTIN:13803182:TABS:TENANT:PHONE')"
    for claim in ('STORE_MATCH','IDENTITY','CONTACT_VALUE'):
        insert('contact_evidence', {'claim_type': claim, 'first_party': False, 'independence_key': 'TDLR:TABS2027003554',
                                    'rationale': 'Official project exact unit, named TENANT and tenant telephone; not property owner, RAS or designer.'},
               {'candidate_id': candidate, 'record_id': tabs})
    for suffix,key,url in [('website','contact:merchant-website','https://www.brewedatmuse.com/'),
                           ('interview','contact:opening-interview','https://whatnow.com/austin/restaurants/muse-coffee-plans-first-brick-and-mortar-cafe/')]:
        try:
            raw=fetch(url,'muse-'+suffix+'.response')
        except urllib.error.HTTPError as error:
            insert('contact_searches',{'search_key':'20261205:13803182:'+suffix,'outcome':'UNAVAILABLE',
                                       'checked_at':NOW,'notes':'Direct public read HTTP '+str(error.code)+'; no access-control bypass. Search-indexed reporting is not a byte-exact archived article.'},
                   {'lead_id':lead_ids['13803182'],'source_id':source_id(key)})
            continue
        body=raw.decode('utf-8',errors='replace')
        assert 'Muse' in body and '1212' in body
        evidence=record(key,'muse-'+suffix,url,raw,address='1212 E 7th Street Suite 101',unit='101',city='Austin',state_code='TX')
        insert('contact_evidence', {'claim_type': 'STORE_MATCH' if suffix=='website' else 'ROLE',
                                    'first_party': suffix=='website', 'independence_key': 'MUSE:WEBSITE' if suffix=='website' else 'WHATNOW:ORIGINAL-INTERVIEW',
                                    'rationale': 'First-party new shop address; no website phone claim.' if suffix=='website' else 'Original owner interview about this new location; not evidence that sign procurement remains open.'},
               {'candidate_id':candidate,'record_id':evidence})
        insert('contact_searches',{'search_key':'20261205:13803182:'+suffix,'outcome':'FOUND','checked_at':NOW,'result_count':1},
               {'lead_id':lead_ids['13803182'],'source_id':source_id(key),'evidence_record_id':evidence})
    insert('contact_searches',{'search_key':'20261205:13803182:tabs','outcome':'FOUND','checked_at':NOW,'result_count':1},
           {'lead_id':lead_ids['13803182'],'source_id':source_id('contact:tdlr-tenant'),'evidence_record_id':tabs})
    # Actual failed/negative searches remain distinct from channels not yet run.
    exact=private['sources'][0]
    exact_raw=fetch(exact['url'],'muse-sales-tax-exact.response')
    assert json.loads(exact_raw)==[], 'SOURCE_DRIFT_REVIEW_REQUIRED'
    exact_rec=record('contact:texas-sales-tax','address:1212-7th',exact['url'],exact_raw,
                     address='1212 E 7th ST',city='Austin',state_code='TX')
    insert('contact_searches',{'search_key':'20261205:13803182:sales-tax-exact','outcome':'NOT_FOUND',
                               'checked_at':private['observed_at'],'result_count':0,'notes':'Exact street search returned zero. Similar brand at a different location does not establish current tenant.'},
           {'lead_id':lead_ids['13803182'],'source_id':source_id('contact:texas-sales-tax'),'evidence_record_id':exact_rec})
    cannon=json.loads((OUT/'cannon-candidates.json').read_text())
    tax=next(e for e in cannon['evidence'] if e['channel']=='Texas Comptroller sales-tax locations')
    tax_raw=fetch(tax['source_url'],'cannon-sales-tax.response')
    tax_rows=json.loads(tax_raw)
    tax_rec=record('contact:texas-sales-tax','address:4410-william-cannon',tax['source_url'],tax_raw,
                   address='4410 E WILLIAM CANNON DR',city='Austin',state_code='TX')
    insert('contact_searches',{'search_key':'20261205:13812621:sales-tax-exact','outcome':'AMBIGUOUS',
                               'checked_at':NOW,'result_count':len(tax_rows),
                               'notes':'Several current/old co-located businesses. No independent link to the new 2026 restaurant tenant; do not bind a buyer.'},
           {'lead_id':lead_ids['13812621'],'source_id':source_id('contact:texas-sales-tax'),'evidence_record_id':tax_rec})
    tabs_checks=[e for e in cannon['evidence'] if e['channel']=='TDLR exact city/address search']
    if tabs_checks:
        check=tabs_checks[-1]
        # Preserve the exact completed request and response from the independent
        # research. Hash describes this evidence bundle, not original HTTP bytes.
        evidence_raw=json.dumps({'request':check['request'],'response':check['response'],
                                  'original_response_sha256':check['sha256']},sort_keys=True).encode()
        rec=record('contact:tdlr-tenant','search:4410:austin',check['source_url'],evidence_raw,
                   payload_format='archived-request-response-bundle-v1',
                   address='4410 E WILLIAM CANNON DR',city='Austin',state_code='TX')
        insert('contact_searches',{'search_key':'20261205:13812621:tdlr-exact','outcome':'NOT_FOUND',
                                   'checked_at':cannon['observed_at'],
                                   'notes':'Exact address/city search did not match this restaurant project; broad street search was bounded and not exhaustive.'},
               {'lead_id':lead_ids['13812621'],'source_id':source_id('contact:tdlr-tenant'),'evidence_record_id':rec})
    for key,kind,url,note in channels:
        for lead_key,lead in lead_ids.items():
            if lead_key=='13803182' and key in ('tdlr-tenant','merchant-website','opening-interview','texas-sales-tax'):
                continue
            if lead_key=='13812621' and key in ('texas-sales-tax','tdlr-tenant'):
                continue
            insert('contact_searches',{'search_key':'20261205:'+lead_key+':catalog:'+key,'outcome':'NOT_RUN',
                                       'notes':'Catalog route registered; no completed archived lookup in this import.'},
                   {'lead_id':lead,'source_id':source_id('contact:'+key)})
    SQL.append('commit;')
    sql_path=OUT/'archive-import.local.sql'
    sql_path.write_text('\n'.join(SQL)+'\n')
    os.chmod(sql_path,0o600)
    summary={'state_jurisdictions':51,'permit_sources':len(source_seen),'contact_paths':len(channels),
             'leads':len(lead_ids),'person_phone_candidates':1,'buyer_authority':'UNKNOWN',
             'reachability':'UNKNOWN','outreach':False,'early_lead_sources_auto_activated':0,
             'sql_sha256':hashlib.sha256(sql_path.read_bytes()).hexdigest(), 'observed_at':NOW}
    (WORK/'import-summary.json').write_text(json.dumps(summary,indent=2))
    print(json.dumps(summary))


if __name__=='__main__':
    try:
        main()
    except Exception as e:
        print('IMPORT_BUILD_FAILED',type(e).__name__)
        raise SystemExit(1)
