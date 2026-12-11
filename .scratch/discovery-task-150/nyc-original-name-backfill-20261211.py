"""Offline exact NYC original-field replay and root-reviewed private SQL render.

Print only counts, selectors, hashes and archive IDs. No network, cloud or Git IO.
Prepare once, then root runs preflight.private.sql. To render one lead, pass the
fresh non-PII preflight JSON and --lead-id. After the first v4 append root must
refresh preflight before rendering the second lead with REUSE_CURRENT_VERSION.
"""
import argparse
import base64
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_archive_sql import NYC_ENDPOINT, NYC_POLICY, NYC_RECIPE, render_primary_archive_sql
from primary_source_rows import NYC, parse_source_row

PRIVATE=ROOT/'private/discovery-contact-review-20261205/nyc-original-name-backfill-20261211'
OLD=ROOT/'private/discovery-contact-review-20261205/task150-primary-source-backfill-20261209'
RECOVERY=ROOT/'private/discovery-contact-review-20261205/task150-nyc-recovery-20261211'
ACTOR='system:task150:nyc-original-name-backfill:20261211'
INTENT='task150:nyc-original-name-backfill:20261211'
PREFIX=ROOT/'.scratch/discovery-task-150/nyc-original-name-backfill-20261211'


def digest(body):return 'sha256:'+sha256(body).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()+b'\n'
def read(path):return json.loads(path.read_bytes())
def write_private(path,body):
    assert not path.is_symlink(), 'PRIVATE_SYMLINK_REFUSED'
    if path.exists():assert path.read_bytes()==body,'PRIVATE_DIFFERING_ARTIFACT_REFUSED'
    else:
        with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as out:out.write(body)
    assert path.stat().st_mode&0o777==0o600,'PRIVATE_MODE_INVALID'


def captured(entry, directory=ROOT):
    path=directory/entry.get('rawFile',entry.get('path',''))
    body=path.read_bytes()
    assert entry['status']==200 and digest(body)==entry['rawHash'],'CAPTURE_STATUS_OR_HASH_MISMATCH'
    return {'url':entry['url'],'observedAt':entry['observedAt'],'rawHash':entry['rawHash'],
            'httpStatus':entry['status'],'bodyBase64':base64.b64encode(body).decode()}


def inputs(discovery_copy=None):
    parsed=read(OLD/'nyc/parsed-primary-fields.private.json')
    assert parsed['sourceKey']==NYC and parsed['sourceVersion']==2 and parsed['httpStatus']==200
    capture_manifest=read(OLD/'nyc/manifest.json')
    actual=next(x for x in capture_manifest if x['kind']=='EXACT_ARCHIVED_RECORD_PRIMARY_FIELDS')
    original=captured(actual,OLD/'nyc');body=base64.b64decode(original['bodyBase64']);rows=json.loads(body)
    assert original['rawHash']=='sha256:e0856432d56f988776878a55f06d5fc2cb23e5d8b852330dc93020ab19fcc24b'
    assert rows==parsed['rows'] and len(rows)==2
    robots=captured(next(x for x in capture_manifest if x['kind']=='ROBOTS'),OLD/'nyc')
    policy_entries=read(ROOT/'private/discovery-contact-review-20261205/task150-nyc-source-review-v2/requests.json')
    policy=captured(next(x for x in policy_entries if x['name']=='open-data-terms-firstparty'))
    assert policy['url']==NYC_POLICY
    targets=read(OLD/'targets.private.json')['rows'][0]['targets']
    selected=sorted((t for t in targets if t['sourceKey']==NYC),key=lambda t:t['leadId'])
    assert [t['leadId'] for t in selected]==[8,9]
    manifests=[]
    for target in selected:
        assert target['sourceVersion']==2 and target['permission']=='PUBLIC_READ'
        matches=[(i,row) for i,row in enumerate(rows) if row.get('job_filing_number')==target['recordId']]
        assert len(matches)==1
        index,row=matches[0];subjects=parse_source_row(NYC,row)['subjects']
        assert subjects and not any(s.get('phone') or s.get('email') for s in subjects)
        item={'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
              'actorKey':ACTOR,'intentKey':INTENT+':lead'+str(target['leadId']),
              'lead':{'id':target['leadId'],'key':'US:NY:NYC:DOB_NOW:'+target['recordId'],
                      'parentRecordId':target['recordDbId'],'parentRecordHash':target['sourceRawHash'],
                      'parentSourceRecordId':target['recordId'],'address':target['address'],'unit':target['unit'],'regionId':65},
              'source':{'id':331,'key':NYC,'version':3,'endpoint':NYC_ENDPOINT,'status':'VERIFIED',
                        'permissionStatus':'PUBLIC_READ','permissionUrl':NYC_POLICY,
                        'configurationHash':'sha256:88ca82a4525f50f2c6966db92d86e36ec0b9c8721c64cdc8eb5fb28867ceef96'},
              'permission':{'url':NYC_POLICY,'basis':'Reviewed official NYC Open Data factual fields; not outreach permission. '
                            'Exact original role fields only; original Contacts/detail/attachments remain NOT_RUN.',
                            'robotsRecordId':'NYC:PRIMARY:ROBOTS:20261209','policyRecordId':'NYC:PRIMARY:POLICY:20261206'},
              'recipe':NYC_RECIPE,'records':[
                  {**original,'kind':'ORIGINAL','recordId':target['recordId'],'parentRecordId':target['recordDbId'],
                   'capturedSource':{'id':308,'version':2},'rowIndex':index,'subjects':subjects,
                   'surfaces':{s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')}},
                  {**robots,'kind':'ROBOTS','recordId':'NYC:PRIMARY:ROBOTS:20261209'},
                  {**policy,'kind':'POLICY','recordId':'NYC:PRIMARY:POLICY:20261206'}], 'tuples':[]}
        item['route']={'purpose':'CONTACT','priority':10,'coverageScope':
            'Exact archived NYC DOB NOW original role/name fields for existing leads; no automated reads or outreach. '
            'Original details, Contacts and attachments remain NOT_RUN.'}
        if discovery_copy is not None:item['discoveryCopy']=discovery_copy
        manifests.append(item)
    return manifests


PREFLIGHT="""-- Read-only; output only IDs, hashes, permission metadata and counts.
select jsonb_build_object(
 'projectRef','cqgahycxekkmjgowwldo','checkedAt',statement_timestamp(),
 'currentSource',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,
  'endpoint',s.api_endpoint,'status',s.status,'permissionStatus',s.permission_status,'permissionUrl',s.permission_url,
  'configurationHash','sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex'),
  'primaryRecipe',s.configuration->'primaryContactRecipe')
  from private.discovery_source_catalog s where s.source_key='us-ny-nyc-dob-now-job-application-filings'
  order by s.source_version desc limit 1),
 'capturedSource',(select jsonb_build_object('id',s.id,'key',s.source_key,'version',s.source_version,
  'endpoint',s.api_endpoint,'status',s.status,'permissionStatus',s.permission_status,'permissionUrl',s.permission_url)
  from private.discovery_source_catalog s where s.id=308),
 'discoveryCopy',(select jsonb_build_object('regionId',65,
  'routes',(select coalesce(jsonb_agg(jsonb_build_object('regionId',z.region_id,
    'purpose',z.purpose,'priority',z.priority,'coverageScope',z.coverage_scope) order by z.purpose),'[]'::jsonb)
    from private.discovery_region_source_routes z where z.source_id=s.id and z.region_id=65 and z.purpose='DISCOVER'),
  'fieldMappings',(select coalesce(jsonb_agg(jsonb_build_object(
    'sourceField',z.source_field,'canonicalField',z.canonical_field,'dataType',z.data_type,'semantics',z.semantics)
    order by z.source_field),'[]'::jsonb) from private.discovery_field_mappings z where z.source_id=s.id))
  from private.discovery_source_catalog s where s.source_key='us-ny-nyc-dob-now-job-application-filings'
  order by s.source_version desc limit 1),
 'leads',(select jsonb_agg(jsonb_build_object('id',l.id,'key',l.lead_key,'parentRecordId',p.id,
  'parentRecordHash',p.raw_hash,'parentSourceRecordId',p.source_record_id,'parentSourceId',p.source_id,
  'addressHash','sha256:'||encode(sha256(convert_to(l.address,'UTF8')),'hex'),
  'unitHash',case when l.unit is null then null else 'sha256:'||encode(sha256(convert_to(l.unit,'UTF8')),'hex') end,
  'existingCandidates',(select count(*) from private.discovery_contact_candidates c where c.lead_id=l.id)) order by l.id)
  from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id where l.id in (8,9)),
 'existingReceipts',(select count(*) from private.discovery_contact_searches where search_key in
  ('task150:nyc-original-name-backfill:20261211:lead8:PRIMARY','task150:nyc-original-name-backfill:20261211:lead9:PRIMARY'))
) as scope;
"""

READBACK="""-- Exact bounded metadata/role counts only; do not emit original values.
select jsonb_build_object(
 'sourceVersions',(select jsonb_agg(jsonb_build_object('id',s.id,'version',s.source_version,
  'status',s.status,'permissionStatus',s.permission_status,'primaryRecipe',s.configuration->'primaryContactRecipe')
  order by s.source_version) from private.discovery_source_catalog s
  where s.source_key='us-ny-nyc-dob-now-job-application-filings' and s.source_version in (2,3,4)),
 'originals',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,
  'parentRecordId',r.raw_payload#>'{primaryExtraction,parentRecordId}','rawHash',r.raw_hash,
  'hashValid',r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex'),
  'structuredRow',r.raw_payload#>'{primaryExtraction,structuredRow}',
  'subjects',jsonb_array_length(r.raw_payload#>'{primaryExtraction,subjects}'),
  'roles',(select jsonb_agg(x->>'role') from jsonb_array_elements(r.raw_payload#>'{primaryExtraction,subjects}') x),
  'subjectsWithPhone',(select count(*) from jsonb_array_elements(r.raw_payload#>'{primaryExtraction,subjects}') x where x->>'phone' is not null),
  'subjectsWithEmail',(select count(*) from jsonb_array_elements(r.raw_payload#>'{primaryExtraction,subjects}') x where x->>'email' is not null),
  'contacts',jsonb_array_length(r.raw_payload#>'{primaryExtraction,contacts}'),
  'confidenceCalculated',r.raw_payload#>'{primaryExtraction,confidenceCalculated}',
  'detailsStatus',r.raw_payload#>>'{primaryExtraction,detailsStatus}',
  'contactsStatus',r.raw_payload#>>'{primaryExtraction,contactsStatus}',
  'attachmentsStatus',r.raw_payload#>>'{primaryExtraction,attachmentsStatus}') order by r.id),'[]'::jsonb)
  from private.discovery_records r where r.actor_key='system:task150:nyc-original-name-backfill:20261211'
  and r.raw_payload->>'kind'='ORIGINAL'),
 'receipts',(select coalesce(jsonb_agg(jsonb_build_object('leadId',q.lead_id,'sourceId',q.source_id,
  'outcome',q.outcome,'resultCount',q.result_count,'recordId',q.evidence_record_id,'notesHash',
  'sha256:'||encode(sha256(convert_to(q.notes,'UTF8')),'hex')) order by q.lead_id),'[]'::jsonb)
  from private.discovery_contact_searches q where q.search_key in
  ('task150:nyc-original-name-backfill:20261211:lead8:PRIMARY','task150:nyc-original-name-backfill:20261211:lead9:PRIMARY')),
 'candidatesWritten',(select count(*) from private.discovery_contact_candidates
  where actor_key='system:task150:nyc-original-name-backfill:20261211'),
 'parents',(select jsonb_agg(jsonb_build_object('leadId',l.id,'parentRecordId',r.id,'rawHash',r.raw_hash,
  'sourceId',r.source_id) order by l.id) from private.discovery_leads l join private.discovery_records r
  on r.id=l.renovation_record_id where l.id in (8,9))
) as scope;
"""


def scope_from(path):
    value=read(path)
    if isinstance(value,dict) and 'rows' in value:value=value['rows'][0]['scope']
    return value


def validate_preflight(scope,manifest):
    from datetime import datetime,timezone
    now=datetime.now(timezone.utc);checked=datetime.fromisoformat(scope['checkedAt'].replace('Z','+00:00'))
    assert checked.tzinfo and 0<=(now-checked).total_seconds()<=1800,'PREFLIGHT_NOT_FRESH'
    assert scope['projectRef']==manifest['projectRef']
    captured_source=scope['capturedSource']
    assert all(captured_source[k]==v for k,v in {'id':308,'key':NYC,'version':2,'endpoint':NYC_ENDPOINT,
        'status':'VERIFIED','permissionStatus':'PUBLIC_READ','permissionUrl':NYC_POLICY}.items()),'CAPTURE_SOURCE_DRIFT'
    lead=manifest['lead'];actual=next(l for l in scope['leads'] if l['id']==lead['id'])
    assert all(actual[k]==lead[k] for k in ('id','key','parentRecordId','parentRecordHash','parentSourceRecordId'))
    assert actual['parentSourceId']==308 and actual['addressHash']==digest(lead['address'].encode())
    assert actual['unitHash']==(digest(lead['unit'].encode()) if lead['unit'] is not None else None)
    current=scope['currentSource']
    assert current['key']==NYC and current['endpoint']==NYC_ENDPOINT and current['status']=='VERIFIED'
    assert current['permissionStatus']=='PUBLIC_READ' and current['permissionUrl']==NYC_POLICY
    assert scope['discoveryCopy']['regionId']==65 and len(scope['discoveryCopy']['routes'])==1
    assert len(scope['discoveryCopy']['fieldMappings'])==6
    if current['version']==3:
        assert current['id']==331 and current['primaryRecipe'] is None
        assert current['configurationHash']==manifest['source']['configurationHash']
    else:
        assert current['version']==4 and current['primaryRecipe']==NYC_RECIPE,'CURRENT_RECIPE_DRIFT'
        manifest['sourceMode']='REUSE_CURRENT_VERSION'
    manifest['source']={k:v for k,v in current.items() if k!='primaryRecipe'}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--preflight',type=Path);parser.add_argument('--lead-id',type=int,choices=(8,9))
    parser.add_argument('--discovery-contract',type=Path)
    args=parser.parse_args()
    assert bool(args.preflight)==bool(args.lead_id),'RENDER_REQUIRES_PREFLIGHT_AND_LEAD_ID'
    PRIVATE.mkdir(mode=0o700,parents=True,exist_ok=True)
    assert not PRIVATE.is_symlink() and PRIVATE.stat().st_mode&0o777==0o700
    scope=scope_from(args.preflight) if args.preflight else None
    if scope is not None and 'discoveryCopy' not in scope:
        assert args.discovery_contract, 'EXACT_DISCOVERY_CONTRACT_REQUIRED'
        contract=scope_from(args.discovery_contract)
        assert contract['projectRef']==scope['projectRef']
        assert contract['sourceId']==scope['currentSource']['id'] or (
            contract['sourceId']==331 and scope['currentSource']['version']==4), 'DISCOVERY_CONTRACT_SOURCE_MISMATCH'
        scope['discoveryCopy']={'regionId':65,'routes':contract['routes'],'fieldMappings':contract['fieldMappings']}
    manifests=inputs(scope['discoveryCopy'] if scope else None)
    if not scope:
        for item in manifests:
            write_private(PRIVATE/('lead'+str(item['lead']['id'])+'.pending-preflight.v4.private.json'),canonical(item))
    write_private(PRIVATE/'preflight.v4.private.sql',PREFLIGHT.encode())
    write_private(PRIVATE/'readback.private.sql',READBACK.encode())
    recovery=read(RECOVERY/'packet.private.json')
    original_ids={'M01477332-I1':39,'Q01489860-I1':40}
    new=[]
    for record_id,lead_id in original_ids.items():
        row=next(r['rawPayload'] for r in recovery['records'] if r['recordId']==record_id)
        assert parse_source_row(NYC,row)['subjects']==[]
        assert not any(k.startswith(('applicant_','owner_','filing_representative_')) for k in row)
        new.append({'leadId':lead_id,'originalSubjectFields':'NOT_REQUESTED_IN_DISCOVERY_CAPTURE',
                    'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN'})
    report={'evidenceLabel':'OBSERVED / local original-byte replay; no cloud or network IO',
            'status':'IN_REVIEW','sourceKey':NYC,'sourceId':331,'sourceVersion':3,'capturedSource':{'id':308,'version':2},
            'leads':[{'leadId':m['lead']['id'],'parentRecordId':m['lead']['parentRecordId'],
                     'parentRecordHash':m['lead']['parentRecordHash'],'originalRawHash':m['records'][0]['rawHash'],
                     'rowIndex':m['records'][0]['rowIndex'],'subjects':len(m['records'][0]['subjects']),
                     'roles':[s['role'] for s in m['records'][0]['subjects']],
                     'fieldSelectors':[s['fieldSelectors'] for s in m['records'][0]['subjects']],
                     'inputHash':digest(canonical(m))} for m in manifests],
            'originalRoleSubjects':sum(len(m['records'][0]['subjects']) for m in manifests),
            'phoneTuples':0,'emailTuples':0,'confidenceCalculated':False,'cloudWrites':0,'networkRequests':0,
            'gitWrites':0,'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN',
            'sourceExhausted':False,'externalLookupEnabled':False,'newLeads':new,
            'privatePreflight':str((PRIVATE/'preflight.v4.private.sql').relative_to(ROOT)),
            'sqlRenderedForExecution':False,'cloudNameOnlySampleVerified':False}
    if args.preflight:
        item=next(m for m in manifests if m['lead']['id']==args.lead_id)
        validate_preflight(scope,item)
        sql=render_primary_archive_sql(item);assert sql==render_primary_archive_sql(item)
        suffix='lead'+str(args.lead_id)+'.sourcev'+str(item['source']['version'])+'.v4'
        write_private(PRIVATE/(suffix+'.reviewed-input.private.json'),canonical(item))
        sql_path=PRIVATE/(suffix+'.review.private.sql');write_private(sql_path,sql.encode())
        report.update(sqlRenderedForExecution=True,renderedLead=args.lead_id,sourceMode=item.get('sourceMode','APPEND_REVIEWED_VERSION'),
                      privateSql=str(sql_path.relative_to(ROOT)),sqlHash=digest(sql.encode()),sqlBytes=len(sql.encode()),
                      preflightHash=digest(args.preflight.read_bytes()),preflightCheckedAt=scope['checkedAt'])
        if args.discovery_contract:report['discoveryContractHash']=digest(args.discovery_contract.read_bytes())
    PREFIX.with_suffix('.json').write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:report[k] for k in ('originalRoleSubjects','phoneTuples','emailTuples','cloudWrites','sqlRenderedForExecution')}))


if __name__=='__main__':main()
