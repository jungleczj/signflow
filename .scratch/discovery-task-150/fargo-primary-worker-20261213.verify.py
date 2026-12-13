"""Assert the current worker and exact DB writes from private evidence only."""
from pathlib import Path
import sys,json,base64
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash
from fargo_primary_refresh import render
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212';a=ROOT/'.scratch/discovery-task-150'
red=_json((a/'fargo-primary-worker-20261213.red.json').read_bytes())
assert red['archiveCommands']==red['contacts']==0 and red['rejectionReasons']==['PRIMARY_RECORD_ADDRESS_UNIT_BINDING_MISMATCH']
scan=_json((a/'fargo-review-refresh-20261213.result.json').read_bytes())
assert len(scan['reads'])==1
scan=scan['reads'][0];assert (scan['outcome'],scan['recordCount'],scan['candidateCount'],scan['requests'])==('COMPLETE',13,1,2)
live=_json((a/'fargo-primary-worker-20261213.live.json').read_bytes())
assert (live['outcome'],live['requests'],live['archiveCommandCount'],live['originalContactCount'])==('READY_TO_ARCHIVE',2,1,2)
assert live['cloudWrites']==0 and live['archiveCommitted'] is False and live['fixedResearch']['readerCalls']==0
current=_json((a/'fargo-primary-worker-20261213.live-replay.json').read_bytes())
assert current==_json((a/'fargo-primary-worker-20261213.live-replay-repeat.json').read_bytes())
assert current['businessAssociationCaptured'] and current['confidenceComputed'] is False and current['buyerAuthorityConfirmed'] is False
packet=_json((d/'fargo-primary-refresh-v2.plan.private.json').read_bytes());sql=(d/'fargo-primary-refresh-v2.reviewed.sql').read_bytes()
assert render(packet).encode()==sql
plan=_json((a/'fargo-primary-refresh-20261213.plan.json').read_bytes());assert _hash(sql)==plan['sqlHash']
assert _hash(base64.b64decode(packet['record']['raw_payload']['body']))==plan['recordHash']
def row(name):return _json((d/(name+'.private.json')).read_bytes())['rows'][0]
before=row('fargo-primary-refresh-before');after=row('fargo-primary-refresh-after')
receipt=row('fargo-primary-refresh-apply')['receipt'];repeat=row('fargo-primary-refresh-repeat')['receipt']
assert receipt['changed']==8 and repeat==dict(receipt,changed=0)
assert row('fargo-primary-refresh-repeat-v2')['receipt']==repeat
assert before['records']==before['evidence']==before['searches']==0
assert after['records']==after['valid_records']==1 and after['evidence']==6 and after['searches']==1
assert before['lead_channels']==after['lead_channels']==2 and after['new_candidates']==0
assert before['total_leads']==after['total_leads']==48 and before['versions']==after['versions']
tests=(a/'fargo-primary-worker-20261213.contacts.txt').read_text();assert 'Ran 669 tests' in tests and tests.rstrip().endswith('OK')
assert 'Workspace verification passed.' in (a/'fargo-primary-worker-20261213.workspace.txt').read_text()
files=['scripts/contacts/primary_application_fields.py','scripts/contacts/primary_backfill.py',
 'scripts/contacts/primary_document_runner.py','scripts/contacts/run_primary_contacts.py',
 'scripts/contacts/fargo_primary_binding.py','scripts/contacts/test_fargo_primary_binding.py',
 'scripts/contacts/test_fargo_worker_binding.py','scripts/contacts/fargo_primary_refresh.py','scripts/contacts/test_fargo_primary_refresh.py']
safe=dict(evidence='OBSERVED',scope='FARGO_ONE_REGISTERED_SOURCE_ORIGINAL_CHAIN',sourceId=338,sourceVersion=4,parentRecordId=117,
 latestRead=dict(recentApplications=13,candidates=1,reportHTTP=2,detailHTTP=2),
 originalChannels=2,originalRole='CONTRACTOR',businessAssociationCaptured=True,confidenceComputed=False,
 buyerAuthority='UNKNOWN',reachability='UNKNOWN',recordWrites=1,evidenceWrites=6,searchWrites=1,newCandidateWrites=0,
 repeatChanges=0,archivedHashVerified=True,archiveTotalLeads=48,contactsTests=669,workspace='PASS',
 fixedExternalCalls=0,tenantAuthWrites=0,outreachCalls=0,productionWebDeployment=False,
 codeHashes={f:_hash((ROOT/f).read_bytes()) for f in files},
 remaining='Other regions, hidden/restricted attachments, true buyers, current sign-check scope and broad worker dispatch are not completed.')
out=json.dumps(safe,indent=2)+'\n';(a/'fargo-primary-worker-20261213.actual.json').write_text(out);print(out,end='')
