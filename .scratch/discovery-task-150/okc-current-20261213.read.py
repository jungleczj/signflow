"""Bounded independent OKC city guides, excluding denied Accela origin."""
from pathlib import Path
from datetime import datetime,timezone,timedelta
from urllib.parse import urlsplit,urljoin
from urllib.robotparser import RobotFileParser
from html.parser import HTMLParser
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash,_instant
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
BASE=D/'okc-current';os.umask(0o077)
registry=_json((D/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
source=next(s for s in registry['sources'] if s['id']==81)
assert source['key']=='OK-OKC-PERMITS' and source['version']==1
assert any(r['sourceId']==81 and r['regionId']==73 for r in registry['routes'])
URLS={'guide':'https://www.okc.gov/Government/About-OKC/Guide-to-City-Government',
 'development':'https://www.okc.gov/Government/Departments/Development-Services'}
class Links(HTMLParser):
 def __init__(self):super().__init__();self.urls=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('a','iframe') and (a.get('href') or a.get('src')):
   self.urls.append(a.get('href') or a['src'])
stage=sys.argv[1]
if stage=='robots':
 t=PublicReadTransport(BASE/'robots',request_limit=1)
 try:
  t.prepare(URLS['guide'])
  delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
  print(json.dumps(dict(stage=stage,status='POLICY_ONLY',requests=t.requests,crawlDelay=delay,
    requestRatePresent=bool(t.robots.request_rate('SignFlow-public-source-review')))))
 except Exception as e:
  print(json.dumps(dict(stage=stage,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests)))
  raise SystemExit(1) from None
else:
 assert stage in URLS
 p=BASE/'robots';i=_json((p/'manifest.json').read_bytes())[0];raw=(p/i['rawFile']).read_bytes()
 assert i['kind']=='ROBOTS' and i['status'] in (200,404) and _hash(raw)==i['rawHash']
 assert i['url']=='https://www.okc.gov/robots.txt'
 policy=RobotFileParser();policy.parse(raw.decode().splitlines() if i['status']==200 else ['User-agent: *','Disallow:'])
 delay=policy.crawl_delay('SignFlow-public-source-review') or 0
 assert delay<=60 and not policy.request_rate('SignFlow-public-source-review')
 last=i['observedAt']
 if stage=='development':
  prior=_json((BASE/'guide/manifest.json').read_bytes())[-1]
  assert prior['status']==200;last=prior['observedAt']
 now=datetime.now(timezone.utc)
 assert timedelta(seconds=delay)<=now-_instant(last)<timedelta(hours=1)
 assert now-_instant(i['observedAt'])<timedelta(hours=1)
 url=URLS[stage];assert policy.can_fetch('SignFlow-public-source-review',url)
 t=PublicReadTransport(BASE/stage,request_limit=1);t.origin=urlsplit(url);t.robots=policy
 t.capture(dict(i,body=raw,kind='CACHED_ROBOTS_REFERENCE',httpRequestIssued=False))
 try:
  r=t.read_html(url);t.capture(dict(r,url=url,kind='OFFICIAL_PUBLIC_GUIDE',sourceId=81))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  text=r['body'].decode(errors='replace');p=Links();p.feed(text)
  links=[urljoin(url,x) for x in p.urls if any(k in x.lower() for k in ('permit','develop','access','licens','report','data','public-record'))]
  print(json.dumps(dict(stage=stage,status='GUIDE_ONLY',requests=t.requests,rawHash=_hash(r['body']),
    submittedSearchGuidePresent='Search Submitted Building Permits' in text,
    supportingDocumentsMentioned='supporting documents' in text,
    publishedLinks=links,originalApplicationCount=None,originalContacts=None,cloudWrites=0)))
 except Exception as e:
  print(json.dumps(dict(stage=stage,status='STOPPED',requests=t.requests,reason=str(e) if isinstance(e,ScanError) else type(e).__name__)))
  raise SystemExit(1) from None
