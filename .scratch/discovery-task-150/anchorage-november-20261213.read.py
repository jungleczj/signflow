"""Read exact November original published under the page's actual base href."""
from pathlib import Path
from urllib.parse import urljoin,urlsplit,quote
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
from primary_application_fields import Document
from run_discovery import PublicReadTransport,ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212';p=D/'anchorage-report-index'
m=_json((p/'manifest.json').read_bytes());row=m[-1];raw=(p/row['rawFile']).read_bytes()
assert row['status']==200 and _hash(raw)==row['rawHash']
root=Document(raw).root;base=next(n.attrs['href'] for n in root.walk() if n.tag=='base')
assert base=='https://www.muni.org/'
link=next(n.attrs['href'] for n in root.walk() if n.tag=='a' and '26NovDetailRpt.pdf' in n.attrs.get('href',''))
url=quote(urljoin(base,link),safe=':/?=&%')
os.umask(0o077);t=PublicReadTransport(D/'anchorage-november-pdf',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_pdf(url);t.capture(dict(r,url=url,kind='OFFICIAL_NOVEMBER_DETAILED_REPORT'))
 if r['status']!=200 or not r['body'].startswith(b'%PDF-'):raise ScanError('DOCUMENT_HTTP_OR_FORMAT')
 print(json.dumps(dict(status='ORIGINAL_REPORT_CAPTURED',requests=t.requests,rawHash=_hash(r['body']),bytes=len(r['body']),
   privateFile=t.manifest[-1]['rawFile'],parsed=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
