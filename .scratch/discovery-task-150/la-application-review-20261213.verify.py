"""Read-only private capture and query-receipt replay; output aggregates only."""
from collections import Counter
from pathlib import Path
import json,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from la_application_review import METADATA,render,build_plan,inspect_row
from discovery_archive_packet import _hash,_json

d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
folder=d.parent/'task150-additional-city-review-20261207/la'
def result(label):
    return _json((d/(label+'.private.json')).read_bytes())['rows'][0]
assert _hash((folder/'source-metadata.response').read_bytes())==METADATA
assert _hash((d/'la-apps-before.private.json').read_bytes())=='sha256:26cbc9ca09230f8bbc1b1b47868a6af218640623639e3171943bc1d584b598cd'
files=[*folder.glob('commercial-cohort-page-*.response'),*d.glob('runs/332-raw/*/*.response')]
pages={_hash(p.read_bytes()):p.read_bytes() for p in files}
before=result('la-apps-before')
batch=build_plan(before,pages)
assert batch['counts']=={'NOT_FOUND':24} and before['attempts']==before['candidate_count']==0
assert Counter(x['source_id'] for x in batch['items'])=={326:17,332:7}
assert len({x['raw_hash'] for x in batch['items']})==6
assert len({x['key'] for x in batch['items']})==24
sql=render(before,pages).encode()
assert sql==(d/'la-reviewed-first.sql').read_bytes()
assert _hash(sql)=='sha256:9322ee90239b730aad9aa692c18969832aec1a93de5c1efe8bd19ce6aa6879a0'
one=result('la-write-once')['receipt']
two=result('la-write-repeat')['receipt']
assert one=={'bound':24,'searchDelta':24,'sourceExhausted':False,'surface':'API_FIELDS_ONLY'}
assert two==dict(one,searchDelta=0)
for run in ('la-apps-after','la-apps-after-repeat'):
    after=result(run)
    assert before['sources']==after['sources']
    assert after['attempts']==24 and after['candidate_count']==0
    assert [dict(row,attempts=1,reviewed=True) for row in before['parents']]==after['parents']
    assert build_plan(after,pages)['counts']=={'previouslyLogged':24}
    assert not build_plan(after,pages)['items']
gap=result('gap-1213-after')
prior=result('gap-1213-before')
def totals(g):
    return {k:sum(row[k] for row in g['by_area']) for k in ('leads','any_receipt','phone','permit_phone')}
assert totals(prior)==dict(leads=37,any_receipt=21,phone=9,permit_phone=7)
assert totals(gap)==dict(totals(prior),any_receipt=37)
assert gap['as_of']==prior['as_of']=='2026-12-13'
assert gap['distinct_phones']==prior['distinct_phones']==8 and gap['confirmed_buyers']==0
print(json.dumps(dict(evidence='OBSERVED',asOf=gap['as_of'],scope='Shared public archive before membership and suppression',
                      actor=batch['actor'],sqlHash=_hash(sql),sources={'326':17,'332':7},first=one,repeated=two,
                      verifiedRecords=24,unchangedInputNewSearches=0,originalPages=6,summaryBefore=totals(prior),
                      summaryAfter=totals(gap),distinctPhones=gap['distinct_phones'],confirmedBuyerPhones=gap['confirmed_buyers'],
                      surfaces={'work_desc':'READ','details':'NOT_RUN','contactsTab':'NOT_RUN','attachments':'NOT_RUN'},
                      limitations='A search receipt records a scoped check only. Other sources may contain contacts.'),indent=2))
