"""PRIVATE fixed Occupational Business Licenses fields; no IO or promotion.

A published business name/phone proves what the license records, not this
renovation's tenant or a buyer. Historical start dates are preserved without a
30-day cutoff. Caller binds exact bytes/UTC/URL/hash/permission and checks the
current tenant independently. ownername never supplies phone ownership.
"""
from datetime import date
import re

RULE_VERSION = 'nola-occupational-license-fields-v1'
DATASET_ID = 'hjcd-grvu'


def _text(value):
    return value.strip() if isinstance(value, str) and value.strip().upper() not in ('', '-', 'N/A', 'NA', 'UNKNOWN', 'NULL', 'NONE') else None


def _norm(value):
    return re.sub(r'[^A-Z0-9]', '', (value or '').upper())


def parse_nola_license(row, *, target_address, target_unit):
    if not isinstance(row, dict):
        raise ValueError('NOLA_LICENSE_ROW_INVALID')
    identity = _text(row.get('businesslicensenumber'))
    if not identity or len(identity) > 100:
        raise ValueError('NOLA_LICENSE_ID_REQUIRED')
    if not isinstance(target_address, str) or not _norm(target_address) or target_unit is not None and not isinstance(target_unit, str):
        raise ValueError('NOLA_LICENSE_TARGET_INVALID')
    business = _text(row.get('businessname'))
    address = _text(row.get('address'))
    suite = _text(row.get('suite'))
    site = 'ADDRESS_MISMATCH'
    # The permit's explicit city suffix is not part of this dataset's address
    # column. Do not remove unit information or silently equate abbreviations.
    street = re.sub(r',\s*New Orleans\s*$', '', target_address, flags=re.I)
    if address and _norm(address) in (_norm(target_address), _norm(street)):
        if target_unit and suite and _norm(target_unit) != _norm(suite):
            site = 'UNIT_CONFLICT'
        elif target_unit and suite:
            site = 'ADDRESS_AND_UNIT_MATCH'
        else:
            site = 'ADDRESS_MATCH_UNIT_NOT_PROVEN'
    start = _text(row.get('businessstartdate')); started = None
    if start and re.fullmatch(r'\d{4}-\d{2}-\d{2}(?:T00:00:00(?:\.000)?)?', start):
        try:
            started = date.fromisoformat(start[:10]).isoformat()
        except ValueError:
            pass
    selectors = {'businessSubject': '$.businessname', 'recordedOwnerName': '$.ownername',
                 'businessStartedOn': '$.businessstartdate', 'address': '$.address', 'suite': '$.suite'}
    phone = _text(row.get('phonenumber'))
    valid = phone and re.fullmatch(r'[+()0-9 .xX#-]{7,40}', phone) and 7 <= len(re.sub(r'\D', '', phone)) <= 18 and len(set(re.sub(r'\D', '', phone))) > 1
    contacts = []
    if business and valid and site in ('ADDRESS_AND_UNIT_MATCH', 'ADDRESS_MATCH_UNIT_NOT_PROVEN'):
        contacts.append({'role': 'BUSINESS_SUBJECT', 'businessName': business, 'channel': 'PHONE',
                         'contactValue': phone, 'fieldSelector': '$.phonenumber',
                         'verificationMethod': 'EXTERNAL_MULTISOURCE', 'publicationStatus': 'CANDIDATE_NOT_VERIFIED',
                         'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
                         'whatsappStatus': 'NOT_RUN', 'linkedinStatus': 'NOT_RUN', 'suppressionStatus': 'UNASSESSED'})
    return {'ruleVersion': RULE_VERSION, 'datasetId': DATASET_ID, 'sourceRecordId': identity,
            'businessSubject': {'role': 'BUSINESS_SUBJECT', 'name': business},
            'recordedOwnerName': _text(row.get('ownername')), 'recordedOwnerRole': 'SOURCE_LICENSE_OWNERNAME_ONLY',
            'businessStartedOn': started, 'businessStartSourceText': start,
            'address': address, 'suite': suite, 'siteMatch': site, 'fieldSelectors': selectors,
            'currentRenovationTenant': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN', 'reachability': 'UNKNOWN',
            'supplierSelection': 'UNKNOWN', 'contactCandidates': contacts, 'confidenceCalculated': False,
            'independentContactSourcesChecked': 0, 'publicationStatus': 'CANDIDATE_NOT_VERIFIED'}
