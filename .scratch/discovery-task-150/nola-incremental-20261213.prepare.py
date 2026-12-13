"""Complete actual zero-candidate increment -> immutable pages and CAS checkpoint."""
from pathlib import Path
from datetime import date
import os,sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import build_packet,_json,_hash,_json_bytes
from discovery_checkpoint import render_checkpoint_sql,build_checkpoint_plan
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
reg=_json((D/'registered-registry-1213.private.json').read_bytes())['rows'][0]['registry']
snapshot=_json((D/'registered-checkpoints-1213.private.json').read_bytes())['rows'][0]['snapshot']
run=_json((D/'nola-incremental-1213.private.json').read_bytes())
assert run['outcome']=='COMPLETE' and run['mode']=='DELTA' and run['allPagesComplete'] and len(run['reads'])==1
assert run['reads'][0]['recordCount']==16 and run['reads'][0]['candidateCount']==0
source=next(s for s in reg['sources'] if s['id']==335);region=next(r for r in reg['regions'] if r['id']==37)
directories=list((D/'nola-incremental-1213').iterdir());assert len(directories)==1;directory=directories[0]
pin=_hash((directory/'manifest.json').read_bytes())
packet=build_packet(reg,capture_directory=directory,region_key=region['key'],source_key=source['key'],source_id=335,
 source_version=1,manifest_hash=pin,since=date.fromisoformat(run['since']),through=date.fromisoformat(run['throughExclusive']),mode='REVIEW')
raw=_json_bytes(packet)
pref=dict(projectRef=reg['projectRef'],source=dict(source,latest=True),region=region,previousCheckpoint=snapshot['checkpoints'][0],candidateBindings=[])
actor='system:task150:incremental-nola:20261213';intent='task150:incremental-nola:20261213:rev4'
plan=build_checkpoint_plan(raw,expected_packet_hash=_hash(raw),preflight=pref,actor_key=actor,idempotency_key=intent,mode='DELTA')
sql=render_checkpoint_sql(raw,expected_packet_hash=_hash(raw),preflight=pref,actor_key=actor,idempotency_key=intent,mode='DELTA')
sql=sql.replace("set local timezone='UTC';","set local timezone='UTC';\nset local role service_role;").encode()
for name,value in [('nola-incremental-packet.private.json',raw),('nola-incremental-checkpoint.private.json',_json_bytes(plan)),
 ('nola-incremental-reviewed.sql',sql)]:
 path=D/name
 if path.exists():assert path.read_bytes()==value
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(value)
print(json.dumps(dict(sourceId=335,regionId=37,mode='DELTA',records=16,candidates=0,manifestHash=pin,
 packetHash=_hash(raw),sqlHash=_hash(sql),sqlBytes=len(sql),actor=actor,idempotencyKey=intent,
 previousRevision=3,nextRevision=4,plannedPages=1,leadWrites=0,contactWrites=0,cloudWrites=0),indent=2))
