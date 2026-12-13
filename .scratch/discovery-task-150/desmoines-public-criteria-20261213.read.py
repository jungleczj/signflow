"""Only read public search criteria at the route established by published JS."""
from pathlib import Path
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
pack=d/'desmoines-assets-continued';m=_json((pack/'manifest.json').read_bytes())
page=next(p for p in m if '/app/energov?' in p['url']);body=(pack/page['rawFile']).read_bytes()
assert _hash(body)==page['rawHash'] and b'this.rootUrl="/energov/search/"' in body
assert b'this.http.get(this.rootUrl+"criteria"' in body
url='https://css.dmgov.org/EnerGov_Prod/selfservice/api/energov/search/criteria'
os.umask(0o077);t=PublicReadTransport(d/'desmoines-criteria',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read(url);t.capture(dict(r,kind='PUBLISHED_PUBLIC_SEARCH_CRITERIA',url=url,sourceId=36))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body'])
 if data.get('Success') is not True or not isinstance(data.get('Result'),dict):raise ScanError('CRITERIA_SCHEMA')
 print(json.dumps(dict(status='PUBLIC_CRITERIA_READ',requests=t.requests,rawHash=_hash(r['body']),
   fields=list(data['Result']),publicRecordsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=p['status'],bytes=p['bytes']) for p in t.manifest])))
 raise SystemExit(1) from None
