"""One permission review sample. No applicant text, permit descriptions, or channels."""
import sys
from pathlib import Path
from collections import Counter
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from austin_sign_scope import KEY,PROJECT_REF,ENDPOINT,POLICY,SIGN_FIELDS,sign_url,validate,assess
from discovery_archive_packet import _json,_hash
from run_discovery import PublicReadTransport
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
raw=(d/'tx-sign-pre.private.json').read_bytes()
assert _hash(raw)=='sha256:3f6643dd5d1ba4b25a04c8ea635a21f64946e3725bf7ed623f1af1cc45aad827'
data=_json(raw)['rows'][0]['result']
s,=data['versions']
assert data['projectRef']==PROJECT_REF and s['id']==97 and s['source_key']==KEY and s['source_version']==1
assert s['status']=='VERIFIED' and s['sample_readable'] and s['verification']=='SAMPLE_READ' and s['routes']==[[87,'SIGN_EXCLUSION']]
assert s['permission_status']=='REVIEW_REQUIRED' and s['api_endpoint']==ENDPOINT and s['source_url']==POLICY
meta=_json((d/'tx-column-review/97.json').read_bytes())
assert meta['licenseId']=='USGOV_WORKS' and meta['rawHash']=='sha256:143a1addf71c57fc1931705fa1faa5b8f1abbb689574ec3503a2f67cddf5434c'
assert set(SIGN_FIELDS)<=set(meta['fields']) and all('applicant' not in k and 'description' not in k for k in SIGN_FIELDS)
assert [l['id'] for l in data['leads']]==[1,2,59,60,61,62,63,64] and all(l['region_id']==87 for l in data['leads'])
url=sign_url(data['leads'])
t=PublicReadTransport(d/'tx-sign-sample',request_limit=2)
t.prepare(ENDPOINT)
r=t.read(url)
t.capture({**r,'url':url,'kind':'PUBLIC_NONCONTACT_REVIEW','sourceId':97,'sourceVersion':1,
           'permissionUrl':POLICY,'metadataHash':meta['rawHash']})
print('HTTP',r['status'],t.manifest[-1]['rawHash'])
if r['status']==200 and len(r['body'])<=8000000:
    rows=_json(r['body'])
    print('rows',len(rows),'unique fields',len(set(tuple(sorted(r)) for r in rows)))
    print('missing counts',[(k,sum(not r.get(k) for r in rows)) for k in SIGN_FIELDS])
    print('duplicates',len(rows)-len(set(str(sorted(r.items())) for r in rows)))
    validate(data['leads'],rows)
    print(Counter(assess(l,rows)['status'] for l in data['leads']))
