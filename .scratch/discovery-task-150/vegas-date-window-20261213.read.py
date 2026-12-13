"""Non-identifying aggregate tests of published date text, no entered-year alias."""
from pathlib import Path
from urllib.parse import urlencode
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
BASE='https://mapdata.lasvegasnevada.gov/clvgis/rest/services/DevelopmentServices/BuildingPermits/MapServer/0'
stats=json.dumps([dict(statisticType='count',onStatisticField='OBJECTID',outStatisticFieldName='records')],separators=(',',':'))
requests=[('ENTERED_2026_COUNT',dict(f='json',where="ENTERED_DT LIKE '%-26'",outStatistics=stats,returnGeometry='false')),
 ('ISSUE_YEAR_GROUPS',dict(f='json',where='1=1',groupByFieldsForStatistics='ISSUE_YR',outStatistics=stats,
   returnGeometry='false',orderByFields='ISSUE_YR DESC',resultRecordCount=1000))]
os.umask(0o077);t=PublicReadTransport(D/'vegas-date-window',request_limit=3)
try:
 t.prepare(BASE)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 for kind,params in requests:
  url=BASE+'/query?'+urlencode(params);r=t.read(url);t.capture(dict(r,url=url,kind=kind))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  data=_json(r['body'])
  if data.get('error') or not isinstance(data.get('features'),list) or data.get('exceededTransferLimit'):raise ScanError('QUERY_ERROR_OR_LIMIT')
  print(json.dumps(dict(kind=kind,rows=[i['attributes'] for i in data['features']],hash=_hash(r['body']),requests=t.requests,
   sourceActivated=False,contactsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
