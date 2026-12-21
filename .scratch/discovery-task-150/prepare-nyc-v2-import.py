"""Prepare reviewed NYC facts, never execute SQL or invent contacts.

Raw evidence uses the URL/bytes actually captured. One exact request failed503;
that candidate references the successful 57-row capture, not the failed URL.
"""
from pathlib import Path
from datetime import date
import base64
import hashlib
import json
import os
import sys

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/contacts'))
from nyc_storefront import review_storefront_application

BASE = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-source-review-v2'
HEALTH = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-identity'
POLICY = ROOT / 'private/discovery-contact-review-20261205/task150-nyc-policy'
WORK = ROOT / '.scratch/discovery-task-150'
ACTOR = 'system:task150:nyc-reviewed:20261206'
INTENT = 'task150:nyc-storefront-v2:20261206'
REGION = 'US:NY:CITY:NEW_YORK_CITY'
NOW = 'us-ny-nyc-dob-now-job-application-filings'
SIG = 'us-ny-nyc-sign-application-filings'
BIS = 'us-ny-nyc-bis-job-application-filings'
ID = 'contact:nyc-restaurant-inspections'
POLICY_URL = 'https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje'
man = {e['name']: e for e in json.loads((BASE / 'requests.json').read_text())}
health = {e['name']: e for e in json.loads((HEALTH / 'requests.json').read_text())}
policy = {e['name']: e for e in json.loads((POLICY / 'requests.json').read_text())}


def checked(entry):
    assert entry['status'] == 200 and entry['bytes'] <= 5_000_000
    raw = (ROOT / entry['path']).read_bytes()
    assert entry['rawHash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
    return raw


for name in ['city-terms', 'city-privacy', 'open-data-public-policy', 'dob-official-dataset-directory']:
    checked(policy[name])
checked(man['open-data-terms-firstparty'])
assert '23-502' in checked(policy['open-data-public-policy']).decode()
assert man['exact-M01454872-I1']['status'] == 503
cohort = json.loads(checked(man['initial-gc-cohort-rows']))
assert len(cohort) == 57
first = json.loads(checked(man['exact-B01493325-I1']))
assert len(first) == 1 and first[0]['job_filing_number'] == 'B01493325-I1'
second = [r for r in cohort if r['job_filing_number'] == 'M01454872-I1']
assert len(second) == 1
rows = [first[0], second[0]]
reviews = [review_storefront_application(row, date(2026,11,7), date(2026,12,7)) for row in rows]
assert all(reviews)
for name in ['candidate-sign-legacy-rows', 'candidate-sign-now-rows', 'candidate-sign-bis-job-rows']:
    assert json.loads(checked(man[name])) == []
for name in ['sign-positive-control', 'legacy-positive-control']:
    assert len(json.loads(checked(man[name]))) == 2
businesses = json.loads(checked(health['two-candidate-businesses']))
assert len(businesses) == 5 and all(r['building'] == '200' for r in businesses)
assert all(len(json.loads(checked(man[name]))) < 100 for name in ['mall-sign-legacy','mall-sign-now','mall-sign-bis'])


def q(value):
    return 'null' if value is None else "'" + str(value).replace("'", "''") + "'"


def j(value):
    return q(json.dumps(value, sort_keys=True)) + '::jsonb'


def sid(key, version):
    return '(select id from private.discovery_source_catalog where source_key=' + q(key) + ' and source_version=' + str(version) + ')'


sql = ['begin;', "set local lock_timeout='5s';", "set local statement_timeout='30s';",
       'select pg_advisory_xact_lock(hashtextextended(' + q(INTENT) + ',0));']


def insert(table, values):
    sql.append('insert into private.discovery_' + table + ' (' + ','.join(values) + ') values (' + ','.join(values.values()) + ') on conflict do nothing;')


sql.append("do $$ begin if not exists(select 1 from private.discovery_source_catalog where source_key=" + q(NOW) + " and source_version=2 and configuration->>'reviewIntent'=" + q(INTENT) + ") and (select max(source_version) from private.discovery_source_catalog where source_key=" + q(NOW) + ")<>1 then raise exception 'NYC_SOURCE_VERSION_CHANGED'; end if; if not exists(select 1 from private.discovery_regions where region_key=" + q(REGION) + ") then raise exception 'NYC_REGION_MISSING'; end if; if exists(select 1 from private.discovery_leads where lead_key in ('US:NY:NYC:DOB_NOW:B01493325-I1','US:NY:NYC:DOB_NOW:M01454872-I1') and actor_key<>" + q(ACTOR) + ") then raise exception 'NYC_LEAD_OWNER_CHANGED'; end if; end; $$;")
for key in [SIG, BIS, ID]:
    sql.append('do $$ begin if exists(select 1 from private.discovery_source_catalog where source_key=' + q(key) + " and configuration->>'reviewIntent' is distinct from " + q(INTENT) + ") then raise exception 'NYC_NEW_SOURCE_CONFLICT'; end if; end; $$;")

common_config = {
    'reviewIntent': INTENT, 'autoRefresh': False, 'supplierSelection': 'UNKNOWN',
    'publicReadBasis': 'Official NYC Open Data factual fields; not a public-domain claim or consent to outreach',
    'metadataLicenseId': None, 'policyHash': policy['open-data-public-policy']['rawHash'],
    'termsHash': policy['city-terms']['rawHash'], 'privacyHash': policy['city-privacy']['rawHash'],
    'firstPartyOpenDataTermsHash': man['open-data-terms-firstparty']['rawHash'],
    'officialDatasetDirectoryHash': policy['dob-official-dataset-directory']['rawHash'],
    'attribution': 'NYC Department of Buildings; captured source version/UTC/hash preserved; public work summaries modified by SignFlow',
    'signScopeCompleteness': 'PARTIAL_PUBLIC_DATA', 'sameBuildingIsNotSameTenant': True,
}
config = {**common_config, 'narrowInitialGeneralConstructionRows': 57, 'narrowRowLimit': 100,
    'countQueryOutcome': 'HTTP500', 'previousBroadKeywordRead': '167 of217, incomplete',
    'candidateRule': 'nyc-initial-storefront-v2', 'sourceTimeSemantics': 'SOURCE_INITIAL_FILING_DAY',
    'olderSignQueriesNotCutOffAt30Days': True}
sql.append('insert into private.discovery_source_catalog(source_key,source_version,source_kind,provider_platform,name,source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key) select source_key,2,source_kind,\'SOCRATA\',\'NYC Department of Buildings - DOB NOW applications\',source_url,api_endpoint,\'Reviewed bounded anonymous SODA queries with selected engineering fields, no owner/applicant columns\',\'MIXED_DOB_NOW_INITIAL_APPLICATIONS\',update_frequency,\'SAMPLE_READ\',\'VERIFIED\',\'PUBLIC_READ\',' + q(POLICY_URL) + ',true,false,' + q('Captured initial GC cohort only, not all NYC applications. Missing sign within reviewed BIN sources is scoped evidence; no claim of supplier selection, future sign permit requirement, contact identity or complete tenant matching. Exact M01454872 request503 preserved; its actual successful cohort capture is used with explicit selection metadata.') + ',configuration||' + j(config) + ',' + q(man['initial-gc-cohort-rows']['observedAt']) + ',' + q(ACTOR) + ' from private.discovery_source_catalog where source_key=' + q(NOW) + ' and source_version=1 on conflict(source_key,source_version) do nothing;')
new_sources = [
    (SIG, 'SIGN_APPLICATION', None, 'nyis-y4yr', 'NYC DOB Sign Application Filings', man['sign-filings-metadata'], 'VERIFIED'),
    (BIS, 'APPLICATION', None, 'ic3t-wcy2', 'NYC DOB legacy BIS Job Application Filings', man['legacy-job-filings-metadata'], 'VERIFIED'),
    (ID, 'IDENTITY', 'restaurant-health', '43nn-pn8j', 'NYC DOHMH restaurant identity and inspection directory', health['restaurant-inspections-metadata'], 'DISCOVERED'),
]
for key, kind, channel, dataset, title, entry, status in new_sources:
    checked(entry)
    insert('source_catalog', dict(source_key=q(key), source_version='1', source_kind=q(kind), channel_key=q(channel),
        provider_platform=q('SOCRATA'), name=q(title), source_url=q('https://data.cityofnewyork.us/d/' + dataset),
        api_endpoint=q('https://data.cityofnewyork.us/resource/' + dataset + '.json'),
        access_method=q('Anonymous official SODA endpoint, bounded selected fields and saved immutable bytes; robots delay respected'),
        publication_stage=q('PUBLISHED_LEGACY_APPLICATIONS' if kind != 'IDENTITY' else 'EXISTING_ESTABLISHMENTS_NOT_CURRENT_NEW_TENANT'),
        verification=q('SAMPLE_READ'), status=q(status), permission_status=q('PUBLIC_READ'), permission_url=q(POLICY_URL),
        sample_readable='true', early_lead_ready='false',
        limitations=q('Building scope and historical or existing merchants do not establish the current tenant, a personal buyer or phone reachability. No source auto activation. Legacy dates retain source text; ingestion time is not filing time.'),
        configuration=j({**common_config, 'metadataHash': entry['rawHash'], 'dataset': dataset}),
        checked_at=q(entry['observedAt']), actor_key=q(ACTOR)))
for key, version, purpose, priority in [(NOW,2,'DISCOVER',10),(NOW,2,'SIGN_EXCLUSION',10),(SIG,1,'SIGN_EXCLUSION',20),(BIS,1,'SIGN_EXCLUSION',20),(ID,1,'IDENTITY',20)]:
    insert('region_source_routes', dict(region_id='(select id from private.discovery_regions where region_key=' + q(REGION) + ')',
        source_id=sid(key,version), purpose=q(purpose), priority=str(priority),
        coverage_scope=q('NYC published source only. SIGN_EXCLUSION is the existing route enum for sign matching, not a rule that excludes a lead.'), actor_key=q(ACTOR)))
for key, version, mapping in [
    (NOW,2,[('job_filing_number','permit_number','Initial job and filing identifier'),('filing_date','applied_on','Initial filing nominal calendar day; never metadata updated time'),('filing_status','source_status','Application lifecycle, not procurement'),('sign','same_job_sign_work','Sign work flag on this job only; separate jobs checked independently'),('work_on_floor','source_floor_text','Exact source floor text; no fabricated unit'),('bin','building_id','Building identifier, not tenant identity')]),
    (SIG,1,[('job__','source_record_id','Legacy job number, combine document and normalize duplicate keys'),('pre_filing_date','applied_on','Source pre-filing calendar date'),('bin__','building_id','Building identifier, not current merchant'),('dobrundate','source_push_time','Per-source report/push time, never initial filing date')]),
    (BIS,1,[('job__','source_record_id','BIS job number, combine doc__'),('pre__filing_date','source_date_text','Legacy MM/DD/YYYY text; parse explicitly before any date window'),('bin__','building_id','Building identifier only')]),
    (ID,1,[('camis','business_record_id','Health establishment identifier; not DOB tenant identity'),('dba','business_name_candidate','Existing establishment name, current tenant link unproven'),('phone','public_business_phone_candidate','Published store phone, not a confirmed personal buyer'),('latest_inspection','supporting_event_date','Inspection day, not business opening or DOB filing day')]),
]:
    for field, canonical, semantics in mapping:
        insert('field_mappings', dict(source_id=sid(key,version), source_field=q(field), canonical_field=q(canonical),
            data_type=q('text'), semantics=q(semantics), actor_key=q(ACTOR)))

refs = {}
records = [
    ('restaurant-permit',NOW,2,man['exact-B01493325-I1'],'B01493325-I1'),
    ('storefront-cohort',NOW,2,man['initial-gc-cohort-rows'],'M01454872-I1'),
    ('restaurant-sign-now',NOW,2,man['candidate-sign-now-rows'],'SIGN_SCOPE_FIVE_BINS:20261206'),
    ('restaurant-sign-special',SIG,1,man['candidate-sign-legacy-rows'],'SIGN_SCOPE_FIVE_BINS:20261206'),
    ('restaurant-sign-bis',BIS,1,man['candidate-sign-bis-job-rows'],'SIGN_SCOPE_FIVE_BINS:20261206'),
    ('mall-sign-now',NOW,2,man['mall-sign-now'],'SIGN_SCOPE_BIN_1000059:20261206'),
    ('mall-sign-special',SIG,1,man['mall-sign-legacy'],'SIGN_SCOPE_BIN_1000059:20261206'),
    ('mall-sign-bis',BIS,1,man['mall-sign-bis'],'SIGN_SCOPE_BIN_1000059:20261206'),
    ('identity-query',ID,1,health['two-candidate-businesses'],'TWO_STOREFRONT_BUILDINGS:20261206'),
]
for name, key, version, entry, record in records:
    raw = checked(entry)
    permit_row = first[0] if name=='restaurant-permit' else second[0] if name=='storefront-cohort' else None
    payload = {'format':'http-response-bytes-base64-v1','body':base64.b64encode(raw).decode(),'byte_count':len(raw)}
    if name=='storefront-cohort':
        payload['selection']={'job_filing_number':'M01454872-I1','jsonArrayIndex':cohort.index(second[0]),'originalRequestRowCount':57,'exactRecordRequestStatus':503}
    insert('records', dict(source_id=sid(key,version), source_record_id=q(record), source_url=q(entry['url']),
        observed_at=q(entry['observedAt']), raw_hash=q(entry['rawHash']), permission_status=q('PUBLIC_READ'), permission_url=q(POLICY_URL),
        source_status=q(permit_row['filing_status']) if permit_row else 'null',
        applied_on=q(permit_row['filing_date'][:10]) if permit_row else 'null',
        source_time_text=q(permit_row['filing_date']) if permit_row else 'null',
        raw_payload=j(payload), actor_key=q(ACTOR)))
    refs[name] = '(select id from private.discovery_records where source_id=' + sid(key,version) + ' and source_record_id=' + q(record) + ' and raw_hash=' + q(entry['rawHash']) + ')'

for index, (row, review) in enumerate(zip(rows,reviews)):
    job = row['job_filing_number']; lead = 'US:NY:NYC:DOB_NOW:' + job
    prefix = 'restaurant' if index == 0 else 'mall'
    names = [prefix+'-sign-now',prefix+'-sign-special',prefix+'-sign-bis']
    record_refs = "jsonb_build_object(" + ','.join(q(name) + ',' + refs[name] for name in names) + ')'
    check = {'status':'NO_MATCH_IN_SCOPE' if index==0 else 'AMBIGUOUS','buildingId':row['bin'],
        'dateScope':'All dates published by the three captured queries; no30day sign cutoff',
        'completeness':'PARTIAL_PUBLIC_DATA','sameTenantUnitMatch':'UNKNOWN','supplierSelection':'UNKNOWN',
        'signageNeed':'UNKNOWN','rawBuildingRows':0 if index==0 else 32,
        'crossDatasetDuplicateReview':'Not independent evidence; preserve job/document keys and originals',
        'note':'No match within captured BIN scope, not a citywide no-application claim' if index==0 else 'Same mall building has sign records; no current store/unit match has been confirmed'}
    check_sql = j(check) + "||jsonb_build_object('recordRefs'," + record_refs + ')'
    city = 'New York' if row['borough']=='Manhattan' else row['borough']
    latitude, longitude = float(row['latitude']), float(row['longitude'])
    assert 40 <= latitude <= 42 and -75 <= longitude <= -73
    source = refs['restaurant-permit' if index==0 else 'storefront-cohort']
    insert('leads', dict(lead_key=q(lead), region_id='(select id from private.discovery_regions where region_key=' + q(REGION) + ')',
        renovation_record_id=source, business_name='null', identity_status=q('UNKNOWN'), address=q(row['house_no']+' '+row['street_name']),
        unit='null', planned_use=q(review['plannedUse']), applied_on=q(review['appliedOn']),
        sign_check_status=q(check['status']), sign_checked_at=q(max(man[n]['observedAt'] for n in (['candidate-sign-now-rows','candidate-sign-legacy-rows','candidate-sign-bis-job-rows'] if index==0 else ['mall-sign-now','mall-sign-legacy','mall-sign-bis']))),
        sign_check_evidence=check_sql, supplier_selection=q('UNKNOWN'), qualification_version=q(review['ruleVersion']), actor_key=q(ACTOR),
        permit_number=q(job), permit_type=q(row['job_type']), work_class=q('General construction'), sub_type='null',
        scope_description=q(review['publicScope']), city=q(city), state_code=q('NY'), postal_code=q(row.get('postcode')),
        postal_status=q('UNKNOWN'), postal_notes=q('Postal code published by DOB source, not independently geocoded.'),
        latitude=str(latitude), longitude=str(longitude), industry_label=q('Restaurant' if index==0 else 'Retail store'), field_record_id=source, address_record_id=source))
    insert('contact_searches', dict(search_key=q(INTENT+':'+job+':official-restaurant-identity'),
        lead_id='(select id from private.discovery_leads where lead_key='+q(lead)+')', source_id=sid(ID,1),
        outcome=q('NOT_FOUND' if index==0 else 'AMBIGUOUS'), checked_at=q(health['two-candidate-businesses']['observedAt']),
        evidence_record_id=refs['identity-query'], result_count='0',
        notes=q('No establishment returned in this exact house/street/borough restaurant-inspection scope; not proof that the new business lacks a registration or contact.' if index==0 else 'Five existing business/phone rows in the mall address, no unit field or verified link to this new storefront. No old tenant, personal buyer or phone promoted.'), actor_key=q(ACTOR)))
sql.append('do $$ begin if (select count(*) from private.discovery_records where actor_key='+q(ACTOR)+")<>9 or (select count(*) from private.discovery_leads where actor_key="+q(ACTOR)+")<>2 or (select count(*) from private.discovery_contact_searches where actor_key="+q(ACTOR)+")<>2 then raise exception 'NYC_REVIEW_SCOPE_COUNT'; end if; end; $$;")
sql.append('commit;')
content='\n'.join(sql)+'\n';out=BASE/'reviewed-two-leads-import-v2.local.sql'
if out.exists(): assert out.read_text()==content
else:
    with os.fdopen(os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as file:file.write(content)
plan={'cloudTarget':'cqgahycxekkmjgowwldo','actor':ACTOR,'idempotencyKey':INTENT,'organization':None,
    'sharedPublicResearchArchive':True,'newSourceVersions':4,'newRoutes':5,'newMappings':17,'newRawRecords':9,'newLeads':2,'newContactSearches':2,
    'newContactCandidates':0,'sourceAutoactivated':False,'schemaChanged':False,
    'signStatus':['NO_MATCH_IN_SCOPE','AMBIGUOUS'],'buyerAuthority':'UNKNOWN','supplierSelection':'UNKNOWN','signageNeed':'UNKNOWN',
    'sourceExact503Fallback':'Actual successful57row capture, never a fabricated per-row response',
    'sqlBytes':len(content.encode()),'sqlSha256':hashlib.sha256(content.encode()).hexdigest()}
(WORK/'nyc-v2-import-plan.json').write_text(json.dumps(plan,indent=2)+'\n');print(json.dumps(plan))
