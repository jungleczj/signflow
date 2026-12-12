"""Read-only replay of signed-off byte hashes and private/anon database evidence. No network."""
from pathlib import Path
from collections import Counter
import sys,json
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from austin_sign_archive import plan,render
from discovery_archive_packet import _hash,_json
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def results(name):return _json((d/(name+'.private.json')).read_bytes())['rows']
def response(path):
    record=_json((path/'manifest.json').read_bytes())[1]
    raw=(path/record['rawFile']).read_bytes()
    assert record['status']==200 and record['rawHash']==_hash(raw)
    return raw
c=plan((d/'tx-sign-verified.private.json').read_bytes(),
   'sha256:5cbf416fdadb438931cfba12902abf51e8811100280662716e2bada147339048',d/'tx-sign-354',
   'sha256:86e52e73f5ac269c343d0241b4b23f47466a9bf828f887ffbd21ceaff8eb1834')
sql=render(c).encode()
assert sql==(d/'tx-sign-archive.private.sql').read_bytes()
assert _hash(sql)=='sha256:41d279190c2838cab70bd6b473391e51aa5147111f1421ab52bdd9fe6382a010'
registered,=results('tx-sign-register')
assert [registered]==results('tx-sign-register-repeat') and registered['id']==354 and registered['source_version']==2
raw=response(d/'tx-sign-354')
assert raw==response(d/'tx-sign-sample') and _hash(raw)==c['source']['rawHash']
rows=_json(raw)
assert len(rows)==249 and not any(r.get('permit_parent_id') for r in rows)
first,repeat=(results('sb-'+k)[0]['receipt'] for k in ('first','repeat'))
assert first==dict(verified=8,updated=8,inserted=1,sourceId=354,proofRecordId=213,hash=_hash(raw))
assert repeat=={**first,'inserted':0,'updated':0}
expected={v['before']['id']:v['after'] for v in c['source']['rawPayload']['assessments']}
readback=results('sb-read'); public=results('sb-anon')
assert len(readback)==len(expected)==8
for i in readback:
    proof=expected[i['id']]
    assert i['verified'] and i['proof_id']==213 and i['sign_check_status']==proof['status']
    assert not proof['exclude'] and not proof['jurisdictionComplete'] and proof['supplierSelection']=='UNKNOWN'
assert [l['id'] for l in public]==[1,59,60,61,62,63,64]
for i in public:
    proof=expected[i['id']]
    assert i['sign_status']==proof['status'] and i['supplier']=='UNKNOWN' and not i['has_private_fields']
    assert i['other_source_unchecked'] and int(i['sb_rows'])==proof['sb_rows']
out=dict(evidence='OBSERVED',observedAt=c['source']['observedAt'],proof=first,sqlHash=_hash(sql),
         comparison='Published SB house number substring or application parent. No date or status filter.',
         pendingCoverageComplete=False,constructionFeedRechecked=False,excluded=0,verifiedSupplierSelections=0,
         returnedStatusCounts=dict(Counter(x['permit_status'] for x in rows)),parentKeysPresent=0,
         scopeCounts=dict(Counter(x['status'] for x in expected.values())),
         publicCounts=dict(Counter(x['sign_status'] for x in public)),privateFieldsExposedInChecks=False,
         publicLeadIds=[i['id'] for i in public],unchangedAppliedDates=len(readback),
         assessmentById={str(k):v['status'] for k,v in expected.items()},repeat=repeat)
target=Path(__file__).with_name('tx-sign-scope-20261212.actual.json')
text=json.dumps(out,indent=2,sort_keys=True)+'\n'
if target.exists():assert target.read_text()==text
else:target.write_text(text)
print('Austin sign capture, before/after evidence, replay and restricted public projection verified.')
