"""Review archived LA permit fields, without re-fetching or counting unread detail pages.

Read the hash-only preflight and content-addressed captures. Rerun with the new
DB snapshot and any new packet directories. Rendered SQL only appends receipts
for exact, already-archived source rows, never a contact, identity or permission.
"""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re

from discovery_archive_packet import _hash, _instant, _json, _json_bytes
from discovery_archive_sql import _render_plan
from los_angeles_storefront import permit_address
from primary_source_rows import LA, parse_source_row

ACTOR='system:task150:la-application-columns-v1'
ENDPOINT='https://data.lacity.org/resource/gwh9-jnip.json'
TERMS='https://data.lacity.org/terms-of-use'
OLD='http-response-bytes-base64-v1'
NEW='HTTP_RESPONSE_BODY_BASE64_V1'
FIELDS=set('permit_nbr primary_address zip_code pin_nbr apn permit_type permit_sub_type use_desc submitted_date '
           'issue_date cofo_date status_desc lat lon work_desc refresh_time'.split())
POSSIBLE_CONTACT=re.compile(
    r'@|https?://|www[.]|(?:\d[.() /+\-]*){7}|\b(?:applicant|contractor|contact|owner|e-?mail|phone|tel|call|fax)\b',re.I)
NON_CONTACT=re.compile(r'\(\d{5}-\d{5}-\d{5}\)|(?<=\s)@(?=\s+\d{6}\s+[A-Za-z])')
METADATA='sha256:9dcdc318fc04470fa9a1e470d212783e4344281581c3e7449b9e39cd7877620e'
NOTE=('LA submitted API fields only. No contact field or explicit phone/email in the selected row. '
      'Details, contacts tab, attachments and external sources are separate and not exhausted.')


def check(ok,reason):
    if not ok:
        raise ValueError('LA_COLUMN_'+reason)


def inspect_row(entry,body):
    check(entry['permission_status']=='PUBLIC_READ' and entry['bytes_valid'] is True and entry['region_id']==11
          and 0<len(body)<=8000000 and _hash(body)==entry['raw_hash'],'PARENT_HASH')
    rows=_json(body)
    check(isinstance(rows,list) and all(isinstance(r,dict) and isinstance(r.get('permit_nbr'),str)
          for r in rows),'PAGE_SHAPE')
    matches=[(i,r) for i,r in enumerate(rows) if _hash(r['permit_nbr'].encode())==entry['record_key']]
    check(len(matches)==1,'PARENT_CARDINALITY')
    index,row=matches[0]
    check(set(row)<=FIELDS and isinstance(row.get('work_desc'),str) and row['work_desc'].strip()
          and isinstance(row.get('primary_address'),str) and isinstance(row.get('submitted_date'),str),'FIELD_DRIFT')
    check((entry['format']==OLD and entry['source_id']==326 and entry['canonical_hash'] is None)
          or (entry['format']==NEW and entry['source_id']==332 and entry['canonical_hash']==_hash(_json_bytes(row))),
          'SELECTOR')
    unit=permit_address(row['primary_address'])['unit']
    check(entry['location_key']==_hash(row['primary_address'].encode())
          and (entry['unit_key'] is None or unit and entry['unit_key']==_hash(unit.encode()))
          and row['submitted_date'][:10]==entry['applied_on'],'SCOPE')
    mapped=parse_source_row(LA,row)
    # The LA filing identifier is five-five-five. Remove only the complete
    # parenthesized token and the standalone location sign, never a full line.
    flagged=mapped['subjects'] or any(POSSIBLE_CONTACT.search(NON_CONTACT.sub(' ',row.get(field) or ''))
                                     for field in ('work_desc','use_desc'))
    return dict(selector=f'$[{index}].work_desc',index=index,outcome='REVIEW_REQUIRED' if flagged else 'NOT_FOUND',
                sourceExhausted=False,externalEligible=False,confidenceCalculated=False,
                detail='NOT_RUN',contacts='NOT_RUN',attachments='NOT_RUN')


def build_plan(scope,pages):
    checked=_instant(scope['observed_at'])
    sources={s['id']:s for s in scope['sources'] if s['source_key']==LA}
    check(sources and max(s['source_version'] for s in sources.values())==2 and 332 in sources,'SOURCE_CHANGED')
    for key,s in sources.items():
        check(s['status'] in ('VERIFIED','ACTIVE') and s['source_kind']=='APPLICATION' and s['sample_readable'] is True
              and s['permission_status']=='PUBLIC_READ' and s['api_endpoint']==ENDPOINT and s['permission_url']==TERMS
              and [11,'DISCOVER'] in s['routes'] and (key,s['source_version']) in ((326,1),(332,2)),'SOURCE_CHANGED')
    items=[]
    stats=Counter()
    seen=set()
    for entry in scope['parents']:
        check(entry['lead'] not in seen and entry['source_id'] in sources and
              _instant(entry['observed_at'])<=checked,'PARENT')
        seen.add(entry['lead'])
        if entry.get('reviewed') is True:
            stats['previouslyLogged']+=1
            continue
        if entry['raw_hash'] not in pages:
            stats['missingCapture']+=1
            continue
        result=inspect_row(entry,pages[entry['raw_hash']])
        stats[result['outcome']]+=1
        if result['outcome']=='NOT_FOUND':
            key='la:application-columns:v1:'+str(entry['lead'])+':'+str(entry['parent'])+':'+entry['raw_hash'][7:]
            items.append(dict(entry,**result,key=key))
    check(len(items)<=50,'BATCH_LIMIT')
    return dict(items=items,counts=dict(stats),actor=ACTOR,note=NOTE,metadataHash=METADATA,
                organization='NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',sources=list(sources.values()))


SQL=r"""
 s private.discovery_source_catalog%rowtype; r private.discovery_records%rowtype;
 a jsonb; x jsonb; page jsonb; original jsonb; pos integer; n integer; delta integer:=0; k text;
begin
 if j->>'actor'<>'system:task150:la-application-columns-v1'
    or j->>'organization'<>'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE' or jsonb_array_length(j->'items') not between 1 and 50
 then raise exception 'LA_REVIEW_SCOPE'; end if;
 perform pg_advisory_xact_lock(hashtextextended(j->>'actor',0));
 for a in select value from jsonb_array_elements(j->'sources') loop
   select * into strict s from private.discovery_source_catalog where id=(a->>'id')::bigint;
   if s.source_key<>'us-ca-los-angeles-submitted-building' or s.source_version<>(a->>'source_version')::integer
     or s.status<>a->>'status' or s.permission_status<>'PUBLIC_READ' or s.source_kind<>'APPLICATION'
     or s.api_endpoint is distinct from a->>'api_endpoint' or s.permission_url is distinct from a->>'permission_url'
     or s.sample_readable is not true
     or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>a->>'config_hash'
     or exists(select 1 from private.discovery_source_catalog b where b.source_key=s.source_key and b.source_version>2)
     or not exists(select 1 from private.discovery_region_source_routes z where z.source_id=s.id
       and z.region_id=11 and z.purpose='DISCOVER')
   then raise exception 'LA_REVIEW_SOURCE_DRIFT'; end if;
 end loop;
 for x in select value from jsonb_array_elements(j->'items') loop
   k:=x->>'key'; pos:=(x->>'index')::integer;
   select * into strict r from private.discovery_records where id=(x->>'parent')::bigint;
   if r.source_id<>(x->>'source_id')::bigint or r.permission_status<>'PUBLIC_READ'
     or r.permission_url<>'https://data.lacity.org/terms-of-use'
     or r.source_url not like 'https://data.lacity.org/resource/gwh9-jnip.json?%'
     or r.observed_at is distinct from (x->>'observed_at')::timestamptz or r.observed_at>statement_timestamp()
     or r.raw_hash<>x->>'raw_hash' or r.raw_hash is distinct from 'sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
     or r.raw_payload->>'format' is distinct from x->>'format' or r.applied_on is distinct from (x->>'applied_on')::date
     or 'sha256:'||encode(sha256(convert_to(r.source_record_id,'UTF8')),'hex')<>x->>'record_key'
   then raise exception 'LA_REVIEW_PARENT_DRIFT'; end if;
   page:=convert_from(decode(r.raw_payload->>'body','base64'),'UTF8')::jsonb;
   original:=page->pos;
   if pos<0 or original->>'permit_nbr' is distinct from r.source_record_id
     or original->>'primary_address' is distinct from r.address
     or left(original->>'submitted_date',10) is distinct from r.applied_on::text
     or nullif(btrim(original->>'work_desc'),'') is null
     or (r.source_id=326 and (r.raw_payload#>>'{selection,jsonArrayIndex}' is distinct from pos::text
        or r.raw_payload#>>'{selection,permit_nbr}' is distinct from r.source_record_id))
     or (r.source_id=332 and (r.raw_payload->>'rowSelector' is distinct from '$['||pos||']'
        or r.raw_payload->'row' is distinct from original or r.raw_payload->>'rowCanonicalHash' is distinct from x->>'canonical_hash'))
   then raise exception 'LA_REVIEW_SELECTOR_DRIFT'; end if;
   perform 1 from private.discovery_leads l where l.id=(x->>'lead')::bigint and l.region_id=11
     and l.renovation_record_id=r.id and l.applied_on=r.applied_on and l.address=r.address
     and 'sha256:'||encode(sha256(convert_to(l.address,'UTF8')),'hex')=x->>'location_key'
     and ('sha256:'||encode(sha256(convert_to(l.unit,'UTF8')),'hex')) is not distinct from x->>'unit_key' for share of l;
   if not found then raise exception 'LA_REVIEW_LEAD_DRIFT'; end if;
   insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,
          evidence_record_id,result_count,notes,actor_key)
   values(k,(x->>'lead')::bigint,r.source_id,'NOT_FOUND',r.observed_at,r.id,0,
          (j->>'note')||' Selector '||(x->>'selector')||'. Schema '||(j->>'metadataHash'),j->>'actor')
   on conflict(search_key) do nothing;
   get diagnostics n=row_count;
   delta:=delta+n;
   if not exists(select 1 from private.discovery_contact_searches q where q.search_key=k and q.lead_id=(x->>'lead')::bigint
      and q.source_id=r.source_id and q.outcome='NOT_FOUND' and q.checked_at=r.observed_at and q.evidence_record_id=r.id
      and q.result_count=0 and q.actor_key=j->>'actor'
      and q.notes=(j->>'note')||' Selector '||(x->>'selector')||'. Schema '||(j->>'metadataHash'))
   then raise exception 'LA_REVIEW_RECEIPT_DRIFT'; end if;
 end loop;
 perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('bound',jsonb_array_length(j->'items'),
                    'searchDelta',delta,'surface','API_FIELDS_ONLY','sourceExhausted',false)::text,true);
end;
"""


def render(scope,pages):
    result=build_plan(scope,pages)
    return _render_plan(result,SQL).replace('set local lock_timeout=', 'set local role service_role;\nset local lock_timeout=',1)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--snapshot',type=Path,required=True)
    parser.add_argument('--snapshot-hash',required=True)
    parser.add_argument('--metadata',type=Path,required=True)
    parser.add_argument('--pages',nargs='+',type=Path,required=True)
    parser.add_argument('--output',type=Path)
    args=parser.parse_args()
    raw=args.snapshot.read_bytes()
    check(_hash(raw)==args.snapshot_hash and _hash(args.metadata.read_bytes())==METADATA,'PIN')
    scope=_json(raw)['rows'][0]
    pages={}
    for path in args.pages:
        data=path.read_bytes()
        pages[_hash(data)]=data
    result=build_plan(scope,pages)
    print(json.dumps(dict(outcomes=result['counts'],items=len(result['items']),contacts=0,detail='NOT_RUN',
                          contactsTab='NOT_RUN',attachments='NOT_RUN',cloudWrites=0)))
    if args.output and result['items']:
        data=render(scope,pages).encode()
        with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(data)
        print(_hash(data))


if __name__=='__main__':
    try:
        main()
    except (OSError,KeyError,IndexError,ValueError,TypeError) as e:
        raise SystemExit(str(e) if re.fullmatch('LA_COLUMN_[A-Z_]+',str(e)) else type(e).__name__) from None
