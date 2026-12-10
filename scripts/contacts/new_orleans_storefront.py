"""New Orleans renovation applications: actual proposed customer-facing use.

Application submitted is a nominal source date. Issuance and observation cannot
refresh it. This dataset's advertised construction types do not establish a
complete sign-application search; no-match or supplier claims are made here.
"""
from datetime import date
import re

SHOP = r'(?:coffee\s+shop|caf[eé]|restaurant|retail(?:\s+(?:gift\s+)?shop|\s+store|\s+use)?|salon|bakery|barber\s+shop)'
WORK = re.compile(r'\b(?:renovation|renovations|remodel|conversion|convert|fit[- ]out|tenant improvements?)\b', re.I)
DESTINATION = re.compile(r'\b(?:renovation|conversion|convert(?:ing|ed)?|change of use)\b[^.;]{0,220}\b(?:into|to)\s+(?:(?:an?|new|artisan|commercial|existing)\s+){0,4}(?:kitchen and\s+)?'+SHOP+r'\b', re.I)
ACCOMMODATE = re.compile(r'\brenovation of existing\b[^.;]{0,100}\bto accommodate\s+(?:an?\s+)?[^.;]{0,80}\b'+SHOP+r'\b', re.I)
CONVERT_RETAIL = re.compile(r'\b(?:conversion|convert(?:ing|ed)?)\b[^.;]{0,150}\b(?:into|to)\b[^.;]{0,100}\bretail\b', re.I)
NEW_TENANT = re.compile(r'\b(?:new tenant|first[- ]time tenant)\b[^.;]{0,100}\b'+SHOP+r'\b', re.I)
NONSHOP_TARGET = re.compile(r'\b(?:convert(?:ed|ing)?|conversion|change of use)\b[^.;]{0,140}\b(?:to|into)\s+(?:an?\s+)?(?:office|warehouse|residential|dwelling|storage)\b', re.I)
NEGATED = re.compile(r'\b(?:no|not|without)\s+(?:a\s+)?(?:conversion|change of use|convert(?:ed|ing)?|into|to)\b', re.I)
ACTIVE = {'Application Submitted', 'Application Review', 'Zoning Review', 'Plan Review',
          'Permit Approved', 'Permit Issued', 'Sub-Permits Issued'}


def review_storefront_application(row, since: date, through: date):
    if not re.fullmatch(r'[0-9]{1,12}', str(row.get('prmtid', ''))):
        return None
    if (row.get('class') != 'Building' or row.get('landuse') != 'Business Use'
            or not str(row.get('type', '')).startswith('Renovation')
            or row.get('currentstatus') not in ACTIVE
            or row.get('isclosed') != 'False' or row.get('isdeleted') != 'False'
            or not str(row.get('address') or '').strip()):
        return None
    value = row.get('application_submitted')
    if not isinstance(value, str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?', value):
        return None
    try:
        applied = date.fromisoformat(value[:10])
    except ValueError:
        return None
    if not since <= applied < through:
        return None
    scope = re.sub(r'\s+', ' ', str(row.get('descr') or ''))
    if (not WORK.search(scope) or NONSHOP_TARGET.search(scope) or NEGATED.search(scope)
            or re.search(r'\b(?:school|hospital|employee) cafeteria\b', scope, re.I)):
        return None
    match = DESTINATION.search(scope) or ACCOMMODATE.search(scope) or CONVERT_RETAIL.search(scope) or NEW_TENANT.search(scope)
    if not match:
        return None
    uses = list(re.finditer(r'\b'+SHOP+r'\b', match[0], re.I))
    target = uses[-1][0].lower()
    industry = ('Coffee shop' if target in ('coffee shop', 'cafe', 'café') else
                'Retail shop' if target.startswith('retail') else
                'Salon' if target == 'salon' else 'Bakery' if target == 'bakery' else
                'Barber shop' if target.startswith('barber') else 'Restaurant')
    return {'appliedOn': applied.isoformat(), 'dateSemantics': 'SOURCE_APPLICATION_SUBMITTED_DAY',
            'plannedUse': 'New '+industry.lower()+' tenant interior renovation',
            'industryLabel': industry, 'publicScope': 'Commercial renovation or conversion to a new customer-facing storefront use.',
            'sourcedBusinessName': None, 'signageNeed': 'UNKNOWN', 'supplierSelection': 'UNKNOWN',
            'buyerAuthority': 'UNKNOWN', 'ruleVersion': 'nola-submitted-storefront-v1'}
