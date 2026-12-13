"""Verify private receipts/captures; print only counts and publication boundaries."""
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json
from slc_source_review import review,load_pages

d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
a=ROOT/'.scratch/discovery-task-150'
plan=_json((a/'slc-source-20261213.plan.json').read_bytes())
packet=_json((d/'slc-source-plan-v2.private.json').read_bytes())
source=packet['source']
assert source['source_key']=='UT-SLC-ACTIVE-BUILDING-LAYER' and source['source_version']==3
assert source['status']=='PAUSED' and source['permission_status']=='REVIEW_REQUIRED'
assert source['configuration']['freshnessOutcome']=='STALE_NOT_RECENT_COVERAGE'
assert source['configuration']['latestAppliedDate']=='2025-04-03'
assert _hash((d/'slc-source-reviewed-v2.sql').read_bytes())==plan['sqlHash']
result=review(d,source['configuration']['manifestPins'])
assert result==plan['review']
assert result['contactFieldsRead'] is False and result['cityOpportunityCount'] is None
assert all(result[k]=='NOT_RUN' for k in ('details','contactsTab','attachments'))
pages=[p for name,pin in source['configuration']['manifestPins'].items() for p in load_pages(d/name,pin)]
assert len(pages)==15 and len({(p['url'],p['rawHash']) for p in pages})==11

def row(name):return _json((d/(name+'.private.json')).read_bytes())['rows'][0]
before=row('slc-source-before');after=row('slc-source-after')
receipt=row('slc-source-apply')['receipt'];repeat=row('slc-source-repeat')['receipt']
assert before['versions'][-1]['version']==2 and after['versions'][-1]['version']==3
assert before['versions']==after['versions'][:-1]
assert receipt['changed']==46 and repeat==dict(receipt,changed=0)
assert after['versions'][-1]['id']==378 and after['versions'][-1]['readStatus']=='READABLE_STALE'
assert after['versions'][-1]['status']=='PAUSED' and after['versions'][-1]['permission']=='REVIEW_REQUIRED'
assert after['records']==after['valid_records']==11 and after['mappings']==33 and after['routes']==1
assert after['lead_writes']==after['contact_writes']==0 and before['total_leads']==after['total_leads']==48
cached=_json((a/'austin-original-20261213.cached.json').read_bytes())
assert cached==_json((d/'austin-original-repeat.json').read_bytes())
assert (cached['parents'],cached['eligible'],cached['skipped'],cached['requests'],cached['cloudWrites'])==(8,0,8,0,0)
assert cached['outcome']=='UNCHANGED_CACHED'
tests=(a/'slc-austin-20261213.contacts.txt').read_text()
assert 'Ran 636 tests' in tests and tests.rstrip().endswith('OK')
assert 'Workspace verification passed.' in (a/'slc-austin-20261213.workspace.txt').read_text()
files=['scripts/contacts/run_discovery.py','scripts/contacts/test_run_discovery.py',
 'scripts/contacts/slc_source_review.py','scripts/contacts/test_slc_source_review.py',
 'scripts/contacts/austin_original_contacts.py','scripts/contacts/test_austin_original_contacts.py']
safe=dict(evidence='OBSERVED',projectRef='cqgahycxekkmjgowwldo',
 slc=dict(sourceId=378,sourceVersion=3,status='PAUSED',permission='REVIEW_REQUIRED',
 rawResponses=15,distinctCaptures=11,validArchivedHashes=11,fieldMappings=33,routes=1,
 latestPublishedAppliedDate='2025-04-03',sourceRecords=4243,cityOpportunityCount=None,
 contactFieldsRead=False,details='NOT_RUN',contactsTab='NOT_RUN',attachments='NOT_RUN',
 changed=46,repeatedChanges=0,leadWrites=0,contactWrites=0),
 austin=cached,archiveLeads=48,contactsTests=636,workspace='PASS',
 codeHashes={f:_hash((ROOT/f).read_bytes()) for f in files},
 cloudScopes=['private.discovery_source_catalog','private.discovery_region_source_routes',
 'private.discovery_records','private.discovery_field_mappings'],
 newBusinessLeads=0,newContactValues=0,productionWebDeployment=False)
out=json.dumps(safe,indent=2)+'\n'
(a/'slc-austin-20261213.actual.json').write_text(out)
print(out,end='')
