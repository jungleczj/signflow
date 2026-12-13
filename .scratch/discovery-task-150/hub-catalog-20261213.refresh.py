"""Reload actual DB directory identities then render the same captures again."""
from pathlib import Path
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json,_json_bytes
from hub_catalog_archive import build,render
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
old=_json((d/'registry-after-catalog.private.json').read_bytes())
current=_json((d/'hub-catalog-after.private.json').read_bytes())['rows'][0]
hashes={h['id']:h['configuration_hash'] for h in _json((d/'hub-catalog-hashes.private.json').read_bytes())['rows']}
reg=old['rows'][0]['registry'];reg['capturedAt']=current['checked_at']
for s in current['sources']:
 reg['sources'].append(dict(id=s['id'],key=s['source_key'],version=s['source_version'],kind=s['source_kind'],
  status=s['status'],permission=s['permission_status'],url=s['source_url'],endpoint=s['api_endpoint'],
  configuration=s['configuration'],configurationHash=hashes[s['id']]))
for r in current['routes']:
 reg['routes'].append(dict(sourceId=r['source_id'],regionId=r['region_id'],purpose=r['purpose'],priority=r['priority'],coverageScope=r['coverage_scope']))
raw=_json_bytes(old);pin=_hash(raw);out=[]
scopes=[('dsm',36,31,'https://data.dsm.city/',[('POLICY','desmoines-data-alternative'),('ENTRY','desmoines-data-root'),('FEED','desmoines-hub-feed')]),
 ('mpls',54,47,'https://opendata.minneapolismn.gov/datasets',[('POLICY','minneapolis-current/opendata-entry'),('ENTRY','minneapolis-current/opendata-datasets'),('FEED','minneapolis-current/opendata-feed')])]
for name,parent,region,url,packs in scopes:
 specs=[dict(role=role,directory=d/path,manifest_hash=_hash((d/path/'manifest.json').read_bytes())) for role,path in packs]
 previous=_json((d/('hub-'+name+'.plan.private.json')).read_bytes())
 packet=build(raw,pin,parent,region,url,specs,previous);sql=render(packet).encode()
 assert packet['counts']['newSources']==packet['counts']['newRoutes']==packet['counts']['newCaptureIdentities']==0
 assert 'insert into private.discovery_source_catalog' not in sql.decode()
 path=d/('hub-'+name+'.refresh-reviewed.sql')
 if path.exists():assert path.read_bytes()==sql
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(sql)
 out.append(dict(name=name,counts=packet['counts'],sqlHash=_hash(sql),sqlBytes=len(sql),cloudWrites=0))
print(json.dumps(out,indent=2))
