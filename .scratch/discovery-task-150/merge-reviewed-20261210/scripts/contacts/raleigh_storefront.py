"""Reviewed Raleigh Building_Permits fields; candidate assessment only.

applieddate is the publisher's UTC epoch-millisecond Applied Date. Description
has a 100-character capacity. This module neither supplies missing text nor
asserts permit completeness, signage obligations, merchant identity or buyers.
"""
from datetime import datetime, timezone
import math
import re


ACTIVE = {'Submitted', 'Submitted - Online', 'In Review', 'Issued', 'Ready for Issuance'}
SHOP = re.compile(r'\b(?:restaurant|caf[eé]|coffee shop|retail (?:store|shop)|salon|bakery)\b', re.I)
FIRST_FITOUT = re.compile(r'\b(?:interior completion|initial (?:tenant )?(?:build[- ]?out|fit[- ]?out))\b', re.I)
VACANT_SHELL = re.compile(r'\bvacant shell\b', re.I)


def review_storefront_application(row, since, through):
    if (row.get('permittypemapped') != 'Building'
            or row.get('permitclassmapped') != 'Non-Residential'
            or not re.fullmatch(r'BLDNR-\d{6}-\d{4}', str(row.get('permitnum', '')))
            or row.get('statuscurrent') not in ACTIVE
            or row.get('coissueddate') not in (None, '')
            or not str(row.get('originaladdress1') or '').strip()):
        return None
    value = row.get('applieddate')
    if (isinstance(value, bool) or not isinstance(value, (int, float))
            or not math.isfinite(value) or value < 10_000_000_000):
        return None
    try:
        applied = datetime.fromtimestamp(value / 1000, timezone.utc).date()
    except (ValueError, OverflowError, OSError):
        return None
    if not since <= applied < through:
        return None
    scope = str(row.get('description') or '')
    if not (SHOP.search(scope) and FIRST_FITOUT.search(scope) and VACANT_SHELL.search(scope)):
        return None
    brand = None
    prefix = re.match(r"^([A-Za-z][A-Za-z0-9 &'’.-]{1,70}?)\s+-\s+Interior completion\b", scope, re.I)
    if prefix:
        brand = prefix.group(1).strip()
    return {
        'sourceRecordId': row['permitnum'],
        'appliedOn': applied.isoformat(),
        'dateSemantics': 'SOURCE_APPLIED_DATE_UTC',
        'plannedUse': 'First tenant storefront interior completion in vacant shell',
        'sourcedBusinessName': brand,
        'identityStatus': 'UNVERIFIED',
        'scopePotentiallyTruncated': len(scope) >= 100,
        'qualification': 'CANDIDATE_REQUIRES_IDENTITY_AND_SIGN_REVIEW',
        'signageNeed': 'UNKNOWN',
        'supplierSelection': 'UNKNOWN',
        'buyerAuthority': 'UNKNOWN',
        'ruleVersion': 'raleigh-first-tenant-fitout-v1',
    }


def is_sign_record(row):
    kind = str(row.get('permittype') or '').strip().upper()
    work = str(row.get('workclass') or '').strip().upper()
    return (kind == 'SIGN'
            or (kind in {'DSLC - ZONING PERMIT', 'ZONING'} and work == 'SIGN PERMIT')
            or (kind == 'ELECTRICAL' and work == 'SIGN WORK'))
