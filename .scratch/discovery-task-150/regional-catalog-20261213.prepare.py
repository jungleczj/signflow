"""Pinned private artifact -> reviewed local SQL only; no connection."""
from pathlib import Path
import sys,json,os
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json_bytes
from catalog_archive import build,render,ACTOR
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
pins={
'data.colorado.gov':'sha256:b7ca36fed8bb3213231adb5b64c83eef9c9b7d178d15b89caed158cde3120cad',
'data.ct.gov':'sha256:f7d4d3f1be26d0397c5afedb3f60040b36e1bb65c9f81e014af2da149da45338',
'data.honolulu.gov':'sha256:f3e8bab84b11f72f772ed4989b51e8cdd4786e623e00195267b128b8c4653b0b',
'data.kcmo.org':'sha256:c17dda2f530387c11a670479d10695e7fde258e3ae4123d1451b2d4013f622f5',
'data.mo.gov':'sha256:cb52b0a3549a7787703258a32393731205711aaacab4112950a3ba885038cb62',
'data.nj.gov':'sha256:f98e50a920428f5d3eaaaae5052466a06e4775f89898f636a5e06ce3621d5244',
'data.ny.gov':'sha256:7976670d4a336bcaccf7e0ca565ba9fbeacd54dde9eccc861d763d04b69efb56',
'data.pa.gov':'sha256:f2858638fbd5f547c629340ed40c360e8f49623d429a32097a2999f1c88a5c44',
'data.wa.gov':'sha256:36d7c1a144ef80c8707670ed7e5f385c127c1dbd52371ec1473eba8a00c557a0',
'opendata.maryland.gov':'sha256:2403a38ece1d54dc287c91f6d20b009e05fe7978b6e313e24e2314ceed6f6b2e',
}
args=((d/'registry-1213.private.json').read_bytes(),
 'sha256:669212721f984d6d9f88d2f1799d1d66fdca06fa6cae8084d8e3c9059bd869f9',d/'regional-catalog',pins)
options=dict(maryland_directory=d/'maryland-statewide',
 maryland_pin='sha256:7bf9f539fa85747afd6df299454e2bdac2fa056efbafe90108fd7f031426fdc4')
packet=build(*args,**options)
check_sql=render(packet)
for name,value in [('regional-catalog-plan.private.json',_json_bytes(packet)),('regional-catalog-write-v3.sql',check_sql.encode())]:
 path=d/name
 if path.exists():assert path.read_bytes()==value
 else:
  with os.fdopen(os.open(path,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as h:h.write(value)
print(json.dumps(dict(project='cqgahycxekkmjgowwldo',actor=ACTOR,organization=packet['organization'],
 sourceCount=len(packet['items']),recordCount=sum(len(i['records']) for i in packet['items']),
 routeCount=sum(len(i['routes']) for i in packet['items']),mappingCount=sum(len(i.get('mappings',[])) for i in packet['items']),
 sources=[dict(key=j['source']['source_key'],kind=j['source']['source_kind'],status=j['source']['status'],
   permission=j['source']['permission_status']) for j in packet['items']],
 sqlHash=_hash(check_sql.encode()),sqlBytes=len(check_sql.encode()),cloudWrites=0),indent=2))
