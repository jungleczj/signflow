"""Chicago initial-application storefront review, not purchase probability.

Issuance does not mean completed construction or supplier selection. A sign
match is scored downstream and is never an exclusion in this source review.
"""
from datetime import date
import re

SHOP=r'(?:restaurant|coffee shop|cafe|retail(?: store| space)?|bakery|salon|deli)'
FLOOR=re.compile(r'\b(?:first[- ]floor|ground[- ]floor|1st[- ]floor)\b',re.I)
ALTERATION=re.compile(r'\b(?:alterations?|renovat\w*|remodel\w*|conversion|convert\w*|build[- ]?out|fit[- ]?out)\b',re.I)
NEW_TENANT=re.compile(r'\bnew\s+'+SHOP+r'\s+tenant\b|\b(?:convert\w*|conversion).{0,90}\bto (?:a |an )?(?:new )?'+SHOP+r'\b',re.I)
STOREFRONT=re.compile(r'\b(?:replace\w*|replacement of|install\w*|new)\s+(?:(?:existing|retail|glass|aluminum)\s+){0,2}storefront\b',re.I)
NONSHOP_TARGET=re.compile(r'\b(?:convert\w*|conversion).{0,90}\bto (?:a |an )?(?:new )?(?:office|dwelling|residential|storage|warehouse)\b',re.I)


def review_storefront_application(row,since:date,through:date):
    if not re.fullmatch(r'1\d{8}',str(row.get('permit_',''))) or row.get('permit_type')!='PERMIT - RENOVATION/ALTERATION':return None
    if row.get('permit_status')!='ACTIVE':return None
    value=row.get('application_start_date')
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?',value):return None
    try:applied=date.fromisoformat(value[:10])
    except ValueError:return None
    if not since<=applied<through:return None
    if not all(str(row.get(k) or '').strip() for k in ('street_number','street_name')):return None
    scope=str(row.get('work_description') or '')
    scope=re.sub(r'\bno new\s+(?:'+SHOP+r'\s+tenant|storefront)\b','',scope,flags=re.I)
    if not FLOOR.search(scope) or not ALTERATION.search(scope) or NONSHOP_TARGET.search(scope):return None
    if not re.search(r'\b'+SHOP+r'\b',scope,re.I):return None
    replacement=bool(STOREFRONT.search(scope))
    if not replacement and not NEW_TENANT.search(scope):return None
    kind='coffee shop' if re.search(r'coffee shop|cafe',scope,re.I) else 'restaurant' if re.search(r'\brestaurant\b',scope,re.I) else 'retail store'
    return {'appliedOn':applied.isoformat(),'dateSemantics':'SOURCE_APPLICATION_START_DAY',
        'plannedUse':f'{kind.capitalize()} storefront replacement' if replacement else f'New {kind} tenant interior renovation',
        'publicScope':f'Replacement of a first-floor {kind} storefront.' if replacement else f'First-floor interior alteration for a new {kind} tenant.',
        'signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','buyerAuthority':'UNKNOWN',
        'ruleVersion':'chicago-initial-storefront-v1'}
