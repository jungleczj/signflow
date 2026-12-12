"""Offline byte-bound packet construction from real six-city reads, no cloud writes."""
from pathlib import Path
from datetime import date
from hashlib import sha256
import json,os,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import build_packet,_json_bytes
base=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
reg=json.loads((base/'registry.private.json').read_text())['rows'][0]['registry']
plans=json.loads((base/'plans.private.json').read_text());summary=[]
for p in plans:
 sid=p['selectedSourceId'];root=base/'runs'/(str(sid)+'-raw');dirs=[d.parent for d in root.glob('*/manifest.json')]
 assert len(dirs)==1
 capture=dirs[0];digest='sha256:'+sha256((capture/'manifest.json').read_bytes()).hexdigest()
 try:
  packet=build_packet(reg,capture_directory=capture,region_key=p['selectedRegionKey'],source_key=p['selectedSourceKey'],
   source_id=sid,source_version=p['selectedSourceVersion'],manifest_hash=digest,since=date.fromisoformat(p['since']),
   through=date.fromisoformat(p['throughExclusive']),mode='REVIEW')
  data=_json_bytes(packet);target=base/'runs'/(str(sid)+'-packet.private.json')
  with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(data)
  summary.append({'sourceId':sid,'packetHash':'sha256:'+sha256(data).hexdigest(),'outcome':'PACKET_READY',
   'records':len(packet['records']),'candidates':len(packet['candidates']),
   'siteUnproven':sum(c['siteStatus']=='SITE_NOT_PROVEN' for c in packet['candidates'])})
 except ValueError as error:summary.append({'sourceId':sid,'outcome':'STOPPED','reason':str(error)})
print(json.dumps(summary))
with os.fdopen(os.open(base/'packet-safe-summary.private.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:json.dump(summary,f,indent=2)
