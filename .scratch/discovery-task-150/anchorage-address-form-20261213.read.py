"""Read the actual public Address search link; no search POST or private names."""
from pathlib import Path
from urllib.parse import urljoin
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_application_fields import Document
from discovery_archive_packet import _json,_hash
from run_discovery import PublicReadTransport,ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
p=D/'anchorage-current';m=_json((p/'manifest.json').read_bytes());entry=m[-1];raw=(p/entry['rawFile']).read_bytes()
assert _hash(raw)==entry['rawHash']
root=Document(raw).root;link=next(n.attrs['href'] for n in root.walk() if n.tag=='a' and n.text()=='Address' and n.attrs.get('href','').startswith('GeneralLookUp.aspx?PID='))
url=urljoin(entry['url'],link);os.umask(0o077);t=PublicReadTransport(D/'anchorage-address-form',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
  raise ScanError('POLICY_RATE_REVIEW')
 r=t.read_html(url);t.capture(dict(r,url=url,kind='ACTUAL_ADDRESS_SEARCH_FORM'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 body=Document(r['body']).root
 instructions=body.text();start=instructions.find('To search')
 print(json.dumps(dict(status='FORM_READ',requests=t.requests,rawHash=_hash(r['body']),instructions=instructions[start:start+650],
  cloudWrites=0,recordCount=None)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
 raise SystemExit(1) from None
