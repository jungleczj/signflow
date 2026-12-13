"""Run current worker on exact production-archived original bytes, offline.

Private inputs/outputs only; stdout is aggregate. No invented archive receipt.
"""
from pathlib import Path
from hashlib import sha256
import json,base64,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from primary_document_runner import run_primary_documents
from discovery_archive_packet import _hash,_json
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
inp=(d/'fargo-primary-binding-before.private.json').read_bytes()
x=_json(inp)['rows'][0]['fargo'];s=max(x['sources'],key=lambda s:s['source_version']);l=x['lead'];p=x['parent']
assert x['projectRef']=='cqgahycxekkmjgowwldo' and s['id']==338 and s['source_version']==4
assert s['configuration_hash']=='sha256:6bb98a2af6ceb3c5965f5808ed6982e9fb0a80d8614eea3007e4ad60330e63d4'
assert p['id']==l['renovation_record_id']==117 and p['source_id']==s['id']
assert len(x['documents'])==1
doc=x['documents'][0];body=base64.b64decode(doc['raw_payload']['body'],validate=True)
assert _hash(body)==doc['raw_hash']
if '--use-live' in sys.argv:
 live=d/'fargo-worker-binding-live'
 captures=[_json(p.read_bytes()) for p in live.glob('capture-*.json')]
 captured=next(c for c in captures if c['url']==doc['source_url'])
 body=(live/captured['rawFile']).read_bytes();assert _hash(body)==captured['rawHash'] and captured['status']==200
 doc={**doc,'raw_hash':captured['rawHash'],'observed_at':captured['observedAt']}
report=base64.b64decode(p['raw_payload']['body'],validate=True);assert _hash(report)==p['raw_hash']
source=dict(id=s['id'],key=s['source_key'],version=s['source_version'],kind=s['source_kind'],status=s['status'],permission=s['permission_status'],
 permissionUrl=s['permission_url'],endpoint=s['api_endpoint'],configuration=s['configuration'])
binding=dict(leadId=l['id'],leadKey=l['lead_key'],regionKey='US:ND:CITY:FARGO',renovationRecordId=p['id'],
 parentRecord=dict(id=p['id'],recordId=p['source_record_id'],rawHash=p['raw_hash'],sourceId=s['id'],sourceVersion=4),
 sourceId=s['id'],sourceVersion=4,url=doc['source_url'],recordNeedle=p['source_record_id'],
 addressNeedle=p['address'],unitNeedle=l['unit'],actorKey='system:task150:fargo-worker-binding:20261213')
chain='--chain' in sys.argv
if chain:
 binding['fargoReport']=dict(bodyBase64=base64.b64encode(report).decode(),rawHash=p['raw_hash'],url=p['source_url'],status=200,
   sourceId=s['id'],sourceVersion=4,archiveRecordId=p['id'],observedAt=p['observed_at'])
os.umask(0o077)
if '--export-manifest' in sys.argv:
 assert chain
 manifest=dict(projectRef=x['projectRef'],organization=x['organization'],registry=dict(sources=[source]),binding=binding)
 path=d/'fargo-worker-live.manifest.private.json'
 with os.fdopen(os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'w') as h:json.dump(manifest,h)
 print(json.dumps(dict(sourceId=338,sourceVersion=4,parentRecordId=117,manifestPrepared=True,cloudWrites=0)))
 raise SystemExit(0)
suffix=('-live-final' if '--use-live' in sys.argv else '-final' if '--final' in sys.argv else '')
out=d/(('fargo-worker-binding-after' if chain else 'fargo-worker-binding-before')+suffix+('-repeat' if '--repeat' in sys.argv else ''))
out.mkdir(mode=0o700)
def transport(url,**limits):
 assert url==doc['source_url'] and limits['follow_redirects'] is False
 return dict(url=url,status=200,body=body,contentType='text/html; charset=utf-8',observedAt=doc['observed_at'])
def capture(envelope):
 assert envelope['rawHash']==_hash(envelope['body'])==doc['raw_hash']
 path=out/(envelope['rawHash'][7:]+'.response')
 with os.fdopen(os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'wb') as h:h.write(envelope['body'])
 return dict(captureCommitted=True,rawHash=envelope['rawHash'],rawFile=path.name)
result=run_primary_documents(source,binding,transport=transport,capture=capture)
safe=dict(outcome=result['outcome'],archiveCommands=len(result['archiveCommands']),
 contacts=result['originalContactCount'],surfaceStatus=result.get('surfaceStatus'),
 rejectionReasons=[a.get('reason') for a in result.get('attempts',[]) if a.get('reason')],
 sourceId=338,sourceVersion=4,parentRecordId=117,realArchivedBytes=True,networkRequests=0,cloudWrites=0,
 archiveCommitted=result['archiveCommitted'],buyerAuthorityConfirmed=False,confidenceComputed=False)
if chain:
 subjects=result['archiveCommands'][0]['primaryExtraction']['subjects']
 safe['businessAssociationCaptured']=bool(subjects[0].get('businessName'))
(out/'result.private.json').write_text(json.dumps(result,default=lambda v:base64.b64encode(v).decode() if isinstance(v,bytes) else None))
print(json.dumps(safe))
if chain:assert safe['archiveCommands']==1 and safe['contacts']==2 and safe['archiveCommitted'] is False
else:assert safe['archiveCommands']==0 and safe['contacts']==0
