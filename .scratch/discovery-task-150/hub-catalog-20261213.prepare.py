"""Two reviewed official roots; generic builder retains dynamic source identities."""
from pathlib import Path
import sys,json,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json_bytes
from hub_catalog_archive import build,render,decode_record_body
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
registry=(d/'registry-after-catalog.private.json').read_bytes()
pin='sha256:addff695df85024913558afe98f8335edb9faf9683f9d1886802fbf1359bc12e'
assert _hash(registry)==pin
scopes=[dict(name='dsm',source=36,region=31,url='https://data.dsm.city/',packs=[
 ('POLICY','desmoines-data-alternative'),('ENTRY','desmoines-data-root'),('FEED','desmoines-hub-feed')]),
 dict(name='mpls',source=54,region=47,url='https://opendata.minneapolismn.gov/datasets',packs=[
 ('POLICY','minneapolis-current/opendata-entry'),('ENTRY','minneapolis-current/opendata-datasets'),('FEED','minneapolis-current/opendata-feed')])]
summary=[]
for scope in scopes:
 specs=[dict(role=role,directory=d/path,manifest_hash=_hash((d/path/'manifest.json').read_bytes())) for role,path in scope['packs']]
 packet=build(registry,pin,scope['source'],scope['region'],scope['url'],specs)
 sql=render(packet).encode();assert len(sql)<1000000
 for r in packet['items'][0]['records']:decode_record_body(r['raw_payload'])
 for suffix,value in [('plan.private.json',_json_bytes(packet)),('reviewed.sql',sql)]:
  path=d/('hub-'+scope['name']+'.'+suffix)
  if path.exists():assert path.read_bytes()==value
  else:
   with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(value)
 summary.append(dict(name=scope['name'],sourceKey=packet['items'][0]['source']['source_key'],counts=packet['counts'],
   sqlHash=_hash(sql),sqlBytes=len(sql),organization=packet['organization'],actor=packet['actor'],cloudWrites=0))
print(json.dumps(summary,indent=2))
