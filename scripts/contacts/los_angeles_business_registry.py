"""Private LA 6rrh-rzua location candidates, never tenant/contact proof.

The caller owns pagination and immutable source provenance. NOT_FOUND only
describes supplied rows. Never print the private candidates: business/DBA may
contain personal names. This module makes no requests, writes or contact guesses.
"""
from collections import Counter
from datetime import date, datetime, timezone
import json
import re

from los_angeles_storefront import permit_address

RULE_VERSION = 'la-business-registry-location-candidate-v1'
WORDS = {'NORTH': 'N', 'SOUTH': 'S', 'EAST': 'E', 'WEST': 'W',
         'NORTHEAST': 'NE', 'NORTHWEST': 'NW', 'SOUTHEAST': 'SE', 'SOUTHWEST': 'SW',
         'STREET': 'ST', 'BOULEVARD': 'BLVD', 'AVENUE': 'AVE', 'ROAD': 'RD',
         'DRIVE': 'DR', 'LANE': 'LN', 'COURT': 'CT'}


def _text(value):
    return value.strip() if isinstance(value, str) else ''


def _unit(value):
    return re.sub(r'^(?:UNIT|SUITE|STE|#)\s*', '', _text(value).upper()).strip() or None


def _address(value):
    value = re.sub(r'\s+', ' ', _text(value).upper().replace('.', ' ')).strip()
    split = permit_address(value)
    match = re.fullmatch(r'(\d+[A-Z]?(?: 1/2)?)\s+(.+)', split['streetAddress'])
    key = (match[1], tuple(WORDS.get(word, word) for word in match[2].split())) if match else None
    return key, _unit(split['unit']), split['streetAddress']


def _zip(value):
    value = _text(value)
    return value[:5] if re.fullmatch(r'\d{5}(?:-?\d{4})?', value) else None


def _city(value):
    return re.sub(r'\s+', ' ', _text(value).upper()).strip()


def _day(value):
    value = _text(value)
    try:
        if re.fullmatch(r'\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|\+00:00)?)?', value):
            return date.fromisoformat(value[:10])
        if re.fullmatch(r'\d{1,2}/\d{1,2}/\d{4}', value):
            month, day, year = map(int, value.split('/'))
            return date(year, month, day)
    except ValueError:
        pass
    return None


def _industry(target, code):
    label = _text(target.get('industryLabel')).lower()
    code = _text(code)
    if not re.fullmatch(r'\d{2,6}', code) or code.startswith('00'):
        return 'UNKNOWN'
    prefixes = (('722',) if any(word in label for word in ('restaurant', 'coffee', 'cafe')) else
                ('3118', '4452', '722') if 'bakery' in label else
                ('44', '45') if 'retail' in label else
                ('81211',) if any(word in label for word in ('barber', 'salon')) else ())
    return ('SUPPORTS' if code.startswith(prefixes) else 'CONFLICT') if prefixes else 'UNKNOWN'


def review_registry_candidates(target, rows, as_of):
    """Return PRIVATE candidates and actual lookup status over provided rows.

    FOUND does not certify identity or this project's current tenant. Publication
    and unique highest-confidence multisource selection are separate contracts.
    """
    if not isinstance(target, dict) or not isinstance(rows, list):
        raise ValueError('REGISTRY_REVIEW_INPUT_INVALID')
    if isinstance(as_of, datetime):
        as_of = as_of.astimezone(timezone.utc).date() if as_of.tzinfo else None
    elif isinstance(as_of, str):
        as_of = _day(as_of)
    if type(as_of) is not date:
        raise ValueError('REGISTRY_AS_OF_INVALID')
    unique = {}
    for row in rows:
        if not isinstance(row, dict) or not _text(row.get('location_account')):
            raise ValueError('REGISTRY_ACCOUNT_REQUIRED')
        account = row['location_account'].strip()
        encoded = json.dumps(row, sort_keys=True, separators=(',', ':'))
        if account in unique and unique[account][0] != encoded:
            raise ValueError('REGISTRY_ACCOUNT_CONFLICT')
        unique[account] = (encoded, row)
    result = {'ruleVersion': RULE_VERSION, 'outcome': 'NOT_FOUND', 'coverageScope': 'PROVIDED_ROWS_ONLY',
              'candidateCount': 0, 'candidates': [], 'rejectedCandidates': [], 'rejectionCounts': {},
              'currentTenant': 'UNKNOWN', 'identity': 'UNKNOWN', 'buyer': 'UNKNOWN',
              'canBind': False, 'contactCount': 0, 'inputRows': len(rows), 'uniqueAccounts': len(unique)}
    key, parsed_unit, _ = _address(target.get('address'))
    explicit_unit = _unit(target.get('unit'))
    target_zip, target_city = _zip(target.get('postalCode')), _city(target.get('city'))
    if (not key or not target_zip or not target_city or target.get('stateCode') != 'CA'
            or (explicit_unit and parsed_unit and explicit_unit != parsed_unit)):
        result.update(outcome='AMBIGUOUS', reason='TARGET_LOCATION_UNRESOLVED')
        return result
    target_unit = explicit_unit or parsed_unit
    applied = _day(target.get('appliedOn'))
    rejected = Counter()
    for account, (_, row) in sorted(unique.items()):
        source_key, source_unit, street = _address(row.get('street_address'))
        if source_key != key:
            rejected['DIFFERENT_STREET'] += 1
            continue
        source_zip, source_city = _zip(row.get('zip_code')), _city(row.get('city'))
        if source_zip and source_zip != target_zip:
            rejected['DIFFERENT_ZIP'] += 1
            continue
        if source_city and source_city != target_city:
            rejected['DIFFERENT_CITY'] += 1
            continue
        if source_unit and target_unit and source_unit != target_unit:
            rejected['DIFFERENT_UNIT'] += 1
            continue
        cautions = ['PUBLISHED_REGISTRY_NOT_CURRENT_TENANCY_PROOF']
        if not source_zip: cautions.append('SOURCE_ZIP_UNKNOWN')
        if not source_city: cautions.append('SOURCE_CITY_UNKNOWN')
        if source_unit != target_unit: cautions.append('UNIT_MISSING_ON_ONE_SIDE')
        end_raw = _text(row.get('location_end_date')); end = _day(end_raw)
        start = _day(row.get('location_start_date'))
        if end_raw and end is None: cautions.append('END_DATE_UNPARSEABLE')
        if start and applied and start < applied: cautions.append('REGISTRATION_PREDATES_APPLICATION')
        if start and start > as_of: cautions.append('REGISTRATION_START_AFTER_AS_OF')
        candidate = {'sourceRecordId': account, 'businessName': _text(row.get('business_name')) or None,
                     'dbaName': _text(row.get('dba_name')) or None, 'streetAddress': street,
                     'unit': source_unit, 'city': source_city or None, 'postalCode': source_zip,
                     'naics': _text(row.get('naics')) or None, 'industryAssessment': _industry(target, row.get('naics')),
                     'locationStartDate': row.get('location_start_date'), 'locationEndDate': row.get('location_end_date'),
                     'locationMatch': 'AMBIGUOUS' if any(c in cautions for c in ('SOURCE_ZIP_UNKNOWN', 'SOURCE_CITY_UNKNOWN', 'UNIT_MISSING_ON_ONE_SIDE', 'END_DATE_UNPARSEABLE', 'REGISTRATION_START_AFTER_AS_OF')) else 'EXACT',
                     'currentTenant': 'UNKNOWN', 'identity': 'UNKNOWN', 'buyer': 'UNKNOWN', 'cautions': cautions}
        reason = 'LOCATION_ENDED' if end and end < as_of else 'INDUSTRY_CONFLICT' if candidate['industryAssessment'] == 'CONFLICT' else None
        if reason:
            rejected[reason] += 1
            result['rejectedCandidates'].append({**candidate, 'rejectionReason': reason})
        else:
            result['candidates'].append(candidate)
    candidates = result['candidates']; result['candidateCount'] = len(candidates)
    result['rejectionCounts'] = dict(sorted(rejected.items()))
    if len(candidates) == 1 and candidates[0]['locationMatch'] == 'EXACT':
        result['outcome'] = 'FOUND'
    elif candidates or rejected['INDUSTRY_CONFLICT']:
        result['outcome'] = 'AMBIGUOUS'
    return result
