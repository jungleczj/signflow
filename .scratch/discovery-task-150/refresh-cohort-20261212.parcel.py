"""One-off official field review. Read only historical site keys, never use as filing dates or contacts."""
import json,sys,re
from pathlib import Path
from urllib.parse import urlencode
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport
from discovery_archive_packet import _json,_hash
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
reg=_json((d/'registry.private.json').read_bytes())['rows'][0]['registry']
assert reg['projectRef']=='cqgahycxekkmjgowwldo'
s,=[v for v in reg['sources'] if v['key']=='TX-AUSTIN-ISSUED-CONSTRUCTION']
assert s['id']==98 and s['status']=='VERIFIED' and s['kind']=='ISSUED_PERMIT' and s['permission']=='REVIEW_REQUIRED'
assert s['endpoint']=='https://data.austintexas.gov/resource/3syk-w9eu.json'
assert any(r['regionId']==87 and r['sourceId']==98 and r['purpose']=='DIRECTORY' for r in reg['routes'])
live=_json((d/'austin-preflight-v2.private.json').read_bytes())['rows'][0]['result']
old,=[z for z in live['source'] if z['source_key']==s['key']]
assert old['id']==98 and old['config_hash']==s['configurationHash'] and old['permission_status']=='REVIEW_REQUIRED'
meta=_json((d/'tx-column-review/98.json').read_bytes())
assert meta['id']=='3syk-w9eu' and meta['licenseId']=='USGOV_WORKS' and meta['rawHash']=='sha256:2917b04f8f2facb4f0b3c0766eaf19d380f1c91c0ec9c053c7c6818b3e56784f'
# Metadata and explicit, non-contact column review only. No registry change.
fields='tcad_id,original_address1,original_city,original_state,latitude,longitude'
assert set(fields.split(','))<=set(meta['fields'])
digest='68ce9ecd651c06ad5bd682bd3e1119acfb5adcee0d3b01710f6cf6a3979504e3'
raw=(d/'cohort-330-v2'/(digest+'.response')).read_bytes()
assert _hash(raw)=='sha256:'+digest
ids=sorted(set(r['appraisal_id'] for r in _json(raw)))
assert 0<len(ids)<=10 and all(re.fullmatch(r'\d{10}',x) for x in ids)
where='tcad_id in ('+','.join("'"+x+"'" for x in ids)+')'
url=s['endpoint']+'?'+urlencode({'$select':fields+',count(*) as records','$where':where,'$group':fields,'$limit':1000})
t=PublicReadTransport(d/'address-sample',request_limit=2)
t.prepare(s['endpoint'])
r=t.read(url)
t.capture({**r,'url':url,'kind':'NONCONTACT_PERMISSION_SAMPLE','sourceId':98,'sourceVersion':1,
           'permissionUrl':'https://data.austintexas.gov/d/3syk-w9eu','metadataHash':meta['rawHash']})
print(r['status'],t.manifest[-1]['rawHash'])
if r['status']==200:
    data=_json(r['body'])
    assert isinstance(data,list) and len(data)<1000 and all(x['tcad_id'] in ids for x in data)
    print('site groups',len(data),'distinct parcels',len(set(x['tcad_id'] for x in data)))
