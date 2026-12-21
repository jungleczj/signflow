"""Derive a PRIVATE site proof from one immutable official parent response.

No network, database write, authorization or contact/lead inference. The source
row, exact ID, source version, raw bytes and selectors remain bound together.
A missing normalized parent address is never replaced in the original record.
Callers must separately check their current source/route and exact target site.
"""
import base64
import binascii
from copy import deepcopy
from datetime import datetime,timezone
from hashlib import sha256
import json
import re
from urllib.parse import urlsplit

from primary_source_rows import NYC,CHICAGO,SEATTLE
from primary_backfill import normalize

RULE='primary-parent-site-v1'
PROJECT_REF='cqgahycxekkmjgowwldo'
CONTRACTS={
 NYC:('https://data.cityofnewyork.us/resource/w9ak-ipjd.json',
  'https://data.cityofnewyork.us/stories/s/Terms-of-Use/k9k7-3cje','job_filing_number',('house_no','street_name'),'apt_condo_no_s'),
 CHICAGO:('https://data.cityofchicago.org/resource/ydr8-5enu.json',
  'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html','permit_',('street_number','street_direction','street_name'),None),
 SEATTLE:('https://data.seattle.gov/resource/76t5-zqzr.json',
  'https://data.seattle.gov/d/76t5-zqzr','permitnum',('originaladdress1',),None),
}
FORMATS={'http-response-bytes-base64-v1','HTTP_RESPONSE_BODY_BASE64_V1'}
BOROUGHS={'Manhattan','Bronx','Brooklyn','Queens','Staten Island'}

def check(ok,code):
 if not ok:raise ValueError('PRIMARY_PARENT_SITE_'+code)

def pid(value):return type(value) is int and value>0
def text(value):return isinstance(value,str) and 0<len(value.strip())<=1000 and not re.search(r'[\x00-\x1f\x7f]',value)
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=True,allow_nan=False).encode()
def digest(body):return 'sha256:'+sha256(body).hexdigest()

def _json(body):
 def unique(pairs):
  result={}
  for key,value in pairs:
   check(key not in result,'JSON_DUPLICATE_FIELD');result[key]=value
  return result
 def invalid(_):raise ValueError('PRIMARY_PARENT_SITE_JSON_NONFINITE')
 try:return json.loads(body,object_pairs_hook=unique,parse_constant=invalid)
 except (ValueError,UnicodeError) as error:
  if str(error).startswith('PRIMARY_PARENT_SITE_'):raise
  raise ValueError('PRIMARY_PARENT_SITE_JSON') from None

def derive_parent_site(registry,parent):
 """Return a literal site proof for a parent whose address column is null.

 Inputs are complete private DB source registry/parent rows. Historical source
 versions remain historical; they cannot authorize a current read. `unitState`
 distinguishes a missing source field from an explicitly blank source field.
 No date cutoff applies to the original contact lookup evidence.
 """
 check(isinstance(registry,dict) and registry.get('projectRef')==PROJECT_REF
  and isinstance(registry.get('sources'),list) and isinstance(parent,dict),'SCOPE')
 check('address' in parent and parent['address'] is None,'NULL_PARENT_ADDRESS')
 check(pid(parent.get('id')) and pid(parent.get('source_id')) and text(parent.get('source_record_id'))
  and 'unit' in parent and (parent['unit'] is None or text(parent['unit'])),'PARENT_BINDING')
 by_id={};versions=set()
 for source in registry['sources']:
  check(isinstance(source,dict) and pid(source.get('id')) and pid(source.get('version')) and text(source.get('key'))
   and source['id'] not in by_id and (source['key'],source['version']) not in versions,'REGISTRY_SOURCE')
  by_id[source['id']]=source;versions.add((source['key'],source['version']))
 source=by_id.get(parent['source_id'])
 check(isinstance(source,dict) and source.get('key') in CONTRACTS,'REGISTERED_SOURCE')
 check('source_version' not in parent or parent['source_version']==source['version'],'PARENT_SOURCE_VERSION')
 endpoint,policy,idfield,addressfields,unitfield=CONTRACTS[source['key']]
 check(source.get('endpoint')==endpoint and source.get('permissionUrl')==policy
  and source.get('permission') in ('PUBLIC_READ','APPROVED') and source.get('status') in ('VERIFIED','ACTIVE')
  and parent.get('permission_status') in ('PUBLIC_READ','APPROVED') and parent.get('permission_url')==policy,'SOURCE_PERMISSION')
 try:
  url=urlsplit(parent['source_url']);fixed=urlsplit(endpoint)
  check(url.scheme=='https' and (url.netloc,url.path)==(fixed.netloc,fixed.path)
   and not url.username and not url.password and url.port in (None,443) and not url.fragment,'SOURCE_URL')
 except (KeyError,TypeError,ValueError):raise ValueError('PRIMARY_PARENT_SITE_SOURCE_URL') from None
 try:
  observed=datetime.fromisoformat(parent['observed_at'].replace('Z','+00:00'))
  check(observed.tzinfo is not None and observed.utcoffset().total_seconds()==0
   and observed<=datetime.now(timezone.utc),'OBSERVATION')
 except (KeyError,AttributeError,TypeError,ValueError):raise ValueError('PRIMARY_PARENT_SITE_OBSERVATION') from None
 payload=parent.get('raw_payload')
 check(isinstance(payload,dict) and payload.get('format') in FORMATS
  and isinstance(payload.get('body'),str) and 0<len(payload['body'])<=11000000
  and isinstance(parent.get('raw_hash'),str) and re.fullmatch('sha256:[a-f0-9]{64}',parent['raw_hash']),'RAW_PAYLOAD')
 try:body=base64.b64decode(payload['body'],validate=True)
 except (ValueError,binascii.Error):raise ValueError('PRIMARY_PARENT_SITE_BASE64') from None
 check(0<len(body)<=8000000 and digest(body)==parent['raw_hash'],'RAW_HASH')
 for size in ('byte_count','bytes'):
  check(size not in payload or type(payload[size]) is int and payload[size]==len(body),'RAW_SIZE')
 check('httpStatus' not in payload or payload['httpStatus']==200,'RAW_HTTP_STATUS')
 rows=_json(body)
 check(isinstance(rows,list) and 0<len(rows)<=10000 and all(isinstance(row,dict) for row in rows),'ROW_ARRAY')
 matches=[(index,row) for index,row in enumerate(rows) if row.get(idfield)==parent['source_record_id']]
 check(len(matches)==1,'EXACT_ROW');index,row=matches[0]
 selection=payload.get('selection')
 if selection is not None:
  check(isinstance(selection,dict) and type(selection.get('jsonArrayIndex')) is int
   and selection['jsonArrayIndex']==index and type(selection.get('originalRequestRowCount')) is int
   and selection['originalRequestRowCount']==len(rows) and selection.get(idfield)==parent['source_record_id'],'SELECTION')
 check(all(text(row.get(field)) for field in addressfields),'ROW_ADDRESS')
 address=' '.join(row[field].strip() for field in addressfields);variants=[address]
 fieldselectors=dict(recordId=f'$[{index}].{idfield}',address=[f'$[{index}].{field}' for field in addressfields])
 if source['key']==NYC:
  check(row.get('borough') in BOROUGHS,'ROW_ADDRESS')
  variants.append(address+', '+row['borough']);fieldselectors['borough']=f'$[{index}].borough'
 unit=None;unitstate='NOT_PUBLISHED'
 if unitfield and unitfield in row:
  value=row[unitfield]
  check(value is None or isinstance(value,str) and len(value)<=1000 and not re.search(r'[\x00-\x1f\x7f]',value),'UNIT')
  unit=value.strip() if isinstance(value,str) and value.strip() else None
  unitstate='PUBLISHED' if unit else 'PUBLISHED_EMPTY';fieldselectors['unit']=f'$[{index}].{unitfield}'
 check(parent['unit'] is None and unit is None or text(parent['unit']) and text(unit)
  and normalize(parent['unit'])==normalize(unit),'UNIT')
 proof=dict(ruleVersion=RULE,parentRecordId=parent['id'],rawHash=parent['raw_hash'],sourceId=source['id'],
  sourceKey=source['key'],sourceVersion=source['version'],sourceRecordId=parent['source_record_id'],
  sourceUrl=parent['source_url'],observedAt=parent['observed_at'],rowSelector=f'$[{index}]',
  rowHash=digest(canonical(row)),fieldSelectors=fieldselectors,address=address,addressVariants=variants,
  unit=unit,unitState=unitstate,permissionStatus=parent['permission_status'],permissionUrl=policy,
  originalParentAddressIsNull=True,grantsReadPermission=False)
 proof['fingerprint']=digest(canonical(proof))
 return proof

def verify_parent_site(proof,registry,parent):
 """Recompute from immutable bytes; a proof or success flag alone is insufficient."""
 expected=derive_parent_site(registry,parent)
 check(isinstance(proof,dict) and proof==expected,'PROOF_MISMATCH')
 return deepcopy(expected)
