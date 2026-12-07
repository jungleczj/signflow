"""Seattle accepted-complete storefront applications, not buyer probability.

AppliedDate is SDCI's complete-submittal acceptance day. Current official
status and completion fields outrank a third-party site's inferred status.
"""
from datetime import date
import re
SHOP=r'(?:restaurant|retail|coffee shop|cafe|bakery|salon|store)'
WORK=re.compile(r'\b(?:construct|alterations?|conversion|convert|tenant improvements?|build[- ]?out|remodel)\b',re.I)
NEW_USE=re.compile(r'\bestablish use as (?:a |an )?'+SHOP+r'\b|\bchange of use.{0,150}\bto (?:Eating and drinking establishments|'+SHOP+r')\b',re.I)
RETAIL_CONVERSION=re.compile(r'\bconvert.{0,100}\bto.{0,70}\bretail\b',re.I)
FLOOR=re.compile(r'\bground (?:level|floor)\b|\bfirst[- ]floor\b|\blevel 1\b',re.I)
NONSHOP_TARGET=re.compile(r'\b(?:convert|conversion).{0,90}\bto (?:an? )?(?:office|residential|dwelling|storage|warehouse)\b',re.I)
ACTIVE={'Reviews In Process','Corrections Required','Ready for Issuance','Issued'}

def review_storefront_application(row,since:date,through:date):
 if not re.fullmatch(r'\d{7}-CN',str(row.get('permitnum',''))) or row.get('permitclassmapped')!='Non-Residential' or row.get('permittypemapped')!='Building' or row.get('permittypedesc')!='Addition/Alteration':return None
 if row.get('statuscurrent') not in ACTIVE or row.get('completeddate'):return None
 value=row.get('applieddate')
 if not isinstance(value,str) or not re.fullmatch(r'\d{4}-\d{2}-\d{2}T00:00:00(?:\.000)?',value):return None
 try:applied=date.fromisoformat(value[:10])
 except ValueError:return None
 if not since<=applied<through or not str(row.get('originaladdress1') or '').strip():return None
 scope=str(row.get('description') or '')
 if not WORK.search(scope) or NONSHOP_TARGET.search(scope) or re.search(r'\b(?:school cafeteria|employee cafeteria|hospital cafeteria)\b',scope,re.I):return None
 retail=bool(RETAIL_CONVERSION.search(scope) and FLOOR.search(scope))
 if not retail and not (NEW_USE.search(scope) and re.search(r'\b(?:tenant improvements?|alterations?|conversion|build[- ]?out|remodel)\b',scope,re.I)):return None
 kind='retail shop' if retail else 'restaurant'
 brand=None
 match=re.search(r'\bretail\s+\[([A-Za-z0-9 &’\x27.-]{2,100})\]',scope,re.I)
 if match:brand=match.group(1).strip()
 return {'appliedOn':applied.isoformat(),'dateSemantics':'SOURCE_ACCEPTED_COMPLETE_APPLICATION_DAY','plannedUse':'Office converted to printing and retail shop' if retail else 'New restaurant tenant interior renovation','publicScope':'Convert vacant ground-level office tenant space to printing, office and retail use.' if retail else 'Establish restaurant use and construct initial tenant improvements in a commercial building.','sourcedBusinessName':brand,'signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','buyerAuthority':'UNKNOWN','ruleVersion':'seattle-complete-submittal-storefront-v1'}
