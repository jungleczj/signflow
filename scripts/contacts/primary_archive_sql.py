"""Pure renderer for bounded, reviewed official-original archive commands.

Inputs are PRIVATE. Callers own byte/record/site extraction and review; this
module validates the command boundary and renders SQL, never executes it.
configurationHash is PostgreSQL SHA256(configuration::text UTF8), not Python JSON.
See test_primary_archive_sql.manifest for the minimal input shape. The original
record owns subjects; tuples must point to the same subject/channel/selector.
UPGRADE.expected is an exact current-candidate CAS, with optional explicit
originalRoleMapping. APPEND_REVIEWED_VERSION is the default; REUSE_CURRENT_VERSION
requires an already permitted source with exactly the reviewed recipe. Optional
route adds at most one exact CONTACT route for lead.regionId. No existing raw
snapshot, source version, suppression, confidence or prior evidence is rewritten.
NYC, Chicago and Seattle use exact official JSON rows and fixed role fields, not the
HTML adapter. It preserves the historical capture source and unread surfaces;
name-only subjects create no contact candidates.
"""
import base64
import copy
from datetime import datetime, timezone
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
from primary_row_dispatch import dispatch_primary_row
from primary_source_rows import NYC, CHICAGO, SEATTLE

PROJECT_REF = 'cqgahycxekkmjgowwldo'
SCOPE = 'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE'
RULE = 'primary-application-fields-v1'
SOURCES = {'contact:tdlr-tenant': ('TDLR_TABS', 'www.tdlr.texas.gov'),
           'us-nd-fargo-commercial-plan-reviews': ('FARGO_PERMIT', 'permits.fargond.gov'),
           'us-la-new-orleans-submitted-building': ('NOLA_PERMIT', 'onestopapp.nola.gov'),
           NYC: ('NYC_DOB_NOW', 'data.cityofnewyork.us'),
           CHICAGO: ('CHICAGO_PERMIT', 'data.cityofchicago.org'),
           SEATTLE: ('SEATTLE_BUILDING', 'data.seattle.gov')}
NYC_ENDPOINT = 'https://data.cityofnewyork.us/resource/w9ak-ipjd.json'
NYC_POLICY = 'https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje'
NYC_RECIPE = {'kind': 'NYC_DOB_NOW', 'ruleVersion': RULE, 'noConfidenceCalculation': True,
              'idField': 'job_filing_number', 'addressFields': ['house_no', 'street_name'],
              'unitField': 'apt_condo_no_s', 'feedFieldsReviewed': True}
CHICAGO_ENDPOINT = 'https://data.cityofchicago.org/resource/ydr8-5enu.json'
CHICAGO_POLICY = 'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html'
CHICAGO_RECIPE = {'kind':'CHICAGO_PERMIT','ruleVersion':RULE,'noConfidenceCalculation':True,
    'idField':'permit_','addressFields':['street_number','street_direction','street_name'],
    'unitField':None,'feedFieldsReviewed':True}
SEATTLE_ENDPOINT = 'https://data.seattle.gov/resource/76t5-zqzr.json'
SEATTLE_POLICY = 'https://data.seattle.gov/d/76t5-zqzr'
SEATTLE_RECIPE = {'kind':'SEATTLE_BUILDING','ruleVersion':RULE,'noConfidenceCalculation':True,
    'idField':'permitnum','addressFields':['originaladdress1'],'unitField':None,'feedFieldsReviewed':True}
STRUCTURED_SOURCES = {NYC:(NYC_ENDPOINT,NYC_POLICY,NYC_RECIPE),
                      CHICAGO:(CHICAGO_ENDPOINT,CHICAGO_POLICY,CHICAGO_RECIPE),
                      SEATTLE:(SEATTLE_ENDPOINT,SEATTLE_POLICY,SEATTLE_RECIPE)}


def _check(ok, rule):
    if not ok:
        raise ValueError('PRIMARY_ARCHIVE_' + rule)


def _text(value, limit=500):
    return isinstance(value, str) and 0 < len(value.strip()) <= limit and not re.search(r'[\x00-\x1f\x7f]', value)


def _id(value):
    return type(value) is int and value > 0


def _hash(value):
    return isinstance(value, str) and re.fullmatch(r'sha256:[a-f0-9]{64}', value)


def _url(value, host):
    try:
        p = urlsplit(value)
        return p.scheme == 'https' and p.netloc == host and not p.fragment and not p.username and not p.password
    except (TypeError, ValueError):
        return False


def _structured_primary(data, original):
    """Replay one exact JSON row; capture version and unread surfaces stay facts."""
    source, lead = data['source'], data['lead']
    key=source['key'];endpoint,policy,recipe=STRUCTURED_SOURCES[key]
    idfield=recipe['idField']
    captured = original.get('capturedSource')
    copied = data.get('discoveryCopy')
    _check(isinstance(copied, dict) and _id(lead.get('regionId')) and copied.get('regionId') == lead['regionId']
           and isinstance(copied.get('routes'), list) and (len(copied['routes'])==1 if key==NYC else 1<=len(copied['routes'])<=2)
           and isinstance(copied.get('fieldMappings'), list) and 1 <= len(copied['fieldMappings']) <= 30,
           'NYC_DISCOVERY_COPY')
    for route in copied['routes']:
        _check(isinstance(route, dict) and set(route) == {'regionId','purpose','priority','coverageScope'}
               and route['regionId'] == lead['regionId'] and route['purpose'] in (
                   ('DISCOVER',) if key==NYC else ('DISCOVER','SIGN_EXCLUSION'))
               and type(route['priority']) is int and 0 <= route['priority'] <= 100
               and _text(route['coverageScope'], 4000), 'NYC_DISCOVERY_COPY')
    _check(copied['routes']==sorted(copied['routes'],key=lambda r:r['purpose'])
           and len({r['purpose'] for r in copied['routes']})==len(copied['routes'])
           and copied['routes'][0]['purpose']=='DISCOVER','NYC_DISCOVERY_COPY')
    for mapping in copied['fieldMappings']:
        _check(isinstance(mapping, dict) and set(mapping) == {'sourceField','canonicalField','dataType','semantics'}
               and all(_text(mapping[k], 4000) for k in mapping), 'NYC_DISCOVERY_COPY')
    _check(copied['fieldMappings'] == sorted(copied['fieldMappings'],key=lambda m:m['sourceField'])
           and len({m['sourceField'] for m in copied['fieldMappings']}) == len(copied['fieldMappings']),
           'NYC_DISCOVERY_COPY')
    _check(data['recipe'] == recipe and source.get('endpoint') == endpoint
           and source['permissionStatus'] == 'PUBLIC_READ' and source['permissionUrl'] == policy
           and data['permission']['url'] == policy, 'NYC_SOURCE_RECIPE')
    _check(isinstance(captured, dict) and set(captured) == {'id', 'version'}
           and all(_id(captured.get(k)) for k in ('id', 'version')), 'NYC_CAPTURE_SOURCE')
    _check(original.get('surfaces') == {s: 'NOT_RUN' for s in ('DETAIL', 'CONTACTS', 'ATTACHMENTS')},
           'NYC_SURFACES')
    body = base64.b64decode(original['bodyBase64'], validate=True)
    try:
        rows = json.loads(body); index = original.get('rowIndex')
        _check(isinstance(rows, list) and type(index) is int and 0 <= index < len(rows)
               and all(isinstance(row, dict) for row in rows), 'NYC_ROW')
        row = rows[index]
        _check(sum(r.get(idfield) == original['recordId'] for r in rows) == 1
               and original['recordId'] == lead['parentSourceRecordId'], 'NYC_RECORD_ID')
        parsed = dispatch_primary_row(
            {'id': captured['id'], 'version': captured['version'], 'key': key,
             'endpoint': endpoint, 'permission': 'PUBLIC_READ', 'status': source['status'],
             'permissionUrl': policy, 'configuration': {'primaryContactRecipe': data['recipe']}},
            {'id': lead['parentRecordId'], 'sourceId': captured['id'], 'sourceVersion': captured['version'],
             'sourceKey': key, 'recordId': original['recordId'], 'url': original['url'], 'status': original['httpStatus'],
             'body': body, 'rowIndex': index, 'observedAt': original['observedAt'], 'rawHash': original['rawHash']},
            row, binding={'leadId': lead['id'], 'applicationRecordId': lead['parentSourceRecordId'],
                          'address': lead['address'], 'unit': lead['unit'], 'surfaces': original['surfaces']})
    except (KeyError, TypeError, UnicodeError, json.JSONDecodeError):
        raise ValueError('PRIMARY_ARCHIVE_NYC_ROW') from None
    primary = parsed.get('primaryExtraction', {})
    _check(parsed.get('outcome') == 'EXTRACTED' and original['subjects'] == primary.get('subjects')
           and not primary.get('contacts') and not data['tuples'], 'NYC_LITERAL_SUBJECTS')
    return primary


def _validate(data):
    _check(isinstance(data, dict), 'MANIFEST')
    _check(data.get('projectRef') == PROJECT_REF and data.get('organization') == SCOPE, 'SCOPE')
    _check(_text(data.get('actorKey')) and data['actorKey'].startswith('system:'), 'ACTOR')
    _check(_text(data.get('intentKey'), 180), 'INTENT')
    _check(data.get('sourceMode', 'APPEND_REVIEWED_VERSION') in ('APPEND_REVIEWED_VERSION', 'REUSE_CURRENT_VERSION'), 'SOURCE_MODE')
    lead, source, permission, recipe = (data.get(k) for k in ('lead', 'source', 'permission', 'recipe'))
    _check(all(isinstance(v, dict) for v in (lead, source, permission, recipe)), 'BINDING')
    _check(all(_id(lead.get(k)) for k in ('id', 'parentRecordId')) and _text(lead.get('key'))
           and _hash(lead.get('parentRecordHash')) and _text(lead.get('parentSourceRecordId'))
           and _text(lead.get('address')) and (lead.get('unit') is None or _text(lead['unit'])), 'LEAD')
    if 'route' in data:
        route = data['route']
        _check(_id(lead.get('regionId')) and isinstance(route, dict) and route.get('purpose') == 'CONTACT'
               and type(route.get('priority')) is int and 0 <= route['priority'] <= 100
               and _text(route.get('coverageScope'), 4000), 'ROUTE')
    _check(_id(source.get('id')) and _id(source.get('version')) and source.get('key') in SOURCES
           and _hash(source.get('configurationHash')) and source.get('status') in ('VERIFIED', 'ACTIVE')
           and source.get('permissionStatus') in ('REVIEW_REQUIRED', 'PUBLIC_READ', 'APPROVED')
           and 'permissionUrl' in source, 'SOURCE')
    kind, host = SOURCES[source['key']]
    if data.get('sourceMode') == 'REUSE_CURRENT_VERSION':
        _check(source['permissionStatus'] == 'PUBLIC_READ' and source['permissionUrl'] == permission.get('url'), 'REUSE_PERMISSION')
    _check(recipe.get('kind') == kind and recipe.get('ruleVersion') == RULE
           and recipe.get('noConfidenceCalculation') is True, 'RECIPE')
    policy_host='www.chicago.gov' if source['key']==CHICAGO else host
    _check(_url(permission.get('url'), policy_host) and _text(permission.get('basis'), 4000), 'PERMISSION')
    records, tuples = data.get('records'), data.get('tuples')
    catalog = permission.get('catalogReference')
    if catalog is not None:
        _check(data.get('sourceMode')=='REUSE_CURRENT_VERSION' and source['key'] in STRUCTURED_SOURCES
               and catalog=={'sourceId':source['id'],'sourceVersion':source['version'],
                   'configurationHash':source['configurationHash'],'permissionStatus':'PUBLIC_READ',
                   'permissionUrl':source['permissionUrl']},'CATALOG_PERMISSION_REFERENCE')
    _check(isinstance(records, list) and 1 <= len(records) <= 3
           and isinstance(tuples, list) and 0 <= len(tuples) <= 4, 'LIMIT')
    _check(all(isinstance(r, dict) for r in records) and all(isinstance(t, dict) for t in tuples), 'COMMAND')
    _check(len({r.get('recordId') for r in records}) == len(records)
           and sorted(r.get('kind', '') for r in records) == (
               ['ORIGINAL','ROBOTS'] if catalog is not None else ['ORIGINAL', 'POLICY', 'ROBOTS']), 'RECORD_KINDS')
    for record in records:
        allowed_status = (200, 404) if record['kind'] == 'ROBOTS' else (200,)
        _check(_text(record.get('recordId')) and _url(record.get('url'), policy_host if record['kind']=='POLICY' else host)
               and type(record.get('httpStatus')) is int and record['httpStatus'] in allowed_status, 'HTTP_RECORD')
        try:
            body = base64.b64decode(record['bodyBase64'], validate=True)
            observed = datetime.fromisoformat(record['observedAt'].replace('Z', '+00:00'))
        except (KeyError, TypeError, ValueError, AttributeError):
            raise ValueError('PRIMARY_ARCHIVE_RECORD_ENCODING') from None
        _check((bool(body) or record['kind'] == 'ROBOTS' and record['httpStatus'] == 404)
               and len(body) <= 4_000_000 and record.get('rawHash') == 'sha256:' + sha256(body).hexdigest(), 'RAW_HASH')
        _check(observed.tzinfo is not None and observed.utcoffset().total_seconds() == 0
               and observed <= datetime.now(timezone.utc), 'UTC')
    by_kind = {r['kind']: r for r in records}
    _check(permission.get('robotsRecordId') == by_kind['ROBOTS']['recordId']
           and by_kind['ROBOTS']['url'] == 'https://' + host + '/robots.txt'
           and (catalog is not None and 'policyRecordId' not in permission
                or catalog is None and permission.get('policyRecordId') == by_kind['POLICY']['recordId']
                and by_kind['POLICY']['url'] == permission['url']), 'PERMISSION_RECORDS')
    original = by_kind['ORIGINAL']; p = urlsplit(original['url'])
    robots = RobotFileParser()
    robots.parse(base64.b64decode(by_kind['ROBOTS']['bodyBase64']).decode('utf-8').splitlines()
                 if by_kind['ROBOTS']['httpStatus'] == 200 else ['User-agent: *', 'Disallow:'])
    _check(all(robots.can_fetch('SignFlow-public-source-review', r['url'])
               for r in ((original,) if catalog is not None or source['key']==CHICAGO else (original, by_kind['POLICY']))), 'ROBOTS_DENIED')
    _check(original.get('parentRecordId') == lead['parentRecordId'], 'PARENT')
    _check((kind == 'TDLR_TABS' and re.fullmatch(r'TABS[0-9]{10}', original['recordId'])
            and p.path == '/TABS/Projects/' + original['recordId'] and not p.query)
           or (kind in ('FARGO_PERMIT', 'NOLA_PERMIT') and p.path in
               (('/PrmtView.aspx',) if kind == 'FARGO_PERMIT' else ('/PrmtView.aspx', '/LicView.aspx'))
               and re.fullmatch(r'ref=[A-Za-z0-9]+', p.query))
           or (kind == 'NYC_DOB_NOW' and p.path == '/resource/w9ak-ipjd.json')
           or (kind == 'CHICAGO_PERMIT' and p.path == '/resource/ydr8-5enu.json')
           or (kind == 'SEATTLE_BUILDING' and p.path == '/resource/76t5-zqzr.json'), 'ORIGINAL_URL')
    subjects = original.get('subjects')
    _check(isinstance(subjects, list) and (1 <= len(subjects) <= 20
           or not subjects and source['key'] in STRUCTURED_SOURCES), 'SUBJECTS')
    for subject in subjects:
        _check(isinstance(subject, dict) and _text(subject.get('role'), 300)
               and (subject.get('name') is None or _text(subject['name'], 1000))
               and isinstance(subject.get('fieldSelectors'), dict), 'SUBJECT')
    if source['key'] in STRUCTURED_SOURCES:
        _structured_primary(data, original)
    expected_contacts = {(i, field.upper(), s.get(field), s['fieldSelectors'].get(field))
                         for i, s in enumerate(subjects) for field in ('phone', 'email') if s.get(field)}
    actual_contacts = {(t.get('subjectIndex'), t.get('channel'), t.get('value'), t.get('fieldSelector')) for t in tuples}
    _check(expected_contacts == actual_contacts, 'CONTACT_TUPLES_MISSING')
    seen, destinations, upgrades = set(), set(), set()
    for item in tuples:
        _check(not any(k in item for k in ('score', 'confidence', 'confidenceLevel', 'verificationScore')), 'NO_SCORE')
        _check(item.get('mode') in ('INSERT', 'UPGRADE') and _text(item.get('candidateKey'))
               and item['candidateKey'] not in seen and item.get('kind') in ('PERSON', 'BUSINESS_CHANNEL')
               and item.get('channel') in ('PHONE', 'EMAIL') and _text(item.get('value'))
               and _text(item.get('fieldSelector')) and _text(item.get('role'), 300), 'TUPLE')
        seen.add(item['candidateKey'])
        destination = (item['role'], item['channel'], item['value'])
        _check(destination not in destinations, 'DUPLICATE_TUPLE')
        destinations.add(destination)
        _check(type(item.get('subjectIndex')) is int and 0 <= item['subjectIndex'] < len(subjects), 'SUBJECT_INDEX')
        subject = subjects[item['subjectIndex']]; field = item['channel'].lower()
        _check(item.get('name') == subject.get('name') and item['role'] == subject['role']
               and item['value'] == subject.get(field) and item['fieldSelector'] == subject['fieldSelectors'].get(field)
               and (item['kind'] != 'PERSON' or _text(item.get('name'), 1000)), 'SUBJECT_TUPLE')
        _check((field == 'phone' and re.fullmatch(r'\+?[\d() .-]{7,30}', item['value'])
                and 7 <= len(re.sub(r'\D', '', item['value'])) <= 15)
               or (field == 'email' and re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', item['value'])), 'CHANNEL')
        if item['mode'] == 'UPGRADE':
            expected = item.get('expected')
            _check(isinstance(expected, dict) and all(k in expected for k in ('candidateId', 'role', 'identityRecordId',
                   'verificationMethod', 'name', 'value', 'suppressionStatus', 'confidenceLevel')), 'EXPECTED')
            _check(_id(expected['candidateId']) and _id(expected['identityRecordId'])
                   and expected['verificationMethod'] == 'EXTERNAL_MULTISOURCE'
                   and expected['name'] == item['name'] and expected['value'] == item['value']
                   and expected['suppressionStatus'] in ('UNASSESSED', 'CLEAR', 'SUPPRESSED')
                   and expected['confidenceLevel'] in ('CANDIDATE', 'CORROBORATED', 'VERIFIED_IDENTITY_CHANNEL'), 'EXPECTED_TUPLE')
            mapping = item.get('originalRoleMapping', {})
            _check(expected['candidateId'] not in upgrades and _text(expected['role'], 1000), 'DUPLICATE_UPGRADE')
            upgrades.add(expected['candidateId'])
            _check(expected['role'] == item['role'] or (isinstance(mapping, dict) and mapping.get('from') == expected['role']
                   and mapping.get('to') == item['role'] and _text(mapping.get('basis'), 4000)), 'ROLE_MAPPING')
    return original


def render_primary_archive_sql(manifest):
    """Return a transaction; caller must privately review, execute and read back."""
    _validate(manifest)
    data = copy.deepcopy(manifest)
    data.setdefault('sourceMode', 'APPEND_REVIEWED_VERSION')
    data['sourceOffset'] = 0 if data['sourceMode'] == 'REUSE_CURRENT_VERSION' else 1
    canonical = json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=True)
    fingerprint = 'sha256:' + sha256(canonical.encode()).hexdigest()
    data['receipt'] = {'key': data['intentKey'] + ':PRIMARY', 'notes': 'PRIMARY_ARCHIVE_V1:' + fingerprint}
    data['patch'] = {'primaryContactRecipe': data['recipe'], 'reviewIntent': data['intentKey'],
                     'primaryPermissionReview': {**data['permission'], 'evidence': [
                         {k: r[k] for k in ('kind', 'recordId', 'url', 'rawHash', 'observedAt')}
                         for r in data['records'] if r['kind'] != 'ORIGINAL']}}
    for record in data['records']:
        record['payload'] = {'format': 'HTTP_RESPONSE_BODY_BASE64_V1', 'body': record['bodyBase64'],
                             'httpStatus': record['httpStatus'], 'method': 'GET', 'kind': record['kind']}
        if record['kind'] == 'ORIGINAL':
            record['payload']['primaryExtraction'] = {'ruleVersion': RULE, 'leadKey': data['lead']['key'],
                'applicationRecordId': data['lead']['parentSourceRecordId'], 'parentRecordId': data['lead']['parentRecordId'],
                'previousCandidates': [{'id': t['expected']['candidateId'], 'key': t['candidateKey'],
                    **{k: t['expected'][k] for k in ('role', 'identityRecordId', 'verificationMethod',
                                                    'confidenceLevel', 'suppressionStatus')},
                    **({'originalRoleMapping': t['originalRoleMapping']} if 'originalRoleMapping' in t else {})}
                    for t in data['tuples'] if t['mode'] == 'UPGRADE'],
                'subjects': record['subjects'], 'contacts': [{'channel': t['channel'], 'contactValue': t['value'],
                    'role': t['role'], 'name': t['name'], 'fieldSelector': t['fieldSelector']} for t in data['tuples']]}
            if data['source']['key'] in STRUCTURED_SOURCES:
                primary = _structured_primary(data, record)
                record['payload']['primaryExtraction'].update(
                    confidenceCalculated=False, detailsStatus='NOT_RUN', contactsStatus='NOT_RUN', attachmentsStatus='NOT_RUN',
                    structuredRow={'ruleVersion': primary['ruleVersion'], 'capturedSource': record['capturedSource'],
                                   'rowSelector': primary['provenance']['rowSelector'], 'idField':data['recipe']['idField'],
                                   'addressFields':data['recipe']['addressFields'], 'unitField':data['recipe']['unitField']})
                if not record['subjects']:
                    record['payload']['primaryExtraction']['structuredRow']['mappedFieldsOutcome']='EMPTY_MAPPED_FIELDS'
    literal = "'" + json.dumps(data, sort_keys=True, separators=(',', ':'), ensure_ascii=True).replace("'", "''") + "'::jsonb"
    delimiter = '$primary_' + fingerprint[7:23] + '$'
    _check(delimiter not in literal, 'DELIMITER')
    body = SQL_BODY
    if data['sourceMode'] == 'REUSE_CURRENT_VERSION':
        start, end = body.index(' -- SOURCE_BINDING_BEGIN'), body.index(' -- SOURCE_BINDING_END')
        body = body[:start] + " ns:=s;\n if s.configuration->'primaryContactRecipe' is distinct from j->'recipe'\n or s.permission_status<>'PUBLIC_READ' or s.permission_url is distinct from j#>>'{permission,url}'\n then raise exception 'PRIMARY_REUSE_RECIPE_DRIFT'; end if;\n" + body[end + len(' -- SOURCE_BINDING_END'):]
    return ('begin isolation level serializable;\nset local lock_timeout=\'5s\';\nset local statement_timeout=\'45s\';\n'
            'set local timezone=\'UTC\';\nset local standard_conforming_strings=on;\ndo ' + delimiter + '\ndeclare\n'
            ' j jsonb := ' + literal + ';\n' + body + '\n' + delimiter + ';\ncommit;\n')


SQL_BODY = r""" s private.discovery_source_catalog%rowtype; ns private.discovery_source_catalog%rowtype;
 r private.discovery_records%rowtype; c private.discovery_contact_candidates%rowtype;
 receipt private.discovery_contact_searches%rowtype; x jsonb; t jsonb; e jsonb; claim text;
 copy_source_id bigint; copy_count integer; copy_contract jsonb;
 original_id bigint; v_candidate_id bigint; n integer; receipt_count integer; receipt_outcome text; replay boolean; proof jsonb;
begin
 -- A name-only original still archives subjects; result_count then counts
 -- source role fields, never invented phone/email candidates or distinct people.
 receipt_count:=coalesce(nullif(jsonb_array_length(j->'tuples'),0),
   (select jsonb_array_length(value->'subjects') from jsonb_array_elements(j->'records') where value->>'kind'='ORIGINAL'));
 receipt_outcome:=case when receipt_count=0 then 'NOT_FOUND' else 'FOUND' end;
 perform pg_advisory_xact_lock(hashtextextended(j#>>'{source,key}',0));
 select * into strict s from private.discovery_source_catalog where id=(j#>>'{source,id}')::bigint;
 if s.source_key<>j#>>'{source,key}' or s.source_version<>(j#>>'{source,version}')::integer
 or s.status<>j#>>'{source,status}' or s.permission_status<>j#>>'{source,permissionStatus}'
 or s.permission_url is distinct from j#>>'{source,permissionUrl}'
 or 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex')<>j#>>'{source,configurationHash}'
 or exists(select 1 from private.discovery_source_catalog z where z.source_key=s.source_key and z.source_version>s.source_version+(j->>'sourceOffset')::integer)
 then raise exception 'PRIMARY_SOURCE_DRIFT'; end if;
 if j#>>'{recipe,kind}' in ('NYC_DOB_NOW','CHICAGO_PERMIT','SEATTLE_BUILDING') then
 select value into strict x from jsonb_array_elements(j->'records') where value->>'kind'='ORIGINAL';
 if s.api_endpoint is distinct from j#>>'{source,endpoint}'
 or not exists(select 1 from private.discovery_source_catalog z where z.id=(x#>>'{capturedSource,id}')::bigint
 and z.source_version=(x#>>'{capturedSource,version}')::integer and z.source_key=s.source_key
 and z.api_endpoint=s.api_endpoint and z.status in ('VERIFIED','ACTIVE') and z.permission_status='PUBLIC_READ'
 and z.permission_url=j#>>'{permission,url}') then raise exception 'PRIMARY_CAPTURE_SOURCE_DRIFT'; end if;
 end if;
 if not exists(select 1 from private.discovery_leads l join private.discovery_records p on p.id=l.renovation_record_id
 where l.id=(j#>>'{lead,id}')::bigint and l.lead_key=j#>>'{lead,key}' and p.id=(j#>>'{lead,parentRecordId}')::bigint
 and p.raw_hash=j#>>'{lead,parentRecordHash}' and p.source_record_id=j#>>'{lead,parentSourceRecordId}'
 and (not (j ? 'route' or j ? 'discoveryCopy') or l.region_id=(j#>>'{lead,regionId}')::bigint)
 and l.address=j#>>'{lead,address}' and l.unit is not distinct from j#>>'{lead,unit}')
 then raise exception 'PRIMARY_LEAD_DRIFT'; end if;
 perform 1 from private.discovery_leads where id=(j#>>'{lead,id}')::bigint for share;
 select * into receipt from private.discovery_contact_searches where search_key=j#>>'{receipt,key}';
 replay:=found;
 if replay and (receipt.notes is distinct from j#>>'{receipt,notes}' or receipt.lead_id<>(j#>>'{lead,id}')::bigint
 or receipt.outcome<>receipt_outcome or receipt.result_count is distinct from receipt_count or receipt.actor_key<>j->>'actorKey')
 then raise exception 'PRIMARY_RECEIPT_DRIFT'; end if;
 -- SOURCE_BINDING_BEGIN
 if not replay then
 insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,
 source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,permission_url,
 sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
 select source_key,source_version+1,source_kind,channel_key,provider_platform,name,source_url,api_endpoint,access_method,
 publication_stage,update_frequency,verification,status,'PUBLIC_READ',j#>>'{permission,url}',true,early_lead_ready,
 limitations,configuration||(j->'patch'),(j#>>'{records,0,observedAt}')::timestamptz,j->>'actorKey'
 from private.discovery_source_catalog where id=s.id on conflict(source_key,source_version) do nothing;
 end if;
 select * into strict ns from private.discovery_source_catalog where source_key=s.source_key and source_version=s.source_version+1;
 if ns.configuration is distinct from (s.configuration || (j->'patch')) or ns.actor_key<>j->>'actorKey' or ns.permission_status<>'PUBLIC_READ'
 or ns.permission_url<>j#>>'{permission,url}' or ns.status<>s.status
 or row(ns.source_kind,ns.channel_key,ns.provider_platform,ns.name,ns.source_url,ns.api_endpoint,ns.access_method,
 ns.publication_stage,ns.update_frequency,ns.verification,ns.early_lead_ready,ns.limitations)
 is distinct from row(s.source_kind,s.channel_key,s.provider_platform,s.name,s.source_url,s.api_endpoint,s.access_method,
 s.publication_stage,s.update_frequency,s.verification,s.early_lead_ready,s.limitations)
 then raise exception 'PRIMARY_SOURCE_DRIFT'; end if;
 -- SOURCE_BINDING_END
 if j#>>'{recipe,kind}' in ('NYC_DOB_NOW','CHICAGO_PERMIT','SEATTLE_BUILDING') then
 -- Preserve the structured source's reviewed discovery/sign routes and field contract.
 -- Check the source before copying, then the destination, including replay/reuse.
 foreach copy_source_id in array array[s.id,ns.id] loop
 if copy_source_id=ns.id and ns.id<>s.id and not replay then
 insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key)
 select region_id,ns.id,purpose,priority,coverage_scope,j->>'actorKey'
 from private.discovery_region_source_routes where source_id=s.id
 and region_id=(j#>>'{discoveryCopy,regionId}')::bigint and (purpose='DISCOVER' or (j#>>'{recipe,kind}' in ('CHICAGO_PERMIT','SEATTLE_BUILDING') and purpose='SIGN_EXCLUSION'))
 on conflict(region_id,source_id,purpose) do nothing;
 insert into private.discovery_field_mappings(source_id,source_field,canonical_field,data_type,semantics,actor_key)
 select ns.id,source_field,canonical_field,data_type,semantics,j->>'actorKey'
 from private.discovery_field_mappings where source_id=s.id on conflict(source_id,source_field) do nothing;
 end if;
 select count(*),coalesce(jsonb_agg(jsonb_build_object('regionId',region_id,
 'purpose',purpose,'priority',priority,'coverageScope',coverage_scope) order by purpose),'[]'::jsonb)
 into copy_count,copy_contract from private.discovery_region_source_routes where source_id=copy_source_id
 and region_id=(j#>>'{discoveryCopy,regionId}')::bigint and (purpose='DISCOVER' or (j#>>'{recipe,kind}' in ('CHICAGO_PERMIT','SEATTLE_BUILDING') and purpose='SIGN_EXCLUSION'));
 if copy_count<>jsonb_array_length(j#>'{discoveryCopy,routes}') or copy_contract is distinct from j#>'{discoveryCopy,routes}'
 then raise exception 'PRIMARY_DISCOVERY_COPY_DRIFT'; end if;
 select count(*),coalesce(jsonb_agg(jsonb_build_object(
 'sourceField',source_field,'canonicalField',canonical_field,'dataType',data_type,'semantics',semantics)
 order by source_field),'[]'::jsonb) into copy_count,copy_contract
 from private.discovery_field_mappings where source_id=copy_source_id;
 if copy_count<>jsonb_array_length(j#>'{discoveryCopy,fieldMappings}') or copy_contract is distinct from j#>'{discoveryCopy,fieldMappings}'
 then raise exception 'PRIMARY_DISCOVERY_COPY_DRIFT'; end if;
 end loop;
 end if;
 if j ? 'route' then
 if not replay then
 insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key)
 values((j#>>'{lead,regionId}')::bigint,ns.id,'CONTACT',(j#>>'{route,priority}')::integer,j#>>'{route,coverageScope}',j->>'actorKey')
 on conflict(region_id,source_id,purpose) do nothing;
 end if;
 if not exists(select 1 from private.discovery_region_source_routes z where z.region_id=(j#>>'{lead,regionId}')::bigint
 and z.source_id=ns.id and z.purpose='CONTACT' and z.priority=(j#>>'{route,priority}')::integer
 and z.coverage_scope=j#>>'{route,coverageScope}' and z.actor_key=j->>'actorKey') then raise exception 'PRIMARY_ROUTE_DRIFT'; end if;
 end if;
 for x in select value from jsonb_array_elements(j->'records') loop
 if not replay then
 insert into private.discovery_records(source_id,source_record_id,source_url,observed_at,raw_hash,permission_status,permission_url,
 raw_payload,actor_key) values(ns.id,x->>'recordId',x->>'url',(x->>'observedAt')::timestamptz,x->>'rawHash','PUBLIC_READ',
 j#>>'{permission,url}',x->'payload',j->>'actorKey') on conflict(source_id,source_record_id,raw_hash) do nothing;
 end if;
 select * into strict r from private.discovery_records where source_id=ns.id and source_record_id=x->>'recordId' and raw_hash=x->>'rawHash';
 if r.source_url<>x->>'url' or r.observed_at<>(x->>'observedAt')::timestamptz or r.permission_status<>'PUBLIC_READ'
 or r.permission_url<>j#>>'{permission,url}' or r.raw_payload<>x->'payload' or r.actor_key<>j->>'actorKey'
 or r.raw_hash<>'sha256:'||encode(sha256(decode(r.raw_payload->>'body','base64')),'hex')
 then raise exception 'PRIMARY_RECORD_DRIFT'; end if;
 if x->>'kind'='ORIGINAL' then original_id:=r.id; end if;
 end loop;
 if replay and (receipt.source_id<>ns.id or receipt.evidence_record_id is distinct from original_id)
 then raise exception 'PRIMARY_RECEIPT_DRIFT'; end if;
 for t in select value from jsonb_array_elements(j->'tuples') loop
 e:=t->'expected';
 if not replay and t->>'mode'='UPGRADE' then
 update private.discovery_contact_candidates set verification_method='PRIMARY_APPLICATION_RECORD',identity_status='VERIFIED',
 identity_record_id=original_id,role_label=t->>'role'
 where id=(e->>'candidateId')::bigint and candidate_key=t->>'candidateKey' and lead_id=(j#>>'{lead,id}')::bigint
 and candidate_kind=t->>'kind' and role_label=e->>'role' and identity_record_id=(e->>'identityRecordId')::bigint
 and verification_method=e->>'verificationMethod' and display_name is not distinct from e->>'name'
 and contact_value=e->>'value' and channel=t->>'channel' and suppression_status=e->>'suppressionStatus'
 and confidence_level=e->>'confidenceLevel' and permission_status='PUBLIC_BUSINESS'
 and authority_status='UNKNOWN' and buyer_authority='UNKNOWN' and reachability='UNKNOWN';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'PRIMARY_CANDIDATE_CAS'; end if;
 elsif not replay then
 if exists(select 1 from private.discovery_contact_candidates where candidate_key=t->>'candidateKey'
 or (lead_id=(j#>>'{lead,id}')::bigint and channel=t->>'channel' and contact_value=t->>'value' and role_label=t->>'role'))
 then raise exception 'PRIMARY_CANDIDATE_CAS'; end if;
 insert into private.discovery_contact_candidates(candidate_key,lead_id,candidate_kind,display_name,business_name,role_label,
 channel,contact_value,identity_status,identity_record_id,authority_status,buyer_authority,reachability,confidence_level,
 permission_status,suppression_status,verification_method,actor_key)
 values(t->>'candidateKey',(j#>>'{lead,id}')::bigint,t->>'kind',t->>'name',t->>'businessName',t->>'role',t->>'channel',t->>'value',
 'VERIFIED',original_id,'UNKNOWN','UNKNOWN','UNKNOWN','CANDIDATE','PUBLIC_BUSINESS','UNASSESSED','PRIMARY_APPLICATION_RECORD',j->>'actorKey');
 get diagnostics n=row_count;
 if n<>1 then raise exception 'PRIMARY_CANDIDATE_CAS'; end if;
 end if;
 select * into strict c from private.discovery_contact_candidates where candidate_key=t->>'candidateKey';
 v_candidate_id:=c.id;
 if c.lead_id<>(j#>>'{lead,id}')::bigint or c.candidate_kind<>t->>'kind' or c.role_label is distinct from t->>'role'
 or c.display_name is distinct from t->>'name' or c.channel<>t->>'channel' or c.contact_value<>t->>'value'
 or c.verification_method<>'PRIMARY_APPLICATION_RECORD' or c.identity_status<>'VERIFIED' or c.identity_record_id is distinct from original_id
 or c.permission_status<>'PUBLIC_BUSINESS' or c.authority_status<>'UNKNOWN' or c.buyer_authority<>'UNKNOWN' or c.reachability<>'UNKNOWN'
 or (t->>'mode'='UPGRADE' and (c.id<>(e->>'candidateId')::bigint or c.suppression_status<>e->>'suppressionStatus' or c.confidence_level<>e->>'confidenceLevel'))
 or (t->>'mode'='INSERT' and (c.suppression_status<>'UNASSESSED' or c.confidence_level<>'CANDIDATE' or c.actor_key<>j->>'actorKey'
 or c.business_name is distinct from t->>'businessName')) then raise exception 'PRIMARY_CANDIDATE_POSTCONDITION'; end if;
 foreach claim in array array['IDENTITY','ROLE','CONTACT_VALUE'] loop
 if not replay then
 insert into private.discovery_contact_evidence(candidate_id,record_id,claim_type,first_party,independence_key,rationale,actor_key)
 values(v_candidate_id,original_id,claim,false,s.source_key||':primary-original',j#>>'{receipt,notes}',j->>'actorKey')
 on conflict(candidate_id,record_id,claim_type) do nothing;
 end if;
 if not exists(select 1 from private.discovery_contact_evidence z where z.candidate_id=c.id and z.record_id=original_id
 and z.claim_type=claim and not z.first_party and z.independence_key=s.source_key||':primary-original'
 and z.rationale=j#>>'{receipt,notes}' and z.actor_key=j->>'actorKey') then raise exception 'PRIMARY_EVIDENCE_MISMATCH'; end if;
 end loop;
 select * into strict r from private.discovery_records where id=original_id;
 proof:=private.discovery_primary_contact_proof(c.id);
 if proof is distinct from jsonb_build_object('sourceKey',s.source_key,'recordId',r.source_record_id,
 'url',r.source_url,'observedAt',r.observed_at,'rawHash',r.raw_hash,'permissionStatus',r.permission_status,
 'permissionUrl',r.permission_url,'fieldSelector',t->>'fieldSelector')
 then raise exception 'PRIMARY_PROOF_MISMATCH'; end if;
 end loop;
 if not replay then
 insert into private.discovery_contact_searches(search_key,lead_id,source_id,outcome,checked_at,evidence_record_id,result_count,notes,actor_key)
 values(j#>>'{receipt,key}',(j#>>'{lead,id}')::bigint,ns.id,receipt_outcome,statement_timestamp(),original_id,
 receipt_count,j#>>'{receipt,notes}',j->>'actorKey');
 get diagnostics n=row_count;
 if n<>1 then raise exception 'PRIMARY_RECEIPT_DRIFT'; end if;
 end if;
 if not exists(select 1 from private.discovery_contact_searches q where q.search_key=j#>>'{receipt,key}'
 and q.notes=j#>>'{receipt,notes}' and q.lead_id=(j#>>'{lead,id}')::bigint and q.source_id=ns.id
 and q.evidence_record_id=original_id and q.result_count=receipt_count
 and q.outcome=receipt_outcome and q.checked_at is not null and q.checked_at<=statement_timestamp() and q.actor_key=j->>'actorKey')
 then raise exception 'PRIMARY_RECEIPT_DRIFT'; end if;
end;"""
