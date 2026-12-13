"""Read official ArcGIS Hub DCAT-US feed metadata once after the required gap."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash,_instant
BASE=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
old=BASE/'opendata-entry';robot=_json((old/'manifest.json').read_bytes())[0];raw=(old/robot['rawFile']).read_bytes()
last=_json((BASE/'opendata-datasets/manifest.json').read_bytes())[-1]
assert robot['status']==200 and _hash(raw)==robot['rawHash']
now=datetime.now(timezone.utc)
assert timedelta(seconds=60)<=now-_instant(last['observedAt'])<timedelta(hours=1)
assert now-_instant(robot['observedAt'])<timedelta(hours=1)
policy=RobotFileParser();policy.parse(raw.decode().splitlines())
assert policy.crawl_delay('SignFlow-public-source-review')==60 and not policy.request_rate('SignFlow-public-source-review')
url='https://opendata.minneapolismn.gov/api/feed/dcat-us/1.1.json'
assert policy.can_fetch('SignFlow-public-source-review',url)
os.umask(0o077);t=PublicReadTransport(BASE/'opendata-feed',request_limit=1)
t.origin=urlsplit(url);t.robots=policy
t.capture(dict(robot,body=raw,kind='CACHED_ROBOTS_REFERENCE',httpRequestIssued=False))
try:
 r=t.read(url)
 if len(r['body'])>8000000:raise ScanError('BODY_LIMIT')
 t.capture(dict(r,url=url,kind='OFFICIAL_DCAT_US_FEED',sourceId=54,
    feedSpecificationUrl='https://doc.esri.com/en/arcgis-hub/latest/build/federate-data.html'))
 if r['status']!=200:raise ScanError('HTTP_STOP')
 data=_json(r['body']);items=data.get('dataset')
 if not isinstance(items,list):raise ScanError('DCAT_SCHEMA')
 rows=[i for i in items if any(s in (i.get('title') or '').lower() for s in ('permit','ccs','licens'))]
 summary=[dict(identifier=i.get('identifier'),title=i.get('title'),modified=i.get('modified'),
   license=i.get('license'),accessLevel=i.get('accessLevel'),landingPage=i.get('landingPage'),
   distributions=[{k:v for k,v in x.items() if k in ('title','accessURL','downloadURL','format','mediaType','conformsTo','describedBy')}
     for x in i.get('distribution',[])]) for i in rows]
 print(json.dumps(dict(status='OFFICIAL_FEED_METADATA_ONLY',requests=t.requests,rawHash=_hash(r['body']),
   datasets=len(items),relevantDatasets=summary,topFields=list(data),
   originalApplicationCount=None,contactCount=None,cloudWrites=0)))
except Exception as e:
 print(json.dumps(dict(status='STOPPED',requests=t.requests,reason=str(e) if isinstance(e,ScanError) else type(e).__name__)))
 raise SystemExit(1) from None
