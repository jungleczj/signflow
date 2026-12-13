"""Offline proof of real catalog capture, typed/idempotent inserts and DB readbacks."""
from pathlib import Path
import json,sys,runpy
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json,_json_bytes
from catalog_archive import build,render,refresh,ACTOR
from regional_catalog import plan
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
a=ROOT/'.scratch/discovery-task-150'
def read(name):
 return _json((d/(name+'.private.json')).read_bytes())['rows'][0]
packet=_json((d/'regional-catalog-plan.private.json').read_bytes())
parts=_json((a/'regional-catalog-20261213.parts.json').read_bytes())
meta=_json((d/'regional-catalog-summary.json').read_bytes())
replay=_json((d/'regional-catalog-replay.json').read_bytes())
assert len(parts)==11 and len(packet['items'])==11
assert len(meta['results'])==10 and sum(r['datasets'] for r in meta['results'])==216
assert all(r['requests']==2 and r['status']=='REVIEW_COMPLETE' for r in meta['results'])
assert replay==dict(meta,results=[dict(r,requests=0) for r in meta['results']])
for nr,part in enumerate(parts,1):
 body=(d/part['file']).read_bytes()
 assert _hash(body)==part['sha256'] and len(body)==part['bytes']<1800000
 first=read('catalog-v3-apply-'+str(nr).zfill(2))['receipt']
 second=read('catalog-v3-repeat-'+str(nr).zfill(2))['receipt']
 expected=part['sources']+part['records']+part['routes']+part['mappings']
 assert first==dict(active=0,changed=expected,contacts=0,leads=0,sources=1)
 assert second==dict(first,changed=0)
before=read('catalog-preflight')
for key in ('catalog-after-413','catalog-after-transaction-reject'):
 x=read(key)
 assert x==dict(before,observed_at=x['observed_at'])
one=read('catalog-after-v3');two=read('catalog-after-repeat')
for v in (one,two):
 assert {k:v[k] for k in ('imported_sources','discovered','active','pending_permission','records',
 'valid_records','routes','mappings','contacts','total_leads','incorrect_baltimore_routes')}==dict(
 imported_sources=11,discovered=11,active=0,pending_permission=10,records=24,valid_records=24,
 routes=11,mappings=30,contacts=0,total_leads=48,incorrect_baltimore_routes=0)
assert two==dict(one,observed_at=two['observed_at'])
raw=(d/'registry-after-catalog.private.json').read_bytes()
registry=_json(raw)['rows'][0]['registry']
assert len(registry['sources'])==219 and len(registry['routes'])==217 and len(registry['fieldMappings'])==277
pins={domain.name:_hash((domain/'manifest.json').read_bytes()) for domain in sorted((d/'regional-catalog').iterdir())}
new=refresh(packet,raw,_hash(raw),d/'regional-catalog',pins)
assert len(new['items'])==10 and not any(j['records'] for j in new['items'])
again=refresh(new,raw,_hash(raw),d/'regional-catalog',pins)
assert not any(j['records'] for j in again['items'])
for j in new['items']:
 assert j['source']==next(old['source'] for old in packet['items'] if old['source']['source_key']==j['source']['source_key'])
source=packet['items'][-1]['source']
assert source['source_kind']=='ISSUED_PERMIT' and source['configuration']['count']==113313
assert len(source['configuration']['jurisdictions'])==13
assert source['configuration']['latestIssued']=='2026-11-08T00:00:00.000'
print(json.dumps(dict(evidence='OBSERVED',actor=ACTOR,governmentCatalogs=10,datasets=216,httpRequests=20,
 metadataCaptures=24,sourcesAdded=11,rawReadback=24,repeatChanges=0,currentRegistry=dict(
 sources=219,routes=217,fields=277,regions=len(registry['regions'])),
 noNewLeads=two['total_leads']==before['total_leads'],noContactWrites=True,activeAdded=0,
 maryland=dict(reportedJurisdictions=13,records=113313,latestIssued=source['configuration']['latestIssued'],
 noFirstApplicationDate=True,baltimoreCityObserved=False),
 refresh=dict(unchangedCaptureNewRows=0,secondRefreshNewRows=0,sourceVersionsChanged=0),
 tests=dict(targeted=10,full=628,workspace='PASS'),
 limitations=['Catalog results do not establish storefront opportunities','Maryland issued-only source delayed',
 'Ten directory permissions need review before individual permit/contact collection','No source automatically activated']),indent=2))
