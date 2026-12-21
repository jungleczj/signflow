"""Exact scoped production before/after/repeat and immutable-parent checks."""
from pathlib import Path
import json
ROOT=Path(__file__).resolve().parents[2];D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def read(name):return json.loads((D/(name+'.private.json')).read_bytes())['rows'][0]['result']
before,after,repeat=map(read,('parent-site-before-1220','parent-site-after-1220','parent-site-repeat-1220'))
assert after['counts']==dict(before['counts'],raw=before['counts']['raw']+4,searches=before['counts']['searches']+2)
assert {k:v for k,v in after.items() if k!='observedAt'}=={k:v for k,v in repeat.items() if k!='observedAt'}
assert all(before[k]==after[k] for k in ('leadHash','candidateHash','parentHash','oldOriginalHash'))
assert len(after['originals'])==2 and {r['leadId'] for r in after['originals']}=={8,9}
assert sum(r['subjects'] for r in after['originals'])==5
assert all(r['hashValid'] and r['contacts']==0 and r['confidenceCalculated'] is False for r in after['originals'])
assert len(after['receipts'])==2 and all(r['outcome']=='FOUND' for r in after['receipts'])
summary=dict(evidence='OBSERVED',projectRef=after['projectRef'],counts=after['counts'],
 newRawRecords=4,newSearchReceipts=2,newLeads=0,newContactCandidates=0,newSourceVersions=0,
 originalSubjects=5,originalContacts=0,originalRawHashesValid=True,repeatDelta=0,
 leadsUnchanged=True,candidatesUnchanged=True,parentsUnchanged=True,previousOriginalsUnchanged=True,
 originalRecords=after['originals'],receipts=after['receipts'])
print(json.dumps(summary,sort_keys=True))
