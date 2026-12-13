"""Private current source/parent snapshot and actual CLI capture -> reviewed SQL."""
from pathlib import Path
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json,_json_bytes
from fargo_primary_refresh import build,render
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
x=_json((d/'fargo-primary-binding-before.private.json').read_bytes())['rows'][0]['fargo']
m=_json((d/'fargo-worker-live.manifest.private.json').read_bytes());source=m['registry']['sources'][0];binding=m['binding']
live=d/'fargo-worker-binding-live'
captures=[_json(p.read_bytes()) for p in live.glob('capture-*.json')]
r=next(r for r in captures if r['url']==binding['url']);body=(live/r['rawFile']).read_bytes()
assert r['rawHash']==_hash(body)
response=dict(url=r['url'],status=r['status'],contentType=r['contentType'],observedAt=r['observedAt'],body=body)
packet=build(x,source,binding,binding['fargoReport'],response);sql=render(packet).encode()
assert len(packet['contacts'])==2 and all(c['existingId'] is not None for c in packet['contacts'])
assert len(sql)<1100000
for name,value in [('fargo-primary-refresh-v2.plan.private.json',_json_bytes(packet)),('fargo-primary-refresh-v2.reviewed.sql',sql)]:
 path=d/name
 if path.exists():assert path.read_bytes()==value
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(value)
print(json.dumps(dict(projectRef=packet['projectRef'],organization=packet['organization'],actor=packet['actor'],
 idempotencyKey=packet['idempotencyKey'],sourceId=338,sourceVersion=4,parentRecordId=117,
 planned=dict(records=1,reusedChannels=2,newCandidates=0,evidence=6,searches=1,leads=0),
 recordHash=packet['record']['raw_hash'],sqlHash=_hash(sql),sqlBytes=len(sql),cloudWrites=0),indent=2))
