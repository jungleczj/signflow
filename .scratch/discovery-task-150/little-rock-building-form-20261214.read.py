"""Follow actual public Building/Permit Number link, no guessed routing state."""
from pathlib import Path
from urllib.parse import urljoin
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
from primary_application_fields import Document
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212';P=D/'little-rock-current-portal'
r=json.loads((P/'manifest.json').read_text())[-1];b=(P/r['rawFile']).read_bytes();assert r['status']==200 and _hash(b)==r['rawHash']
links=[i for i in Document(b).root.walk() if i.tag=='a' and i.text()=='Permit Number' and 'GeneralLookUp.aspx?PID=' in i.attrs.get('href','')]
assert len(links)==2
url=urljoin(r['url'],links[0].attrs['href'])
os.umask(0o077);t=PublicReadTransport(D/'little-rock-building-form',request_limit=2)
try:
 t.prepare(url)
 if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
 r=t.read_html(url);t.capture(dict(r,url=url,kind='PUBLIC_BUILDING_NUMBER_FORM',parentRawHash=_hash(b)))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 doc=Document(r['body']).root
 print(json.dumps(dict(status='READ',requests=t.requests,rawHash=_hash(r['body']),
  formActions=[i.attrs.get('action') for i in doc.walk() if i.tag=='form'],
  controls=[dict(id=i.attrs.get('id'),type=i.attrs.get('type')) for i in doc.walk() if i.tag=='input' and i.attrs.get('type')!='hidden'],
  cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
  http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)))
 raise SystemExit(1) from None
