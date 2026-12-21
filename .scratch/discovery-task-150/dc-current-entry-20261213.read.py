"""Registered DC Scout current entry and official public lookup guide."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit,urljoin
from html.parser import HTMLParser
import sys,os,json,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
class Assets(HTMLParser):
 def __init__(self):super().__init__();self.scripts=[];self.links=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag=='script' and a.get('src'):self.scripts.append(a['src'])
  if tag=='a' and a.get('href') and re.search('scout|permit|application|privacy|terms',a.get('href',''),re.I):self.links.append(a['href'])
def run(name,url):
 t=PublicReadTransport(D/name,request_limit=2)
 try:
  t.prepare(url);delay=t.robots.crawl_delay('SignFlow-public-source-review') or 0
  if delay or t.robots.request_rate('SignFlow-public-source-review'):raise ScanError('RATE_REVIEW')
  r=t.read_html(url);t.capture(dict(r,url=url,kind='REGISTERED_PUBLIC_GUIDE_OR_PORTAL'))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  parser=Assets();parser.feed(r['body'].decode(errors='replace'))
  output=dict(name=name,status='ENTRY_READ',requests=t.requests,rawHash=_hash(r['body']),
    scripts=[urljoin(url,p) for p in parser.scripts],links=[urljoin(url,p) for p in parser.links],
    businessRecordsRead=False,contactsRead=False,cloudWrites=0)
 except Exception as e:
  output=dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)
 return output
if __name__=='__main__':
 os.umask(0o077)
 reg=_json((D/'registered-registry-1213.private.json').read_bytes())['rows'][0]['registry']
 assert next(s for s in reg['sources'] if s['id']==114)['url']=='https://scout.dob.dc.gov/'
 with ThreadPoolExecutor(max_workers=2) as pool:
  for x in pool.map(lambda args:run(*args),[('dc-scout-current','https://scout.dob.dc.gov/'),
    ('dc-official-resources','https://dob.dc.gov/service/online-resources')]):print(json.dumps(x))
