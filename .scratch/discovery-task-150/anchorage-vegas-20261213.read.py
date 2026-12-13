"""Bounded ordinary reads of registered entries and published official GIS."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from html.parser import HTMLParser
from urllib.parse import urlsplit,urljoin
import os,json,sys,re
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from run_discovery import PublicReadTransport,ScanError
from discovery_archive_packet import _json,_hash
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
REG=_json((D/'registry-after-catalog.private.json').read_bytes())['rows'][0]['registry']
class Elements(HTMLParser):
 def __init__(self):super().__init__();self.links=[];self.fields=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag in ('script','a','iframe') and (a.get('src') or a.get('href')):
   self.links.append((tag,a.get('src') or a.get('href')))
  if tag in ('input','select','form'):
   self.fields.append(dict(tag=tag,**{k:v for k,v in a.items() if k in ('name','id','type','method','action') and not str(v).startswith('__')}))
def run(sid,name,url,kind):
 source=next(s for s in REG['sources'] if s['id']==sid)
 assert not any(s['key']==source['key'] and s['version']>source['version'] for s in REG['sources'])
 t=PublicReadTransport(D/name,request_limit=2)
 try:
  t.prepare(url)
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  r=t.read(url) if kind=='GIS_METADATA' else t.read_html(url)
  t.capture(dict(r,url=url,kind=kind,parentSourceId=sid))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  result=dict(parentSourceId=sid,name=name,status='METADATA_OR_ENTRY_READ',requests=t.requests,rawHash=_hash(r['body']))
  if kind=='GIS_METADATA':
   data=_json(r['body'])
   if data.get('error'):raise ScanError('GIS_ERROR')
   result.update(layers=data.get('layers'),fields=[{k:v for k,v in f.items() if k in ('name','alias','type')} for f in data.get('fields',[])],
     capabilities=data.get('capabilities'))
  else:
   text=r['body'].decode(errors='replace')
   if re.search(r'<title[^>]*>[^<]*(sign in|captcha|access denied|just a moment)',text,re.I):raise ScanError('ACCESS_STOP')
   parser=Elements();parser.feed(text)
   result.update(fields=parser.fields,publishedLinks=sorted(set(urljoin(url,u) for tag,u in parser.links
     if tag in ('script','iframe') or re.search('permit|activity|building|search|report|development',u,re.I))))
  result.update(businessRecordsRead=False,contactsRead=False,cloudWrites=0)
 except Exception as e:
  result=dict(parentSourceId=sid,name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,
   requests=t.requests,http=[dict(kind=r['kind'],status=r['status'],bytes=r['bytes']) for r in t.manifest],
   cityOpportunityCount=None,contactsCount=None,cloudWrites=0)
 return result
if __name__=='__main__':
 os.umask(0o077)
 jobs=[(4,'anchorage-current','https://www.muni.org/PermitCenter/Views/CDR/CDRLookUpMain.aspx','REGISTERED_PUBLIC_ENTRY'),
  (64,'vegas-current','https://www.lasvegasnevada.gov/CheckStatus','REGISTERED_PUBLIC_ENTRY'),
  (64,'vegas-gis-current','https://mapdata.lasvegasnevada.gov/clvgis/rest/services/DevelopmentServices/BuildingPermits/MapServer?f=pjson','GIS_METADATA')]
 with ThreadPoolExecutor(max_workers=2) as pool:
  for result in pool.map(lambda x:run(*x),jobs):print(json.dumps(result))
