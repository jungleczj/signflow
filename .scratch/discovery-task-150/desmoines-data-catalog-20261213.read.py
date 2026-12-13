"""Read published Socrata metadata from the official replacement directory."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant
from run_discovery import PublicReadTransport,ScanError
from regional_catalog import request_url,inspect_page
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
root=d/'desmoines-data-root';m=_json((root/'manifest.json').read_bytes())
page=m[-1];body=(root/page['rawFile']).read_bytes()
assert page['status']==200 and _hash(body)==page['rawHash'] and b'opendata-ui/assets' in body
robot=m[0];raw=(root/robot['rawFile']).read_bytes()
assert robot['status']==200 and _hash(raw)==robot['rawHash']
age=datetime.now(timezone.utc)-_instant(page['observedAt']);assert timedelta(seconds=60)<=age<timedelta(hours=1)
policy=RobotFileParser();policy.parse(raw.decode().splitlines())
url=request_url('data.dsm.city',0)
assert policy.crawl_delay('SignFlow-public-source-review')==60 and policy.request_rate('SignFlow-public-source-review') is None
assert policy.can_fetch('SignFlow-public-source-review',url)
os.umask(0o077);t=PublicReadTransport(d/'desmoines-data-catalog',request_limit=1)
t.origin=urlsplit(url);t.robots=policy;t.capture(dict(robot,body=raw,cacheReused=True))
try:
 r=t.read(url);t.capture(dict(r,url=url,kind='OFFICIAL_PERMIT_DATASET_CATALOG'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 rows,total=inspect_page(_json(r['body']),'data.dsm.city',100)
 if len(rows)!=total:raise ScanError('CATALOG_INCOMPLETE')
 print(json.dumps(dict(status='CATALOG_READ',newRequests=t.requests,priorPolicyDelaySeconds=60,
  total=total,datasets=rows,recordsRead=False,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,newRequests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None)))
 raise SystemExit(1) from None
