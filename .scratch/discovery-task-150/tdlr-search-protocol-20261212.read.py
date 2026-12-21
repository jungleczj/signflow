"""Existing fixed TDLR Search page/robots only; protocol metadata, no project rows or POST."""
from pathlib import Path
from hashlib import sha256
from urllib.parse import urljoin,urlsplit
import json,re,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_primary_contacts import PublicOriginalTransport
from primary_application_fields import Document
base=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=json.loads((base/'registry.private.json').read_text())['rows'][0]['registry']
s=next(s for s in registry['sources'] if s['id']==339)
class ResearchTransport(PublicOriginalTransport):
 def capture(self,e):
  if isinstance(e.get('contentType'),str) and 'html' in e['contentType'].lower():
   original=e['body'];text=original.decode('utf-8','replace')
   text=re.sub(r'<input\b[^>]*\btype=[\"\']hidden[\"\'][^>]*>','',text,flags=re.I)
   text=re.sub(r'\bnonce=[\"\'][^\"\']*[\"\']','nonce="[REMOVED]"',text,flags=re.I)
   e={**e,'body':text.encode(),'originalResponseHash':'sha256:'+sha256(original).hexdigest(),
      'rawProofReady':False,'format':'REDACTED_PROTOCOL_HTML_NOT_ORIGINAL_BYTES'}
  return super().capture(e)
t=ResearchTransport(base/'tdlr-search-protocol',s,{'url':s['url']})
r=t(s['url'],timeout_seconds=15,max_bytes=1_000_000,follow_redirects=False)
summary={'url':s['url'],'requests':t.requests,'httpStatus':r.get('status'),'outcome':r.get('outcome'),
 'stops':t.stops,'failures':t.failures,'projectRecordsRead':0,'postRequests':0,'cloudWrites':0,'rawProofReady':False}
if r.get('status')==200 and 'body' in r:
 nodes=list(Document(r['body']).root.walk())
 scripts=[urljoin(s['url'],n.attrs['src']) for n in nodes if n.tag=='script' and n.attrs.get('src')]
 summary['sameOriginScripts']=[x for x in scripts if urlsplit(x).netloc=='www.tdlr.texas.gov']
 summary['forms']=[{'method':n.attrs.get('method'),'action':n.attrs.get('action')} for n in nodes if n.tag=='form']
 summary['inputFieldNames']=sorted({n.attrs.get('name') or n.attrs.get('id') for n in nodes if n.tag in ('input','select') and (n.attrs.get('name') or n.attrs.get('id'))})
t.save('protocol-summary.private.json',json.dumps(summary,sort_keys=True).encode())
print(json.dumps(summary))
