"""Verify the real original archive, preserve the source's roles and create a private replay receipt."""
import json
import os
from pathlib import Path
import sys
from copy import deepcopy

ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash
from structured_primary_archive import receipt_from_readback

D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def scope(label):
    return json.loads((D/f'nyc-current-primary-1221-{label}.private.json').read_bytes())['rows'][0]['scope']
before,after,repeat=map(scope,('before','after','repeat-after'))
assert before['originals'] is None and after==repeat and len(after['originals'])==1
assert before['parents']==after['parents']
assert after['rowCounts']==dict(before['rowCounts'],raw=before['rowCounts']['raw']+2,
                                receipts=before['rowCounts']['receipts']+1)
row,=after['originals']
assert row['hashValid'] and row['leadId']==83 and row['sourceId']==345
assert (row['subjects'],row['contacts'],row['confidenceCalculated'])==(3,0,False)
assert row['capturedSource']==dict(id=345,version=4)
assert (row['detailsStatus'],row['contactsStatus'],row['attachmentsStatus'])==('NOT_RUN',)*3
assert sorted(row['roles'])==['APPLICANT','FILING_REPRESENTATIVE','PROPERTY_OWNER']
manifest=json.loads((D/'nyc-current-primary-1221.plan.private.json').read_bytes())
run_manifest=json.loads((D/'nyc-current-primary-plan-1221/manifest-0001.private.json').read_bytes())
result=json.loads((D/'nyc-current-primary-actual-1221/result.private.json').read_bytes())
receipt=receipt_from_readback(manifest,result,after,run_manifest=run_manifest)
rejected=0
for part,field,value in (('originals','rawHash','sha256:'+'0'*64),
                         ('originals','resultCount',4),('parents','rawHash','sha256:'+'1'*64)):
    changed=deepcopy(after)
    changed[part][0][field]=value
    try:
        receipt_from_readback(manifest,result,changed,run_manifest=run_manifest)
    except ValueError:
        rejected+=1
assert rejected==3
out=D/'nyc-current-primary-1221.receipt.private.json'
raw=json.dumps(receipt,sort_keys=True).encode()
if out.exists():
    assert out.read_bytes()==raw and out.stat().st_mode & 0o077==0
else:
    with os.fdopen(os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as handle:
        handle.write(raw)
print(json.dumps(dict(sourceId=345,sourceVersion=4,leadId=83,originalRecordId=row['rawRecordId'],
    parentRecordId=manifest['lead']['parentRecordId'],originalHash=row['rawHash'],roleFields=row['subjects'],
    channels=row['contacts'],confidenceCalculated=False,rowsBefore=before['rowCounts'],rowsAfter=after['rowCounts'],
    originalSurfaces='NOT_RUN',repeatEqual=True,tamperedReadbacksRejected=rejected,cloudWrites=0),sort_keys=True))
