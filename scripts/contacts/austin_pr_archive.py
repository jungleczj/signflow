"""Offline Austin archive renderer. All inputs and output SQL must stay PRIVATE.

The live reader is review_permit_cohort + austin_site_review. Independently pin
both manifests, the application packet, and the earlier DB snapshot. Verify
both responses again, then render separate bounded site and role transactions.
No network, SQL execution, tenant changes, public channel grant or AI.
"""
import base64
from hashlib import sha256
from urllib.parse import urlencode
from urllib.robotparser import RobotFileParser
import re

from austin_site_review import match_parcel, parcel_source, parcel_url, PARCEL_FIELDS, PARCEL_RULE
from discovery_archive_packet import _hash, _json, _json_bytes, _instant
from discovery_archive_sql import (PROJECT_REF, SCOPE, _archive_sql_body, _build_archive_plan, _render_plan, _validate_packet)
from review_permit_cohort import (TX, TX_EXPANDED, checks_for, include_archive, parse_original, require, resolve)

SITE_ACTOR = 'system:task150:austin-pr-site-v1'
ROLE_ACTOR = 'system:task150:austin-pr-contact-v2'
REGION = 'US:TX:CITY:AUSTIN'


def capture(directory, expected, source, kind, url):
    raw = (directory / 'manifest.json').read_bytes()
    require(_hash(raw) == expected, 'MANIFEST_HASH')
    robot, response = _json(raw)
    require(robot['kind'] == 'ROBOTS' and robot['url'] == 'https://data.austintexas.gov/robots.txt'
            and robot['status'] == 200 and response['kind'] == kind and response['url'] == url
            and response['status'] == 200 and response['sourceId'] == source['id']
            and response['sourceVersion'] == source['version'] and response['permissionUrl'] == source['permissionUrl']
            and _instant(robot['observedAt']) <= _instant(response['observedAt']), 'ORIGINAL_SCOPE')
    def checked(item):
        require(re.fullmatch(r'[a-f0-9]{64}[.]response', item['rawFile']), 'FILENAME')
        body = (directory / item['rawFile']).read_bytes()
        require(len(body) == item['bytes'] <= 8000000 and _hash(body) == item['rawHash']
                and item['rawFile'] == item['rawHash'][7:] + '.response', 'CAPTURE_BYTES')
        return body
    robots = checked(robot)
    policy = RobotFileParser()
    policy.parse(robots.decode('utf8').splitlines())
    require(policy.can_fetch('SignFlow-public-source-review', url), 'PERMISSION')
    body = checked(response)
    payload = dict(format='HTTP_RESPONSE_BODY_BASE64_V1', httpStatus=200, method='GET', manifestHash=expected,
                   body=base64.b64encode(body).decode(), sourceVersion=source['version'],
                   robots={**robot,'body':base64.b64encode(robots).decode()})
    return dict(sourceId=source['id'],sourceKey=source['key'],sourceVersion=source['version'],
                configurationHash=source.get('configurationHash'),permissionUrl=source['permissionUrl'],
                endpoint=source.get('endpoint'),observedAt=response['observedAt'],url=url,
                rawHash=response['rawHash'],rawPayload=payload), _json(body)


def verified_batch(packet_bytes, packet_hash, registry, archive_bytes, archive_hash,
                   original_directory, original_hash, parcel_directory, parcel_hash):
    require(_hash(packet_bytes) == packet_hash and registry['projectRef'] == PROJECT_REF, 'PROJECT_OR_HASH')
    packet = _json(packet_bytes)
    bindings = _validate_packet(packet)
    region = packet['region']
    source = resolve(registry,region['id'],TX)
    reference = parcel_source(registry,region['id'])
    require(region['key'] == REGION and region in registry['regions'] and packet['source'] == source
            and source['kind']=='APPLICATION' and source['permissionUrl']=='https://data.austintexas.gov/d/n8ck-xkda'
            and reference['configuration']['siteOnlyFields'] == PARCEL_FIELDS, 'SCOPE')
    parents = [r[0]['rawPayload'] for r in bindings.values()]
    if archive_bytes is not None:
        parents = include_archive(parents, source, region, archive_bytes, archive_hash)
    else:
        require(archive_hash is None, 'UNBOUND_ARCHIVE_HASH')
    _,_,fields,where = checks_for(TX,parents)[0]
    url = source['endpoint']+'?'+urlencode({'$select':fields,'$where':where,'$limit':len(parents)+1})
    original, rows = capture(original_directory,original_hash,source,'ORIGINAL_FIELDS',url)
    require(isinstance(rows,list) and len(rows)==len(parents)
            and all(isinstance(r,dict) and set(r)<=set(TX_EXPANDED) for r in rows),'INVALID_ORIGINAL_ROWS')
    parsed = {p['folderrsn']: parse_original(p,rows) for p in parents}
    require(len(parsed) == len(rows), 'DUPLICATE_ORIGINAL')
    site, groups = capture(parcel_directory,parcel_hash,reference,'SITE_ONLY',parcel_url(rows))
    ids = {r['appraisal_id'] for r in rows}
    require(isinstance(groups,list) and len(groups)<1000 and all(isinstance(g,dict)
            and g.get('tcad_id') in ids and set(g)<=set(PARCEL_FIELDS.split(','))|{'records'}
            for g in groups), 'PARCEL_GROUP_SCOPE')
    site['recordId'] = 'site-only:' + _hash(site['url'].encode())[7:]
    proofs = {}
    for i,row in enumerate(rows):
        proof = match_parcel(row,groups)
        if proof:
            proofs[row['folderrsn']] = {**proof, 'referenceHash':site['rawHash'],
                'referenceRecordId':site['recordId'],'referenceSourceId':site['sourceId'],
                'appraisalId':row['appraisal_id'],'originalHash':original['rawHash'],'originalSelector':f'$[{i}]'}
    return dict(parsed=parsed,rows=rows,original=original,site=site,proofs=proofs,region=region,
                packetHash=packet_hash,archiveHash=archive_hash,packetBindings=bindings)


def site_plan(packet_bytes, scope, batch):
    selected = sorted(set(batch['packetBindings']) & set(batch['proofs']))
    key = 'austin:pr:site:' + _hash(_json_bytes([batch['packetHash'],batch['site']['rawHash'],
                                                batch['original']['rawHash'],selected]))[7:]
    plan = _build_archive_plan(packet_bytes,expected_packet_hash=batch['packetHash'],preflight=scope,
            actor_key=SITE_ACTOR,idempotency_key=key,selected_record_ids=selected,parcel_proofs=batch['proofs'])
    plan['reference'] = batch['site']
    return plan


def unique_phones(parsed, prior):
    seen = {}
    known = {c['digitsHash'] for c in prior if c.get('digitsHash')}
    for item in parsed['contacts']:
        subject = parsed['subjects'][item['subjectIndex']]
        digits = re.sub('[^0-9]','',item['contactValue'])
        if len(digits)==11 and digits.startswith('1'):
            digits=digits[1:]
        if not re.fullmatch('[0-9]{10}',digits) or _hash(digits.encode())[7:] in known:
            continue
        # An unlabelled value still belongs to the original field, not to a guessed person.
        identity = subject['name'] or subject['businessName'] or subject['role']
        key = (identity.strip().casefold(), digits)
        if key not in seen:
            seen[key] = {**item,'businessName':subject['businessName'],'digits':digits,'selectors':[]}
        seen[key]['selectors'].append(item['fieldSelector'])
    return list(seen.values())


SITE_SQL = r"""
 perform pg_advisory_xact_lock(hashtextextended(v->>'sourceKey',0));
 select * into strict ref from private.discovery_source_catalog where id=(v->>'sourceId')::bigint;
 if ref.source_key<>'TX-AUSTIN-ISSUED-CONSTRUCTION' or ref.source_version<>(v->>'sourceVersion')::integer
 or ref.source_kind<>'ISSUED_PERMIT' or ref.status not in ('VERIFIED','ACTIVE') or ref.permission_status<>'PUBLIC_READ'
 or ref.permission_url is distinct from v->>'permissionUrl' or ref.api_endpoint is distinct from v->>'endpoint'
 or 'sha256:'||encode(sha256(convert_to(ref.configuration::text,'UTF8')),'hex')<>v->>'configurationHash'
 or exists(select 1 from private.discovery_source_catalog k where k.source_key=ref.source_key and k.source_version>ref.source_version)
 or 'sha256:'||encode(sha256(decode(v#>>'{rawPayload,body}','base64')),'hex')<>v->>'rawHash'
 then raise exception 'AUSTIN_REFERENCE_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes where source_id=ref.id and purpose='IDENTITY'
  and region_id=(j#>>'{region,id}')::bigint for share;
 if not found then raise exception 'AUSTIN_REFERENCE_ROUTE_DRIFT'; end if;
 if not exists(select 1 from private.discovery_records where source_id=ref.id and source_record_id=v->>'recordId'
             and raw_hash=v->>'rawHash') then
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
    permission_status,permission_url,raw_payload,actor_key)
  values(ref.id,v->>'recordId',v->>'url',(v->>'observedAt')::timestamptz,v->>'rawHash',
   'PUBLIC_READ',ref.permission_url,v->'rawPayload',j->>'actorKey');
  record_delta:=record_delta+1;
 end if;
 select * into strict site_record from private.discovery_records where source_id=ref.id and source_record_id=v->>'recordId'
    and raw_hash=v->>'rawHash';
 if site_record.actor_key<>j->>'actorKey' or site_record.source_url<>v->>'url'
 or site_record.permission_url<>ref.permission_url or site_record.permission_status<>'PUBLIC_READ'
 or site_record.raw_payload->>'body' is distinct from v#>>'{rawPayload,body}'
 or site_record.observed_at>statement_timestamp() then raise exception 'AUSTIN_SITE_DRIFT'; end if;
 site_record_id:=site_record.id;
"""


def site_sql_body():
    return _archive_sql_body(
        extra_declarations=" v jsonb:=j->'reference'; site_record_id bigint;\n"
            " ref private.discovery_source_catalog%rowtype; site_record private.discovery_records%rowtype;\n",
        before_bindings=SITE_SQL+'\n', address_record='site_record_id')


def render_sites(packet_bytes,scope,batch):
    return _render_plan(site_plan(packet_bytes,scope,batch),site_sql_body())
def role_plan(batch, preflight):
    """A literal role record may be archived without a matching lead, never attached to a nearby site."""
    require(preflight['region'] == REGION, 'REGION')
    raw = batch['original']
    current = [s for s in preflight['source'] if s['source_key'] == TX]
    require(current and max(s['source_version'] for s in current) == raw['sourceVersion']
            and any(s['id']==raw['sourceId'] and s['config_hash']==raw['configurationHash']
                    and s['permission_status']=='PUBLIC_READ' and s['permission_url']==raw['permissionUrl']
                    and s['status'] in ('VERIFIED','ACTIVE') and s['api_endpoint']==raw['endpoint']
                    and [batch['region']['id'],'DISCOVER'] in s['routes'] for s in current), 'DRIFT')
    _instant(preflight['observedAt'])
    parents = {l['source_record_id']:l for l in preflight['parents']}
    require(len(parents) == len(preflight['parents']), 'DUPLICATE_PARENT')
    entries = []
    intent = 'austin-pr-contact-v2:' + _hash(_json_bytes([raw['sourceId'],raw['rawHash'],raw['url']]))[7:]
    for row in batch['rows']:
        identity = row['folderrsn']
        item = batch['parsed'][identity]
        require(item == parse_original(row,batch['rows']), 'EXTRACTION_DRIFT')
        entry = dict(recordId=identity,appliedOn=row['applied_date'][:10],parent=None,
                     extraction=item,channels=[],receiptKey=None)
        parent = parents.get(identity)
        if parent:
            xy = row['location']['coordinates']
            require(parent['applied_on'] == entry['appliedOn'] and parent['address']==row['project_name']
                    and parent['address_record_id'] and parent['field_record_id']==parent['parent_id']
                    and [parent['longitude'],parent['latitude']]==xy
                    and (parent['unit'] is None or parent['address'].endswith(' UNIT '+parent['unit'])),
                    'LEAD_BINDING')
            entry['parent'] = {k:v for k,v in parent.items() if k!='candidates'}
            entry['extraction'] = {**item,'leadKey':parent['lead_key'],'applicationRecordId':identity,
                                   'siteStatus':'EXACT_ARCHIVED_APPLICATION_ADDRESS_AND_POINT'}
            entry['receiptKey'] = 'pr:v2:' + _hash(_json_bytes([intent,parent['id'],identity]))[7:]
            entry['channels'] = unique_phones(item,parent['candidates'] or [])
            for c in entry['channels']:
                c['candidateKey'] = 'pr:phone:v2:' + _hash(_json_bytes([TX,identity,parent['id'],c['name'],
                                                                     c['businessName'],c['digits']]))[7:]
        entries.append(entry)
    require(0 < len(entries) <= 50 and len(entries)==len(batch['parsed']), 'ROLE_BATCH_SIZE')
    return dict(version=2,projectRef=PROJECT_REF,organization=SCOPE,actorKey=ROLE_ACTOR,idempotencyKey=intent,
                source=raw,regionId=batch['region']['id'],entries=entries)


def render_roles(batch, preflight):
    cmd = role_plan(batch,preflight)
    data = _json_bytes(cmd)
    tag = '$roles_' + sha256(data).hexdigest()[:16] + '$'
    literal = "'" + data.decode().replace("'","''") + "'::jsonb"
    require(tag not in literal, 'DELIMITER')
    return ("begin isolation level serializable;\nset local lock_timeout='5s';\nset local statement_timeout='40s';\n"
            "set local timezone='UTC';\nset local standard_conforming_strings=on;\ndo " + tag +
            "\ndeclare\n j jsonb := " + literal + ";\n" + ROLE_SQL + "\n" + tag + ";\n"
            "select current_setting('signflow.austin_role_receipt')::jsonb as receipt;\ncommit;\n")


ROLE_SQL = r""" v jsonb:=j->'source'; e jsonb; p jsonb; t jsonb; claim text; payload jsonb;
 s private.discovery_source_catalog%rowtype; r private.discovery_records%rowtype;
 c private.discovery_contact_candidates%rowtype; l private.discovery_leads%rowtype;
 n int; originals int:=0; candidates int:=0; claims int:=0; receipts int:=0; lead_count int:=0;
 count_fields int; role_count int:=0; channel_count int:=0; actor text:=j->>'actorKey';
 note constant text:='Austin PR structured fields only. Repeated fields for one person and number count once. Detail, contact section and public attachments not verified. Procurement authority and reachability unknown.';
begin
 perform pg_advisory_xact_lock(hashtextextended(v->>'sourceKey',0));
 select * into strict s from private.discovery_source_catalog where id=(v->>'sourceId')::bigint;
 if s.source_key<>'TX-AUSTIN-PLAN-REVIEW' or s.source_version<>(v->>'sourceVersion')::integer
 or s.status not in ('VERIFIED','ACTIVE') or s.source_kind<>'APPLICATION' or s.permission_status<>'PUBLIC_READ'
 or s.api_endpoint is distinct from v->>'endpoint' or s.permission_url is distinct from v->>'permissionUrl'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>v->>'configurationHash'
 or exists(select 1 from private.discovery_source_catalog newer where newer.source_key=s.source_key and newer.source_version>s.source_version)
 or (v->>'observedAt')::timestamptz>statement_timestamp()
 or 'sha256:'||encode(sha256(decode(v#>>'{rawPayload,body}','base64')),'hex')<>v->>'rawHash'
 then raise exception 'AUSTIN_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes rt join private.discovery_regions g on g.id=rt.region_id
 where rt.source_id=s.id and rt.region_id=(j->>'regionId')::bigint and rt.purpose='DISCOVER'
 and g.region_key='US:TX:CITY:AUSTIN' for share;
 if not found then raise exception 'AUSTIN_ROUTE_DRIFT'; end if;
 for e in select value from jsonb_array_elements(j->'entries') loop
  p:=e->'parent';
  if p<>'null'::jsonb then
   select * into strict l from private.discovery_leads where id=(p->>'id')::bigint for share;
   if l.lead_key<>p->>'lead_key' or l.region_id<>(j->>'regionId')::bigint or l.address<>p->>'address'
    or l.unit is distinct from p->>'unit' or l.applied_on<>(e->>'appliedOn')::date
    or l.longitude is distinct from (p->>'longitude')::double precision
    or l.latitude is distinct from (p->>'latitude')::double precision
    or l.address_record_id is distinct from (p->>'address_record_id')::bigint
    or l.field_record_id is distinct from l.renovation_record_id or l.renovation_record_id<>(p->>'parent_id')::bigint
    or not exists(select 1 from private.discovery_records old join private.discovery_source_catalog ps on ps.id=old.source_id
     where old.id=l.renovation_record_id and ps.source_key=s.source_key and old.source_record_id=e->>'recordId'
      and old.raw_hash=p->>'raw_hash' and old.raw_hash='sha256:'||encode(sha256(decode(old.raw_payload->>'body','base64')),'hex'))
    then raise exception 'AUSTIN_PARENT_DRIFT'; end if;
   lead_count:=lead_count+1;
  elsif exists(select 1 from private.discovery_leads other join private.discovery_records old on old.id=other.renovation_record_id
    join private.discovery_source_catalog ps on ps.id=old.source_id where ps.source_key=s.source_key and old.source_record_id=e->>'recordId')
  then raise exception 'AUSTIN_PARENT_ADDED'; end if;
  payload:=(v->'rawPayload')||jsonb_build_object('primaryExtraction',e->'extraction',
   'organization',j->>'organization','idempotencyKey',j->>'idempotencyKey','actorKey',actor);
  if not exists(select 1 from private.discovery_records where source_id=s.id and source_record_id=e->>'recordId'
   and raw_hash=v->>'rawHash') then
   insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,
    permission_url,applied_on,raw_payload,actor_key)
   values(s.id,e->>'recordId',v->>'url',(v->>'observedAt')::timestamptz,v->>'rawHash','PUBLIC_READ',s.permission_url,
    (e->>'appliedOn')::date,payload,actor);
   originals:=originals+1;
  end if;
  select * into strict r from private.discovery_records where source_id=s.id and source_record_id=e->>'recordId'
   and raw_hash=v->>'rawHash';
  if r.permission_status<>'PUBLIC_READ' or r.permission_url<>s.permission_url or r.source_url<>v->>'url'
   or r.actor_key<>actor or r.applied_on is distinct from (e->>'appliedOn')::date
   or r.raw_payload->>'body' is distinct from payload->>'body'
   or r.raw_payload#>'{primaryExtraction,subjects}' is distinct from payload#>'{primaryExtraction,subjects}'
   or r.raw_payload#>'{primaryExtraction,contacts}' is distinct from payload#>'{primaryExtraction,contacts}'
   or r.raw_payload#>>'{primaryExtraction,recordId}' is distinct from e->>'recordId'
   or r.raw_payload#>>'{primaryExtraction,confidenceCalculated}' is distinct from 'false'
   or r.observed_at>statement_timestamp()
   then raise exception 'AUSTIN_ROLE_DRIFT'; end if;
  role_count:=role_count+jsonb_array_length(e#>'{extraction,subjects}');
  if p='null'::jsonb then continue; end if;
  for t in select value from jsonb_array_elements(e->'channels') loop
   if exists(select 1 from private.discovery_contact_candidates prior where prior.lead_id=l.id and prior.channel='PHONE'
    and right(regexp_replace(prior.contact_value,'[^0-9]','','g'),10)=t->>'digits'
    and prior.candidate_key<>t->>'candidateKey' and (prior.actor_key<>actor or prior.identity_record_id is distinct from r.id))
   then raise exception 'AUSTIN_DUPLICATE_PHONE'; end if;
   if not exists(select 1 from jsonb_array_elements(r.raw_payload#>'{primaryExtraction,contacts}') q
    where q->>'role'=t->>'role' and q->>'contactValue'=t->>'contactValue' and q->>'fieldSelector'=t->>'fieldSelector'
    and q->>'channel'='PHONE' and q->>'verificationMethod'='PRIMARY_APPLICATION_RECORD')
   then raise exception 'AUSTIN_CHANNEL_PROOF'; end if;
   if not exists(select 1 from private.discovery_contact_candidates where candidate_key=t->>'candidateKey') then
    insert into private.discovery_contact_candidates(candidate_key,lead_id,candidate_kind,display_name,business_name,role_label,
      channel,contact_value,identity_status,identity_record_id,authority_status,buyer_authority,reachability,
      permission_status,suppression_status,verification_method,actor_key)
    values(t->>'candidateKey',l.id,case when t->>'name' is null then 'BUSINESS_CHANNEL' else 'PERSON' end,
      t->>'name',t->>'businessName',t->>'role','PHONE',t->>'contactValue','CANDIDATE',r.id,'UNKNOWN','UNKNOWN','UNKNOWN',
      'REVIEW_REQUIRED','UNASSESSED','PRIMARY_APPLICATION_RECORD',actor);
    candidates:=candidates+1;
   end if;
   select * into strict c from private.discovery_contact_candidates where candidate_key=t->>'candidateKey';
   if c.lead_id<>l.id or c.identity_record_id is distinct from r.id or c.actor_key<>actor
    or c.display_name is distinct from t->>'name' or c.business_name is distinct from t->>'businessName'
    or c.channel<>'PHONE' or c.role_label is distinct from t->>'role' or c.contact_value<>t->>'contactValue'
    or c.verification_method<>'PRIMARY_APPLICATION_RECORD' or c.buyer_authority<>'UNKNOWN' or c.reachability<>'UNKNOWN'
    or c.permission_status<>'REVIEW_REQUIRED' or c.suppression_status<>'UNASSESSED'
   then raise exception 'AUSTIN_CANDIDATE_DRIFT'; end if;
   channel_count:=channel_count+1;
   foreach claim in array array['ROLE','CONTACT_VALUE'] loop
    insert into private.discovery_contact_evidence(candidate_id,record_id,claim_type,first_party,independence_key,rationale,actor_key)
    values(c.id,r.id,claim,true,'city-of-austin:pr',note||' '||(t->'selectors')::text,actor)
    on conflict(candidate_id,record_id,claim_type) do nothing;
    get diagnostics n=row_count; claims:=claims+n;
    if not exists(select 1 from private.discovery_contact_evidence z where z.candidate_id=c.id and z.record_id=r.id
       and z.claim_type=claim and z.actor_key=actor and z.first_party and z.independence_key='city-of-austin:pr'
       and z.rationale=note||' '||(t->'selectors')::text)
    then raise exception 'AUSTIN_EVIDENCE_DRIFT'; end if;
   end loop;
  end loop;
  count_fields:=jsonb_array_length(e#>'{extraction,subjects}');
  insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,
    evidence_record_id,result_count,notes,actor_key)
  values(e->>'receiptKey',l.id,s.id,case when count_fields>0 then 'FOUND' else 'NOT_FOUND' end,r.observed_at,r.id,count_fields,
    note||' Count is original role fields.',actor)
  on conflict(search_key) do nothing;
  get diagnostics n=row_count; receipts:=receipts+n;
  if not exists(select 1 from private.discovery_contact_searches z where z.search_key=e->>'receiptKey' and z.lead_id=l.id
    and z.source_id=s.id and z.evidence_record_id=r.id and z.result_count=count_fields and z.actor_key=actor
    and z.checked_at=r.observed_at and z.notes=note||' Count is original role fields.'
    and z.outcome=case when count_fields>0 then 'FOUND' else 'NOT_FOUND' end)
  then raise exception 'AUSTIN_RECEIPT_DRIFT'; end if;
 end loop;
 perform set_config('signflow.austin_role_receipt',jsonb_build_object('originalDelta',originals,'candidateDelta',candidates,
  'evidenceDelta',claims,'searchDelta',receipts,'roles',role_count,'phones',channel_count,'boundLeads',lead_count)::text,true);
end;"""


def main():
    import argparse
    import os
    from pathlib import Path
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage',choices=('sites','roles'))
    for name in ('registry','packet','original','parcel','scope','output'):
        parser.add_argument('--'+name,required=True,type=Path)
    for name in ('packet','original','parcel','scope'):
        parser.add_argument('--'+name+'-hash',required=True)
    parser.add_argument('--include-archived',action='store_true',
                        help='Only when the original-field capture also requested the exact historical scope')
    parser.add_argument('--parents',type=Path,help='Fresh Austin parent preflight after site archive')
    parser.add_argument('--parents-hash')
    args=parser.parse_args()
    try:
        registry=_json(args.registry.read_bytes())['rows'][0]['registry']
        packet=args.packet.read_bytes()
        archive=args.scope.read_bytes()
        require(_hash(archive)==args.scope_hash,'SCOPE_HASH')
        scope,=[s for s in _json(archive)['rows'][0]['scopes'] if s['source']['key']==TX]
        batch=verified_batch(packet,args.packet_hash,registry,archive if args.include_archived else None,
            args.scope_hash if args.include_archived else None,args.original,args.original_hash,args.parcel,args.parcel_hash)
        if args.stage=='sites':
            plan=site_plan(packet,scope,batch)
            count=len(plan['items'])
            if not count:
                print('No new fully matched sites in this packet.')
                return
            sql=_render_plan(plan,site_sql_body())
        else:
            require(args.parents and args.parents_hash,'PARENT_SNAPSHOT')
            parents=args.parents.read_bytes()
            require(_hash(parents)==args.parents_hash,'PARENT_HASH')
            preflight=_json(parents)['rows'][0]['result']
            count=sum(len(e['channels']) for e in role_plan(batch,preflight)['entries'])
            sql=render_roles(batch,preflight)
        with os.fdopen(os.open(args.output,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
            handle.write(sql.encode())
        print(dict(stage=args.stage,proposedCount=count,cloudWrites=0,privateSqlHash=_hash(sql.encode())))
    except (KeyError,TypeError,OSError,ValueError,IndexError) as error:
        reason=str(error) if re.fullmatch('(?:PERMIT_COHORT|DISCOVERY_ARCHIVE)_[A-Z_]+',str(error)) else type(error).__name__
        raise SystemExit('Austin review stopped: '+reason) from None


if __name__=='__main__':
    main()
