"""Render one immutable scoped empty issued-feed receipt, never an original-contact exhaustion claim."""
from pathlib import Path
import argparse
import base64
import os
import re

from discovery_archive_packet import _hash, _json, _json_bytes
from discovery_archive_sql import _render_plan
from nola_permit_roles import bound, check, current, replay_issued, SUBMITTED, RULE

ACTOR='system:task150:nola-issued-roles-v1'
SCOPE='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
NOTE='Only these exact permit numbers were checked in the issued feed. Original detail, attachments and external checks are separate.'


def plan(snapshot,snapshot_hash,directory,manifest_hash):
    check(_hash(snapshot)==snapshot_hash,'SNAPSHOT_HASH')
    data=_json(snapshot)['rows'][0]['result']
    source,parents=bound(data)
    app=current(data,SUBMITTED)
    page,body,observations=replay_issued(directory,manifest_hash,source,parents,data['observedAt'])
    check(_json(body)==[] and all(o['status']=='NOT_IN_ISSUED_FEED' for o in observations),'NONEMPTY_REVIEW_REQUIRED')
    check(_json_bytes(observations)==(directory/'result.private.json').read_bytes(),'PROJECTION_CHANGED')
    items=[{k:item[k] for k in ('id','lead_key','address','unit','applied_on','source_record_id','parent_id','raw_hash')}
           for item in data['leads']]
    key=RULE+':'+_hash(_json_bytes([source['id'],manifest_hash,items]))[7:]
    payload=dict(format='HTTP_RESPONSE_BODY_BASE64_V1',method='GET',url=page['url'],sourceVersion=source['source_version'],
                 httpStatus=200,body=base64.b64encode(body).decode('ascii'),rawHash=page['rawHash'],
                 archiveReview=dict(idempotencyKey=key,organization=SCOPE,manifestHash=manifest_hash,
                                    rule=RULE,scope='EXACT_NUMBERS_ISSUED_FEED_ONLY',sourceExhausted=False))
    return dict(items=items,actor=ACTOR,source=source,app=app,page=page,payload=payload,key=key,note=NOTE)


SQL=r"""
 s private.discovery_source_catalog%rowtype;
 r private.discovery_records%rowtype;
 a jsonb; x jsonb; n integer; record_delta integer; receipt_delta integer:=0;
 t timestamptz:=(j#>>'{page,observedAt}')::timestamptz;
 k text:=j->>'key'; src bigint:=(j#>>'{source,id}')::bigint;
begin
 perform pg_advisory_xact_lock(hashtextextended(k,0));
 if j->>'actor'<>'system:task150:nola-issued-roles-v1' or jsonb_array_length(j->'items') not between 1 and 50
   or t>statement_timestamp() or j#>>'{payload,archiveReview,organization}'<>'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
   or convert_from(decode(j#>>'{payload,body}','base64'),'UTF8')::jsonb<>'[]'::jsonb
   or 'sha256:'||encode(sha256(decode(j#>>'{payload,body}','base64')),'hex')<>j#>>'{page,rawHash}'
 then raise exception 'NOLA_RECEIPT_SCOPE'; end if;
 for a in select value from jsonb_array_elements(jsonb_build_array(j->'source',j->'app')) loop
   select * into strict s from private.discovery_source_catalog where id=(a->>'id')::bigint;
   if s.source_key<>a->>'source_key' or s.source_version<>(a->>'source_version')::integer
    or s.source_kind<>a->>'source_kind' or s.status<>a->>'status' or s.permission_status<>'PUBLIC_READ'
    or not s.sample_readable or s.api_endpoint is distinct from a->>'api_endpoint'
    or s.permission_url is distinct from a->>'permission_url'
    or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>a->>'config_hash'
    or exists(select 1 from private.discovery_source_catalog b where b.source_key=s.source_key and b.source_version>s.source_version)
    or not exists(select 1 from private.discovery_region_source_routes q where q.source_id=s.id and q.region_id=37
       and q.purpose=case when s.id=src then 'DIRECTORY' else 'DISCOVER' end)
   then raise exception 'NOLA_RECEIPT_SOURCE_DRIFT'; end if;
 end loop;
 insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,
      permission_url,raw_payload,actor_key)
 values(src,k,j#>>'{page,url}',t,j#>>'{page,rawHash}','PUBLIC_READ',j#>>'{source,permission_url}',j->'payload',j->>'actor')
 on conflict(source_id,source_record_id,raw_hash) do nothing;
 get diagnostics record_delta=row_count;
 select * into strict r from private.discovery_records where source_id=src and source_record_id=k;
 if r.raw_hash<>j#>>'{page,rawHash}' or r.raw_payload<>j->'payload' or r.source_url<>j#>>'{page,url}' or r.observed_at<>t
    or r.actor_key<>j->>'actor' or r.permission_status<>'PUBLIC_READ' or r.permission_url<>j#>>'{source,permission_url}'
 then raise exception 'NOLA_RECEIPT_RECORD_DRIFT'; end if;
 for x in select value from jsonb_array_elements(j->'items') loop
   perform 1 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id
    where l.id=(x->>'id')::bigint and l.lead_key=x->>'lead_key' and l.region_id=37 and p.id=(x->>'parent_id')::bigint
      and p.source_id=(j#>>'{app,id}')::bigint and p.source_record_id=x->>'source_record_id' and p.raw_hash=x->>'raw_hash'
      and p.permission_status='PUBLIC_READ' and p.observed_at<=t and l.applied_on=(x->>'applied_on')::date
      and l.address=x->>'address' and l.unit is not distinct from x->>'unit' for share of l;
   if not found then raise exception 'NOLA_RECEIPT_PARENT_DRIFT'; end if;
   insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,
         result_count,notes,actor_key)
   values(k||':'||(x->>'id'),(x->>'id')::bigint,src,'NOT_FOUND',t,r.id,0,j->>'note',j->>'actor')
   on conflict(search_key) do nothing;
   get diagnostics n=row_count;
   receipt_delta:=receipt_delta+n;
   if not exists(select 1 from private.discovery_contact_searches q where q.search_key=k||':'||(x->>'id')
     and q.lead_id=(x->>'id')::bigint and q.source_id=src and q.outcome='NOT_FOUND' and q.checked_at=t
     and q.evidence_record_id=r.id and q.result_count=0 and q.notes=j->>'note' and q.actor_key=j->>'actor')
   then raise exception 'NOLA_RECEIPT_SEARCH_DRIFT'; end if;
 end loop;
 perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('record',r.id,'recordDelta',record_delta,
   'searchDelta',receipt_delta,'bound',jsonb_array_length(j->'items'),'sourceExhausted',false)::text,true);
end;
"""


def render(*args):
    return _render_plan(plan(*args),SQL).replace('set local lock_timeout=', 'set local role service_role;\nset local lock_timeout=',1)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ('snapshot','capture','output'):
        parser.add_argument('--'+key,type=Path,required=True)
    for key in ('snapshot-hash','manifest-hash'):
        parser.add_argument('--'+key,required=True)
    args=parser.parse_args()
    try:
        sql=render(args.snapshot.read_bytes(),args.snapshot_hash,args.capture,args.manifest_hash)
        with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(sql.encode())
        print(_hash(sql.encode()))
    except (ValueError,KeyError,OSError,TypeError,IndexError) as e:
        raise SystemExit(str(e) if re.fullmatch('NOLA_ORIGIN_[A-Z_]+',str(e)) else type(e).__name__) from None
