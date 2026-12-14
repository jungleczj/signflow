"""PRIVATE Little Rock original application fields, nominal dates and scope.

No network, score, SQL or contact inference. This is a review of the published
BLD rows, not evidence that sign work or buying authority has been confirmed.
The caller verifies permission/raw source binding and keeps returned identifiers
and any original field values private. OBJECTID is a GIS row, not a lead ID.
"""
from collections import defaultdict
from datetime import date,datetime
import re

from austin_storefront import SHOP,NEW_USE,STOREFRONT,NONSHOP
from los_angeles_storefront import WORK
from new_orleans_storefront import NEGATED
from discovery_archive_packet import _hash,_json_bytes

SOURCE_KEY='us-ar-little-rock-open-permits'
SOURCE_URL='https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0'
RULE='little-rock-original-storefront-application-v1'
DATE_SEMANTICS='SOURCE_APPDATE_NOMINAL_DAY'
FIELD_MAP={
 'recordId':'PermitNumber','applicationTimestamp':'AppDate','description':'ProjectDesc',
 'sourceStatus':'PermitStatus','address':'PropertyAddress','city':'PropertyCity',
 'state':'PropertyState','postalCode':'PropertyZip','permitType':'PermitType',
 'permitDescription':'PermitDesc','workClass':'WorkClass','workClassLabel':'WorkClassMapped',
 'buildingUse':'BldUseDesc','latitude':'Latitude','longitude':'Longitude',
 'issuedAt':'PermitIssueDate','modifiedAt':'LastModifiedDate','sourceRowId':'OBJECTID',
 'contractor':'Contractor','contractorTrade':'ContractorTrade','contractorLicense':'LICENSENUMBER',
}
FIELDS=tuple(FIELD_MAP.values())
ACTIVE={'OPEN'}
TERMINAL={'CLOSED','CANCELLED','CANCELED','VOID','VOIDED','EXPIRED','WITHDRAWN','FINALIZED','COMPLETED'}
RESIDENTIAL=re.compile(r'\b(?:SINGLE FAMILY|DUPLEX|RESIDENTIAL|DWELLING|APARTMENT|MULTI[- ]?FAMILY)\b',re.I)
MAINTENANCE_ONLY=re.compile(
 r'\b(?:restrooms?|bathrooms?|toilets?|roof(?:ing)?|hvac|air condition(?:ing|er)|water heaters?|'
 r'plumbing|electrical|mechanical|fire alarms?|sprinklers?|grease traps?|equipment)\b',re.I)
SCOPE_REPAIR=re.compile(r'\b(?:repairs?|replace(?:ment)?|replacement of|service|maintenance)\b',re.I)
SHELL=re.compile(r'\b(?:shell|white[- ]?box|vanilla box|speculative)\b',re.I)

def application_day(value):
 """Use literal source AppDate day; timezone offsets/epochs are not accepted."""
 if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?',value):
  return None
 try:return datetime.fromisoformat(value).date()
 except ValueError:return None

def stable_id(row):
 number=row.get('PermitNumber') if isinstance(row,dict) else None
 return SOURCE_KEY+':permit:'+number if isinstance(number,str) and re.fullmatch(r'\d{9}',number) else None

def _outcome(base,status,reason,**extra):
 return dict(base,status=status,reason=reason,**extra)

def original_subjects(row):
 """Literal dedicated contractor slot only; never infer people from scope."""
 def text(key):
  value=row.get(key)
  return value if isinstance(value,str) and value.strip().upper() not in ('','N/A','NONE','NULL','UNKNOWN') else None
 name,trade,license_number=(text(k) for k in ('Contractor','ContractorTrade','LICENSENUMBER'))
 if not (name or trade or license_number):return []
 selectors={k:'$.'+f for k,f in (('name','Contractor'),('trade','ContractorTrade'),('license','LICENSENUMBER')) if text(f)}
 return [dict(role='CONTRACTOR',name=name,trade=trade,license=license_number,phone=None,email=None,
   fieldSelectors=selectors,extractionMethod='FIXED_ORIGINAL_API_FIELDS',confidenceCalculated=False,
   buyerAuthority='UNKNOWN',reachability='UNKNOWN',sourceRowIds=[row.get('OBJECTID')],rowHashes=[_hash(_json_bytes(row))])]

def review_application(row,since:date,through:date):
 """Every valid original row gets a truthful review state, without scoring."""
 if not isinstance(row,dict):raise ValueError('LITTLE_ROCK_ORIGINAL_ROW_REQUIRED')
 if type(since) is not date or type(through) is not date or since>=through:
  raise ValueError('LITTLE_ROCK_NOMINAL_WINDOW_REQUIRED')
 identity=stable_id(row);applied=application_day(row.get('AppDate'))
 base=dict(ruleVersion=RULE,sourceKey=SOURCE_KEY,sourceUrl=SOURCE_URL,stableId=identity,
  recordId=row.get('PermitNumber'),sourceRowId=row.get('OBJECTID'),
  fieldSelectors={key:'$.'+field for key,field in FIELD_MAP.items() if field in row},originalSubjects=original_subjects(row),
  rowHash=_hash(_json_bytes(row)),appliedOn=applied.isoformat() if applied else None,
  dateSemantics=DATE_SEMANTICS,signageNeed='UNKNOWN',signApplicationMatch='NOT_RUN',
  supplierSelection='UNKNOWN',buyerAuthority='UNKNOWN',detailsStatus='NOT_RUN',
  contactsStatus='NOT_RUN',attachmentsStatus='NOT_RUN',scoreCalculated=False,candidate=None)
 if identity is None:return _outcome(base,'NEEDS_REVIEW','ORIGINAL_PERMIT_NUMBER_INVALID')
 if applied is None:return _outcome(base,'NEEDS_REVIEW','ORIGINAL_APPLICATION_DATE_MISSING_OR_INVALID')
 if not since<=applied<through:return _outcome(base,'EXCLUDED','APPLICATION_OUTSIDE_WINDOW')
 if str(row.get('PermitStatus') or '').strip().upper() in TERMINAL:
  return _outcome(base,'EXCLUDED','TERMINAL_APPLICATION_STATUS')
 if row.get('PermitType')!='BLD':return _outcome(base,'EXCLUDED','NOT_BUILDING_APPLICATION')
 use=str(row.get('BldUseDesc') or '').strip()
 if RESIDENTIAL.search(use):return _outcome(base,'EXCLUDED','RESIDENTIAL_USE')
 if use.upper()!='COMMERCIAL':return _outcome(base,'NEEDS_REVIEW','COMMERCIAL_USE_UNVERIFIED')
 if str(row.get('PermitStatus') or '').strip().upper() not in ACTIVE:
  return _outcome(base,'NEEDS_REVIEW','APPLICATION_STATUS_UNVERIFIED')
 if not str(row.get('PropertyAddress') or '').strip():
  return _outcome(base,'NEEDS_REVIEW','ORIGINAL_SITE_MISSING')
 scope=re.sub(r'\s+',' ',str(row.get('ProjectDesc') or '')).strip()
 if not scope:return _outcome(base,'NEEDS_REVIEW','ORIGINAL_WORK_SCOPE_MISSING')
 # These patterns are the existing Austin storefront/new-use and LA work
 # contracts. We do not duplicate source-independent scoring or buyer rules.
 affirmative=re.sub(r'\bno new\s+(?:'+SHOP+r'|storefront)\b','',scope,flags=re.I)
 if NONSHOP.search(scope) or re.search(r'\b(?:hospital|school|employee) cafeteria\b',scope,re.I):
  return _outcome(base,'EXCLUDED','NON_STOREFRONT_TARGET')
 new_use=bool(NEW_USE.search(affirmative) and not NEGATED.search(scope))
 shop=bool(re.search(r'\b'+SHOP+r'\b',affirmative,re.I))
 storefront=bool(STOREFRONT.search(affirmative))
 fitout=bool(WORK.search(scope) or re.search(r'\b(?:renovat\w*|fit[- ]?out|finish[- ]?out|build[- ]?out)\b',scope,re.I))
 if row.get('WorkClass')=='REP' and (new_use or storefront):
  return _outcome(base,'NEEDS_REVIEW','REPAIR_WORKCLASS_CONFLICTS_WITH_STOREFRONT_SCOPE')
 if row.get('WorkClass')=='REP' or (SCOPE_REPAIR.search(scope) and MAINTENANCE_ONLY.search(scope) and not new_use and not storefront):
  return _outcome(base,'EXCLUDED','REPAIR_OR_MAINTENANCE_ONLY')
 if MAINTENANCE_ONLY.search(scope) and not fitout and not new_use and not storefront:
  return _outcome(base,'EXCLUDED','TRADE_OR_EQUIPMENT_ONLY')
 if not new_use and SHELL.search(scope):
  return _outcome(base,'EXCLUDED','SHELL_WITHOUT_IDENTIFIED_STOREFRONT_USE')
 if re.search(r'\b(?:office|warehouse|storage|industrial|hospital|school)\b',scope,re.I) and not shop:
  return _outcome(base,'EXCLUDED','NON_STOREFRONT_BUILDING_USE')
 if not shop:return _outcome(base,'NEEDS_REVIEW','CUSTOMER_FACING_USE_UNVERIFIED')
 if not (new_use or storefront):
  return _outcome(base,'NEEDS_REVIEW','STOREFRONT_OR_NEW_TENANT_SCOPE_UNVERIFIED')
 if row.get('WorkClass') not in ('ALT','ADD','NEW') or not fitout:
  return _outcome(base,'NEEDS_REVIEW','COMMERCIAL_BUILDING_WORK_SCOPE_UNVERIFIED')
 uses=list(re.finditer(r'\b'+SHOP+r'\b',affirmative,re.I));target=uses[-1][0].lower()
 industry=('Coffee shop' if target in ('cafe','café','coffee shop') else
  'Retail shop' if target.startswith(('retail','vape')) else 'Barber shop' if target=='barber shop' else
  'Salon' if target=='salon' else 'Bakery' if target=='bakery' else 'Arcade' if target=='arcade' else 'Restaurant')
 candidate=dict(appliedOn=applied.isoformat(),dateSemantics=DATE_SEMANTICS,
  plannedUse='New '+industry.lower()+' tenant interior renovation',industryLabel=industry,
  publicScope='Commercial building application describing a new customer-facing storefront use or storefront work.',
  sourcedBusinessName=None,signageNeed='UNKNOWN',supplierSelection='UNKNOWN',buyerAuthority='UNKNOWN',ruleVersion=RULE)
 return _outcome(base,'QUALIFIED_CANDIDATE','NEW_STOREFRONT_SCOPE_OBSERVED',candidate=candidate)

def review_storefront_application(row,since:date,through:date):
 """Existing reviewer interface: only a qualified candidate or None."""
 return review_application(row,since,through)['candidate']

def review_cohort(rows,since:date,through:date):
 """Fold exact same-permit original facts; a changed field stays ambiguous.

 Only OBJECTID may differ. Dates, suite/address, scope, coordinates and newly
 added original columns all participate; no synthetic record supersedes them.
 """
 if not isinstance(rows,list) or len(rows)>10000:raise ValueError('LITTLE_ROCK_COHORT_LIMIT')
 groups=defaultdict(list);invalid=[]
 for row in rows:
  result=review_application(row,since,through)
  if result['stableId'] is None:invalid.append(result)
  else:groups[result['stableId']].append((row,result))
 result=list(invalid)
 for identity,group in sorted(groups.items()):
  facts={_hash(_json_bytes({k:v for k,v in row.items() if k!='OBJECTID'})) for row,_ in group}
  subjects={}
  for row,review in group:
   for subject in review['originalSubjects']:
    key=_json_bytes([subject[k] for k in ('role','name','trade','license')])
    value=subjects.setdefault(key,dict(subject,sourceRowIds=[],rowHashes=[]))
    pair=(row.get('OBJECTID'),review['rowHash'])
    if pair not in zip(value['sourceRowIds'],value['rowHashes']):
     value['sourceRowIds'].append(pair[0]);value['rowHashes'].append(pair[1])
  item=dict(group[0][1],sourceRowIds=[row.get('OBJECTID') for row,_ in group],
    originalRowHashes=[r['rowHash'] for _,r in group],rawRowCount=len(group),
    duplicateCount=len(group)-1 if len(facts)==1 else 0,originalSubjects=list(subjects.values()))
  if len(facts)!=1:item.update(status='NEEDS_REVIEW',reason='SAME_PERMIT_ORIGINAL_FIELD_CONFLICT',candidate=None)
  result.append(item)
 return result
