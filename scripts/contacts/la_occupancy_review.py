"""LA submitted permits -> official Certificate of Occupancy aggregate, review only.

No I/O. Callers supply a hash-pinned, previously replayed LA application packet
and the private HTTP receipts. The generated URL contains application numbers:
never log it. A future transport must clear current source and robots permission.
This recipe can request only a total count. No role, site or contact is verified.
"""
import re
from urllib.parse import urlencode

from discovery_archive_packet import _hash, _instant, _json, _json_bytes
from primary_source_rows import LA

VERSION = 'la-occupancy-count-v1'
DATASET = '3f9m-afei'
NAME = 'Building and Safety Certificate of Occupancy'
REGION = 'US:CA:CITY:LOS_ANGELES'
PORTAL = 'https://data.lacity.org'
APPLICATION = PORTAL + '/resource/gwh9-jnip.json'
PAGE = PORTAL + '/d/' + DATASET
ENDPOINT = PORTAL + '/resource/' + DATASET + '.json'
CATALOG = (PORTAL + '/api/catalog/v1?search_context=data.lacity.org&domains=data.lacity.org'
           '&q=building+permits&only=datasets&limit=75')
# Dictionary checks only. No other field can be selected in a record query.
INDEX = {'pcis_permit': 'Text', 'cofo_number': 'Number', 'cofo_issue_date': 'Calendar date',
         'address_start': 'Number', 'address_end': 'Number', 'address_fraction_start': 'Text',
         'address_fraction_end': 'Text', 'street_direction': 'Text', 'street_name': 'Text',
         'street_suffix': 'Text', 'unit_range_start': 'Text', 'unit_range_end': 'Text',
         'applicant_first_name': 'Text', 'applicant_last_name': 'Text',
         'applicant_business_name': 'Text', 'contractors_business_name': 'Text'}


def _check(ok, code):
    if not ok:
        raise ValueError('LA_OCCUPANCY_' + code)


def _verified(receipt, body, url, limit):
    _check(isinstance(receipt, dict) and receipt.get('url') == url and receipt.get('status') == 200,
           'HTTP_SCOPE')
    _check(isinstance(body, bytes) and 0 < len(body) <= limit and len(body) == receipt.get('bytes')
           and _hash(body) == receipt.get('rawHash'), 'RESPONSE_HASH')
    _instant(receipt.get('observedAt'))
    return _json(body)


def occupancy_source(receipt, body):
    """Propose a candidate. A real archived discoveryRecordId is still required."""
    directory = _verified(receipt, body, CATALOG, 8_000_000)
    _check(isinstance(directory, dict) and isinstance(directory.get('results'), list), 'DIRECTORY')
    hits = [(i, item) for i, item in enumerate(directory['results'])
            if isinstance(item, dict) and item.get('permalink') == PAGE]
    _check(len(hits) == 1, 'DATASET')
    i, item = hits[0]
    table = item.get('resource')
    _check(isinstance(table, dict) and table.get('id') == DATASET and table.get('name') == NAME
           and table.get('type') == 'dataset' and table.get('attribution') == 'LADBS'
           and table.get('provenance') == 'official', 'PUBLISHER')
    names, types, descriptions = (table.get('columns_' + k) for k in ('field_name', 'datatype', 'description'))
    _check(all(isinstance(a, list) for a in (names, types, descriptions))
           and all(isinstance(x, str) for x in names)
           and len(set(names)) == len(names) == len(types) == len(descriptions), 'DICTIONARY')
    fields = dict(zip(names, types))
    _check(all(fields.get(k) == v for k, v in INDEX.items()), 'FIELD_DRIFT')
    semantics = descriptions[names.index('pcis_permit')]
    _check(isinstance(semantics, str) and 'this same number becomes the Permit Number' in semantics,
           'PERMIT_NUMBER_SEMANTICS')
    _check(_instant(table.get('data_updated_at')) <= _instant(receipt['observedAt']), 'TIME')
    return {
        'recipeVersion': VERSION, 'regionKey': REGION, 'regionId': 11, 'purpose': 'IDENTITY',
        'scope': 'REGION_CHANNEL', 'sourceKind': 'IDENTITY', 'channelKey': 'permit_detail_documents',
        'providerPlatform': 'SOCRATA', 'accessMethod': 'PUBLIC_AGGREGATE_COUNT_ONLY',
        'name': NAME, 'datasetId': DATASET, 'entryUrl': PAGE, 'endpoint': ENDPOINT,
        'publisherGroup': 'publisher:data.lacity.org', 'publisher': 'LADBS',
        'originalPublisherSourceKey': LA, 'parentSourceKey': LA, 'independentOfParent': False,
        'permissionUrl': PORTAL + '/terms-of-use', 'permission': 'REVIEW_REQUIRED',
        'status': 'DISCOVERED', 'verification': 'UNVERIFIED', 'sampleReadable': False,
        'activationAllowed': False, 'earlyLeadReady': False, 'outreachAuthorized': False,
        'metadata': {'url': CATALOG, 'selector': '$.results[' + str(i) + '].resource',
                     'observedAt': receipt['observedAt'], 'rawHash': receipt['rawHash'],
                     'dataUpdatedAt': table['data_updated_at'], 'index': dict(INDEX),
                     'columnsHash': _hash(_json_bytes(sorted(fields.items())))},
        'query': {'sourceId': 332, 'sourceVersion': 2, 'from': 'permit_nbr', 'to': 'pcis_permit',
                  'select': 'count(*) as records', 'maxNumbers': 25, 'dateCutoff': None},
    }


def count_url(packet):
    """Private. Restrict a request to the exact complete, immutable 332 v2 candidate cohort."""
    source, region = packet['source'], packet['region']
    _check(region.get('key') == REGION and region.get('id') == 11 and source.get('key') == LA
           and source.get('id') == 332 and source.get('version') == 2 and source.get('endpoint') == APPLICATION
           and source.get('permission') == 'PUBLIC_READ' and source.get('status') in ('ACTIVE', 'VERIFIED')
           and packet['scan'].get('allPagesComplete') is True, 'SOURCE')
    _check(1 <= len(packet['candidates']) <= 25, 'BOUND')
    rows = {r['recordId']: r for r in packet['records']}
    _check(len(rows) == len(packet['records']), 'DUPLICATE_RECORD')
    numbers = set()
    for candidate in packet['candidates']:
        number = candidate.get('recordId')
        _check(isinstance(number, str) and re.fullmatch(r'[0-9]{5}-[0-9]{5}-[0-9]{5}', number)
               and number in rows and number not in numbers, 'NUMBER')
        row = rows[number]
        raw, ref = row['rawPayload'], row['provenance']
        _check(row['rowCanonicalHash'] == _hash(_json_bytes(raw)) and raw.get('permit_nbr') == number
               and raw.get('primary_address') == candidate['address'] and candidate['address']
               and raw['submitted_date'][:10] == candidate['appliedOn'] == row['appliedOn']
               and ref == candidate['provenance'] and ref['sourceId'] == 332 and ref['sourceVersion'] == 2
               and ref['sourceKey'] == LA and ref['regionKey'] == REGION and ref['permission'] == 'PUBLIC_READ'
               and re.fullmatch('sha256:[a-f0-9]{64}', ref['rawHash']), 'PARENT_MISMATCH')
        numbers.add(number)
    where = 'pcis_permit in (' + ','.join("'" + n + "'" for n in sorted(numbers)) + ')'
    return ENDPOINT + '?' + urlencode({'$select': 'count(*) as records', '$where': where})


def review_count(packet, receipt, body):
    """Safe aggregate. Neither 0 nor a positive total identifies a specific tenant."""
    url = count_url(packet)
    result = _verified(receipt, body, url, 1024)
    _check(isinstance(result, list) and len(result) == 1 and isinstance(result[0], dict)
           and set(result[0]) == {'records'} and isinstance(result[0]['records'], str)
           and re.fullmatch('0|[1-9][0-9]{0,17}', result[0]['records']), 'COUNT_ONLY')
    return {'recipeVersion': VERSION, 'datasetId': DATASET, 'targetCount': len(packet['candidates']),
            'certificateRows': int(result[0]['records']), 'scope': 'EXACT_PERMIT_NUMBERS_AGGREGATE_ONLY',
            'rawHash': receipt['rawHash'], 'queryHash': _hash(url.encode()), 'observedAt': receipt['observedAt'],
            'canBind': False, 'primaryDetail': 'NOT_RUN', 'contacts': 'NOT_RUN', 'attachments': 'NOT_RUN'}
