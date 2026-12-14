"""Bounded registered Little Rock metadata and normal public portal entry."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _hash
ROOT_PRIVATE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
JOBS=[('little-rock-current-layer','https://maps.littlerock.gov/server/rest/services/Permits/MapServer/0?f=pjson'),
 ('little-rock-current-portal','https://permitpayment.littlerock.gov/ips_PD/Views/CDR/CDRLookUpMain.aspx')]
def read(job):
 name,url=job;t=PublicReadTransport(ROOT_PRIVATE/name,request_limit=2)
 try:
  t.prepare(url)
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
  r=t.read(url);t.capture(dict(r,url=url,kind='REGISTERED_PUBLIC_ENTRY'))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  x=json.loads(r['body']) if 'f=pjson' in url else None
  print(json.dumps(dict(source=name,status='READ',requests=t.requests,rawHash=_hash(r['body']),
   fields=[f['name'] for f in x.get('fields',[])] if isinstance(x,dict) else None,
   metadata={k:x.get(k) for k in ('capabilities','maxRecordCount','advancedQueryCapabilities')} if isinstance(x,dict) else None,
   cloudWrites=0)),flush=True)
 except Exception as e:
  print(json.dumps(dict(source=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)),flush=True)
if __name__=='__main__':
 os.umask(0o077)
 with ThreadPoolExecutor(max_workers=2) as executor:list(executor.map(read,JOBS))
