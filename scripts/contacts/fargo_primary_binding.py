"""Fargo-only report-anchor proof when PrmtView omits the Project number.

The caller verifies DB existence/latest source before invoking this pure
structural check. No IO, contact extraction, scoring, permission changes or
relaxation of another city's visible-record requirement happens here.
"""
from datetime import datetime,timezone
from hashlib import sha256
import base64,binascii,json,re
from urllib.parse import urlsplit
from html_report_scan import parse_report
from primary_application_fields import Document,fargo_detail_link,Node
from primary_backfill import normalize

KEY='us-nd-fargo-commercial-plan-reviews'
ORIGIN='https://permits.fargond.gov'
ENDPOINT=ORIGIN+'/Dashboard.aspx?report=permitReviewsPrmtTableDiv'
PERMISSION_URL='https://www.fargond.gov/terms-of-use'
HEADERS=['Project','Address','Filed','Type','Description','Inspections','Planning','Engineering','Health','Fire']
RULE='fargo-primary-report-anchor-v1'

def check(ok,code):
 if not ok:raise ValueError('FARGO_PRIMARY_'+code)
def digest(b):return 'sha256:'+sha256(b).hexdigest()
def same_word(text,needle):
 return bool(re.search(r'(?<!\w)'+re.escape(normalize(needle))+r'(?!\w)',normalize(text)))
def unit_value(text):
 values=re.findall(r'(?:\bsuite\b|\bste\b|\bunit\b|#)\s*([A-Za-z0-9-]+)',text,re.I)
 check(len(set(v.casefold() for v in values))<=1,'UNIT_AMBIGUOUS')
 return values[0].casefold() if values else None

def validate_fargo_report_binding(source,binding,report):
 """Before network: validate parent bytes and return the exact published URL.

report: archiveRecordId, sourceId/Version, body, rawHash, observedAt,
status, url. binding.parentRecord: id, recordId, rawHash, sourceId/Version.
addressNeedle is the exact report address including unit, if present.
This proof does not claim the supplied DB IDs exist; the archive/runner keeps
that separate check. It never proves procurement authority or reachability.
"""
 check(all(isinstance(x,dict) for x in (source,binding,report)),'INPUT')
 configuration=source.get('configuration')
 check(isinstance(configuration,dict),'SOURCE')
 recipe=configuration.get('primaryContactRecipe',{})
 scan=configuration.get('scanRecipe',{})
 check(isinstance(recipe,dict) and isinstance(scan,dict),'SOURCE')
 check(source.get('key')==KEY and type(source.get('id')) is int and source['id']>0
  and type(source.get('version')) is int and source['version']>0
  and source.get('status') in ('VERIFIED','ACTIVE') and source.get('permission') in ('PUBLIC_READ','APPROVED')
  and source.get('kind')=='APPLICATION' and source.get('endpoint')==ENDPOINT
  and source.get('permissionUrl')==PERMISSION_URL
  and recipe.get('kind')=='FARGO_PERMIT' and recipe.get('detailLink')=='EXACT_REPORT_PROJECT_ANCHOR'
  and scan.get('platform')=='HTML_TABLE' and scan.get('select')==HEADERS and scan.get('tableIndex',0)==0,'SOURCE')
 parent=binding.get('parentRecord',{})
 check(binding.get('regionKey')=='US:ND:CITY:FARGO' and isinstance(parent,dict) and type(parent.get('id')) is int and parent['id']>0
  and parent['id']==binding.get('renovationRecordId')==report.get('archiveRecordId')
  and binding.get('sourceId')==parent.get('sourceId')==report.get('sourceId')==source['id']
  and binding.get('sourceVersion')==parent.get('sourceVersion')==report.get('sourceVersion')==source['version'],'PARENT')
 project=parent.get('recordId')
 check(isinstance(project,str) and re.fullmatch(r'\d{4}-\d{4}-[A-Z]+',project)
  and binding.get('recordNeedle')==project,'PROJECT')
 body=report.get('body')
 if 'bodyBase64' in report:
  check('body' not in report and isinstance(report['bodyBase64'],str) and len(report['bodyBase64'])<=11000000,'REPORT_BODY')
  try:body=base64.b64decode(report['bodyBase64'],validate=True)
  except (ValueError,binascii.Error):raise ValueError('FARGO_PRIMARY_REPORT_BODY') from None
 check(isinstance(body,bytes) and 0<len(body)<=8000000 and digest(body)==report.get('rawHash')==parent.get('rawHash')
  and report.get('status')==200 and report.get('url')==ENDPOINT,'REPORT_CAPTURE')
 try:
  observed=datetime.fromisoformat(report['observedAt'].replace('Z','+00:00'))
  check(observed.tzinfo is not None and observed.utcoffset().total_seconds()==0
   and observed<=datetime.now(timezone.utc),'REPORT_TIME')
 except (KeyError,TypeError,AttributeError,ValueError):raise ValueError('FARGO_PRIMARY_REPORT_TIME') from None
 try:rows=parse_report(body,HEADERS)
 except ValueError:raise ValueError('FARGO_PRIMARY_REPORT_SHAPE') from None
 matches=[(i,row) for i,row in enumerate(rows) if row['Project']==project]
 check(len(matches)==1,'PROJECT_ROW')
 index,row=matches[0]
 address=binding.get('addressNeedle')
 check(isinstance(address,str) and normalize(address) and normalize(address)==normalize(row['Address']),'ADDRESS')
 requested_unit=binding.get('unitNeedle');published_unit=unit_value(row['Address'])
 if requested_unit is not None:
  check(isinstance(requested_unit,str) and normalize(requested_unit),'UNIT')
  unit=unit_value(requested_unit) or normalize(requested_unit)
  check(published_unit is not None and published_unit==unit,'UNIT')
 else:check(published_unit is None,'UNIT_REQUIRED')
 try:
  actual_url=fargo_detail_link(body,project)
  table=[n for n in Document(body).root.walk() if n.tag=='table'][0]
  trs=[n for n in table.walk() if n.tag=='tr'];cells=[n for n in trs[index+1].children if isinstance(n,Node) and n.tag in ('td','th')]
  check(cells and cells[0].text()==project,'PROJECT_CELL')
  links=[n for n in cells[0].walk() if n.tag=='a']
  check(len(links)==1 and links[0].text().strip()==project,'PROJECT_ANCHOR')
 except (ValueError,IndexError):raise ValueError('FARGO_PRIMARY_PROJECT_ANCHOR') from None
 return dict(rule=RULE,reportBindingVerified=True,sourceKey=KEY,sourceId=source['id'],sourceVersion=source['version'],
  regionKey='US:ND:CITY:FARGO',parentRecordId=parent['id'],reportHash=report['rawHash'],
  reportObservedAt=report['observedAt'],rowIndex=index,projectHash=digest(project.encode()),
  addressHash=digest(normalize(address).encode()),expectedDetailUrl=actual_url,
  unitStatus='EXACT_PUBLISHED_UNIT' if published_unit else 'NO_UNIT_IN_ORIGINAL_ROW')

def verify_fargo_primary_binding(source,binding,report,detail_body,detail_url,detail_hash):
 """Revalidate all report evidence plus this exact detail response's site.

 A caller must pass the full inputs at each verification boundary, never a
 cached ``recordBindingVerified`` flag. This method extracts no contacts.
 """
 proof=validate_fargo_report_binding(source,binding,report)
 check(detail_url==proof.pop('expectedDetailUrl'),'DETAIL_URL')
 check(isinstance(detail_body,bytes) and 0<len(detail_body)<=4000000 and digest(detail_body)==detail_hash,'DETAIL_HASH')
 visible=Document(detail_body).root.text()
 check(same_word(visible,binding['addressNeedle']),'DETAIL_ADDRESS')
 # The original unique Project anchor and complete address are the source's
 # cross-page relation. A visible Project number is not fabricated or required.
 proof.update(recordBindingVerified=True,visibleRecordNeedleRequired=False,detailHash=detail_hash,
  detailUrlHash=digest(detail_url.encode()))
 proof['fingerprint']=digest(json.dumps(proof,sort_keys=True,separators=(',',':')).encode())
 return proof
