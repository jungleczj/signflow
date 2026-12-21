"""Conservative DOB NOW source semantics, not a procurement probability.

Initial filing day determines recency. Construction approval/issuance and sign
work are separate facts; neither deletes a current storefront automatically.
"""
from datetime import date
import re

SHOP = r'(?:restaurant|coffee shop|cafe|retail(?: (?:store|space))?|bakery|salon|deli)'
RENOVATION = re.compile(r'\b(?:renovat\w*|remodel\w*|interior alteration\w*|interior build[- ]?out|fit[- ]?out|convert\w*|conversion|change of use)\b', re.I)
NEW_USE = re.compile(r'\bnew\s+(?:a |an )?' + SHOP + r'\b|\b(?:convert\w*|conversion|change of use).{0,140}\bto (?:a |an )?' + SHOP + r'\b', re.I)
STOREFRONT_WORK = re.compile(r'\b(?:replacement of|replace|replacing|install|installing|new)\s+(?:(?:existing|new|retail|glass|aluminum)\s+){0,2}storefront\b', re.I)
NONSHOP_TARGET = re.compile(r'\b(?:convert\w*|conversion|change of use).{0,120}\bto (?:a |an )?(?:office|apartment|dwelling|residential|storage|warehouse)\b', re.I)
ACTIVE = {'Approved', 'Permit Entire', 'Permit Issued', 'Plan Examiner Review', 'Pending Plan Examiner Assignment', 'Objections', 'Chief Plan Examiner/ Assistant Chief Plan Examiner Review', 'Pending CPE/ACPE Assignment', 'Prof Cert QA Review', 'Pending Prof Cert QA Assignment', 'Pending Zoning Plan Examiner Assignment', 'Zoning Plan Examiner Review', 'SO Plan Examiner Review', 'Pending SO PE Assignment'}


def review_storefront_application(row, since: date, through: date):
    if not re.fullmatch(r'[BMXQS]\d{8}-I1', str(row.get('job_filing_number', ''))):
        return None
    if row.get('job_type') not in ('Alteration', 'Alteration CO') or row.get('general_construction_work_type_') != 'YES':
        return None
    raw_date = row.get('filing_date')
    if not isinstance(raw_date, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?', raw_date):
        return None
    try:
        applied = date.fromisoformat(raw_date[:10])
    except ValueError:
        return None
    if not since <= applied < through or row.get('filing_status') not in ACTIVE or row.get('signoff_date'):
        return None
    floor = str(row.get('work_on_floor') or '')
    if not re.search(r'\bground floor\b|\b(?:floor number\(s\)|floor)\s*0*1\b|\bfirst floor\b', floor, re.I):
        return None
    scope = str(row.get('job_description') or '')
    # Negative mentions are not positive work evidence. A new restaurant can
    # legitimately retain its predecessor's occupancy class ("no use change").
    scope = re.sub(r'\bno new\s+(?:' + SHOP + r'|storefront)\b', '', scope, flags=re.I)
    if NONSHOP_TARGET.search(scope) or not re.search(r'\b' + SHOP + r'\b', scope, re.I):
        return None
    storefront = bool(STOREFRONT_WORK.search(scope))
    if not storefront and not (NEW_USE.search(scope) and RENOVATION.search(scope)):
        return None
    if not all(isinstance(row.get(key), str) and row[key].strip() for key in ('house_no', 'street_name', 'borough')):
        return None
    kind = 'coffee shop' if re.search(r'coffee shop|cafe', scope, re.I) else 'restaurant' if re.search('restaurant', scope, re.I) else 'deli' if re.search(r'\bdeli\b', scope, re.I) else 'retail store'
    return {
        'appliedOn': applied.isoformat(), 'dateSemantics': 'SOURCE_INITIAL_FILING_DAY',
        'plannedUse': ('Retail storefront replacement' if kind == 'retail store' else f'{kind.capitalize()} storefront replacement') if storefront else f'New {kind} tenant interior renovation',
        'publicScope': f'Replacement of a {kind} storefront.' if storefront else f'Interior renovation or conversion for a new {kind} tenant.',
        'signageNeed': 'UNKNOWN', 'supplierSelection': 'UNKNOWN', 'buyerAuthority': 'UNKNOWN',
        'ruleVersion': 'nyc-initial-storefront-v2',
    }
