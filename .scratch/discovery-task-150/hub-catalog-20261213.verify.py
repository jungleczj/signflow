"""Actual catalog writes and bounded lossless captures, not business coverage."""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json
from hub_catalog_archive import decode_record_body,ACTOR,SCOPE
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212';a=ROOT/'.scratch/discovery-task-150'
def row(name):return _json((d/(name+'.private.json')).read_bytes())['rows'][0]
before=row('hub-catalog-before');after=row('hub-catalog-after')
assert not before['sources'] and not before['records'] and not before['routes']
assert before['parents']==after['parents'] and before['total_leads']==after['total_leads']==48
assert len(after['sources'])==len(after['routes'])==2 and len(after['records'])==6 and after['contact_writes']==0
sources={s['source_key']:s for s in after['sources']};compressed=0;results=[]
plans=_json((a/'hub-catalog-20261213.plan.json').read_bytes())
for summary in plans:
 name=summary['name'];source=sources[summary['sourceKey']]
 assert source['source_kind']=='CATALOG' and source['status']=='DISCOVERED' and source['permission_status']=='REVIEW_REQUIRED'
 assert source['early_lead_ready'] is False and source['sample_readable'] is False and source['actor_key']==ACTOR
 packet=_json((d/('hub-'+name+'.plan.private.json')).read_bytes());expected=packet['items'][0]['records']
 originals={(r['source_record_id'],r['raw_hash']):r for r in expected}
 records=[r for r in after['records'] if r['source_id']==source['id']]
 assert len(records)==3 and len(originals)==3
 for r in records:
  old=originals[r['source_record_id'],r['raw_hash']];raw=decode_record_body(r['raw_payload'])
  assert raw==decode_record_body(old['raw_payload']) and _hash(raw)==r['raw_hash']
  assert r['raw_payload']['archiveReview']['organization']==SCOPE and r['actor_key']==ACTOR
  if r['raw_payload']['format']=='HTTP_RESPONSE_BODY_BASE64_GZIP_V1':compressed+=1
 route=next(r for r in after['routes'] if r['source_id']==source['id'])
 assert route['purpose']=='DIRECTORY' and route['region_id']==(31 if name=='dsm' else 47)
 receipt=row('hub-'+name+'-apply')['receipt'];repeat=row('hub-'+name+'-repeat')['receipt']
 assert receipt['changed']==5 and repeat==dict(receipt,changed=0)
 refresh=row('hub-'+name+'-refresh-repeat')['receipt'];assert refresh['changed']==refresh['sources']==refresh['routes']==0
 assert _hash((d/('hub-'+name+'.reviewed.sql')).read_bytes())==summary['sqlHash']
 results.append(dict(sourceId=source['id'],regionId=route['region_id'],datasets=source['configuration']['datasets'],
  records=3,archivedHashesVerified=3,initialChanges=5,repeatedChanges=0,dbIdentityRefreshChanges=0))
assert compressed==2
tests=(a/'hub-catalog-20261213.tests.txt').read_text();assert 'Ran 8 tests' in tests and tests.rstrip().endswith('OK')
assert 'Workspace verification passed.' in (a/'hub-catalog-20261213.workspace.txt').read_text()
safe=dict(evidence='OBSERVED',sources=results,sourceStatus='DISCOVERED',sourcePermission='REVIEW_REQUIRED',
 sourceKind='CATALOG',datasets=349,rawRecords=6,validRawHashes=6,gzipRecords=2,routes=2,newBusinessLeads=0,
 newContactValues=0,archiveTotalLeads=48,tenantAuthWrites=0,sourceActivations=0,productionWebDeployment=False,
 tests=8,workspace='PASS',codeHashes={f:_hash((ROOT/f).read_bytes()) for f in (
 'scripts/contacts/hub_catalog_archive.py','scripts/contacts/test_hub_catalog_archive.py')})
out=json.dumps(safe,indent=2)+'\n';(a/'hub-catalog-20261213.actual.json').write_text(out);print(out,end='')
