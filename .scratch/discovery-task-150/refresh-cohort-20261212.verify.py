"""Offline exact-byte replay of cohort checks and database readbacks; redacted aggregates only."""
from pathlib import Path
from collections import Counter
import runpy,sys,json
here=Path(__file__).resolve().parent
src=runpy.run_path(str(here/'refresh-cohort-20261212.archive.py'))
d=src['d'];read=src['read'];batch=src['batch'];registry=src['registry']
from discovery_archive_packet import _hash,_json
from discovery_archive_sql import _validate_packet
from review_permit_cohort import review
from urllib.robotparser import RobotFileParser
from urllib.parse import urlsplit

def result(label):
    return read(label+'.private.json')['rows'][0]

def verify_replay(label,delta):
    first=result(label+'-first')['receipt']
    repeat=result(label+'-repeat')['receipt']
    assert all(first[k]==v for k,v in delta.items()) and repeat=={**first,**dict.fromkeys(delta,0)}
    return first

class Offline:
    def __init__(self,folder):
        self.folder=folder
        self.manifest=_json((folder/'manifest.json').read_bytes())
        self.pending=self.manifest.copy()
        self.manifest=[]
    def check(self,url):
        rec=self.pending.pop(0)
        assert rec['url']==url and rec['rawFile']==rec['rawHash'][7:]+'.response'
        body=(self.folder/rec['rawFile']).read_bytes()
        assert _hash(body)==rec['rawHash'] and rec['status']==200 and len(body)==rec['bytes']
        self.manifest.append(rec)
        return dict(status=200,body=body,observedAt=rec['observedAt'])
    def prepare(self,endpoint):
        robot=self.check('https://'+urlsplit(endpoint).netloc+'/robots.txt')
        self.parser=RobotFileParser()
        self.parser.parse(robot['body'].decode().splitlines())
    def read(self,url):
        assert self.parser.can_fetch('SignFlow-public-source-review',url)
        return self.check(url)
    def capture(self,record):
        assert all(self.manifest[-1].get(k)==v for k,v in record.items() if k!='body')

summary=dict(evidence='OBSERVED',scope='shared public research only',cohorts=[],activeContactPermission=False)
registry_before=read('registry.private.json')['rows'][0]['registry']
for sid in (330,332,345):
    folder=d/('cohort-'+str(sid));saved=_json((folder/'result.private.json').read_bytes())
    packet=(d/f'runs/{sid}-packet.private.json').read_bytes()
    assert _hash(packet)==saved['parentPacketHash']
    rows=[b[0]['rawPayload'] for b in _validate_packet(_json(packet),max_pages=60).values()]
    transport=Offline(folder)
    out=review(registry_before,saved['regionId'],saved['sourceKey'],rows,transport,legacy=sid==330)
    assert not transport.pending and out['evidence']==saved['evidence'] and not out['sourceExhausted']
    assert len(rows)==len(saved['items'])==len(out['items'])
    if sid==330:
        assert out['items']==saved['items']
        continue
    for old,now in zip(saved['items'],out['items']):
        assert old['recordId']==now['recordId'] and old['matches']==now['matches']
        assert now['supplierSelection']=='UNKNOWN' and not now['exclude'] and not now['sameStoreConfirmed']
    leads=next(i['existingLeads'] for i in read('post-archive.private.json')['rows'][0]['scopes'] if i['source']['id']==sid)
    ids={l['sourceRecordId']:l['id'] for l in leads}
    results={ids[i['recordId']]:i['assessment'] for i in out['items']}
    summary['cohorts'].append(dict(sourceId=sid,applications=len(rows),requests=len(transport.manifest),
        results=dict(Counter(results.values())),newLeads={str(k):v for k,v in results.items() if 43<=k<=50},
        status='REVIEW_ONLY',jurisdictionComplete=False,proofs=[s['rawHash'] for s in out['evidence']]))
public=read('public-archive-readback.private.json')['rows']
assert sorted(k for item in public for k in item['new_ids'])==list(range(43,51))
summary['publicReadCounts']={r['key']:r['visible'] for r in public}
for mode in ('home','records'):
    v=read('directory-'+mode+'/report.json')
    assert v['requests']==1 and v['state']=='NOT_ALLOWED' and v['stops'][0]['httpStatus']==403
assert read('austin-locator/manifest.json')[0]['status']==301
summary['access']={'laDirectories':'ROBOTS_403','austinLegacyLocator':'ROBOTS_301_STOPPED',
                   'austinDetailContactAndAttachmentSections':'NOT_RUN','austinWebsite':'BROWSER_NOT_VERIFIED'}
assert result('site-first')==result('site-repeat')
s=result('site-first')
assert s['source_version']==2 and s['purpose']=='IDENTITY' and not s['early_lead_ready']
assert s['id']==353 and len(registry['sources'])==len(registry_before['sources'])+1
assert next(i for i in registry['sources'] if i['id']==353)['configurationHash']==s['configuration_hash']
assert (d/'address-sample'/read('address-sample/manifest.json')[1]['rawFile']).read_bytes()==(d/'parcel-353'/read('parcel-353/manifest.json')[1]['rawFile']).read_bytes()
sites=verify_replay('austin-sites',dict(recordDelta=7,leadDelta=6))
rows=result('austin-sites-read')['items']
assert sites['itemCount']==len(rows)==6 and all(r['proven'] and r['has_point'] for r in rows)
assert all(r['sign_check_status']=='NOT_CHECKED' and r['supplier_selection']==r['identity_status']=='UNKNOWN' for r in rows)
ids=[r['id'] for r in rows]
assert ids==list(range(59,65))
assert sorted(i['leadId'] for i in sites['items'])==ids
role=verify_replay('roles',dict(originalDelta=10,candidateDelta=7,evidenceDelta=14,searchDelta=8))
check=result('roles-verified')
assert check==dict(bound=7,checked=7,distinct_numbers=6,evidence=14,intact=10,lead_ids=[2]+ids,
                   originals=10,phone_fields=17,role_fields=21,searches=8,unbound=2)
assert role['roles']==check['role_fields'] and role['boundLeads']==8
visible=result('visible-after-roles')
assert visible['added']==ids and not visible['has_private_fields'] and visible['visible']==7
summary['publicReadCounts']['US:TX:CITY:AUSTIN']=visible['visible']
new_archive=(d/'post-site-archive.private.json').read_bytes()
assert _hash(new_archive)=='sha256:9f1c1703c06230b9b27ff2656cd23fb08ac33c7826b5ed01d57f93a727c362ad'
again=src['verified_batch'](src['packet'],batch['packetHash'],registry,new_archive,_hash(new_archive),
          d/'cohort-330-v2',batch['original']['rawPayload']['manifestHash'],d/'parcel-353',batch['site']['rawPayload']['manifestHash'])
assert not src['site_plan'](src['packet'],_json(new_archive)['rows'][0]['scopes'][0],again)['items']
assert not any(e['channels'] for e in src['role_plan'](again,result('austin-post-contacts')['result'])['entries'])
assert all((d/f'cli-{k}.private.sql').read_bytes()==(d/f'austin-{k}.private.sql').read_bytes() for k in ('sites','roles'))
summary['austin']=dict(newResearchCandidates=ids,industries=dict(Counter(r['industry_label'] for r in rows)),
    coordinates=dict(Counter(r['coordinate_check'] for r in rows)),siteOnlySource=s,
    applicationSourceId=330,originalHash=batch['original']['rawHash'],siteHash=batch['site']['rawHash'],
    checks=check,distinctNumbersAcrossAllApplications=len({c['contactValue'] for i in batch['parsed'].values() for c in i['contacts']}),
    applicationsWithPhone=sum(bool(i['contacts']) for i in batch['parsed'].values()),
    repeatDeltas=dict(sites=0,contacts=0,records=0,evidence=0,searches=0),
    noPrivateFieldsInPublicSnapshot=not visible['has_private_fields'],scoredPrimaryPhones=0,
    confirmedPurchasingAuthority=0,phoneReviewStatus='REVIEW_REQUIRED',signApplicationStatus='NOT_CHECKED',
    siteSqlHash=_hash((d/'austin-sites.private.sql').read_bytes()),roleSqlHash=_hash((d/'austin-roles.private.sql').read_bytes()))
out=here/'refresh-cohort-20261212.actual.json'
content=json.dumps(summary,indent=2,sort_keys=True)+'\n'
if out.exists():assert out.read_text()==content
else:out.write_text(content)
print('Checked pinned raw captures, bound phones, anonymous visibility and zero-delta replays.')
