"""Render bounded insert-only SQL from a privately pinned discovery packet.

No SQL execution, HTTP, schema change, contacts, tenant adoption or checkpoint.
PostgreSQL configurationHash is SHA256(configuration::text), checked by SQL
alongside JSONB equality; it is never approximated by Python JSON formatting.
"""
from base64 import b64decode
from copy import deepcopy
from datetime import date, timedelta
from hashlib import sha256
import argparse
import json
import math
import os
from pathlib import Path
import re
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

from discovery_archive_packet import _json, _json_bytes, _hash, _instant, _mappings, _site, _RULE_CONTRACTS
from fixed_source_scan import scan_source, _recipe, _cursor
from run_discovery import REVIEWERS

PROJECT_REF = 'cqgahycxekkmjgowwldo'
SCOPE = 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
INDUSTRY_LABELS = frozenset(('Coffee shop', 'Retail shop', 'Salon', 'Bakery', 'Barber shop', 'Restaurant', 'Arcade'))


def _check(ok, rule):
    if not ok:
        raise ValueError('DISCOVERY_ARCHIVE_' + rule)


def _id(value):
    return type(value) is int and 0 < value <= 2**63-1


def _text(value, limit=300):
    return isinstance(value, str) and 0 < len(value) <= limit and '\x00' not in value


def _url(value):
    try:
        p = urlsplit(value)
        return isinstance(value, str) and p.scheme == 'https' and bool(p.hostname) and not p.username and not p.password and p.port in (None, 443) and not p.fragment
    except (TypeError, ValueError):
        return False


def _validate_packet(packet, *, max_pages=10, allow_empty_candidates=False):
    _check(type(max_pages) is int and 1 <= max_pages <= 60 and type(allow_empty_candidates) is bool, 'VALIDATOR_LIMITS')
    _check(isinstance(packet, dict) and packet.get('version') == 1 and packet.get('visibility') == 'PRIVATE'
           and packet.get('status') == 'PENDING_ARCHIVE_REVIEW', 'PRIVATE_COMPLETE_PACKET_REQUIRED')
    _check(packet.get('publishable') is False and packet.get('archiveCommitted') is False
           and all(type(packet.get(k)) is int and packet[k] == 0 for k in
                   ('cloudWrites', 'sourcesActivated', 'checkpointsAdvanced', 'contactsExtracted')), 'SIDE_EFFECT_STATE')
    source, region, inputs = (packet.get(k) for k in ('source', 'region', 'input'))
    _check(all(isinstance(v, dict) for v in (source, region, inputs)), 'PACKET_BINDINGS')
    _check(_id(source.get('id')) and _id(source.get('version')) and source.get('kind') == 'APPLICATION'
           and _id(region.get('id')) and _text(region.get('key')), 'PACKET_SCOPE')
    recipe = _recipe(source, inputs.get('mode'))
    rule = source['configuration'].get('candidateRule')
    _check(recipe['platform'] in ('SOCRATA', 'ARCGIS') and rule in _RULE_CONTRACTS and rule in REVIEWERS, 'REVIEWER')
    semantics = _RULE_CONTRACTS[rule][0]
    _check(source['configuration'].get('sourceDateSemantics', semantics) == semantics, 'DATE_SEMANTICS')
    since, through = date.fromisoformat(inputs['since']), date.fromisoformat(inputs['throughExclusive'])
    _check(since < through, 'WINDOW')
    mappings = _mappings({'fieldMappings': packet.get('fieldMappings', [])}, source, recipe)
    responses = packet.get('responses')
    configured_pages = recipe.get('maxPages', 5)
    configured_requests = recipe.get('requestLimit', 12)
    _check(type(configured_pages) is int and 1 <= configured_pages <= 60
           and type(configured_requests) is int and 2 <= configured_requests <= 64, 'SOURCE_RUNTIME_BUDGET')
    _check(isinstance(responses, list) and 2 <= len(responses) <= min(max_pages, configured_pages, configured_requests - 1) + 1
           and isinstance(packet.get('candidates'), list) and (0 if allow_empty_candidates else 1) <= len(packet['candidates']) <= 50
           and isinstance(packet.get('records'), list), 'LIMIT')
    bodies, batches, previous = [], [], None
    for i, response in enumerate(responses):
        _check(isinstance(response, dict), 'RESPONSE')
        try:
            body = b64decode(response['bodyBase64'], validate=True)
        except (KeyError, TypeError, ValueError):
            raise ValueError('DISCOVERY_ARCHIVE_RESPONSE_ENCODING') from None
        _check(len(body) <= 8_000_000 and response.get('rawHash') == _hash(body)
               and response.get('rawFile') == sha256(body).hexdigest()+'.response'
               and type(response.get('bytes')) is int and response['bytes'] == len(body), 'RESPONSE_HASH')
        moment = _instant(response.get('observedAt'))
        _check(previous is None or moment >= previous, 'OBSERVATION_ORDER')
        _check(moment.date() >= through - timedelta(days=1), 'OBSERVATION_PREDATES_WINDOW')
        previous = moment
        bodies.append(body)
        if i:
            payload = _json(body)
            try:
                batch = payload if recipe['platform'] == 'SOCRATA' else [x['attributes'] for x in payload['features']]
            except (TypeError, KeyError):
                raise ValueError('DISCOVERY_ARCHIVE_RESPONSE_SCHEMA') from None
            _check(isinstance(batch, list) and all(isinstance(row, dict) for row in batch), 'RESPONSE_SCHEMA')
            batches.append(batch)
    origin = urlsplit(source['endpoint']); robots = responses[0]
    _check(robots.get('kind') == 'ROBOTS' and robots.get('status') in (200, 404)
           and robots.get('url') == f'{origin.scheme}://{origin.netloc}/robots.txt', 'ROBOTS')
    robot_parser = RobotFileParser()
    robot_parser.parse(bodies[0].decode('utf-8').splitlines() if robots['status'] == 200 else ['User-agent: *', 'Disallow:'])
    _check(robot_parser.can_fetch('SignFlow-public-source-review', source['endpoint']), 'ROBOTS_DENIED')
    pages, next_page = responses[1:], 0
    def read(url):
        nonlocal next_page
        _check(next_page < len(pages), 'MISSING_PAGE')
        response, body = pages[next_page], bodies[next_page+1]
        _check(response.get('url') == url and robot_parser.can_fetch('SignFlow-public-source-review', url), 'URL_ORIGIN_SCOPE')
        next_page += 1
        return {'status': response['status'], 'observedAt': response['observedAt'], 'body': body}
    def capture(value):
        actual = {k: v for k, v in pages[next_page-1].items() if k not in ('bodyBase64', 'bytes', 'rawFile')}
        expected = {k: v for k, v in value.items() if k != 'body'}
        _check(_json_bytes(actual) == _json_bytes(expected), 'CAPTURE_SCOPE')
    scan = scan_source(source, region_key=region['key'], since=since, through=through,
                       read=read, capture=capture, mode=inputs['mode'], page_size=100, max_pages=len(pages))
    _check(next_page == len(pages) and scan['allPagesComplete'] is True, 'INCOMPLETE_SCAN')
    expected_scan = {'outcome': 'COMPLETE', 'allPagesComplete': True, 'scopeKey': scan['scopeKey'],
                     'capturedRecordCount': scan['recordCount'], 'candidateCount': len(packet['candidates']),
                     'capturedPages': len(pages), 'coverageScope': 'REGISTERED_APPLICATION_RECIPE_WINDOW',
                     'wholeJurisdictionCompleteness': 'NOT_PROVEN', 'signCoverage': 'NOT_CHECKED'}
    _check(packet.get('scan') == expected_scan, 'SCAN_SUMMARY')
    records, candidates, bindings = [], [], {}
    for page, body, batch in zip(pages, bodies[1:], batches):
        for index, row in enumerate(batch):
            identity = str(row[recipe['idField']]); applied = _cursor(row, recipe)[0].date().isoformat()
            provenance = {'sourceId': source['id'], 'sourceKey': source['key'], 'sourceVersion': source['version'],
                          'regionKey': region['key'], 'url': page['url'], 'observedAt': page['observedAt'],
                          'rawHash': page['rawHash'], 'page': page['page'], 'permission': source['permission'],
                          'permissionBasis': source['configuration'].get('publicReadBasis'), 'sourceUrl': source.get('url'),
                          'applicationDateField': recipe['dateField'], 'recordIdField': recipe['idField']}
            mapped = {m['canonicalField']: deepcopy(row.get(m['sourceField'])) for m in mappings}
            site = _site(row, rule, mappings)
            record = {'recordId': identity, 'appliedOn': applied, 'dateSemantics': semantics,
                      'sourceTimeText': row[recipe['dateField']], 'site': site, 'mappedFields': mapped,
                      'rawPayload': deepcopy(row), 'rowCanonicalHash': _hash(_json_bytes(row)), 'provenance': provenance}
            records.append(record)
            facts = REVIEWERS[rule](deepcopy(row), since, through)
            if facts is None:
                continue
            _check(facts.get('ruleVersion') == rule and facts.get('appliedOn') == applied
                   and facts.get('dateSemantics') == semantics
                   and all(facts.get(k) == 'UNKNOWN' for k in ('signageNeed', 'buyerAuthority', 'supplierSelection')), 'FACTS_CONTRACT')
            candidate = {'recordId': identity, 'appliedOn': applied, 'dateSemantics': semantics,
                         'address': site['address'], 'unit': site['unit'], 'siteStatus': site['status'],
                         'facts': deepcopy(facts), 'qualificationVersion': rule, 'plannedUse': facts['plannedUse'],
                         'identityStatus': 'UNKNOWN', 'signCheckStatus': 'NOT_CHECKED', 'signageNeed': 'UNKNOWN',
                         'contactSearchStatus': 'NOT_RUN', 'buyerAuthority': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
                         'publicationStatus': 'PENDING_REVIEW', 'provenance': deepcopy(provenance)}
            candidates.append(candidate)
            selector = f'$[{index}]' if recipe['platform'] == 'SOCRATA' else f'$.features[{index}].attributes'
            bindings[identity] = (record, candidate, page, selector)
    _check(_json_bytes(packet['records']) == _json_bytes(records), 'ORIGINAL_ROW_OR_MAPPING_MISMATCH')
    _check(_json_bytes(packet['candidates']) == _json_bytes(candidates), 'CURRENT_REVIEWER_FACTS_MISMATCH')
    return bindings


def _coordinates(mapped):
    try:
        values = [mapped.get(k) for k in ('latitude', 'longitude')]
        if any(v is None or isinstance(v, bool) or not isinstance(v, (str, int, float)) for v in values):
            return None, None
        lat, lon = map(float, values)
        if not math.isfinite(lat) or not math.isfinite(lon) or not -90 <= lat <= 90 or not -180 <= lon <= 180:
            return None, None
        return lat, lon
    except (ValueError, OverflowError):
        return None, None


def build_archive_plan(packet_bytes, *, expected_packet_hash, preflight, actor_key, idempotency_key,
                       selected_record_ids=None):
    return _build_archive_plan(packet_bytes,expected_packet_hash=expected_packet_hash,preflight=preflight,
                               actor_key=actor_key,idempotency_key=idempotency_key,selected_record_ids=selected_record_ids)


def _build_archive_plan(packet_bytes, *, expected_packet_hash, preflight, actor_key, idempotency_key,
                        selected_record_ids=None, parcel_proofs=None):
    """Validate bytes + current private preflight; return a PRIVATE insert plan.

    Existing source-record leads are deferred; they are never overwritten.
    The PostgreSQL transaction independently rechecks source/mapping/route CAS.
    """
    _check(isinstance(packet_bytes, bytes) and 0 < len(packet_bytes) <= 8_000_000, 'PACKET_BYTES_LIMIT')
    _check(expected_packet_hash == _hash(packet_bytes), 'PACKET_HASH')
    _check(_text(actor_key) and re.fullmatch(r'system:[A-Za-z0-9_.:-]{1,240}', actor_key), 'SYSTEM_ACTOR')
    _check(_text(idempotency_key, 180) and re.fullmatch(r'[A-Za-z0-9_.:-]+', idempotency_key), 'IDEMPOTENCY')
    _check(isinstance(preflight, dict) and preflight.get('projectRef') == PROJECT_REF, 'PROJECT_REF')
    packet = _json(packet_bytes); bindings = _validate_packet(packet)
    source, region = packet['source'], packet['region']
    current, current_region = preflight.get('source'), preflight.get('region')
    _check(isinstance(current, dict) and isinstance(current_region, dict), 'PREFLIGHT')
    _check(all(current.get(k) == source.get(k) for k in ('id', 'key', 'version', 'status', 'permission'))
           and current.get('latest') is True and source['status'] in ('VERIFIED', 'ACTIVE')
           and source['permission'] in ('PUBLIC_READ', 'APPROVED') and _url(current.get('permissionUrl'))
           and isinstance(current.get('configurationHash'), str)
           and re.fullmatch(r'sha256:[a-f0-9]{64}', current['configurationHash']), 'SOURCE_PREFLIGHT')
    _check(all(current_region.get(k) == region.get(k) for k in ('id', 'key', 'name', 'stateCode'))
           and _text(current_region.get('name'), 200) and isinstance(current_region.get('stateCode'), str)
           and re.fullmatch(r'[A-Z]{2}', current_region['stateCode']), 'REGION_PREFLIGHT')
    existing = preflight.get('existingLeads') or []
    _check(isinstance(existing, list), 'EXISTING_SCOPE')
    by_record = {}
    for lead in existing:
        _check(isinstance(lead, dict) and _id(lead.get('id')) and _id(lead.get('parentRecordId'))
               and _text(lead.get('sourceRecordId'), 128) and lead.get('sourceKey') == source['key'], 'EXISTING_SCOPE')
        by_record.setdefault(lead['sourceRecordId'], []).append(lead)
    selected = list(bindings) if selected_record_ids is None else selected_record_ids
    _check(isinstance(selected, (list, tuple)) and 1 <= len(selected) <= 50
           and all(isinstance(v, str) and v in bindings for v in selected)
           and len(set(selected)) == len(selected), 'SELECTED_RECORDS')
    command_hash = _hash(_json_bytes([expected_packet_hash, source['id'], source['version'], region['id'],
                                     actor_key, idempotency_key, sorted(selected)]))
    items, deferred = [], []
    for identity in selected:
        if identity in by_record:
            for prior in by_record[identity]:
                deferred.append({'recordId': identity, 'existingLeadId': prior['id'],
                                 'parentRecordId': prior['parentRecordId'], 'status': 'PENDING_EXISTING_LEAD_REVIEW'})
            continue
        record, candidate, page, selector = bindings[identity]
        proof = None
        if parcel_proofs is not None:
            proof = parcel_proofs[identity]
            _check(source['key'] == 'TX-AUSTIN-PLAN-REVIEW' and region['key'] == 'US:TX:CITY:AUSTIN'
                   and proof['siteStatus'] == 'EXACT_PARCEL_AND_COMPLETE_ADDRESS'
                   and proof['address'] == record['rawPayload']['project_name']
                   and proof['siteRule'] == 'austin-pr-parcel-site-v1' and proof['parcelSelectors'], 'SITE_BINDING')
            candidate = {**candidate, 'address':proof['address'], 'unit':proof['unit']}
        _check(_text(candidate['address'], 1000), 'SITE_NOT_PROVEN')
        facts, mapped = candidate['facts'], record['mappedFields']
        # Only safe reviewer templates become public summaries. Name/description
        # extraction can contain phone/email snippets, and stays private.
        scope = facts.get('publicScope')
        if scope is None and candidate['qualificationVersion'] == 'raleigh-first-tenant-fitout-v1':
            scope = 'Initial interior completion of a customer-facing storefront in a vacant commercial shell.'
        _check(_text(scope, 1000) and _text(facts.get('plannedUse'), 300), 'SAFE_TEMPLATE')
        lat, lon = _coordinates(proof or mapped)
        industry = facts.get('industryLabel')
        industry = industry if isinstance(industry, str) and industry in INDUSTRY_LABELS else None
        lead_key = 'discovery-scan-v1:' + sha256(_json_bytes([source['key'], region['key'], identity])).hexdigest()
        raw_payload = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': page['bodyBase64'],
                       'httpStatus': page['status'], 'method': 'GET', 'sourceVersion': source['version'],
                       'sourceRecordId': identity, 'url': page['url'], 'observedAt': page['observedAt'],
                       'rawHash': page['rawHash'], 'rowSelector': selector, 'rowCanonicalHash': record['rowCanonicalHash'],
                       'row': deepcopy(record['rawPayload']), 'mappedFields': deepcopy(mapped),
                       'dateSemantics': record['dateSemantics'], 'applicationDateField': source['configuration']['scanRecipe']['dateField'],
                       'archiveReview': {'packetHash': expected_packet_hash, 'commandHash': command_hash,
                                        'idempotencyKey': idempotency_key, 'actorKey': actor_key, 'organization': SCOPE,
                                        'manifestHash': packet['input']['manifestHash'],
                                        'candidateFactsOrigin': packet['input'].get('candidateFactsOrigin'),
                                        'qualificationVersion': candidate['qualificationVersion']},
                       'researchState': {'contactSurfaces': 'NOT_RUN', 'signCheckStatus': 'NOT_CHECKED',
                                         'signageNeed': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN',
                                         'supplierSelection': 'UNKNOWN'}}
        if proof:
            raw_payload['siteProof'] = proof
        # Permit numbers are structured published identifiers, not source scope.
        number = mapped.get('permit_number')
        if number is not None and (not isinstance(number, str) or not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 -]{0,80}', number)):
            number = None
        items.append({'recordId': identity, 'leadKey': lead_key, 'url': page['url'],
                      'observedAt': page['observedAt'], 'rawHash': page['rawHash'], 'rawPayload': raw_payload,
                      'sourceTimeText': str(record['sourceTimeText']), 'sourceStatus': mapped.get('source_status'),
                      'appliedOn': record['appliedOn'], 'dateSemantics': record['dateSemantics'],
                      'address': candidate['address'], 'unit': candidate['unit'], 'city': current_region['name'],
                      'stateCode': current_region['stateCode'], 'postalCode': None, 'postalStatus': 'UNKNOWN',
                      'latitude': lat, 'longitude': lon, 'businessName': None, 'entityName': None,
                      'identityStatus': 'UNKNOWN', 'plannedUse': facts['plannedUse'], 'scopeDescription': scope,
                      'permitNumber': number, 'industryLabel': industry, 'qualificationVersion': candidate['qualificationVersion'],
                      'signCheckStatus': 'NOT_CHECKED', 'signageNeed': 'UNKNOWN', 'contactSearchStatus': 'NOT_RUN',
                      'buyerAuthority': 'UNKNOWN', 'supplierSelection': 'UNKNOWN'})
    return {'version': 1, 'visibility': 'PRIVATE', 'projectRef': PROJECT_REF, 'organization': SCOPE,
            'packetHash': expected_packet_hash, 'commandHash': command_hash, 'actorKey': actor_key, 'idempotencyKey': idempotency_key,
            'source': {**deepcopy(current), 'configuration': deepcopy(source['configuration']),
                       'endpoint': source['endpoint'], 'url': source.get('url')},
            'region': deepcopy(current_region), 'fieldMappings': sorted([
                {k: item.get(k) for k in ('sourceField', 'canonicalField', 'dataType', 'semantics')}
                for item in packet['fieldMappings']], key=lambda item: item['sourceField']),
            'items': items, 'deferred': deferred, 'cloudWrites': 0, 'checkpointsAdvanced': 0}


def render_discovery_archive_sql(packet_bytes, *, expected_packet_hash, preflight, actor_key,
                                 idempotency_key, selected_record_ids=None):
    plan = build_archive_plan(packet_bytes, expected_packet_hash=expected_packet_hash, preflight=preflight,
                              actor_key=actor_key, idempotency_key=idempotency_key, selected_record_ids=selected_record_ids)
    return _render_plan(plan, SQL_BODY)


def _render_plan(plan, body):
    _check(bool(plan['items']), 'NO_NEW_CANDIDATES')
    literal = "'" + _json_bytes(plan).decode().replace("'", "''") + "'::jsonb"
    delimiter = '$archive_' + sha256(_json_bytes(plan)).hexdigest()[:16] + '$'
    _check(delimiter not in literal, 'DELIMITER')
    return ("begin isolation level serializable;\nset local lock_timeout='5s';\nset local statement_timeout='45s';\n"
            "set local timezone='UTC';\nset local standard_conforming_strings=on;\ndo " + delimiter +
            '\ndeclare\n j jsonb := ' + literal + ';\n' + body + '\n' + delimiter + ';\n'
            "select current_setting('signflow.discovery_archive_receipt')::jsonb as receipt;\ncommit;\n")


def _archive_sql_body(*, extra_declarations='', before_bindings='', address_record='r.id'):
    """Fixed SQL fragments from reviewed renderers only, never raw field values."""
    return (r""" s private.discovery_source_catalog%rowtype;
 r private.discovery_records%rowtype; l private.discovery_leads%rowtype;
 x jsonb; v_mappings jsonb; n integer; record_delta integer:=0; lead_delta integer:=0;
 readback jsonb:='[]'::jsonb;
""" + extra_declarations + r"""begin
 perform pg_advisory_xact_lock(hashtextextended(j#>>'{source,key}',0));
 -- Catalog versions and raw records are immutable, with SELECT/INSERT grants.
 -- PostgreSQL row locks would incorrectly require UPDATE permission on them.
 -- Keep the source advisory lock, serializable CAS, and mutable-row locks.
 select * into strict s from private.discovery_source_catalog where id=(j#>>'{source,id}')::bigint;
 if s.source_key<>j#>>'{source,key}' or s.source_version<>(j#>>'{source,version}')::integer
 or s.source_kind<>'APPLICATION' or s.status<>j#>>'{source,status}' or s.status not in ('VERIFIED','ACTIVE')
 or s.permission_status<>j#>>'{source,permission}' or s.permission_status not in ('PUBLIC_READ','APPROVED')
 or s.permission_url is distinct from j#>>'{source,permissionUrl}'
 or s.api_endpoint is distinct from j#>>'{source,endpoint}' or s.source_url is distinct from j#>>'{source,url}'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>j#>>'{source,configurationHash}'
 or s.configuration is distinct from j#>'{source,configuration}'
 or exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version)
 then raise exception 'DISCOVERY_ARCHIVE_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_regions where id=(j#>>'{region,id}')::bigint
 and region_key=j#>>'{region,key}' and name=j#>>'{region,name}' and state_code=j#>>'{region,stateCode}' for share;
 if not found then raise exception 'DISCOVERY_ARCHIVE_REGION_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes where source_id=s.id
 and region_id=(j#>>'{region,id}')::bigint and purpose='DISCOVER' for share;
 if not found then raise exception 'DISCOVERY_ARCHIVE_ROUTE_DRIFT'; end if;
 perform 1 from private.discovery_field_mappings where source_id=s.id for share;
 select coalesce(jsonb_agg(jsonb_build_object('sourceField',source_field,'canonicalField',canonical_field,
 'dataType',data_type,'semantics',semantics) order by source_field collate "C"),'[]'::jsonb) into v_mappings
 from private.discovery_field_mappings where source_id=s.id;
 if v_mappings is distinct from j->'fieldMappings' then raise exception 'DISCOVERY_ARCHIVE_MAPPING_DRIFT'; end if;
 if exists(select 1 from private.discovery_records prior where prior.source_id=s.id
 and prior.raw_payload#>>'{archiveReview,idempotencyKey}'=j->>'idempotencyKey'
 and (prior.raw_payload#>>'{archiveReview,commandHash}' is distinct from j->>'commandHash'
      or prior.actor_key<>j->>'actorKey'))
 then raise exception 'DISCOVERY_ARCHIVE_IDEMPOTENCY_DRIFT'; end if;
 for x in select value from jsonb_array_elements(j->'deferred') loop
  perform 1 from private.discovery_leads old join private.discovery_records parent on parent.id=old.renovation_record_id
   join private.discovery_source_catalog parent_source on parent_source.id=parent.source_id
   where old.id=(x->>'existingLeadId')::bigint and parent.id=(x->>'parentRecordId')::bigint
   and parent_source.source_key=s.source_key and parent.source_record_id=x->>'recordId' for share of old;
  if not found then raise exception 'DISCOVERY_ARCHIVE_EXISTING_SCOPE_DRIFT'; end if;
 end loop;
""" + before_bindings + r""" -- All existing source-record bindings are checked before the first insert.
 for x in select value from jsonb_array_elements(j->'items') loop
  if exists(select 1 from private.discovery_leads old join private.discovery_records parent on parent.id=old.renovation_record_id
   join private.discovery_source_catalog parent_source on parent_source.id=parent.source_id
   where parent_source.source_key=s.source_key and parent.source_record_id=x->>'recordId'
   and (old.lead_key<>x->>'leadKey' or old.region_id<>(j#>>'{region,id}')::bigint
        or parent.source_id<>s.id or parent.raw_hash<>x->>'rawHash' or parent.raw_payload is distinct from x->'rawPayload'))
  then raise exception 'DISCOVERY_ARCHIVE_EXISTING_LEAD_REVIEW_REQUIRED'; end if;
 end loop;
 for x in select value from jsonb_array_elements(j->'items') loop
  if 'sha256:'||encode(sha256(decode(x#>>'{rawPayload,body}','base64')),'hex')<>x->>'rawHash'
  then raise exception 'DISCOVERY_ARCHIVE_BODY_HASH_DRIFT'; end if;
  insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,
   permission_status,permission_url,applied_on,source_status,address,unit,city,state_code,postal_code,
   source_time_text,raw_payload,actor_key)
  values(s.id,x->>'recordId',x->>'url',(x->>'observedAt')::timestamptz,x->>'rawHash',s.permission_status,s.permission_url,
   (x->>'appliedOn')::date,x->>'sourceStatus',x->>'address',x->>'unit',x->>'city',x->>'stateCode',null,
   x->>'sourceTimeText',x->'rawPayload',j->>'actorKey')
  on conflict(source_id,source_record_id,raw_hash) do nothing;
  get diagnostics n = row_count; record_delta:=record_delta+n;
  select * into strict r from private.discovery_records where source_id=s.id and source_record_id=x->>'recordId'
   and raw_hash=x->>'rawHash';
  if r.source_url<>x->>'url' or r.observed_at<>(x->>'observedAt')::timestamptz
   or r.permission_status<>s.permission_status or r.permission_url<>s.permission_url
   or r.applied_on is distinct from (x->>'appliedOn')::date or r.source_time_text is distinct from x->>'sourceTimeText'
   or r.raw_payload is distinct from x->'rawPayload' or r.actor_key<>j->>'actorKey'
   or row(r.address,r.unit,r.city,r.state_code,r.postal_code,r.source_status)
    is distinct from row(x->>'address',x->>'unit',x->>'city',x->>'stateCode',null::text,x->>'sourceStatus')
  then raise exception 'DISCOVERY_ARCHIVE_RAW_DRIFT'; end if;
  insert into private.discovery_leads(lead_key,region_id,renovation_record_id,business_name,entity_name,identity_status,
   address,unit,planned_use,applied_on,sign_check_status,sign_checked_at,sign_check_evidence,supplier_selection,
   qualification_version,actor_key,permit_number,scope_description,city,state_code,postal_code,postal_status,
   latitude,longitude,industry_label,field_record_id,address_record_id)
  values(x->>'leadKey',(j#>>'{region,id}')::bigint,r.id,null,null,'UNKNOWN',x->>'address',x->>'unit',x->>'plannedUse',
   (x->>'appliedOn')::date,'NOT_CHECKED',null,jsonb_build_object('status','NOT_CHECKED','signageNeed','UNKNOWN',
   'buyerAuthority','UNKNOWN','contactSurfaces','NOT_RUN'),'UNKNOWN',x->>'qualificationVersion',j->>'actorKey',
   x->>'permitNumber',x->>'scopeDescription',x->>'city',x->>'stateCode',null,'UNKNOWN',
   (x->>'latitude')::double precision,(x->>'longitude')::double precision,x->>'industryLabel',r.id,""" + address_record + r""")
  on conflict(lead_key) do nothing;
  get diagnostics n = row_count; lead_delta:=lead_delta+n;
  select * into strict l from private.discovery_leads where lead_key=x->>'leadKey' for share;
  if l.region_id<>(j#>>'{region,id}')::bigint or l.renovation_record_id<>r.id
   or l.business_name is not null or l.entity_name is not null or l.identity_status<>'UNKNOWN' or l.identity_record_id is not null
   or row(l.address,l.unit,l.planned_use,l.applied_on,l.sign_check_status,l.sign_checked_at,l.supplier_selection,
          l.qualification_version,l.actor_key,l.permit_number,l.scope_description,l.city,l.state_code,l.postal_code,l.postal_status,
          l.latitude,l.longitude,l.industry_label,l.field_record_id,l.address_record_id,l.supplier_record_id)
    is distinct from row(x->>'address',x->>'unit',x->>'plannedUse',(x->>'appliedOn')::date,'NOT_CHECKED'::text,
          null::timestamptz,'UNKNOWN'::text,x->>'qualificationVersion',j->>'actorKey',x->>'permitNumber',x->>'scopeDescription',
          x->>'city',x->>'stateCode',null::text,'UNKNOWN'::text,(x->>'latitude')::double precision,
          (x->>'longitude')::double precision,x->>'industryLabel',r.id,""" + address_record + r""",null::bigint)
   or l.sign_check_evidence is distinct from jsonb_build_object('status','NOT_CHECKED','signageNeed','UNKNOWN',
       'buyerAuthority','UNKNOWN','contactSurfaces','NOT_RUN')
  then raise exception 'DISCOVERY_ARCHIVE_LEAD_DRIFT'; end if;
  readback:=readback||jsonb_build_array(jsonb_build_object('recordId',r.id,'leadId',l.id,'rawHash',r.raw_hash,
    'appliedOn',l.applied_on,'identityStatus',l.identity_status,'signCheckStatus',l.sign_check_status,
    'supplierSelection',l.supplier_selection,'contactSurfaces','NOT_RUN','industryLabel',l.industry_label));
 end loop;
 -- Transaction-local result transport only; no database receipt row is created.
 perform set_config('signflow.discovery_archive_receipt',jsonb_build_object('packetHash',j->>'packetHash',
  'idempotencyKey',j->>'idempotencyKey','sourceId',s.id,'regionId',(j#>>'{region,id}')::bigint,
  'recordDelta',record_delta,'leadDelta',lead_delta,'itemCount',jsonb_array_length(j->'items'),
  'items',readback,'contactsWritten',0,'checkpointsAdvanced',0)::text,true);
end;""")


SQL_BODY = _archive_sql_body()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--packet', type=Path, required=True)
    parser.add_argument('--packet-hash', required=True)
    parser.add_argument('--preflight', type=Path, required=True)
    parser.add_argument('--actor', required=True)
    parser.add_argument('--idempotency-key', required=True)
    parser.add_argument('--record-id', action='append')
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    preflight = _json(args.preflight.read_bytes())
    if 'rows' in preflight:
        preflight = preflight['rows'][0]['scope']
    sql = render_discovery_archive_sql(args.packet.read_bytes(), expected_packet_hash=args.packet_hash,
        preflight=preflight, actor_key=args.actor, idempotency_key=args.idempotency_key,
        selected_record_ids=args.record_id)
    with os.fdopen(os.open(args.output, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), 'w') as handle:
        handle.write(sql)
    print(json.dumps({'visibility':'PRIVATE','sqlHash':_hash(sql.encode()),'cloudWrites':0,'checkpointsAdvanced':0}))


if __name__ == '__main__':
    main()
