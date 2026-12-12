"""Offline pinned refresh. Only counts and proof hashes may leave private staging."""
import sys,os,json
from pathlib import Path
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from austin_pr_archive import verified_batch, site_plan, render_sites, unique_phones
from discovery_archive_packet import _hash,_json
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
def read(file):return _json((d/file).read_bytes())
def store(name,sql):
    data=sql.encode()
    f=d/name
    if f.exists():assert f.read_bytes()==data
    else:
        with os.fdopen(os.open(f, os.O_WRONLY|os.O_CREAT|os.O_EXCL, 0o600),'wb') as handle:
            handle.write(data)
    print(name,len(data),_hash(data))
packet=(d/'runs/330-packet.private.json').read_bytes()
archive=(d/'post-archive.private.json').read_bytes()
registry=read('registry-post-site.private.json')['rows'][0]['registry']
scope=next(x for x in _json(archive)['rows'][0]['scopes'] if x['source']['id']==330)
batch=verified_batch(packet,'sha256:5c661f273c0560d820b820d55f73fbd6eff892d8d2e41b8d3cf648fea09b4792',
     registry,archive,'sha256:014a5a37052be38679c3e1a678634dfc8d33636f2407ed113a813be1f7fa0cbb',
     d/'cohort-330-v2','sha256:b3981ee1ce094c0558241af5ab4d33312ba7fb5b3d70839b5f33cef616f83f27',
     d/'parcel-353','sha256:3f1a50ae0e88e0a02386f71f52805818f99fe6081cd325e822462502bf21112c')
plan=site_plan(packet,scope,batch)
pre=read('austin-preflight-v2.private.json')['rows'][0]['result']
assert len(plan['items'])==6 and len(plan['deferred'])==1 and len(pre['parents'])==2
assert plan['reference']['sourceId']==353
assert sum(len(unique_phones(i,[])) for i in batch['parsed'].values())==9
assert {i['source_record_id'] for i in pre['parents']}=={s['sourceRecordId'] for s in scope['existingLeads']}
assert not {i['source_record_id'] for i in pre['parents']}&{i['recordId'] for i in plan['items']}
for x in plan['items']:
    assert x['rawPayload']['siteProof']['parcelSelectors'] and x['identityStatus']=='UNKNOWN'
    assert x['signCheckStatus']=='NOT_CHECKED' and x['supplierSelection']=='UNKNOWN'
    assert len(batch['parsed'][x['recordId']]['contacts'])>0
print('new sites',len(plan['items']),'current',len(plan['deferred']),'deferred building',len(batch['packetBindings'])-len(plan['items'])-len(plan['deferred']))
sql=render_sites(packet,scope,batch)
assert sql.count('insert into private.')==3 and 'update private.' not in sql and 'insert into app.' not in sql
store('austin-sites.private.sql',sql)
from austin_pr_archive import role_plan,render_roles
raw=(d/'austin-parents-v2.private.json').read_bytes()
assert _hash(raw)=='sha256:77409f16155bb64ddc3d79f66c22c01d5e998bda4be7e9db33f735da0e6d4171'
preflight=_json(raw)['rows'][0]['result']
cmd=role_plan(batch,preflight)
assert {i['parent']['id'] for i in cmd['entries'] if i['parent']}=={1,2,59,60,61,62,63,64}
assert len(cmd['entries'])==10 and sum(len(i['channels']) for i in cmd['entries'])==7
assert all(c['role']=='APPLICANT' for e in cmd['entries'] for c in e['channels'])
sql=render_roles(batch,preflight)
assert sql.count('insert into private.')==4 and 'update private.' not in sql and 'insert into app.' not in sql
store('austin-roles.private.sql',sql)
