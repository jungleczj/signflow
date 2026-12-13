"""Follow only actual service catalog entries, metadata only."""
from pathlib import Path
from urllib.parse import urlencode
import sys,json,os
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport
from discovery_archive_packet import _hash
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
prior=d/'slc-service-catalog'
manifest=json.loads((prior/'manifest.json').read_bytes())
assert _hash((prior/'manifest.json').read_bytes())=='sha256:3efa2ab58900f150c0d8b20f70760147fc31beca932096341af86fd10ef35fdc'
entry=next(m for m in manifest if m['url']=='https://maps.slc.gov/server/rest/services/Accela?f=pjson')
raw=(prior/entry['rawFile']).read_bytes();assert _hash(raw)==entry['rawHash']
services=json.loads(raw)['services']
choices=[s for s in services if s['name'] in ('Accela/Accela_Permitting','Accela/AccelaPermit') and s['type']=='FeatureServer']
assert len(choices)==2
t=PublicReadTransport(d/'slc-published-services',request_limit=3)
os.umask(0o077)
t.prepare('https://maps.slc.gov/server/rest/services/Accela')
for s in choices:
 url='https://maps.slc.gov/server/rest/services/'+s['name']+'/'+s['type']+'?f=pjson'
 r=t.read(url);t.capture(dict(r,url=url,kind='PUBLISHED_SERVICE_METADATA'))
 if r['status']!=200:raise SystemExit('HTTP_STOP')
 data=json.loads(r['body'])
 if 'error' in data:raise SystemExit('SERVICE_ERROR')
 print(json.dumps(dict(url=url,layers=data.get('layers'),description=data.get('serviceDescription'),
  editing=data.get('editingInfo'),tables=data.get('tables'),capabilities=data.get('capabilities')),indent=2))
