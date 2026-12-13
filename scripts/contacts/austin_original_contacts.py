"""Repeatable Austin original-field refresh using registered source and archived parent scope.

Default reads no network. Export the bounded snapshot SQL, obtain a reviewed
private DB snapshot, then inspect cache scope or explicitly read public fields.
Replays consume captured raw bytes. Write commands are separately rendered and
must pass normal production review. Original roles never imply buyer authority.
"""
import argparse
from datetime import datetime,timedelta,timezone
import os
from pathlib import Path
import re
from urllib.parse import urlencode

from austin_pr_archive import capture,render_roles,role_plan,REGION
from discovery_archive_packet import _hash,_json,_json_bytes,_instant
from discovery_archive_sql import PROJECT_REF
from review_permit_cohort import TX,TX_EXPANDED,resolve,parse_original
from run_discovery import PublicReadTransport,ScanError

TTL=timedelta(days=7)
RULE='austin-pr-primary-fields-v2'

def check(ok,code):
    if not ok:raise ScanError('AUSTIN_ORIGINAL_'+code)

def selected_parents(parents,source,now):
    check(isinstance(parents,list) and len(parents)<=50 and now.tzinfo is not None,'SCOPE')
    check(len({p['source_record_id'] for p in parents})==len(parents),'DUPLICATE_PARENT')
    result=[]
    for p in parents:
        parent_time=_instant(p['parent_observed'])
        check(parent_time<=now,'FUTURE_PARENT')
        last=p.get('last_primary')
        if last:
            t=_instant(last['observedAt'])
            check(t<=now,'FUTURE_PROOF')
            if (last['parentId']==p['parent_id'] and last['sourceVersion']==source['version']
                    and last['primaryRule']==RULE and parent_time<=t and now-t<TTL):
                continue
        result.append(p)
    return result

def request_url(source,parents):
    check(0<len(parents)<=50 and source['endpoint']=='https://data.austintexas.gov/resource/n8ck-xkda.json','REQUEST')
    ids=[p['source_record_id'] for p in parents]
    check(all(isinstance(i,str) and re.fullmatch('[0-9]{1,20}',i) for i in ids) and len(set(ids))==len(ids),'RECORD_SCOPE')
    where="folderrsn in ("+','.join("'"+i+"'" for i in sorted(ids))+")"
    return source['endpoint']+'?'+urlencode({'$select':','.join(TX_EXPANDED),'$where':where,'$limit':len(ids)+1})

def batch_from_capture(source,parents,directory,manifest_hash):
    url=request_url(source,parents)
    original,rows=capture(directory,manifest_hash,source,'ORIGINAL_FIELDS',url)
    check(isinstance(rows,list) and len(rows)==len(parents) and all(isinstance(r,dict)
       and set(r)<=set(TX_EXPANDED) for r in rows),'RESPONSE_SCOPE')
    by_id={r.get('folderrsn'):r for r in rows}
    check(len(by_id)==len(rows) and set(by_id)=={p['source_record_id'] for p in parents},'RESPONSE_IDS')
    parsed={}
    for p in parents:
        row=by_id[p['source_record_id']]
        check(row['project_name']==p['address'] and row['applied_date'][:10]==p['applied_on']
           and row.get('location')==dict(type='Point',coordinates=[p['longitude'],p['latitude']])
           and p['field_record_id']==p['parent_id'] and p['address_record_id'],'EXACT_PARENT_SITE')
        parsed[row['folderrsn']]=parse_original(row,rows)
    return dict(original=original,rows=rows,parsed=parsed,region=dict(id=87,key=REGION))

def read_fields(source,parents,directory):
    url=request_url(source,parents)
    transport=PublicReadTransport(directory,request_limit=2)
    transport.prepare(url)
    delay=transport.robots.crawl_delay('SignFlow-public-source-review') or 0
    check(delay<=1 and not transport.robots.request_rate('SignFlow-public-source-review'),'RATE_REVIEW')
    response=transport.read(url)
    transport.capture(dict(response,kind='ORIGINAL_FIELDS',url=url,sourceId=source['id'],sourceVersion=source['version'],
                       permissionUrl=source['permissionUrl']))
    check(response['status']==200,'HTTP_STOP')
    return _hash((directory/'manifest.json').read_bytes())

def prepare(registry_bytes,registry_hash,snapshot_bytes,snapshot_hash):
    check(_hash(registry_bytes)==registry_hash and _hash(snapshot_bytes)==snapshot_hash,'INPUT_HASH')
    registry=_json(registry_bytes)['rows'][0]['registry']
    preflight=_json(snapshot_bytes)['rows'][0]['result']
    check(registry['projectRef']==PROJECT_REF and preflight['projectRef']==PROJECT_REF and preflight['region']==REGION,'PROJECT_SCOPE')
    captured=_instant(preflight['observedAt']);now=datetime.now(timezone.utc)
    check(now-captured<timedelta(hours=24) and now-_instant(registry['capturedAt'])<timedelta(hours=24),'PREFLIGHT_STALE')
    source=resolve(registry,87,TX)
    check(source['permissionUrl']=='https://data.austintexas.gov/d/n8ck-xkda','SOURCE_POLICY')
    versions=[s for s in preflight['source'] if s['source_key']==TX]
    check(versions and max(s['source_version'] for s in versions)==source['version']
          and any(s['id']==source['id'] and s['config_hash']==source['configurationHash']
            and s['permission_status']=='PUBLIC_READ' and s['status']==source['status']
            and s['api_endpoint']==source['endpoint'] and s['permission_url']==source['permissionUrl']
            and [87,'DISCOVER'] in s['routes'] for s in versions),'PREFLIGHT_SOURCE_DRIFT')
    return source,preflight,selected_parents(preflight['parents'],source,now)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot-sql',action='store_true')
    for key in ('registry','snapshot','capture','output-sql'):
        parser.add_argument('--'+key,type=Path)
    for key in ('registry-hash','snapshot-hash','capture-hash'):
        parser.add_argument('--'+key)
    parser.add_argument('--live',action='store_true')
    args=parser.parse_args()
    if args.snapshot_sql:
        print(SNAPSHOT_SQL);return
    check(args.registry and args.snapshot and args.registry_hash and args.snapshot_hash,'INPUT_REQUIRED')
    source,preflight,parents=prepare(args.registry.read_bytes(),args.registry_hash,
                                    args.snapshot.read_bytes(),args.snapshot_hash)
    result=dict(rule=RULE,parents=len(preflight['parents']),eligible=len(parents),
        skipped=len(preflight['parents'])-len(parents),outcome='UNCHANGED_CACHED' if not parents else 'READY_TO_READ',
        requests=0,cloudWrites=0,details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN')
    if not parents or (not args.live and not args.capture_hash):
        print(__import__('json').dumps(result));return
    check(args.capture is not None,'CAPTURE_REQUIRED')
    pin=read_fields(source,parents,args.capture) if args.live else args.capture_hash
    batch=batch_from_capture(source,parents,args.capture,pin)
    command=role_plan(batch,dict(preflight,parents=parents))
    result.update(outcome='READY_TO_ARCHIVE',requests=2 if args.live else 0,originals=len(batch['rows']),
        roleFields=sum(len(i['subjects']) for i in batch['parsed'].values()),
        phoneFields=sum(len(i['contacts']) for i in batch['parsed'].values()),
        newChannels=sum(len(e['channels']) for e in command['entries']),captureHash=pin)
    if args.output_sql:
        sql=render_roles(batch,dict(preflight,parents=parents)).replace(
            'set local lock_timeout=','set local role service_role;\nset local lock_timeout=',1).encode()
        with os.fdopen(os.open(args.output_sql,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(sql)
        result['sqlHash']=_hash(sql)
    print(__import__('json').dumps(result))

SNAPSHOT_SQL=r"""begin read only;
set local role service_role;
set local time zone 'UTC';
set local statement_timeout='20s';
with sources as (
 select s.id,s.source_key,s.source_version,s.status,s.source_kind,s.permission_status,s.permission_url,s.api_endpoint,
  'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') as config_hash,
  (select jsonb_agg(jsonb_build_array(r.region_id,r.purpose)) from private.discovery_region_source_routes r where r.source_id=s.id) as routes
 from private.discovery_source_catalog s where s.source_key='TX-AUSTIN-PLAN-REVIEW'
), parents as (
 select l.id,l.lead_key,l.address,l.unit,l.applied_on,l.latitude,l.longitude,l.address_record_id,l.field_record_id,
 p.id as parent_id,p.source_record_id,p.raw_hash,p.observed_at as parent_observed,
 (select jsonb_agg(jsonb_build_object('digitsHash',
    encode(sha256(convert_to(right(regexp_replace(c.contact_value,'[^0-9]','','g'),10),'UTF8')),'hex')))
    from private.discovery_contact_candidates c where c.lead_id=l.id and c.channel='PHONE') as candidates,
 (select jsonb_build_object('observedAt',r.observed_at,'parentId',p.id,
     'sourceVersion',(r.raw_payload->>'sourceVersion')::integer,'primaryRule',r.raw_payload#>>'{primaryExtraction,ruleVersion}')
  from private.discovery_records r join sources s on s.id=r.source_id
  where r.source_record_id=p.source_record_id and r.actor_key='system:task150:austin-pr-contact-v2'
   and r.permission_status='PUBLIC_READ' and r.permission_url=s.permission_url
   and r.raw_payload#>>'{primaryExtraction,leadKey}'=l.lead_key
   and r.raw_payload#>>'{primaryExtraction,siteStatus}'='EXACT_ARCHIVED_APPLICATION_ADDRESS_AND_POINT'
   and r.raw_hash='sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
   and r.observed_at>=p.observed_at and r.applied_on=l.applied_on
   and exists(select 1 from private.discovery_contact_searches q where q.lead_id=l.id and q.evidence_record_id=r.id
       and q.actor_key=r.actor_key and q.source_id=r.source_id and q.outcome in ('FOUND','NOT_FOUND'))
  order by r.observed_at desc,r.id desc limit 1) as last_primary
 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id join sources s on s.id=p.source_id
 where l.region_id=87 and l.address_record_id is not null and l.field_record_id=p.id
   and l.latitude is not null and l.longitude is not null and p.permission_status='PUBLIC_READ'
 order by l.id limit 51
)
select jsonb_build_object('projectRef','cqgahycxekkmjgowwldo','region','US:TX:CITY:AUSTIN',
 'observedAt',statement_timestamp(),'source',(select jsonb_agg(s order by id) from sources s),
 'parents',coalesce((select jsonb_agg(p order by id) from parents p),'[]'::jsonb)) as result;
commit;"""

if __name__=='__main__':
    os.umask(0o077)
    try:
        main()
    except (ValueError,KeyError,TypeError,OSError,IndexError) as e:
        code=str(e) if re.fullmatch('(AUSTIN_ORIGINAL|PERMIT_COHORT)_[A-Z_]+',str(e)) else type(e).__name__
        raise SystemExit(code) from None
