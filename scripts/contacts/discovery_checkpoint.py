"""Private, bounded DATA-page archive + durable scan checkpoint SQL renderer.

No SQL execution, network, source activation, lead/contact/tenant writes or queue.
A checkpoint is allowed only after every current candidate is equivalent to an
already archived lead parent. Existing immutable page observations are retained.
"""
from copy import deepcopy
from datetime import date
from hashlib import sha256
import argparse
import json
import os
from pathlib import Path
import re

from discovery_archive_packet import _hash, _instant, _json, _json_bytes
from discovery_archive_sql import PROJECT_REF, SCOPE, _id, _text, _url, _validate_packet
from incremental_search import Scope


def _check(ok, rule):
    if not ok:
        raise ValueError('CHECKPOINT_' + rule)


def _digest(value):
    return isinstance(value, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', value) is not None


def _ids(values, maximum, *, allow_empty):
    return (isinstance(values, list) and (allow_empty or bool(values)) and len(values) <= maximum
            and all(_id(x) for x in values) and len(set(values)) == len(values))


def _previous(row, *, scope_key, source_id, region_id, configuration_hash):
    if row is None:
        return None
    _check(isinstance(row, dict) and row.get('scope_key') == scope_key
           and row.get('source_id') == source_id and row.get('region_id') == region_id
           and row.get('stream') == 'APPLICATIONS' and _id(row.get('revision'))
           and _digest(row.get('command_hash')) and _text(row.get('idempotency_key'), 180), 'PREVIOUS_SCOPE')
    _check(row.get('organization_scope') == SCOPE and row.get('source_configuration_hash') == configuration_hash
           and isinstance(row.get('actor_key'), str) and row['actor_key'].startswith('system:'), 'PREVIOUS_METADATA')
    completed = _instant(row.get('completed_through'))
    full = _instant(row['last_full_scan']) if row.get('last_full_scan') else None
    _check(full is None or full <= completed, 'PREVIOUS_FULL_SCAN')
    _check(_ids(row.get('page_record_ids'), 60, allow_empty=False)
           and _ids(row.get('candidate_lead_ids'), 50, allow_empty=True), 'PREVIOUS_IDS')
    try:
        _check(date.fromisoformat(row['window_from']) < date.fromisoformat(row['window_through']), 'PREVIOUS_WINDOW')
    except (KeyError, TypeError, ValueError):
        raise ValueError('CHECKPOINT_PREVIOUS_WINDOW') from None
    contexts = row.get('page_context')
    _check(isinstance(contexts, list) and len(contexts) == len(row['page_record_ids'])
           and all(isinstance(x, dict) and x.get('recordId') == record_id and x.get('pageIndex') == i + 1
                   for i, (x, record_id) in enumerate(zip(contexts, row['page_record_ids']))), 'PREVIOUS_CONTEXT')
    return deepcopy(row)


def build_checkpoint_plan(packet_bytes, *, expected_packet_hash, preflight, actor_key,
                          idempotency_key, mode='BASELINE'):
    """Validate an exact packet and metadata-only current DB preflight.

    preflight has source, region, previousCheckpoint (snake-case DB row/null),
    candidateBindings [{applicationRecordId, leadId, parentRecordId}]. Every
    candidate is required exactly once; omitted/deferred candidates cannot move
    the watermark. PostgreSQL performs the parent-row equivalence proof.
    """
    _check(isinstance(packet_bytes, bytes) and 0 < len(packet_bytes) <= 8_000_000, 'PACKET_LIMIT')
    _check(_digest(expected_packet_hash) and _hash(packet_bytes) == expected_packet_hash, 'PACKET_HASH')
    _check(isinstance(actor_key, str) and re.fullmatch(r'system:[A-Za-z0-9_.:-]{1,240}', actor_key), 'SYSTEM_ACTOR')
    _check(_text(idempotency_key, 180) and re.fullmatch(r'[A-Za-z0-9_.:-]+', idempotency_key), 'IDEMPOTENCY')
    _check(mode in ('BASELINE', 'RECONCILE', 'DELTA'), 'MODE')
    _check(isinstance(preflight, dict) and preflight.get('projectRef') == PROJECT_REF, 'PROJECT_REF')
    packet = _json(packet_bytes)
    validated = _validate_packet(packet, max_pages=60, allow_empty_candidates=True)
    source, region = packet['source'], packet['region']
    current, current_region = preflight.get('source'), preflight.get('region')
    existing_receipt = preflight.get('existingReceipt')
    may_replay = isinstance(existing_receipt, dict)
    _check(isinstance(current, dict) and isinstance(current_region, dict), 'PREFLIGHT')
    _check(all(current.get(k) == source.get(k) for k in ('id', 'key', 'version', 'status', 'permission'))
           and (current.get('latest') is True or may_replay) and source['status'] in ('VERIFIED', 'ACTIVE')
           and source['permission'] in ('PUBLIC_READ', 'APPROVED') and _url(current.get('permissionUrl'))
           and _digest(current.get('configurationHash')), 'SOURCE_PREFLIGHT')
    _check(all(current_region.get(k) == region.get(k) for k in ('id', 'key')), 'REGION_PREFLIGHT')
    scope_key = Scope(source['key'], source['version'], region['key'], 'APPLICATIONS').key()
    _check(packet['scan']['scopeKey'] == scope_key, 'SCOPE_KEY')
    previous = _previous(preflight.get('previousCheckpoint'), scope_key=scope_key,
                         source_id=source['id'], region_id=region['id'], configuration_hash=current['configurationHash'])
    _check(mode != 'DELTA' or previous is not None or may_replay, 'DELTA_REQUIRES_PREVIOUS')
    supplied = preflight.get('candidateBindings')
    _check(isinstance(supplied, list) and len(supplied) <= 50, 'CANDIDATE_BINDINGS')
    by_application, leads = {}, set()
    for binding in supplied:
        _check(isinstance(binding, dict) and set(binding) == {'applicationRecordId', 'leadId', 'parentRecordId'}
               and isinstance(binding['applicationRecordId'], str) and binding['applicationRecordId'] in validated
               and _id(binding['leadId']) and _id(binding['parentRecordId'])
               and binding['applicationRecordId'] not in by_application and binding['leadId'] not in leads,
               'CANDIDATE_BINDINGS')
        by_application[binding['applicationRecordId']] = binding
        leads.add(binding['leadId'])
    _check(set(by_application) == set(validated), 'ALL_CANDIDATES_REQUIRED')
    recipe = source['configuration']['scanRecipe']
    points = [_instant(page['observedAt']) for page in packet['responses'][1:]]
    point = max(points)
    full_scan = (point.isoformat() if mode in ('BASELINE', 'RECONCILE') else
                 _instant(previous['last_full_scan']).isoformat() if previous and previous.get('last_full_scan') else None)
    pages = []
    for response in packet['responses'][1:]:
        query_hash = _hash(response['url'].encode())
        record_id = 'DISCOVERY_PAGE:' + scope_key + ':' + query_hash[7:] + ':' + response['rawHash'][7:]
        payload = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': response['bodyBase64'],
                   'httpStatus': 200, 'method': 'GET', 'kind': 'DISCOVERY_APPLICATION_PAGE_V1',
                   'scopeKey': scope_key, 'sourceKey': source['key'], 'sourceVersion': source['version'],
                   'regionKey': region['key'], 'stream': 'APPLICATIONS', 'queryHash': query_hash,
                   'idField': recipe['idField'], 'dateField': recipe['dateField'], 'platform': recipe['platform'],
                   'requestWindowFrom': response.get('sliceSince', packet['input']['since']),
                   'requestWindowThrough': response.get('sliceThrough', packet['input']['throughExclusive']),
                   'sourceConfigurationHash': current['configurationHash'], 'pageSize': 100}
        context = {'pageIndex': response['page'], 'windowFrom': packet['input']['since'],
                   'windowThrough': packet['input']['throughExclusive'], 'sliceSince': response.get('sliceSince'),
                   'sliceThrough': response.get('sliceThrough'), 'observedAt': _instant(response['observedAt']).isoformat()}
        pages.append({'recordId': record_id, 'url': response['url'], 'rawHash': response['rawHash'],
                      'observedAt': response['observedAt'], 'payload': payload, 'context': context})
    _check(len({x['recordId'] for x in pages}) == len(pages), 'DUPLICATE_PAGE')
    candidates = []
    for application_id in sorted(validated):
        record, candidate, page, selector = validated[application_id]
        binding = by_application[application_id]
        candidates.append({**deepcopy(binding), 'row': deepcopy(record['rawPayload']),
                           'rowSelector': selector, 'currentPageRawHash': page['rawHash'],
                           'appliedOn': candidate['appliedOn'], 'plannedUse': candidate['plannedUse'],
                           'qualificationVersion': candidate['qualificationVersion']})
    plan = {'version': 1, 'visibility': 'PRIVATE', 'projectRef': PROJECT_REF,
            'organizationScope': SCOPE, 'packetHash': expected_packet_hash, 'scopeKey': scope_key,
            'actorKey': actor_key, 'idempotencyKey': idempotency_key, 'mode': mode,
            'source': {**{k: deepcopy(current[k]) for k in ('id', 'key', 'version', 'status', 'permission',
                       'permissionUrl', 'configurationHash', 'latest')}, 'configuration': deepcopy(source['configuration']),
                       'endpoint': source['endpoint'], 'url': source.get('url')},
            'region': {k: deepcopy(current_region[k]) for k in ('id', 'key')}, 'stream': 'APPLICATIONS', 'platform': recipe['platform'],
            'idField': recipe['idField'], 'dateField': recipe['dateField'],
            'windowFrom': packet['input']['since'], 'windowThrough': packet['input']['throughExclusive'],
            'completedThrough': point.isoformat(), 'lastFullScan': full_scan, 'pages': pages,
            'candidates': candidates, 'candidateLeadIds': [x['leadId'] for x in candidates],
            'fieldMappings': sorted([{k: m.get(k) for k in ('sourceField', 'canonicalField', 'dataType', 'semantics')}
                                     for m in packet['fieldMappings']], key=lambda x: x['sourceField'])}
    # A refreshed previous-row CAS must not change the identity of the same
    # reviewed command. Page observations still bind the original packet.
    command = deepcopy(plan)
    command.pop('lastFullScan')
    command['source'].pop('latest')
    plan['commandHash'] = _hash(_json_bytes(command))
    replay = False
    receipt_revision = None
    if existing_receipt is not None:
        _check(isinstance(existing_receipt, dict)
               and existing_receipt.get('idempotency_key') == idempotency_key
               and existing_receipt.get('scope_key') == scope_key
               and existing_receipt.get('command_hash') == plan['commandHash']
               and existing_receipt.get('actor_key') == actor_key
               and existing_receipt.get('organization_scope') == SCOPE, 'IDEMPOTENCY_DRIFT')
        saved = existing_receipt.get('receipt')
        receipt_revision = existing_receipt.get('revision')
        _check(_id(receipt_revision) and isinstance(saved, dict) and saved.get('scopeKey') == scope_key
               and saved.get('revision') == receipt_revision and _ids(saved.get('rawIds'), 60, allow_empty=False)
               and saved.get('leadIds') == plan['candidateLeadIds']
               and type(saved.get('rawDelta')) is int and 0 <= saved['rawDelta'] <= 60
               and saved.get('checkpointDelta') == 1 and _instant(saved.get('completedThrough')) == point
               and saved.get('pageContexts') == [{**x['context'], 'recordId': raw_id}
                    for x, raw_id in zip(pages, saved['rawIds'])] and len(saved['rawIds']) == len(pages),
               'RECEIPT_METADATA')
        replay = True
    elif previous and previous['idempotency_key'] == idempotency_key:
        _check(previous['command_hash'] == plan['commandHash'], 'IDEMPOTENCY_DRIFT')
        replay = True
        receipt_revision = previous['revision']
    if not replay:
        _check(previous is None or point >= _instant(previous['completed_through']), 'REGRESSION')
    plan['previous'] = previous
    plan['existingReceipt'] = deepcopy(existing_receipt)
    plan['replayExpected'] = replay
    plan['expectedRevision'] = receipt_revision if replay else (previous['revision'] + 1 if previous else 1)
    return plan


def checkpoint_for_planner(row):
    """Map a DB checkpoint row to the existing planner without new scheduling."""
    if row is None:
        return None
    _check(isinstance(row, dict) and isinstance(row.get('scope_key'), str)
           and re.fullmatch(r'[a-f0-9]{64}', row['scope_key']) and _id(row.get('revision')), 'PLANNER_ROW')
    completed = _instant(row.get('completed_through'))
    if row.get('last_full_scan'):
        _check(_instant(row['last_full_scan']) <= completed, 'PLANNER_FULL_SCAN')
    return {'scope_key': row['scope_key'], 'completed_through': row['completed_through'],
            'last_full_scan': row.get('last_full_scan'), 'resume_cursor': None,
            'archive_receipt_key': row.get('idempotency_key')}


def render_checkpoint_sql(packet_bytes, *, expected_packet_hash, preflight, actor_key,
                          idempotency_key, mode='BASELINE'):
    """Return a reviewed transaction; never connects or executes it."""
    plan = build_checkpoint_plan(packet_bytes, expected_packet_hash=expected_packet_hash, preflight=preflight,
                                 actor_key=actor_key, idempotency_key=idempotency_key, mode=mode)
    literal = "'" + _json_bytes(plan).decode().replace("'", "''") + "'::jsonb"
    delimiter = '$checkpoint_' + sha256(_json_bytes(plan)).hexdigest()[:16] + '$'
    _check(delimiter not in literal, 'DELIMITER')
    return ("begin isolation level serializable;\nset local lock_timeout='5s';\nset local statement_timeout='45s';\n"
            "set local timezone='UTC';\nset local standard_conforming_strings=on;\ndo " + delimiter +
            '\ndeclare\n j jsonb := ' + literal + ';\n' + SQL_BODY + '\n' + delimiter + ';\n'
            "select current_setting('signflow.discovery_checkpoint_receipt')::jsonb as receipt;\ncommit;\n")


SQL_BODY = r""" s private.discovery_source_catalog%rowtype;
 cp private.discovery_scan_checkpoints%rowtype; page private.discovery_records%rowtype;
 parent private.discovery_records%rowtype; lead private.discovery_leads%rowtype;
 parent_source private.discovery_source_catalog%rowtype;
 saved private.discovery_scan_receipts%rowtype; result jsonb;
 x jsonb; parent_body jsonb; parent_rows jsonb; parent_row jsonb; mappings jsonb;
 contexts jsonb:='[]'::jsonb;
 n integer; raw_delta integer:=0; checkpoint_delta integer:=0; has_previous boolean;
 raw_ids bigint[]:='{}'::bigint[]; lead_ids bigint[]:='{}'::bigint[];
begin
 perform pg_advisory_xact_lock(hashtextextended('discovery-checkpoint-idem:'||(j->>'idempotencyKey'),0));
 select * into saved from private.discovery_scan_receipts where idempotency_key=j->>'idempotencyKey';
 if found then
  if saved.scope_key is distinct from j->>'scopeKey' or saved.command_hash is distinct from j->>'commandHash'
   or saved.actor_key is distinct from j->>'actorKey' or saved.organization_scope is distinct from j->>'organizationScope'
  then raise exception 'CHECKPOINT_IDEMPOTENCY_DRIFT'; end if;
  perform set_config('signflow.discovery_checkpoint_receipt',
   (saved.receipt||jsonb_build_object('rawDelta',0,'checkpointDelta',0))::text,true);
  return;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(j#>>'{source,key}',0));
 select * into strict s from private.discovery_source_catalog where id=(j#>>'{source,id}')::bigint;
 if s.source_key is distinct from j#>>'{source,key}' or s.source_version<>(j#>>'{source,version}')::integer
 or s.source_kind<>'APPLICATION' or s.status not in ('VERIFIED','ACTIVE') or s.status<>j#>>'{source,status}'
 or s.permission_status not in ('PUBLIC_READ','APPROVED') or s.permission_status<>j#>>'{source,permission}'
 or s.permission_url is distinct from j#>>'{source,permissionUrl}'
 or s.api_endpoint is distinct from j#>>'{source,endpoint}' or s.source_url is distinct from j#>>'{source,url}'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>j#>>'{source,configurationHash}'
 or s.configuration is distinct from j#>'{source,configuration}'
 or exists(select 1 from private.discovery_source_catalog newer where newer.source_key=s.source_key and newer.source_version>s.source_version)
 then raise exception 'CHECKPOINT_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_regions where id=(j#>>'{region,id}')::bigint and region_key=j#>>'{region,key}' for share;
 if not found then raise exception 'CHECKPOINT_REGION_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes where source_id=s.id and region_id=(j#>>'{region,id}')::bigint
 and purpose='DISCOVER' for share;
 if not found then raise exception 'CHECKPOINT_ROUTE_DRIFT'; end if;
 perform 1 from private.discovery_field_mappings where source_id=s.id for share;
 select coalesce(jsonb_agg(jsonb_build_object('sourceField',source_field,'canonicalField',canonical_field,
  'dataType',data_type,'semantics',semantics) order by source_field collate "C"),'[]'::jsonb) into mappings
 from private.discovery_field_mappings where source_id=s.id;
 if mappings is distinct from j->'fieldMappings' then raise exception 'CHECKPOINT_MAPPING_DRIFT'; end if;
 select * into cp from private.discovery_scan_checkpoints where scope_key=j->>'scopeKey' for update;
 has_previous:=found;
 if has_previous and cp.idempotency_key=j->>'idempotencyKey'
 then raise exception 'CHECKPOINT_RECEIPT_MISSING'; end if;
 if (j->'previous')='null'::jsonb then
  if has_previous then raise exception 'CHECKPOINT_PREVIOUS_CAS'; end if;
 elsif not has_previous or cp.revision<>(j#>>'{previous,revision}')::bigint
  or cp.command_hash is distinct from j#>>'{previous,command_hash}'
 then raise exception 'CHECKPOINT_PREVIOUS_CAS'; end if;
 if has_previous and (cp.source_id<>s.id or cp.region_id<>(j#>>'{region,id}')::bigint or cp.stream<>'APPLICATIONS'
  or cp.organization_scope<>j->>'organizationScope'
  or cp.source_configuration_hash<>j#>>'{source,configurationHash}'
  or cp.completed_through>(j->>'completedThrough')::timestamptz)
 then raise exception 'CHECKPOINT_REGRESSION_OR_SCOPE'; end if;
 -- Binding proof is complete before the first possible page insert.
 for x in select value from jsonb_array_elements(j->'candidates') loop
  select * into strict lead from private.discovery_leads where id=(x->>'leadId')::bigint for share;
  select * into strict parent from private.discovery_records where id=(x->>'parentRecordId')::bigint;
  select * into strict parent_source from private.discovery_source_catalog where id=parent.source_id;
  if lead.region_id<>(j#>>'{region,id}')::bigint or lead.renovation_record_id<>parent.id
   or parent_source.source_key<>s.source_key or parent.source_record_id is distinct from x->>'applicationRecordId'
   or lead.applied_on is distinct from (x->>'appliedOn')::date
   or lead.qualification_version is distinct from x->>'qualificationVersion' or lead.planned_use is distinct from x->>'plannedUse'
  then raise exception 'CHECKPOINT_CANDIDATE_BINDING'; end if;
  begin
   if parent.raw_payload->>'format' is distinct from 'HTTP_RESPONSE_BODY_BASE64_V1'
    or parent.raw_payload->>'body' is null
    or 'sha256:'||encode(sha256(decode(parent.raw_payload->>'body','base64')),'hex')<>parent.raw_hash
   then raise exception 'CHECKPOINT_PARENT_BODY_HASH'; end if;
   parent_body:=convert_from(decode(parent.raw_payload->>'body','base64'),'UTF8')::jsonb;
  exception when others then raise exception 'CHECKPOINT_PARENT_BODY_ENCODING'; end;
  if jsonb_typeof(parent_body)='array' then parent_rows:=parent_body;
  elsif jsonb_typeof(parent_body)='object' and jsonb_typeof(parent_body->'features')='array' then
   select coalesce(jsonb_agg(value->'attributes'),'[]'::jsonb) into parent_rows from jsonb_array_elements(parent_body->'features');
  else raise exception 'CHECKPOINT_PARENT_BODY_SCHEMA'; end if;
  select count(*),jsonb_agg(value)->0 into n,parent_row from jsonb_array_elements(parent_rows)
   where value->>(j->>'idField')=x->>'applicationRecordId';
  if n<>1 or parent_row is distinct from x->'row' then raise exception 'CHECKPOINT_PARENT_ROW_MISMATCH'; end if;
  lead_ids:=array_append(lead_ids,lead.id);
 end loop;
 for x in select value from jsonb_array_elements(j->'pages') loop
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
     permission_status,permission_url,raw_payload,actor_key)
   values(s.id,x->>'recordId',x->>'url',(x->>'observedAt')::timestamptz,x->>'rawHash',s.permission_status,
     s.permission_url,x->'payload',j->>'actorKey')
   on conflict(source_id,source_record_id,raw_hash) do nothing;
  get diagnostics n=row_count; raw_delta:=raw_delta+n;
  select * into strict page from private.discovery_records where source_id=s.id and source_record_id=x->>'recordId'
   and raw_hash=x->>'rawHash';
  if page.source_url is distinct from x->>'url' or page.permission_status<>s.permission_status
   or page.permission_url is distinct from s.permission_url or page.raw_payload is distinct from x->'payload'
   or page.observed_at>(x->>'observedAt')::timestamptz
   or 'sha256:'||encode(sha256(decode(page.raw_payload->>'body','base64')),'hex')<>page.raw_hash
  then raise exception 'CHECKPOINT_PAGE_DRIFT'; end if;
  raw_ids:=array_append(raw_ids,page.id);
  contexts:=contexts||jsonb_build_array((x->'context')||jsonb_build_object('recordId',page.id));
 end loop;
  if has_previous and j->>'mode'='DELTA' and cp.last_full_scan is distinct from (j->>'lastFullScan')::timestamptz
  then raise exception 'CHECKPOINT_FULL_SCAN_DRIFT'; end if;
  if has_previous then
   update private.discovery_scan_checkpoints set revision=cp.revision+1,
    completed_through=(j->>'completedThrough')::timestamptz,last_full_scan=(j->>'lastFullScan')::timestamptz,
    window_from=(j->>'windowFrom')::date,window_through=(j->>'windowThrough')::date,
    page_record_ids=raw_ids,candidate_lead_ids=lead_ids,page_context=contexts,source_configuration_hash=j#>>'{source,configurationHash}',
    actor_key=j->>'actorKey',idempotency_key=j->>'idempotencyKey',command_hash=j->>'commandHash',updated_at=statement_timestamp()
   where scope_key=cp.scope_key and revision=cp.revision and command_hash=cp.command_hash;
  else
   insert into private.discovery_scan_checkpoints(scope_key,source_id,region_id,stream,revision,completed_through,last_full_scan,
    window_from,window_through,page_record_ids,candidate_lead_ids,page_context,source_configuration_hash,actor_key,idempotency_key,
    command_hash,organization_scope,updated_at)
   values(j->>'scopeKey',s.id,(j#>>'{region,id}')::bigint,'APPLICATIONS',1,(j->>'completedThrough')::timestamptz,
    (j->>'lastFullScan')::timestamptz,(j->>'windowFrom')::date,(j->>'windowThrough')::date,raw_ids,lead_ids,contexts,
    j#>>'{source,configurationHash}',j->>'actorKey',j->>'idempotencyKey',j->>'commandHash',j->>'organizationScope',statement_timestamp())
   on conflict(scope_key) do nothing;
  end if;
  get diagnostics checkpoint_delta=row_count;
  if checkpoint_delta<>1 then raise exception 'CHECKPOINT_WRITE_CAS'; end if;
  select * into strict cp from private.discovery_scan_checkpoints where scope_key=j->>'scopeKey';
  if cp.revision<>(j->>'expectedRevision')::bigint or cp.command_hash<>j->>'commandHash'
   or cp.page_record_ids is distinct from raw_ids or cp.candidate_lead_ids is distinct from lead_ids
   or cp.page_context is distinct from contexts
   or cp.completed_through is distinct from (j->>'completedThrough')::timestamptz
  then raise exception 'CHECKPOINT_READBACK_DRIFT'; end if;
 result:=jsonb_build_object('scopeKey',cp.scope_key,'revision',cp.revision,
  'rawDelta',raw_delta,'checkpointDelta',checkpoint_delta,
  'completedThrough',cp.completed_through,'rawIds',to_jsonb(cp.page_record_ids),'leadIds',to_jsonb(cp.candidate_lead_ids),
  'pageContexts',cp.page_context);
 insert into private.discovery_scan_receipts(idempotency_key,scope_key,revision,command_hash,actor_key,organization_scope,receipt)
 values(j->>'idempotencyKey',cp.scope_key,cp.revision,j->>'commandHash',j->>'actorKey',j->>'organizationScope',result)
 on conflict(idempotency_key) do nothing;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'CHECKPOINT_IDEMPOTENCY_DRIFT'; end if;
 perform set_config('signflow.discovery_checkpoint_receipt',result::text,true);
end;"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--packet', type=Path, required=True)
    parser.add_argument('--packet-hash', required=True)
    parser.add_argument('--preflight', type=Path, required=True)
    parser.add_argument('--actor', required=True)
    parser.add_argument('--idempotency-key', required=True)
    parser.add_argument('--mode', choices=('BASELINE', 'RECONCILE', 'DELTA'), default='BASELINE')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    preflight = _json(args.preflight.read_bytes())
    if 'rows' in preflight:
        preflight = preflight['rows'][0]['scope']
    sql = render_checkpoint_sql(args.packet.read_bytes(), expected_packet_hash=args.packet_hash, preflight=preflight,
        actor_key=args.actor, idempotency_key=args.idempotency_key, mode=args.mode)
    with os.fdopen(os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        handle.write(sql)
    print(json.dumps({'visibility': 'PRIVATE', 'sqlHash': _hash(sql.encode()), 'cloudWrites': 0}))


if __name__ == '__main__':
    main()
