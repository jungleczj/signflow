"""Only source date/type aggregates, never applicant/contact values."""
from pathlib import Path
from urllib.parse import urlencode
import json,os,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
from run_discovery import PublicReadTransport,ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
BASE='https://mapdata.lasvegasnevada.gov/clvgis/rest/services/DevelopmentServices/BuildingPermits/MapServer/0'
raw=(D/'vegas-gis-layer/manifest.json').read_bytes();manifest=_json(raw)
entry=manifest[-1];metadata=_json((D/'vegas-gis-layer'/entry['rawFile']).read_bytes())
assert entry['url']==BASE+'?f=pjson' and metadata['advancedQueryCapabilities']['supportsStatistics']
assert {f['name']:f['type'] for f in metadata['fields']}['ENTERED_DT']=='esriFieldTypeString'
stats=json.dumps([dict(statisticType='count',onStatisticField='OBJECTID',outStatisticFieldName='records')],separators=(',',':'))
requests=[('YEAR_TYPE_STATUS_COUNTS',dict(f='json',where='1=1',groupByFieldsForStatistics='ENTERED_YR,APTYPE,STATUS',
 outStatistics=stats,returnGeometry='false',orderByFields='ENTERED_YR DESC,APTYPE,STATUS',resultRecordCount=1000)),
 ('DATE_ONLY_SAMPLE',dict(f='json',where='1=1',outFields='ENTERED_DT,ISSUE_DT,ENTERED_YR,APTYPE,STATUS',
 returnGeometry='false',orderByFields='OBJECTID DESC',resultRecordCount=3))]
os.umask(0o077);t=PublicReadTransport(D/'vegas-gis-dates',request_limit=3)
try:
 t.prepare(BASE)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 for kind,params in requests:
  url=BASE+'/query?'+urlencode(params)
  r=t.read(url);t.capture(dict(r,url=url,kind=kind))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  data=_json(r['body'])
  if data.get('error') or not isinstance(data.get('features'),list):raise ScanError('QUERY_ERROR')
  print(json.dumps(dict(kind=kind,httpStatus=200,rawHash=_hash(r['body']),rows=[x['attributes'] for x in data['features']],
    exceededTransferLimit=data.get('exceededTransferLimit'),requests=t.requests,contactsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
