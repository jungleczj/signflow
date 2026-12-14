"""Exact original candidate permits: dedicated published contractor fields only."""
from pathlib import Path
from urllib.parse import urlencode
import json,sys,os,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
rows=json.loads((D/'little-rock-window/shop-term-candidates.private.json').read_bytes());ids=sorted({r['attributes']['PermitNumber'] for r in rows})
assert len(ids)==3 and all(re.fullmatch(r'\d{9}',i) for i in ids)
p=D/'little-rock-current-layer';meta=json.loads((p/'manifest.json').read_bytes())[-1];raw=(p/meta['rawFile']).read_bytes();assert _hash(raw)==meta['rawHash']
fields=['OBJECTID','PermitNumber','AppDate','PropertyAddress','ProjectDesc','Contractor','ContractorTrade','LICENSENUMBER']
assert set(fields)<={i['name'] for i in json.loads(raw)['fields']}
url='https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0/query?'+urlencode(dict(
 where='PermitNumber IN ('+','.join("'"+i+"'" for i in ids)+')',outFields=','.join(fields),
 orderByFields='OBJECTID ASC',resultRecordCount=100,returnGeometry='false',f='json'))
os.umask(0o077);t=PublicReadTransport(D/'little-rock-original-roles',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
 r=t.read(url);t.capture(dict(r,url=url,kind='EXACT_ORIGINAL_DEDICATED_ROLE_FIELDS',metadataRawHash=meta['rawHash']))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 x=json.loads(r['body'])
 if 'error' in x or x.get('exceededTransferLimit'):raise ScanError('QUERY_INCOMPLETE')
 found=[f['attributes'] for f in x['features']]
 assert set(i['PermitNumber'] for i in found)==set(ids)
 print(json.dumps(dict(status='ORIGINAL_ROLE_FIELDS_READ',requests=t.requests,rawHash=_hash(r['body']),
  rows=len(found),uniquePermits=len(ids),fieldPresentCounts={k:sum(bool(i.get(k)) for i in found) for k in ('Contractor','ContractorTrade','LICENSENUMBER')},
  phoneEmailFieldsInMetadata=False,role='CONTRACTOR_NOT_ASSUMED_OWNER',procurementAuthority='UNKNOWN',cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
  http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cloudWrites=0)))
 raise SystemExit(1) from None
