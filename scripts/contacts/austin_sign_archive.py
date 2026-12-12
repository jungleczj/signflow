"""Offline renderer for an Austin SB comparison. Never execute SQL or contact anyone."""
from pathlib import Path
import argparse
import os
from austin_pr_archive import capture
from austin_sign_scope import scope, sign_url, validate, projection
from discovery_archive_packet import _hash, _instant, _json, _json_bytes
from discovery_archive_sql import SCOPE
from review_permit_cohort import require


def plan(snapshot, snapshot_hash, directory, manifest_hash):
    require(_hash(snapshot)==snapshot_hash,'SIGN_PREFLIGHT')
    data=_json(snapshot)['rows'][0]['result']
    s=scope(data)
    ref=dict(id=s['id'],key=s['source_key'],version=s['source_version'],endpoint=s['api_endpoint'],
             permissionUrl=s['permission_url'],configurationHash=s['config_hash'])
    proof,rows=capture(directory,manifest_hash,ref,'SIGN_SCOPE',sign_url(data['leads']))
    require(_instant(data['observedAt']) <= _instant(proof['observedAt']),'SIGN_SCOPE_AGE')
    validate(data['leads'],rows)
    entries=[]
    for lead in data['leads']:
        require(lead['supplier_selection']=='UNKNOWN','SUPPLIER_EVIDENCE_REVIEW')
        entries.append(dict(before=lead,after=projection(lead,rows,proof['observedAt'])))
    require(len({x['before']['id'] for x in entries})==len(entries),'REPEATED_LEAD')
    intent='sb:v1:'+_hash(_json_bytes([snapshot_hash,manifest_hash,s['id']]))[7:]
    actor='system:task150:tx-sign-scope-v1'
    proof['rawPayload'].update(organization=SCOPE,actorKey=actor,idempotencyKey=intent,assessments=entries,
                               snapshotHash=snapshot_hash)
    return dict(projectRef=data['projectRef'],organization=SCOPE,actor=actor,intent=intent,source=proof)


def render(command):
    raw=_json_bytes(command)
    delim='$sb_'+_hash(raw)[7:23]+'$'
    val="'"+raw.decode().replace("'","''")+"'::jsonb"
    require(delim not in val,'SIGN_DELIMITER')
    return ("begin isolation level serializable;\nset local lock_timeout='5s';\nset local statement_timeout='35s';\n"
            "set local timezone='UTC';\nset local standard_conforming_strings=on;\nset local role service_role;\ndo "+
            delim+"\ndeclare j jsonb:="+val+";\n"+BODY+"\n"+delim+";\n"
            "select current_setting('signflow.sb_result')::jsonb as receipt;\ncommit;\n")


BODY=r""" v jsonb:=j->'source'; s private.discovery_source_catalog%rowtype;
 r private.discovery_records%rowtype; l private.discovery_leads%rowtype;
 x jsonb; old jsonb; ev jsonb; n int; inserted int:=0; changed int:=0; verified int:=0;
begin
 perform pg_advisory_xact_lock(hashtextextended(v->>'sourceKey',0));
 select * into strict s from private.discovery_source_catalog where id=(v->>'sourceId')::bigint;
 if s.source_key<>'TX-AUSTIN-SIGN-BANNER' or s.source_kind<>'SIGN_APPLICATION' or s.source_version<>(v->>'sourceVersion')::integer
 or s.status not in ('ACTIVE','VERIFIED') or s.permission_status<>'PUBLIC_READ'
 or s.api_endpoint is distinct from v->>'endpoint' or s.permission_url is distinct from v->>'permissionUrl'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>v->>'configurationHash'
 or exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version)
 or jsonb_array_length(v#>'{rawPayload,assessments}') not between 1 and 25
 or (v->>'observedAt')::timestamptz>statement_timestamp()
 or 'sha256:'||encode(sha256(decode(v#>>'{rawPayload,body}','base64')),'hex')<>v->>'rawHash'
 then raise exception 'AUSTIN_SIGN_SCOPE_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes rt join private.discovery_regions g on g.id=rt.region_id
 where rt.source_id=s.id and rt.region_id=87 and rt.purpose='SIGN_EXCLUSION'
 and g.region_key='US:TX:CITY:AUSTIN' for share;
 if not found then raise exception 'AUSTIN_SIGN_ROUTE_DRIFT'; end if;
 if not exists(select 1 from private.discovery_records where source_id=s.id and source_record_id=j->>'intent') then
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
      permission_status,permission_url,raw_payload,actor_key)
  values(s.id,j->>'intent',v->>'url',(v->>'observedAt')::timestamptz,v->>'rawHash','PUBLIC_READ',
      s.permission_url,v->'rawPayload',j->>'actor');
  inserted:=1;
 end if;
 select * into strict r from private.discovery_records where source_id=s.id and source_record_id=j->>'intent';
 if r.raw_payload is distinct from v->'rawPayload' or r.actor_key<>j->>'actor' or r.raw_hash<>v->>'rawHash'
 or r.permission_url<>s.permission_url or r.permission_status<>'PUBLIC_READ' or r.source_url<>v->>'url'
 or r.observed_at<>(v->>'observedAt')::timestamptz then raise exception 'AUSTIN_SIGN_RAW_DRIFT'; end if;
 for x in select value from jsonb_array_elements(v#>'{rawPayload,assessments}') order by (value#>>'{before,id}')::bigint loop
  old:=x->'before';
  ev:=(x->'after')||jsonb_build_object('sourceId',s.id,'sourceKey',s.source_key,'sourceVersion',s.source_version,
   'proofRecordId',r.id,'rawHash',r.raw_hash,'url',r.source_url,'permissionUrl',s.permission_url);
  select * into strict l from private.discovery_leads where id=(old->>'id')::bigint for update;
  if l.region_id<>87 or l.lead_key<>old->>'lead_key' or l.address<>old->>'address' or l.unit is distinct from old->>'unit'
   or l.latitude is distinct from (old->>'latitude')::double precision
   or l.longitude is distinct from (old->>'longitude')::double precision or l.applied_on<>(old->>'applied_on')::date
   or l.renovation_record_id<>(old->>'renovation_record_id')::bigint or l.supplier_selection<>'UNKNOWN'
   or not exists(select 1 from private.discovery_records pr join private.discovery_source_catalog k on k.id=pr.source_id
      where pr.id=l.renovation_record_id and pr.source_record_id=old->>'source_record_id' and pr.raw_hash=old->>'raw_hash'
        and k.source_key='TX-AUSTIN-PLAN-REVIEW')
   then raise exception 'AUSTIN_SIGN_PARENT_DRIFT'; end if;
  if l.sign_check_evidence is distinct from ev then
   if inserted<>1 or l.updated_at is distinct from (old->>'updated_at')::timestamptz
    or l.sign_check_status is distinct from old->>'sign_check_status'
    or l.sign_checked_at is distinct from (old->>'sign_checked_at')::timestamptz
    or l.sign_check_evidence is distinct from old->'sign_check_evidence'
    or l.sign_checked_at>=r.observed_at or r.observed_at < statement_timestamp()-interval '24 hours'
    then raise exception 'AUSTIN_SIGN_STALE'; end if;
   update private.discovery_leads set sign_check_status=ev->>'status',sign_checked_at=r.observed_at,
     sign_check_evidence=ev,updated_at=statement_timestamp()
    where id=l.id and region_id=l.region_id and renovation_record_id=l.renovation_record_id and updated_at=l.updated_at;
   get diagnostics n=row_count;
   if n<>1 then raise exception 'AUSTIN_SIGN_CAS'; end if;
   changed:=changed+1;
  end if;
  if not exists(select 1 from private.discovery_leads z where z.id=l.id and z.sign_check_evidence=ev
     and z.sign_check_status=ev->>'status' and z.sign_checked_at=r.observed_at
     and z.applied_on=l.applied_on and z.supplier_selection is not distinct from l.supplier_selection)
   then raise exception 'AUSTIN_SIGN_READBACK'; end if;
  verified:=verified+1;
 end loop;
 perform set_config('signflow.sb_result',jsonb_build_object('verified',verified,'updated',changed,
    'inserted',inserted,'proofRecordId',r.id,'sourceId',s.id,'hash',r.raw_hash)::text,true);
end;"""


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',type=Path,required=True)
    parser.add_argument('--snapshot-hash',required=True)
    parser.add_argument('--directory',type=Path,required=True)
    parser.add_argument('--manifest-hash',required=True)
    parser.add_argument('--output',type=Path,required=True)
    args=parser.parse_args()
    command=plan(args.snapshot.read_bytes(),args.snapshot_hash,args.directory,args.manifest_hash)
    data=render(command).encode()
    with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:
        f.write(data)
    print(dict(planHash=_hash(data),leads=len(command['source']['rawPayload']['assessments']),cloudWrites=0))
