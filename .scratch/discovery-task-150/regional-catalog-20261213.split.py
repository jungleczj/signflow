"""Render independent, reviewed per-source chunks below the API body limit."""
from pathlib import Path
import sys,json,os
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from catalog_archive import render
from discovery_archive_packet import _json,_hash
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
packet=_json((d/'regional-catalog-plan.private.json').read_bytes())
parts=[]
for idx,job in enumerate(packet['items']):
 regions={r['region_id'] for r in job['routes']}
 small=dict(packet,items=[job],regions=[g for g in packet['regions'] if g['id'] in regions])
 body=render(small).encode()
 assert len(body)<1800000
 name='catalog-v3-part-'+str(idx+1).zfill(2)+'.sql'
 path=d/name
 if path.exists():assert path.read_bytes()==body
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(body)
 parts.append(dict(file=name,sha256=_hash(body),bytes=len(body),source=job['source']['source_key'],
             sources=1,records=len(job['records']),routes=len(job['routes']),mappings=len(job.get('mappings',[]))))
print(json.dumps(parts,indent=2))
