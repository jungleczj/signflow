"""Only actual lookup links and GIS layer explicitly present in original bytes."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin,urlsplit
import sys,os,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_application_fields import Document
from discovery_archive_packet import _json,_hash
from run_discovery import PublicReadTransport,ScanError
from importlib.util import spec_from_file_location,module_from_spec
spec=spec_from_file_location('entry_reader',Path(__file__).with_name('anchorage-vegas-20261213.read.py'))
helper=module_from_spec(spec);spec.loader.exec_module(helper)
D=helper.D
def urls():
 p=D/'anchorage-current';m=_json((p/'manifest.json').read_bytes());row=m[-1];raw=(p/row['rawFile']).read_bytes()
 assert _hash(raw)==row['rawHash'] and row['status']==200
 root=Document(raw).root
 number=next(n.attrs['href'] for n in root.walk() if n.tag=='a' and n.text()=='Permit Number' and n.attrs.get('href','').startswith('GeneralLookUp.aspx?PID='))
 number=urljoin(row['url'],number)
 p=D/'vegas-gis-current';m=_json((p/'manifest.json').read_bytes());row=m[-1];raw=(p/row['rawFile']).read_bytes()
 assert _hash(raw)==row['rawHash'] and _json(raw)['layers'][0]['id']==0
 layer=row['url'].split('?')[0]+'/0?f=pjson'
 return number,layer
def run(name,url,kind):
 t=PublicReadTransport(D/name,request_limit=2)
 try:
  t.prepare(url)
  if t.robots.crawl_delay('SignFlow-public-source-review') or t.robots.request_rate('SignFlow-public-source-review'):
   raise ScanError('POLICY_RATE_REVIEW')
  r=t.read(url) if kind=='GIS_LAYER' else t.read_html(url);t.capture(dict(r,url=url,kind=kind))
  if r['status']!=200:raise ScanError('HTTP_STOP')
  result=dict(name=name,status='PUBLIC_METADATA_READ',requests=t.requests,rawHash=_hash(r['body']))
  if kind=='GIS_LAYER':
   data=_json(r['body'])
   if data.get('error'):raise ScanError('GIS_ERROR')
   result.update(name=data.get('name'),objectId=data.get('objectIdField'),
    fields=[{k:v for k,v in f.items() if k in ('name','alias','type')} for f in data.get('fields',[])],
    queryStats=data.get('advancedQueryCapabilities',{}).get('supportsStatistics'))
  else:
   parser=helper.Elements();parser.feed(r['body'].decode(errors='replace'))
   result.update(fields=parser.fields,publishedScriptPaths=[urlsplit(u).path for tag,u in parser.links if tag=='script'])
  result.update(businessRecordsRead=False,contactsRead=False,cloudWrites=0)
 except Exception as e:
  result=dict(name=name,status='STOPPED',reason=str(e) if isinstance(e,ScanError) else type(e).__name__,requests=t.requests,
   http=[dict(status=r['status'],bytes=r['bytes']) for r in t.manifest],cityOpportunityCount=None,cloudWrites=0)
 return result
if __name__=='__main__':
 os.umask(0o077);number,layer=urls()
 with ThreadPoolExecutor(max_workers=2) as pool:
  for r in pool.map(lambda args:run(*args),[('anchorage-number-form',number,'PUBLISHED_LOOKUP_FORM'),('vegas-gis-layer',layer,'GIS_LAYER')]):print(json.dumps(r))
