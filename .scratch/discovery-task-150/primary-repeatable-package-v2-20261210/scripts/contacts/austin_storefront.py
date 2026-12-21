"""Austin PR source qualification; a source party is never inferred as buyer."""
from datetime import date
import re

SHOP=r'(?:restaurant|coffee\s+shop|caf[eé]|retail(?:\s+(?:store|shop))?|vape\s+shop|barber\s+shop|salon|bakery|arcade)'
NEW_USE=re.compile(r'\b(?:convert|conversion|change of use).{0,180}\b(?:to|into) (?:an? |new )?'+SHOP+r'\b|\bnew\s+'+SHOP+r'\b|\b(?:first(?:[- ]time)?\s+(?:tenant\s+)?(?:finish[- ]?out|build[- ]?out)|new tenant|vacant|whitebox|shell).{0,150}\b'+SHOP+r'\b',re.I)
STOREFRONT=re.compile(r'\b(?:replace\w*|new|replacement of)\s+(?:(?:existing|retail|glass|aluminum)\s+){0,2}storefront\b',re.I)
NONSHOP=re.compile(r'\b(?:convert|conversion|change of use).{0,180}\b(?:to|into) (?:an? )?(?:office|warehouse|storage|residential|dwelling)\b',re.I)
ACTIVE={'In E-Review','Awaiting Update - Fees Due','Awaiting Upload','Awaiting Update - Fee Paid','Awaiting Update','In Review','Approved','Prerequisite Review Approved','e-Prerequisite Review Pending','Pending'}


def review_storefront_application(row,since:date,through:date):
    if not re.fullmatch(r'\d{4}-\d{6} PR',str(row.get('permit_number',''))) or not re.fullmatch(r'\d+',str(row.get('folderrsn',''))):return None
    if not str(row.get('sub_type','')).startswith('C-') or row.get('work_class') not in ('Remodel','Addition and Remodel') or row.get('status_current') not in ACTIVE:return None
    value=row.get('applied_date')
    if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?',value):return None
    try:applied=date.fromisoformat(value[:10])
    except ValueError:return None
    if not since<=applied<through or not str(row.get('project_name') or '').strip():return None
    scope=str(row.get('folder_description') or '')
    scope=re.sub(r'\bno new\s+(?:'+SHOP+r'|storefront)\b','',scope,flags=re.I)
    if NONSHOP.search(scope) or re.search(r'\b(?:hospital|school|employee) cafeteria\b',scope,re.I):return None
    if not re.search(r'\b'+SHOP+r'\b',scope,re.I):return None
    if not STOREFRONT.search(scope) and not NEW_USE.search(scope):return None
    uses=list(re.finditer(r'\b'+SHOP+r'\b',scope,re.I));target=uses[-1][0].lower()
    kind='Coffee shop' if target in ('cafe','café','coffee shop') else 'Retail shop' if target.startswith(('retail','vape')) else 'Barber shop' if target=='barber shop' else 'Salon' if target=='salon' else 'Bakery' if target=='bakery' else 'Arcade' if target=='arcade' else 'Restaurant'
    return {'appliedOn':applied.isoformat(),'dateSemantics':'SOURCE_PR_APPLICATION_DAY','plannedUse':'New '+kind.lower()+' tenant interior renovation','publicScope':'Commercial interior renovation or conversion for a new storefront use.','industryLabel':kind,'sourcedBusinessName':None,'signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','buyerAuthority':'UNKNOWN','ruleVersion':'austin-pr-new-storefront-v1'}
