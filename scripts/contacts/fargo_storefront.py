"""Open commercial report: Filed is nominal, neither an update nor issue day."""
from datetime import date
import re

SHOP=r'(?:restaurant|coffee shop|cafe|retail(?: store| space)?|bakery|salon|deli)'
CUSTOMER_USE=r'(?:'+SHOP+r'|gym|fitness (?:center|club|facility)|basketball facility)'
def _review(row,since,through,version):
    identity=re.fullmatch(r'\d{4}-\d{4}-(REN|NEWC)',str(row.get('Project','')))
    if not identity:return None
    new_building=identity[1]=='NEWC'
    if version==1 and new_building:return None
    if row.get('Type')!=('New Building' if new_building else 'Remodel / Repair'):return None
    raw=row.get('Filed','')
    if not re.fullmatch(r'\d{2}/\d{2}/\d{2}',raw):return None
    try:month,day,year=map(int,raw.split('/'));applied=date(2000+year,month,day)
    except ValueError:return None
    if not since<=applied<through or not str(row.get('Address') or '').strip():return None
    review_denied=any(row.get(k)=='Denied' for k in ('Inspections','Planning','Engineering','Health','Fire'))
    if version==1 and review_denied:return None
    scope=str(row.get('Description') or '')
    if re.search(r'\b(?:dwelling|residential|apartment|warehouse)\b|\b(?:coffee shop|restaurant|retail store).{0,90}\b(?:for|to|into) (?:a )?new (?:mother|storage|laundry|office)',scope,re.I):return None
    if re.search(r'\b(?:convert\w*|conversion).{0,80}\b(?:to|into) (?:a |an )?(?:new )?(?:office|storage|laundry|residential)\b',scope,re.I):return None
    if new_building:
        affirmative=re.sub(r'\b(?:no |not (?:a |an )?)(?:new )?'+CUSTOMER_USE+r'(?:\s+(?:or|and)\s+(?:new )?'+CUSTOMER_USE+r')*','',scope,flags=re.I)
        if not re.search(r'\b'+CUSTOMER_USE+r'\b',affirmative,re.I) or not re.search(r'\b(?:new|build\w*|construct\w*)\b',affirmative,re.I):return None
    else:
        if not re.search(r'\b(?:interior |tenant )?(?:renovat\w*|remodel\w*|build.?out|fit.?out|finish.?out|improvement)\b',scope,re.I):return None
        new_tenant=re.search(r'\bnew\s+'+SHOP+r'\s+tenant\b|\bnew tenant.{0,80}\b'+SHOP+r'\b|\bconvert\w*.{0,80}\bto (?:a |an )?(?:new )?'+SHOP+r'\b',scope,re.I)
        if not new_tenant:return None
    kind='coffee shop' if re.search(r'coffee shop|cafe',scope,re.I) else 'restaurant' if re.search(r'\brestaurant\b',scope,re.I) else 'fitness venue' if re.search(r'\b(?:gym|fitness|basketball facility)\b',scope,re.I) else 'retail store'
    result={'appliedOn':applied.isoformat(),'dateSemantics':'SOURCE_FILED_NOMINAL_DAY','plannedUse':f'New {kind} tenant interior renovation',
            'publicScope':f'Interior renovation for a new {kind} tenant.','signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','buyerAuthority':'UNKNOWN','ruleVersion':'fargo-open-commercial-storefront-v1'}
    if version==2:
        result.update(ruleVersion='fargo-open-commercial-storefront-v2',signalStage='NEW_CUSTOMER_FACING_BUILDING' if new_building else 'NEW_TENANT_FITOUT',sourceReviewCaution='DEPARTMENT_REVIEW_DENIED' if review_denied else 'NONE')
        if new_building:result.update(plannedUse=f'New {kind} building',publicScope=f'New building for a customer-facing {kind}; signage scope requires verification.')
    return result

def review_storefront_application(row,since,through):return _review(row,since,through,2)
def review_storefront_application_v1(row,since,through):return _review(row,since,through,1)
