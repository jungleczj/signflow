"""LA submitted applications: new storefront use, never buyer probability.

Source use labels alone cannot distinguish maintenance from a new tenant.
Dates are nominal submitted days; refresh/status/issue dates never substitute.
"""
from datetime import date
import re

SHOP=r'(?:restaurant|caf[eé]|coffee\s+shop|retail(?:\s+(?:store|shop))?|barber(?:\s+shop)?|salon|bakery|take[- ]?out(?:\s+restaurant)?)'
DESTINATION=re.compile(r'\b(?:change of use|convert|conversion|remodel).{0,140}\b(?:to|into) (?:an? |new )?'+SHOP+r'\b',re.I)
NEW_TENANT=re.compile(r'\b(?:first[- ]time|new tenant|vacant (?:tenant |commercial )?(?:space|shell)).{0,180}\b'+SHOP+r'\b|\btenant improvements?.{0,140}\bnew '+SHOP+r'\b',re.I)
NONSHOP_TARGET=re.compile(r'\b(?:change of use|convert|conversion).{0,160}\b(?:to|into) (?:an? )?(?:office|warehouse|residential|dwelling|storage)\b',re.I)
WORK=re.compile(r'\b(?:interior|tenant improvements?|alterations?|change of use|convert|conversion|remodel)\b',re.I)
ACTIVE={'submitted','pc assigned','pc in progress','corrections issued','verifications in progress',
        'quality review completed','pc info complete','pc approved','ready to issue',
        'permit issued','issued','submitted for quality review'}


def permit_address(value):
    """LA primary_address appends some suites without a UNIT marker.

    Split only after an explicit street suffix. Unknown layouts stay verbatim;
    never drop a trailing token simply because it resembles a suite number.
    """
    original=str(value or '').strip()
    match=re.fullmatch(r'(.+\b(?:ST|STREET|BLVD|BOULEVARD|AVE|AVENUE|RD|ROAD|DR|DRIVE|LN|LANE|WAY|CT|COURT))\s+(?:(?:UNIT|SUITE|STE)\s+|#\s*)?([A-Z0-9]+(?:-[A-Z0-9]+)?)',original,re.I)
    return {'streetAddress':match[1].strip() if match else original,'unit':match[2] if match else None}


def review_storefront_application(row,since:date,through:date):
    if not re.fullmatch(r'\d{5}-\d{5}-\d{5}',str(row.get('permit_nbr',''))):return None
    if row.get('permit_type')!='Bldg-Alter/Repair' or row.get('permit_sub_type')!='Commercial':return None
    if str(row.get('status_desc','')).strip().lower() not in ACTIVE or row.get('cofo_date'):return None
    value=row.get('submitted_date')
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?',value):return None
    try:applied=date.fromisoformat(value[:10])
    except ValueError:return None
    if not since<=applied<through or not str(row.get('primary_address') or '').strip():return None
    scope=str(row.get('work_desc') or '')
    if not WORK.search(scope) or NONSHOP_TARGET.search(scope) or re.search(r'\b(?:hospital|school|employee) cafeteria\b',scope,re.I):return None
    if not DESTINATION.search(scope) and not NEW_TENANT.search(scope):return None
    uses=list(re.finditer(r'\b'+SHOP+r'\b',scope,re.I))
    target=uses[-1][0].lower() if uses else ''
    industry=('Coffee shop' if target in ('cafe','café','coffee shop') else
              'Barber shop' if target.startswith('barber') else
              'Retail shop' if target.startswith('retail') else
              'Salon' if target=='salon' else 'Bakery' if target=='bakery' else 'Restaurant')
    return {'appliedOn':applied.isoformat(),'dateSemantics':'SOURCE_SUBMITTED_APPLICATION_DAY',
            'plannedUse':'New '+industry.lower()+' tenant interior renovation','industryLabel':industry,
            'publicScope':'Commercial interior tenant improvement or conversion to a new storefront use.',
            'sourcedBusinessName':None,'signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN',
            'buyerAuthority':'UNKNOWN','ruleVersion':'la-submitted-new-storefront-v1'}
