"""Review published schema fields. Do not include Socrata sample caches in output."""
from pathlib import Path
import json,sys,re
from hashlib import sha256
root=Path(__file__).resolve().parents[2];sys.path.insert(0,str(root/'scripts/contacts'))
from run_discovery import PublicReadTransport
d=root/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
reg=json.load(open(d/'registry.private.json'))['rows'][0]['registry']
meta=d/'tx-column-review'
t=PublicReadTransport(meta,request_limit=4)
t.prepare('https://data.austintexas.gov/api/views/n8ck-xkda.json')
for sid in (330,98,97):
    s=next(x for x in reg['sources'] if x['id']==sid)
    slug=s['endpoint'].split('/')[-1]
    assert slug in ('n8ck-xkda.json','3syk-w9eu.json','8wgz-z8nv.json')
    url='https://data.austintexas.gov/api/views/'+slug
    response=t.read(url)
    if response['status']!=200:
        print(sid,'HTTP',response['status']);break
    data=json.loads(response['body'])
    assert data['id']+'.json'==slug
    facts={'fields':[x['fieldName'] for x in data['columns']],'id':data['id'],'licenseId':data.get('licenseId'),
       'observedAt':response['observedAt'],'url':url,'rawHash':'sha256:'+sha256(response['body']).hexdigest(),
       'kind':'FIELD_NAMES_ONLY','sourceId':sid,'rowsUpdatedAt':data.get('rowsUpdatedAt')}
    (meta/f'{sid}.json').write_text(json.dumps(facts))
    print(sid,facts['licenseId'],facts['rawHash'],[k for k in facts['fields'] if re.search('phone|mail|applicant|address|tcad',k)])
