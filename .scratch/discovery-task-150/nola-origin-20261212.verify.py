"""Offline replay of three exact-number checks. No personal values leave the private directory."""
from pathlib import Path
import sys,json
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from nola_permit_role_archive import plan, render
from discovery_archive_packet import _hash,_json,_json_bytes

d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
pins=((d/'nola-parents.private.json').read_bytes(),
      'sha256:5db157644c39addcf4be32a4bef4e4554fb1713c10513018f5654f375ffc8fdb',d/'nola-fields',
      'sha256:dbbfcb2e20351cbc620812218d28093c00f48271d913ea2371034f6a5cb0c2d6')
batch=plan(*pins)
assert [(x['id'],x['parent_id']) for x in batch['items']]==[(33,126),(34,127),(35,128)]
assert batch['source']['id']==305 and batch['app']['id']==335
columns={}
for key,path in [('app','task150-next-city-fixed-20261208/03-nola-application-data-metadata.body'),
                 ('source','task150-source-probe/us-la-new-orleans-permits-metadata.response')]:
    raw=(d.parent/path).read_bytes()
    assert _hash(raw)==batch[key]['metadata_hash']
    fields={c['fieldName'] for c in _json(raw)['columns']}
    assert not any(any(w in f.lower() for w in ('email','telephone','phone','mobile')) for f in fields)
    assert key!='source' or {'applicant','owner','contractors'}<=fields
    columns[key]=len(fields)
assert columns=={'app':51,'source':50}
sql=render(*pins).encode()
assert sql==(d/'nola-issued.sql').read_bytes()
assert _hash(sql)=='sha256:45354359818416df14361d99310d975940fa3270a5a2617d469cf78f096c5554'
def receipt(label):
    return _json((d/('nola-issued-'+label+'.private.json')).read_bytes())['rows'][0]
before=receipt('before')
first=receipt('insert')['receipt']
second=receipt('repeat')['receipt']
after=receipt('after')
assert before==dict(all_issued_checks=0,confirmed=0,contacts=0,parents=3,records=0,searches=0)
assert first==dict(bound=3,record=214,recordDelta=1,searchDelta=3,sourceExhausted=False)
assert second==dict(first,recordDelta=0,searchDelta=0)
assert after==receipt('verified')==dict(before,all_issued_checks=3,confirmed=3,records=1,searches=3)
print(json.dumps(dict(evidence='OBSERVED',fields=columns,actor=batch['actor'],scope='ISSUED_FEED_EXACT_NUMBERS_ONLY',
           sqlHash=_hash(sql),sourceKey=batch['source']['source_key'],observed=batch['page']['observedAt'],
           status=batch['page']['status'],matched=0,checked=3,initial=first,repeat=second,after=after,
           limitations=['No complete public PDF for one filing','Two city portal contractor names in redacted captures only',
                        'No new contact or buyer claim','No tenant or outreach action']),indent=2))
