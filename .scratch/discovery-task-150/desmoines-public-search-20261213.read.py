"""Single anonymous read-only search probe using captured public criteria."""
from pathlib import Path
from datetime import date,datetime,timezone,timedelta
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash,_instant
from energov_public_search import payload,validate_post
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=d/'desmoines-criteria';m=_json((p/'manifest.json').read_bytes());item=m[-1]
body=(p/item['rawFile']).read_bytes()
assert item['rawHash']==_hash(body)=='sha256:e3a7f48ed9c53596e3fe17b8f6ff501e37fb980fe3defd8ce10d29cb6e8dd982'
assert datetime.now(timezone.utc)-_instant(item['observedAt'])<timedelta(hours=24)
module=sys.argv[1];assert module in ('Permit','Plan')
criteria=_json(body)['Result'];request=payload(criteria,module,date(2026,11,14),date(2026,12,14),size=1)
proof=d/'desmoines-assets-continued';proofs=_json((proof/'manifest.json').read_bytes())
bundle=next(r for r in proofs if '/app/energov?' in r['url']);js=(proof/bundle['rawFile']).read_bytes()
assert _hash(js)==bundle['rawHash'] and b'return i.SearchModule=t.allModule,i' in js
query=json.dumps(request,separators=(',',':')).encode()
url='https://css.dmgov.org/EnerGov_Prod/selfservice/api/energov/search/search';validate_post(url,query)
os.umask(0o077);t=PublicReadTransport(d/('desmoines-search-mapped-'+module.lower()),request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_energov_search(url,query)
 t.capture(dict(r,url=url,method='POST',kind='READONLY_PUBLIC_APPLICATION_SEARCH',sourceId=36,
    requestHash=_hash(query),requestBody=request))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body'])
 if data.get('Success') is not True:raise ScanError('APPLICATION_SEARCH_NOT_SUCCESS')
 result=data.get('Result')
 first=result[0] if isinstance(result,list) and result else result
 print(json.dumps(dict(status='PUBLIC_SEARCH_READ',module=module,requests=t.requests,
  topFields=list(data),resultKind=type(result).__name__,resultFields=list(first) if isinstance(first,dict) else [],
  returned=len(result) if isinstance(result,list) else None,total=data.get('TotalFound'),pageCount=data.get('PageCount'),
  rawHash=_hash(r['body']),personValuesPrinted=False,cityOpportunityCount=None,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',module=module,reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
    http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
