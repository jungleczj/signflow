"""OUR DESIGN: bounded, offline registration port for task150 (schema149).

Contract: a service-owned DB snapshot plus saved discovery record references ->
immutable source versions and exact-region routes. This module does not fetch,
apply SQL, activate sources, publish contacts, or authorize outreach. The caller
must export winnerReceipts from the real member-gated archive RPC, never from
model output. SQL independently rechecks the v2 unique-winner evidence gate.

REGION_CHANNEL discovers a reusable search entry. MERCHANT_EVIDENCE appends a
specific profile/contact URL to its existing parent channel, never a platform
per shop. Positive access checks come from saved permitted readable DB sources;
evidenced robots and HTTP denials only remove access. Model scores, status,
permission and verification fields on discoveries are deliberately ignored.
"""
from __future__ import annotations

from copy import deepcopy
from datetime import datetime
import hashlib
import ipaddress
import json
import os
from pathlib import Path
import re
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit


RULE = 'dynamic-contact-registry-v1'
MAX_DISCOVERIES = 100
MAX_FILE_BYTES = 8_000_000
_IDENTIFIER = re.compile(r'^[A-Za-z0-9][A-Za-z0-9:_.-]{0,159}$')
_HASH = re.compile(r'^sha256:[a-f0-9]{64}$')
_SENSITIVE_QUERY = re.compile(r'(?:token|secret|password|api[_-]?key|authorization|email|phone|session|signature)', re.I)


def canonical_url(value):
    if not isinstance(value, str) or len(value) > 2048 or any(c.isspace() for c in value):
        raise ValueError('SOURCE_URL_INVALID')
    try:
        parts = urlsplit(value)
        host = (parts.hostname or '').encode('idna').decode().lower()
        if parts.scheme != 'https' or parts.username or parts.password or parts.port not in (None, 443):
            raise ValueError('SOURCE_URL_INVALID')
        if '.' not in host or host.endswith(('.localhost', '.local')):
            raise ValueError('SOURCE_URL_INVALID')
        try:
            ipaddress.ip_address(host)
        except ValueError:
            pass
        else:
            raise ValueError('SOURCE_URL_IP_NOT_ALLOWED')
        query = []
        for key, item in parse_qsl(parts.query, keep_blank_values=True):
            if _SENSITIVE_QUERY.search(key) or '@' in item:
                raise ValueError('SOURCE_URL_SENSITIVE_QUERY')
            if not key.lower().startswith('utm_') and key.lower() not in ('fbclid', 'gclid'):
                query.append((key, item))
        return urlunsplit(('https', host, parts.path.rstrip('/') or '/', urlencode(sorted(query)), ''))
    except (UnicodeError, ValueError) as error:
        raise ValueError('SOURCE_URL_INVALID_OR_SENSITIVE') from error


def _identifier(value, code):
    if not isinstance(value, str) or not _IDENTIFIER.fullmatch(value):
        raise ValueError(code)
    return value


def _positive_id(value):
    if isinstance(value, bool) or not str(value).isdigit() or int(value) <= 0:
        raise ValueError('REGISTRY_ID_INVALID')
    return int(value)


def _snapshot(value):
    if isinstance(value, dict) and 'rows' in value:
        if len(value['rows']) != 1:
            raise ValueError('REGISTRY_SNAPSHOT_INVALID')
        value = value['rows'][0]
    if isinstance(value, dict):
        value = value.get('registry', value.get('snapshot', value))
    if not isinstance(value, dict) or not all(isinstance(value.get(key), list) for key in ('regions', 'sources', 'routes')):
        raise ValueError('REGISTRY_SNAPSHOT_INVALID')
    if value.get('truncated'):
        raise ValueError('REGISTRY_SNAPSHOT_TRUNCATED')
    return value


def _latest_sources(db):
    latest = {}
    for source in db['sources']:
        key = _identifier(source['key'], 'SOURCE_KEY_INVALID')
        if key not in latest or source['version'] > latest[key]['version']:
            latest[key] = source
    return latest


def _dynamic(source):
    return (source.get('configuration') or {}).get('dynamicRegistry') or {}


def _publisher(source):
    return _dynamic(source).get('independenceGroup') or 'publisher:' + urlsplit(canonical_url(source['url'])).hostname


def _record(records, record_id, expected_hash=None):
    record = records.get(_positive_id(record_id))
    if not record:
        raise ValueError('DISCOVERY_RECORD_NOT_ARCHIVED')
    if not _HASH.fullmatch(record.get('rawHash', '')) or (expected_hash is not None and record['rawHash'] != expected_hash):
        raise ValueError('DISCOVERY_RECORD_HASH_MISMATCH')
    canonical_url(record['url'])
    observed = datetime.fromisoformat(record['observedAt'].replace('Z', '+00:00'))
    if observed.tzinfo is None or observed.utcoffset().total_seconds() != 0:
        raise ValueError('DISCOVERY_RECORD_UTC_REQUIRED')
    if record.get('permission') not in ('PUBLIC_READ', 'APPROVED'):
        raise ValueError('DISCOVERY_RECORD_PERMISSION_REQUIRED')
    return record


def plan_discoveries(snapshot, discoveries, *, actor, idempotency_key):
    """No side effects. Positive certification is exclusively DB-derived.

    discoveryRecordId/rawHash anchor the original discovery. sampleRecordId is
    optional, but VERIFIED requires that permitted/readable sample to be used by
    an actual unique qualified contact in snapshot.winnerReceipts. A receipt is
    a trusted repository-port result; the generated SQL refuses forged receipts.
    """
    db = _snapshot(snapshot)
    _identifier(actor, 'ACTOR_KEY_INVALID')
    _identifier(idempotency_key, 'IDEMPOTENCY_KEY_INVALID')
    if not isinstance(discoveries, list) or not 1 <= len(discoveries) <= MAX_DISCOVERIES:
        raise ValueError('DISCOVERY_BATCH_LIMIT')
    sources = _latest_sources(db)
    by_id = {source['id']: source for source in db['sources']}
    regions = {region['key']: region for region in db['regions']}
    leads = {lead['id']: lead for lead in db.get('leads', [])}
    records = {record['id']: record for record in db.get('records', [])}
    planned, routes = {}, {}
    url_index = {canonical_url(source['url']): key for key, source in sorted(sources.items(), reverse=True)}
    publisher_index = {(_publisher(source), source.get('channelKey'), source['kind']): key
                       for key, source in sorted(sources.items(), reverse=True)}

    for event in discoveries:
        url = canonical_url(event['entryUrl'])
        region = regions.get(event.get('regionKey'))
        if not region:
            raise ValueError('DISCOVERY_REGION_NOT_REGISTERED')
        lead_id = event.get('leadId')
        if lead_id is not None:
            lead_id = _positive_id(lead_id)
            if lead_id not in leads or leads[lead_id]['regionId'] != region['id']:
                raise ValueError('DISCOVERY_LEAD_REGION_MISMATCH')
        parent_key = event.get('parentSourceKey')
        if parent_key is not None and parent_key not in sources:
            raise ValueError('DISCOVERY_PARENT_SOURCE_NOT_REGISTERED')
        discovery = _record(records, event['discoveryRecordId'], event.get('rawHash'))
        if not event.get('rawHash'):
            raise ValueError('DISCOVERY_RAW_HASH_REQUIRED')
        scope = event.get('scope')
        if scope not in ('REGION_CHANNEL', 'MERCHANT_EVIDENCE'):
            raise ValueError('DISCOVERY_SCOPE_REQUIRED')
        if event.get('discoveredBy') not in ('SAVED_SOURCE', 'AI_SEARCH'):
            raise ValueError('DISCOVERY_METHOD_INVALID')
        channel = _identifier(event.get('channelKey'), 'CHANNEL_KEY_INVALID')
        kind = event.get('sourceKind')
        if kind not in ('CONTACT', 'IDENTITY', 'PUBLIC_SEARCH'):
            raise ValueError('CONTACT_SOURCE_KIND_INVALID')
        mirror_key = event.get('originalPublisherSourceKey')
        if mirror_key is not None and mirror_key not in sources:
            raise ValueError('ORIGINAL_PUBLISHER_SOURCE_NOT_REGISTERED')
        publisher = _publisher(sources[mirror_key]) if mirror_key else 'publisher:' + urlsplit(
            canonical_url(event.get('originalPublisherUrl', url))).hostname
        if scope == 'MERCHANT_EVIDENCE':
            if not parent_key or lead_id is None:
                raise ValueError('MERCHANT_EVIDENCE_PARENT_AND_LEAD_REQUIRED')
            key = parent_key
        else:
            key = url_index.get(url) or publisher_index.get((publisher, channel, kind))
            if key is None:
                suffix = hashlib.sha256((publisher + '|' + channel + '|' + kind).encode()).hexdigest()[:24]
                key = 'contact:dynamic:' + suffix
        base = sources.get(key)
        if key not in planned:
            planned[key] = {
                'key': key, 'version': (base['version'] if base else 0) + 1,
                'expectedVersion': base['version'] if base else 0,
                'kind': base['kind'] if base else kind,
                'channelKey': base.get('channelKey') if base else channel,
                'platform': base['platform'] if base else _identifier(event.get('providerPlatform'), 'PROVIDER_PLATFORM_INVALID'),
                'name': base.get('name', channel) if base else channel,
                'url': base['url'] if base else url,
                'accessMethod': base.get('accessMethod') if base else _identifier(event.get('accessMethod'), 'ACCESS_METHOD_INVALID'),
                'publicationStage': base.get('publicationStage', 'IDENTITY_OR_CONTACT') if base else 'IDENTITY_OR_CONTACT',
                'status': 'DISCOVERED', 'permission': 'REVIEW_REQUIRED', 'permissionUrl': None,
                'verification': 'UNVERIFIED', 'sampleReadable': False, 'earlyLeadReady': False,
                'configuration': {'dynamicRegistry': {
                    'ruleVersion': RULE, 'independenceGroup': _publisher(base) if base else publisher,
                    'entryUrls': [], 'discoveries': [], 'sampleRecordIds': [],
                    'winnerCandidateIds': [], 'contactQualified': False,
                    'organizationId': None, 'outreachAuthorized': False,
                }},
            }
            if base:
                previous = _dynamic(base)
                fresh = planned[key]['configuration']['dynamicRegistry']
                for field in ('entryUrls', 'discoveries'):
                    fresh[field] = deepcopy(previous.get(field, []))
        target = planned[key]
        cfg = target['configuration']['dynamicRegistry']
        provenance = {'regionKey': region['key'], 'leadId': lead_id,
                      'parentSourceKey': parent_key, 'scope': scope,
                      'originalPublisherSourceKey': mirror_key,
                      'independenceGroup': publisher,
                      'discoveredBy': event['discoveredBy'],
                      'entryUrl': url, 'discoveryRecordId': discovery['id'],
                      'observedAt': discovery['observedAt'], 'rawHash': discovery['rawHash']}
        if provenance not in cfg['discoveries']:
            cfg['discoveries'].append(provenance)
        if url not in cfg['entryUrls']:
            cfg['entryUrls'].append(url)

        # Negative observations cannot grant any permission. Require a precise
        # saved robots record; token-only HTML heuristics are deliberately ignored.
        access = event.get('accessCheck') or {}
        if access.get('type') == 'ROBOTS' and access.get('allowed') is False:
            denial = _record(records, access.get('evidenceRecordId'), access.get('rawHash'))
            if canonical_url(denial['url']) != 'https://' + urlsplit(url).hostname + '/robots.txt':
                raise ValueError('ROBOTS_DENIAL_WRONG_ORIGIN')
            cfg['restriction'] = {'kind': 'ROBOTS_DENIED', 'recordId': denial['id'],
                                  'rawHash': denial['rawHash'], 'url': canonical_url(denial['url'])}
        if access.get('type') == 'HTTP_STATUS':
            status = access.get('httpStatus')
            if type(status) is not int or status not in (401, 403, 429):
                raise ValueError('HTTP_ACCESS_STATUS_UNSUPPORTED')
            if not isinstance(access.get('rawHash'), str) or not _HASH.fullmatch(access['rawHash']):
                raise ValueError('HTTP_ACCESS_RAW_HASH_REQUIRED')
            denial = _record(records, access.get('evidenceRecordId'), access['rawHash'])
            if type(denial.get('httpStatus')) is not int or denial['httpStatus'] != status:
                raise ValueError('HTTP_ACCESS_STATUS_EVIDENCE_REQUIRED')
            if canonical_url(denial['url']) != url:
                raise ValueError('HTTP_ACCESS_DENIAL_WRONG_URL')
            cfg['restriction'] = {'kind': 'HTTP_ACCESS_DENIED', 'recordId': denial['id'],
                                  'rawHash': denial['rawHash'], 'url': denial['url'],
                                  'observedAt': denial['observedAt'], 'httpStatus': status}
        if base and (base['permission'] == 'NOT_ALLOWED' or base['status'] in ('PAUSED', 'REJECTED')):
            previous_restriction = _dynamic(base).get('restriction') or {}
            if base['permission'] != 'NOT_ALLOWED' and previous_restriction.get('kind') == 'HTTP_ACCESS_DENIED':
                cfg.setdefault('restriction', deepcopy(previous_restriction))
            else:
                cfg['restriction'] = {'kind': 'EXISTING_SOURCE_RESTRICTION'}

        sample_id = event.get('sampleRecordId')
        if sample_id is not None:
            sample = _record(records, sample_id)
            sample_source = by_id[sample['sourceId']]
            current_sample_source = sources[sample_source['key']]
            receipt_ids = sorted({_positive_id(receipt['candidateId']) for receipt in db.get('winnerReceipts', [])
                                  if receipt.get('leadId') == lead_id
                                  and sample['id'] in receipt.get('recordIds', [])
                                  and receipt.get('ruleVersion') == 'contact-multisource-v2'
                                  and any(e.get('candidateId') == receipt['candidateId']
                                          and e.get('recordId') == sample['id']
                                          and e.get('claimType') == 'CONTACT_VALUE'
                                          for e in db.get('contactEvidence', []))})
            sample_allowed = current_sample_source['permission'] in ('PUBLIC_READ', 'APPROVED')
            sample_allowed &= current_sample_source['status'] not in ('PAUSED', 'REJECTED')
            sample_allowed &= bool(current_sample_source.get('permissionUrl'))
            sample_allowed &= bool(current_sample_source.get('sampleReadable'))
            sample_allowed &= current_sample_source['verification'] in ('SAMPLE_READ', 'VERIFIED_CONTENT')
            sample_allowed &= urlsplit(canonical_url(sample['url'])).hostname == urlsplit(url).hostname
            if sample_allowed and lead_id is not None and len(receipt_ids) == 1:
                target.update(status='VERIFIED', permission=sample['permission'],
                              permissionUrl=sample['permissionUrl'], verification='SAMPLE_READ', sampleReadable=True)
                cfg['sampleRecordIds'] = sorted(set(cfg['sampleRecordIds'] + [sample['id']]))
                cfg['winnerCandidateIds'] = sorted(set(cfg['winnerCandidateIds'] + receipt_ids))
                cfg['contactQualified'] = True
        if cfg.get('restriction'):
            permission = 'REVIEW_REQUIRED' if cfg['restriction']['kind'] == 'HTTP_ACCESS_DENIED' else 'NOT_ALLOWED'
            target.update(status='PAUSED', permission=permission, verification='UNVERIFIED', sampleReadable=False)
            cfg['contactQualified'] = False
        # A profile URL remains per-merchant evidence, not a reusable channel.
        if scope == 'MERCHANT_EVIDENCE' and not _dynamic(base or {}).get('contactQualified'):
            if target['status'] != 'PAUSED':
                target.update(status='DISCOVERED', permission='REVIEW_REQUIRED',
                              verification='UNVERIFIED', sampleReadable=False, permissionUrl=None)
                cfg['contactQualified'] = False
        purpose = 'IDENTITY' if target['kind'] == 'IDENTITY' else 'CONTACT'
        routes[(key, region['key'], purpose)] = {
            'sourceKey': key, 'sourceVersion': target['version'], 'regionKey': region['key'],
            'purpose': purpose, 'priority': 30, 'coverageScope': 'Observed region only: ' + region['key'],
        }
        url_index[url] = key
        publisher_index[(publisher, channel, kind)] = key

    for target in planned.values():
        cfg = target['configuration']['dynamicRegistry']
        cfg['entryUrls'].sort()
        cfg['discoveries'].sort(key=lambda row: (row['regionKey'], row['entryUrl'], row['discoveryRecordId']))
        registration = json.dumps({'idempotencyKey': idempotency_key, 'actor': actor,
                                   'sourceKey': target['key'], 'facts': cfg}, sort_keys=True)
        cfg['registrationKey'] = 'sha256:' + hashlib.sha256(registration.encode()).hexdigest()
        cfg['idempotencyKey'] = idempotency_key
        if target['key'] in sources and _dynamic(sources[target['key']]).get('registrationKey') == cfg['registrationKey']:
            target['version'] = sources[target['key']]['version']
            target['expectedVersion'] = target['version']
            for route in routes.values():
                if route['sourceKey'] == target['key']:
                    route['sourceVersion'] = target['version']
    return {'ruleVersion': RULE, 'actor': actor, 'idempotencyKey': idempotency_key,
            'sources': sorted(planned.values(), key=lambda row: row['key']),
            'routes': sorted(routes.values(), key=lambda row: (row['sourceKey'], row['regionKey'], row['purpose']))}


def _literal(value):
    if value is None:
        return 'null'
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, int):
        return str(value)
    return "'" + str(value).replace("'", "''") + "'"


def _winner_guard(candidate_ids, sample_ids, lead_ids):
    """Recompute ADR0015 gates across all external candidates on the lead.

    No model's receipt/score can satisfy this check. The member RPC additionally
    enforces tenant suppression when the caller creates the private receipt.
    """
    candidates = ','.join(str(_positive_id(value)) for value in candidate_ids)
    samples = ','.join(str(_positive_id(value)) for value in sample_ids)
    leads = ','.join(str(_positive_id(value)) for value in sorted(set(lead_ids)))
    return f"""with scoped as (
  select c.* from private.discovery_contact_candidates c
  where c.verification_method = 'EXTERNAL_MULTISOURCE'
    and c.lead_id in (select lead_id from private.discovery_contact_candidates
    where id in ({candidates}) and lead_id in ({leads}))
), evidence as (
  select e.*, lower(btrim(s.provider_platform)) || '|' || lower(btrim(coalesce(s.channel_key,s.source_kind))) as family
  from scoped c join private.discovery_contact_evidence e on e.candidate_id=c.id
  join private.discovery_records r on r.id=e.record_id
  join private.discovery_source_catalog s on s.id=r.source_id
  where r.permission_status in ('PUBLIC_READ','APPROVED') and r.observed_at<=statement_timestamp()
    and btrim(e.independence_key)<>''
    and not exists (select 1 from private.discovery_source_catalog newer
      where newer.source_key=s.source_key and newer.source_version>s.source_version
        and (newer.permission_status='NOT_ALLOWED' or newer.status='REJECTED'))
), independent as (
  select candidate_id,claim_type,independence_key,min(family) as family from evidence
  where claim_type in ('IDENTITY','CONTACT_VALUE','ROLE') group by candidate_id,claim_type,independence_key
), metrics as (
  select c.id,c.lead_id,
    count(distinct e.family) filter (where e.claim_type='IDENTITY') as identity_channels,
    count(distinct e.family) filter (where e.claim_type='CONTACT_VALUE') as contact_channels,
    count(distinct e.family) filter (where e.claim_type='ROLE') as role_channels,
    (exists(select 1 from evidence f where f.candidate_id=c.id and f.claim_type='CONTACT_VALUE' and f.first_party)
     or exists(select 1 from evidence f join private.discovery_records r on r.id=f.record_id
       join private.discovery_source_catalog s on s.id=r.source_id
       where f.candidate_id=c.id and f.claim_type='CONTACT_VALUE' and r.id=c.identity_record_id
         and c.candidate_kind='PERSON' and c.channel='PHONE' and c.role_label ~* 'TENANT'
         and s.source_key='contact:tdlr-tenant' and r.source_record_id ~ '^TABS[0-9]{{10}}$'
         and r.source_url='https://www.tdlr.texas.gov/TABS/Projects/'||r.source_record_id)) as trusted_primary
  from scoped c left join independent e on e.candidate_id=c.id
  where c.permission_status='PUBLIC_BUSINESS' and c.identity_status='VERIFIED'
    and c.identity_record_id is not null and c.confidence_level<>'REJECTED'
    and not exists(select 1 from private.discovery_contact_evidence f where f.candidate_id=c.id and f.claim_type='CONFLICT')
    and exists(select 1 from evidence f where f.candidate_id=c.id and f.claim_type='IDENTITY' and f.record_id=c.identity_record_id)
  group by c.id,c.lead_id,c.identity_record_id,c.candidate_kind,c.channel,c.role_label
), eligible as (
  select *,20*least(identity_channels,2)+20*least(contact_channels,2)+10*least(role_channels,1)+10 as score
  from metrics where identity_channels >= 2 and contact_channels >= 2 and trusted_primary
), highest as (
  select *,max(score) over(partition by lead_id) as highest_score from eligible
), top as (select * from highest where score=highest_score), winners as (
  select c.* from top t join scoped c on c.id=t.id
  where t.lead_id in(select lead_id from top group by lead_id having count(*) = 1)
)
select count(distinct e.record_id)={len(set(sample_ids))} from winners w
join evidence e on e.candidate_id=w.id and e.claim_type='CONTACT_VALUE'
where w.id in ({candidates}) and e.record_id in ({samples})
  and w.suppression_status = 'CLEAR'
  and not exists (
    select 1 from evidence f
    join private.discovery_records r on r.id=f.record_id
    join private.discovery_source_catalog s on s.id=r.source_id
    join private.discovery_source_catalog blocked on blocked.source_key=s.source_key
    where f.candidate_id=w.id and blocked.source_version>=s.source_version
      and blocked.status='PAUSED')"""


def render_sql(plan):
    """Insert-only transaction with version freshness, raw-hash and winner guards."""
    statements = ["begin;", "set local lock_timeout='5s';", "set local statement_timeout='30s';",
                  "select pg_advisory_xact_lock(hashtextextended('discovery-dynamic-source-registry',0));"]
    actor = _literal(plan['actor'])
    for source in plan['sources']:
        key, version = _literal(source['key']), source['version']
        cfg = source['configuration']['dynamicRegistry']
        registration = _literal(cfg['registrationKey'])
        body = ["begin", f"if not exists(select 1 from private.discovery_source_catalog where source_key={key} "
                f"and configuration#>>'{{dynamicRegistry,registrationKey}}'={registration}) then",
                f"if coalesce((select max(source_version) from private.discovery_source_catalog where source_key={key}),0) "
                f"<>{source['expectedVersion']} then raise exception 'REGISTRY_SNAPSHOT_STALE'; end if;"]
        proofs = {(row['discoveryRecordId'], row['rawHash']) for row in cfg['discoveries']}
        if cfg.get('restriction', {}).get('recordId'):
            proofs.add((cfg['restriction']['recordId'], cfg['restriction']['rawHash']))
        for record_id, digest in sorted(proofs):
            body.append(f"if not exists(select 1 from private.discovery_records where id={record_id} and raw_hash={_literal(digest)} "
                        "and permission_status in ('PUBLIC_READ','APPROVED')) then raise exception 'REGISTRY_RECORD_PROOF_CHANGED'; end if;")
        restriction = cfg.get('restriction') or {}
        if restriction.get('kind') == 'HTTP_ACCESS_DENIED':
            status = restriction['httpStatus']
            if type(status) is not int or status not in (401, 403, 429):
                raise ValueError('HTTP_ACCESS_STATUS_UNSUPPORTED')
            body.append(f"if not exists(select 1 from private.discovery_records where id={_positive_id(restriction['recordId'])} "
                        f"and raw_hash={_literal(restriction['rawHash'])} "
                        f"and source_url={_literal(restriction['url'])} "
                        f"and observed_at={_literal(restriction['observedAt'])}::timestamptz "
                        "and permission_status in ('PUBLIC_READ','APPROVED') "
                        "and raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1' "
                        f"and raw_payload->'httpStatus'='{status}'::jsonb) "
                        "then raise exception 'REGISTRY_HTTP_ACCESS_PROOF_CHANGED'; end if;")
        for provenance in cfg['discoveries']:
            if provenance.get('leadId') is not None:
                body.append(f"if not exists(select 1 from private.discovery_leads l join private.discovery_regions r on r.id=l.region_id "
                            f"where l.id={provenance['leadId']} and r.region_key={_literal(provenance['regionKey'])}) "
                            "then raise exception 'REGISTRY_LEAD_REGION_CHANGED'; end if;")
        if source['status'] == 'VERIFIED':
            observed_leads = [row['leadId'] for row in cfg['discoveries'] if row.get('leadId') is not None]
            body.append('if not (' + _winner_guard(cfg['winnerCandidateIds'], cfg['sampleRecordIds'], observed_leads) +
                        ") then raise exception 'REGISTRY_CONTACT_WINNER_REQUIRED'; end if;")
            sample_ids = ','.join(map(str, cfg['sampleRecordIds']))
            body.append(f"if exists(select 1 from private.discovery_records r join private.discovery_source_catalog original on original.id=r.source_id "
                        "join lateral(select latest_sample.* from private.discovery_source_catalog latest_sample "
                        "where latest_sample.source_key=original.source_key "
                        "order by latest_sample.source_version desc limit 1) s on true "
                        f"where r.id in ({sample_ids}) and (r.permission_status not in ('PUBLIC_READ','APPROVED') "
                        "or not s.sample_readable or s.permission_status not in ('PUBLIC_READ','APPROVED') or s.permission_url is null "
                        "or s.status in ('PAUSED','REJECTED') or s.verification not in ('SAMPLE_READ','VERIFIED_CONTENT'))) "
                        "then raise exception 'REGISTRY_READABLE_PERMITTED_SAMPLE_REQUIRED'; end if;")
        columns = {'source_key': source['key'], 'source_version': version, 'source_kind': source['kind'],
                   'channel_key': source['channelKey'], 'provider_platform': source['platform'], 'name': source['name'],
                   'source_url': source['url'], 'access_method': source['accessMethod'],
                   'publication_stage': source['publicationStage'], 'verification': source['verification'],
                   'status': source['status'], 'permission_status': source['permission'],
                   'permission_url': source['permissionUrl'], 'sample_readable': source['sampleReadable'],
                   'early_lead_ready': False, 'actor_key': plan['actor']}
        configuration = _literal(json.dumps(source['configuration'], sort_keys=True)) + '::jsonb'
        # Preserve the complete prior configuration in DB; sanitized snapshots do
        # not export arbitrary source config that could contain private content.
        prior = f"coalesce((select configuration from private.discovery_source_catalog where source_key={key} "
        prior += f"and source_version={source['expectedVersion']}),'{{}}'::jsonb)"
        inherited = []
        for column in ('api_endpoint', 'update_frequency', 'limitations'):
            inherited.append(f'(select {column} from private.discovery_source_catalog where source_key={key} '
                             f"and source_version={source['expectedVersion']})")
        body.append('insert into private.discovery_source_catalog (' + ','.join(columns) +
                    ',api_endpoint,update_frequency,limitations,configuration,checked_at) values (' +
                    ','.join(_literal(value) for value in columns.values()) + ',' + ','.join(inherited) +
                    ',' + prior + '||' + configuration +
                    ',statement_timestamp()) on conflict (source_key,source_version) do nothing;')
        body.append('end if;')
        for route in plan['routes']:
            if route['sourceKey'] != source['key']:
                continue
            region_key = _literal(route['regionKey'])
            body.append(f"if not exists(select 1 from private.discovery_regions where region_key={region_key}) "
                        "then raise exception 'REGISTRY_REGION_NOT_REGISTERED'; end if;")
            body.append('insert into private.discovery_region_source_routes (region_id,source_id,purpose,priority,coverage_scope,actor_key) '
                        f"select r.id,s.id,{_literal(route['purpose'])},{route['priority']},{_literal(route['coverageScope'])},{actor} "
                        f"from private.discovery_regions r cross join private.discovery_source_catalog s where r.region_key={region_key} "
                        f"and s.source_key={key} and s.configuration#>>'{{dynamicRegistry,registrationKey}}'={registration} "
                        'on conflict (region_id,source_id,purpose) do nothing;')
        body.append('end;')
        content = '\n'.join(body)
        delimiter = '$registry_' + hashlib.sha256(content.encode()).hexdigest()[:20] + '$'
        statements.append('do ' + delimiter + '\n' + content + '\n' + delimiter + ';')
    statements.append('commit;')
    return '\n'.join(statements) + '\n'


def select_region_sources(snapshot, region_key, *, include_candidates=False):
    """Read applicable latest DB versions, never a hardcoded channel array.

    Latest PAUSED/NOT_ALLOWED wins over any older VERIFIED version. Five actual
    checked leads are required before observed qualified-contact yield affects
    ordering; otherwise the persisted route priority remains the only ordering.
    """
    db = _snapshot(snapshot)
    by_region = {row['key']: row for row in db['regions']}
    by_region_id = {row['id']: row for row in db['regions']}
    if region_key not in by_region:
        raise ValueError('DISCOVERY_REGION_NOT_REGISTERED')
    ancestor_ids, current = set(), by_region[region_key]
    while current:
        if current['id'] in ancestor_ids:
            raise ValueError('REGISTRY_REGION_CYCLE')
        ancestor_ids.add(current['id'])
        current = by_region_id.get(current.get('parentId'))
    latest = _latest_sources(db)
    original = {row['id']: row for row in db['sources']}
    attempts = {}
    for attempt in db.get('searches', []):
        if attempt['sourceId'] not in original:
            continue
        key = (attempt['leadId'], original[attempt['sourceId']]['key'])
        if key not in attempts or (attempt.get('checkedAt') or '') > (attempts[key].get('checkedAt') or ''):
            attempts[key] = attempt
    region_leads = {lead['id'] for lead in db.get('leads', []) if lead['regionId'] == by_region[region_key]['id']}
    winners_by_lead = {receipt['leadId']: set(receipt['recordIds']) for receipt in db.get('winnerReceipts', [])
                       if receipt.get('ruleVersion') == 'contact-multisource-v2'}
    records = {row['id']: row for row in db.get('records', [])}
    result = {}
    for route in db['routes']:
        if route['regionId'] not in ancestor_ids or route['sourceId'] not in original:
            continue
        source = latest[original[route['sourceId']]['key']]
        if source['kind'] not in ('CONTACT', 'IDENTITY', 'PUBLIC_SEARCH'):
            continue
        reusable = source['status'] in ('VERIFIED', 'ACTIVE') and source['permission'] in ('PUBLIC_READ', 'APPROVED')
        reusable &= bool(source.get('sampleReadable')) and bool(_dynamic(source).get('contactQualified'))
        if source['status'] in ('PAUSED', 'REJECTED') or source['permission'] == 'NOT_ALLOWED':
            continue
        if not include_candidates and not reusable:
            continue
        checked = {lead for (lead, key), attempt in attempts.items()
                   if key == source['key'] and lead in region_leads and attempt['outcome'] != 'NOT_RUN'}
        qualified = {lead for lead in checked if any(
            record in records and original[records[record]['sourceId']]['key'] == source['key']
            for record in winners_by_lead.get(lead, set()))}
        yield_score = len(qualified) / len(checked) if len(checked) >= 5 else None
        item = {**source, 'reusable': bool(reusable), 'priority': route['priority'],
                'coverageScope': route['coverageScope'], 'checkedLeadCount': len(checked),
                'qualifiedLeadCount': len(qualified), 'measuredYield': yield_score,
                'sampleStatus': 'MEASURED' if yield_score is not None else 'INSUFFICIENT_SAMPLE'}
        if source.get('configuration'):
            item['configuration'] = deepcopy(source['configuration'])
            dynamic = item['configuration'].get('dynamicRegistry') or {}
            applicable = {by_region_id[region_id]['key'] for region_id in ancestor_ids}
            if dynamic:
                dynamic['discoveries'] = [row for row in dynamic.get('discoveries', [])
                                          if row['regionKey'] in applicable]
                dynamic['entryUrls'] = sorted({row['entryUrl'] for row in dynamic['discoveries']})
        if source['key'] not in result or route['priority'] < result[source['key']]['priority']:
            result[source['key']] = item
    return sorted(result.values(), key=lambda row: (row['priority'],
                  -(row['measuredYield'] if row['measuredYield'] is not None else -1), row['key']))


def snapshot_export_sql():
    """Service-only bounded SELECT. No raw bodies, names, addresses or contacts."""
    return """select jsonb_build_object(
 'truncated',(select count(*)>2000 from private.discovery_source_catalog)
   or (select count(*)>2000 from private.discovery_regions)
   or (select count(*)>5000 from private.discovery_region_source_routes)
   or (select count(*)>10000 from private.discovery_records)
   or (select count(*)>2000 from private.discovery_leads)
   or (select count(*)>10000 from private.discovery_contact_evidence)
   or (select count(*)>10000 from private.discovery_contact_searches),
 'sources',coalesce((select jsonb_agg(jsonb_build_object(
   'id',s.id,'key',s.source_key,'version',s.source_version,'kind',s.source_kind,
   'channelKey',s.channel_key,'platform',s.provider_platform,'name',s.name,'url',s.source_url,
   'accessMethod',s.access_method,'publicationStage',s.publication_stage,
   'verification',s.verification,'status',s.status,'permission',s.permission_status,
   'permissionUrl',s.permission_url,'sampleReadable',s.sample_readable,
   'configuration',jsonb_build_object('dynamicRegistry',s.configuration->'dynamicRegistry')) order by s.id)
   from (select * from private.discovery_source_catalog order by id limit 2000) s),'[]'::jsonb),
 'regions',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'key',r.region_key,'parentId',r.parent_id) order by r.id)
   from (select * from private.discovery_regions order by id limit 2000) r),'[]'::jsonb),
 'routes',coalesce((select jsonb_agg(jsonb_build_object('sourceId',r.source_id,'regionId',r.region_id,
   'purpose',r.purpose,'priority',r.priority,'coverageScope',r.coverage_scope) order by r.id)
   from (select * from private.discovery_region_source_routes order by id limit 5000) r),'[]'::jsonb),
 'records',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'sourceId',r.source_id,'recordId',r.source_record_id,
   'url',r.source_url,'observedAt',r.observed_at,'rawHash',r.raw_hash,
   'permission',r.permission_status,'permissionUrl',r.permission_url,
   'httpStatus',case when r.raw_payload->>'format'='HTTP_RESPONSE_BODY_BASE64_V1'
     and jsonb_typeof(r.raw_payload->'httpStatus')='number'
     and r.raw_payload->'httpStatus' in ('401'::jsonb,'403'::jsonb,'429'::jsonb)
     then (r.raw_payload->>'httpStatus')::integer else null end) order by r.id)
   from (select * from private.discovery_records order by id limit 10000) r),'[]'::jsonb),
 'leads',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'regionId',l.region_id) order by l.id)
   from (select * from private.discovery_leads order by id limit 2000) l),'[]'::jsonb),
 'contactEvidence',coalesce((select jsonb_agg(jsonb_build_object('candidateId',e.candidate_id,
   'recordId',e.record_id,'claimType',e.claim_type,'firstParty',e.first_party,'independenceKey',e.independence_key) order by e.id)
   from (select * from private.discovery_contact_evidence order by id limit 10000) e),'[]'::jsonb),
 'searches',coalesce((select jsonb_agg(jsonb_build_object('leadId',q.lead_id,'sourceId',q.source_id,
   'outcome',q.outcome,'checkedAt',q.checked_at,'evidenceRecordId',q.evidence_record_id) order by q.id)
   from (select * from private.discovery_contact_searches order by id limit 10000) q),'[]'::jsonb),
 'winnerReceipts','[]'::jsonb
) as registry;
"""


def winner_receipt_export_sql(organization_id, region_key):
    """Run with existing active-member SQL claims, append only these receipts.

    Real RPC supplies suppression and unique-highest gates. The SELECT never
    emits person/contact values even though those remain inside the RPC result.
    No user/Auth/organization is created and no claim is invented by this helper.
    """
    organization_id = _positive_id(organization_id)
    _identifier(region_key, 'REGION_KEY_INVALID')
    return f"""with archive as (select api.read_discovery_archive({organization_id},{_literal(region_key)},30) as data)
select coalesce(jsonb_agg(jsonb_build_object('candidateId',(c.value->>'id')::bigint,
 'leadId',(l.value->>'id')::bigint,'ruleVersion',c.value#>>'{{verification,ruleVersion}}',
 'recordIds',(select coalesce(jsonb_agg(distinct r.id),'[]'::jsonb)
   from jsonb_array_elements(c.value->'evidenceProvenance') p(value)
   join private.discovery_source_catalog s on s.source_key=p.value->>'sourceKey'
   join private.discovery_records r on r.source_id=s.id and r.source_record_id=p.value->>'recordId'
     and r.raw_hash=p.value->>'rawHash'))),'[]'::jsonb) as winner_receipts
from archive a cross join lateral jsonb_array_elements(a.data->'items') l(value)
cross join lateral jsonb_array_elements(l.value->'contacts') c(value);
"""


def read_saved_json(path):
    path = Path(path)
    if path.stat().st_size > MAX_FILE_BYTES:
        raise ValueError('REGISTRY_INPUT_SIZE_LIMIT')
    return json.loads(path.read_text())


def write_private(path, content):
    """Exclusive creation prevents overwriting evidence or following symlinks."""
    flags = os.O_WRONLY | os.O_CREAT | os.O_EXCL
    if hasattr(os, 'O_NOFOLLOW'):
        flags |= os.O_NOFOLLOW
    fd = os.open(Path(path), flags, 0o600)
    with os.fdopen(fd, 'w') as stream:
        stream.write(content)
