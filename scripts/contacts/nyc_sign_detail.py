"""Verify bounded NYC sign-scope matches without treating a shared BIN as a tenant match."""

from datetime import date, datetime
from urllib.parse import urlencode

from discovery_archive_packet import _json
from primary_backfill import normalize
from review_permit_cohort import NY, NY_BIS, NY_SIG, SITES, _criteria, checks_for, require


FIELDS = {
    NY_SIG: ('bin__', 'job__', 'doc__', 'borough', 'house__', 'street_name', 'job_status',
             'pre_filing_date', 'dobrundate'),
    NY_BIS: ('bin__', 'job__', 'doc__', 'borough', 'house__', 'street_name', 'job_type', 'job_status',
             'pre__filing_date', 'dobrundate'),
    NY: ('bin', 'job_filing_number', 'borough', 'house_no', 'street_name', 'filing_status',
         'filing_date', 'work_on_floor', 'apt_condo_no_s', 'sign'),
}
FILING_FIELD = {NY_SIG: 'pre_filing_date', NY_BIS: 'pre__filing_date', NY: 'filing_date'}
BOROUGH_CODES = {'1': 'Manhattan', '2': 'Bronx', '3': 'Brooklyn', '4': 'Queens', '5': 'Staten Island'}


def detail_requests(rows, matched_groups):
    requests = []
    for source, keys, _, predicate in checks_for(NY, rows):
        grouped = matched_groups[source]
        require(isinstance(grouped, list), 'DETAIL_GROUPS')
        key, = keys
        if not grouped:
            continue
        ids = _criteria(grouped, key, r'[0-9]{7}')
        group_bins = {row[key] for row in grouped}
        require(len(group_bins) == len(grouped) and group_bins <= {row['bin'] for row in rows}, 'DETAIL_BINS')
        require(all(str(item.get('records', '')).isdigit() for item in grouped), 'DETAIL_COUNT')
        counts = {item[key]: int(item['records']) for item in grouped}
        total = sum(counts.values())
        require(all(0 < count <= 50 for count in counts.values()) and 0 < total <= 50, 'DETAIL_LIMIT')
        query = urlencode({'$select': ','.join(FIELDS[source]), '$where': predicate + f' AND {key} in {ids}',
                           '$limit': total + 1})
        requests.append((source, SITES[source][0] + '?' + query, counts))
    return requests


def filing_day(value, source):
    if not isinstance(value, str):
        return None
    try:
        if source == NY_BIS:
            return datetime.strptime(value, '%m/%d/%Y').date()
        return datetime.fromisoformat(value).date()
    except ValueError:
        return None


def address_match(row, candidate, source):
    borough = row.get('borough')
    parts = (row.get('house_no' if source == NY else 'house__'), row.get('street_name'),
             BOROUGH_CODES.get(borough, borough))
    original = tuple(candidate.get(field) for field in ('house_no', 'street_name', 'borough'))
    if not all(isinstance(value, str) and value.strip() for value in parts + original):
        return 'UNAVAILABLE'
    if tuple(normalize(value) for value in parts) == tuple(normalize(value) for value in original):
        return 'STREET_AND_BOROUGH_MATCH'
    return 'STREET_OR_BOROUGH_DIFFERS'


def classify_details(body, source, counts, applications):
    records = _json(body)
    key = FIELDS[source][0]
    require(isinstance(records, list) and len(records) == sum(counts.values()), 'DETAIL_CARDINALITY')
    keys = set()
    observed = dict.fromkeys(counts, 0)
    result = []
    for index, row in enumerate(records):
        require(isinstance(row, dict) and set(row) <= set(FIELDS[source]) and row.get(key) in counts,
                'DETAIL_ROW_SCOPE')
        record_key = (row.get('job_filing_number'),) if source == NY else (row.get('job__'), row.get('doc__'))
        require(all(isinstance(value, str) and value.strip() for value in record_key) and record_key not in keys,
                'DETAIL_ROW_ID')
        keys.add(record_key)
        observed[row[key]] += 1
        filed = filing_day(row.get(FILING_FIELD[source]),source)
        for candidate in applications:
            if candidate['bin'] != row[key]:
                continue
            applied = date.fromisoformat(candidate['filing_date'][:10])
            tenancy = 'HISTORY_OVER_ONE_YEAR_BEFORE_RENOVATION' if filed and (applied-filed).days > 365 else 'SAME_BUILDING_TENANCY_UNPROVEN'
            result.append(dict(applicationRecordId=candidate['job_filing_number'], sourceRecordKey=record_key,
                               rowSelector=f'$[{index}]', filedOn=filed.isoformat() if filed else None,
                               sourceJobType=row.get('job_type'), addressMatch=address_match(row,candidate,source),
                               scope=tenancy, sameStoreConfirmed=False,
                               supplierSelection='UNKNOWN'))
    require(observed == counts, 'DETAIL_COUNT_DRIFT')
    return result
