"""Public metadata + aggregate coverage only. No business, name or contact row."""
from pathlib import Path
from urllib.parse import urlencode
import json,os,sys,re
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
out=d/'maryland-statewide'
url='https://opendata.maryland.gov/api/views/bjy7-trsw.json'
os.umask(0o077)
t=PublicReadTransport(out,request_limit=4)
try:
 t.prepare(url)
 delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
 if delay>1 or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('POLICY_REVIEW_REQUIRED')
 metadata=t.read(url);t.capture({**metadata,'url':url,'kind':'SOURCE_METADATA'})
 if metadata['status']!=200:raise ScanError('METADATA_HTTP')
 doc=_json(metadata['body'])
 print(json.dumps(dict(dataset=doc['id'],licenseId=doc.get('licenseId'),license=doc.get('license'),
    publicRights=doc.get('rights'),updatedAt=doc.get('rowsUpdatedAt'),
    fields=[dict(key=c['fieldName'],type=c['dataTypeName']) for c in doc['columns'] if not c['fieldName'].startswith(':')],
    metadataHash=_hash(metadata['body']))))
 if doc['id']!='bjy7-trsw':raise ScanError('DATASET')
 for kind,params in [('COVERAGE',{'$select':'count(*) as records,min(permit_issue_date) as first_issued,max(permit_issue_date) as latest_issued,count(distinct full_jurisdiction) as jurisdictions','$limit':1}),
 ('JURISDICTIONS',{'$select':'full_jurisdiction,count(*) as records,max(permit_issue_date) as latest_issued','$group':'full_jurisdiction','$order':'full_jurisdiction','$limit':101})]:
  url='https://opendata.maryland.gov/resource/bjy7-trsw.json?'+urlencode(params)
  response=t.read(url);t.capture({**response,'url':url,'kind':kind})
  if response['status']!=200:raise ScanError('AGGREGATE_HTTP')
  data=_json(response['body'])
  if not isinstance(data,list) or len(data)>=101:raise ScanError('AGGREGATE_TRUNCATED')
  print(json.dumps(dict(kind=kind,rows=data)))
except Exception as e:
 print(json.dumps(dict(outcome='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
