"""Read OKC's registered anonymous entry once; opaque state is never persisted."""
from pathlib import Path
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
from accela_public_fields import inspect_search
from accela_public_search import _redact
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=_json((D/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
s=next(s for s in registry['sources'] if s['id']==81)
assert s['key']=='OK-OKC-PERMITS' and s['version']==1 and s['url']=='https://aca-prod.accela.com/OKC/Default.aspx'
url=s['url'];os.umask(0o077);t=PublicReadTransport(D/'okc-current/accela-entry',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('RATE_REVIEW')
 r=t.read_html(url)
 original_hash=_hash(r['body']);safe=_redact(r['body'])
 t.capture(dict(r,body=safe,url=url,kind='REGISTERED_ANONYMOUS_ENTRY_REDACTED',sourceId=81,
  originalResponseHash=original_hash,originalBytesPersisted=False,redactedHash=_hash(safe)))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 page=inspect_search(r['body'],page_url=url)
 result=dict(status='ENTRY_ONLY',requests=t.requests,sourceId=81,regionId=73,
  publicContract=page,originalBytesPersisted=False,personValuesPrinted=False,
  originalApplications=None,contacts=None,cloudWrites=0)
 print(json.dumps(result))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',requests=t.requests,reason=str(e) if isinstance(e,ScanError) else type(e).__name__,
  http=[dict(status=x['status'],bytes=x['bytes']) for x in t.manifest])))
 raise SystemExit(1) from None
