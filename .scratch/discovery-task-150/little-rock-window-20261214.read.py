"""Bounded 30-day application read; no issue/update date substitution."""
from pathlib import Path
from urllib.parse import urlencode
from datetime import date
from collections import Counter
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
fields=['OBJECTID','PermitNumber','AppDate','PermitIssueDate','LastModifiedDate','PermitStatus','ProjectDesc','WorkClass','WorkClassMapped','PermitType','PermitDesc','BldUseDesc','PropertyAddress','PropertyCity','PropertyState','PropertyZip','Latitude','Longitude']
url='https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0/query'
os.umask(0o077);t=PublicReadTransport(D/'little-rock-window',request_limit=8);rows=[];complete=False
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
 for page in range(6):
  q=url+'?'+urlencode(dict(where="AppDate >= '2026-11-15' AND AppDate < '2026-12-15'",outFields=','.join(fields),
   orderByFields='OBJECTID ASC',resultRecordCount=500,resultOffset=page*500,returnGeometry='false',f='json'))
  r=t.read(q);t.capture(dict(r,url=q,kind='WINDOW_APPLICATION_PAGE',since='2026-11-15',through='2026-12-15',offset=page*500))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  x=json.loads(r['body'])
  if 'error' in x:raise ScanError('SOURCE_QUERY_ERROR')
  part=[f['attributes'] for f in x['features']]
  for i in part:
   applied=date.fromisoformat(i['AppDate'][:10])
   if not date(2026,11,15)<=applied<date(2026,12,15):raise ScanError('APPLICATION_DATE_OUT_OF_SCOPE')
  rows.extend(part)
  if x.get('exceededTransferLimit') is not True:complete=True;break
 if not complete:raise ScanError('PAGINATION_INCOMPLETE')
 if len({i['OBJECTID'] for i in rows})!=len(rows):raise ScanError('DUPLICATE_OBJECT_ID')
 print(json.dumps(dict(status='WINDOW_READ',requests=t.requests,rows=len(rows),complete=True,
  since='2026-11-15',through='2026-12-15',dateSemantics='SOURCE_APPDATE_NOT_ISSUED_OR_MODIFIED',
  firstApplied=min((i['AppDate'] for i in rows),default=None),lastApplied=max((i['AppDate'] for i in rows),default=None),
  permitTypes=dict(Counter(i.get('PermitType') for i in rows)),uses=dict(Counter(i.get('BldUseDesc') for i in rows)),
  workClasses=dict(Counter(i.get('WorkClass') for i in rows)),cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
  parsedRows=len(rows),complete=False,cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
