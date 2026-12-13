"""Offline capture audit; no record values, resource tokens or cloud writes."""
from pathlib import Path
import json,sys
from urllib.parse import urlsplit
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _hash,_json,_instant,_private_file
from energov_public_search import validate_post
d=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
a=ROOT/'.scratch/discovery-task-150'
names=['louisville-current','portal-36','portal-19','portal-109','desmoines-assets',
 'desmoines-assets-continued','desmoines-criteria','desmoines-search-permit','desmoines-search-mapped-permit']
origins={'louisvilleky.gov','css.dmgov.org','cityofwilmingtondecitizens.munisselfservice.com',
 'cityofhuntingtonwv.nwerp.tylerapp.com'}
pages=[];pins={}
for name in names:
 p=d/name;manifest=_private_file(p,'manifest.json').read_bytes();pins[name]=_hash(manifest)
 items=_json(manifest);assert items and len(items)<=3 and items[0]['kind']=='ROBOTS'
 for item in items:
  body=_private_file(p,item['rawFile']).read_bytes();_instant(item['observedAt'])
  assert _hash(body)==item['rawHash'] and len(body)==item['bytes'] and len(body)<=8000000
  assert urlsplit(item['url']).hostname in origins
  pages.append(item)
assert len(pages)==18
def captured(name):return _json((d/name/'manifest.json').read_bytes())
assert captured('louisville-current')[-1]['status']==403 and len(captured('louisville-current'))==2
assert captured('portal-19')[0]['status']==302 and len(captured('portal-19'))==1
assert all(captured(n)[-1]['status']==200 and len(captured(n))==2 for n in ('portal-36','portal-109'))
ci=captured('desmoines-criteria')[-1]
assert ci['status']==200 and ci['kind']=='PUBLISHED_PUBLIC_SEARCH_CRITERIA'
assert _json((d/'desmoines-criteria'/ci['rawFile']).read_bytes())['Success'] is True
failed=[]
for name in ['desmoines-search-permit','desmoines-search-mapped-permit']:
 p=d/name;items=_json((p/'manifest.json').read_bytes());last=items[-1]
 assert last['method']=='POST' and last['status']==500
 assert last['status']==500 and (p/last['rawFile']).read_bytes()==b'{"Message":"An error has occurred."}'
 request=json.dumps(last['requestBody'],separators=(',',':')).encode()
 assert _hash(request)==last['requestHash']
 failed.append(last['requestHash'])
 if name.endswith('mapped-permit'):validate_post(last['url'],request)
assert failed[0]!=failed[1]
text=(a/'desmoines-20261213.contacts.txt').read_text()
assert 'Ran 641 tests' in text and text.rstrip().endswith('OK')
assert 'Workspace verification passed.' in (a/'desmoines-20261213.workspace.txt').read_text()
files=['scripts/contacts/run_discovery.py','scripts/contacts/energov_public_search.py',
 'scripts/contacts/test_energov_public_search.py']
safe=dict(evidence='OBSERVED',requests=18,distinctResponseInputs=len({(p['url'],p['rawHash'],p.get('requestHash')) for p in pages}),
 manifests=pins,successfulPublicShells=[36,109],robotsRedirectUnverified=19,forbiddenStopped='Louisville',
 publishedSearchCriteria=True,recordSearchAttempts=2,recordSearchHTTP=[500,500],
 currentRecordCount=None,cityOpportunityCount=None,originalContactFieldsRead=False,
 cloudWrites=0,newLeads=0,newContactValues=0,sourceActivated=False,anonymousCredentialsUsed=False,
 contactsTests=641,workspace='PASS',codeHashes={f:_hash((ROOT/f).read_bytes()) for f in files},
 productionWebDeployment=False)
out=json.dumps(safe,indent=2)+'\n';(a/'public-portals-20261213.actual.json').write_text(out);print(out,end='')
