"""Bounded regional use of the already-installed public directory backend.

One exact merchant name, small Seattle rectangle; contacts only for returned
IDs in that same pinned release. No external person searches or cloud writes.
"""
from pathlib import Path
import datetime,hashlib,json,os,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from directory_worker import query_source
OUT=ROOT/'private/discovery-contact-review-20261205/task150-dahlia-overture';OUT.mkdir(mode=0o700,exist_ok=True)
SUMMARY=OUT/'summary.local.json'
if SUMMARY.exists():
 old=json.loads(SUMMARY.read_text());print(json.dumps({k:old.get(k) for k in ['outcome','identityRows','contactRows','phoneMatchesFirstParty','errorType']}));sys.exit(0)
summary={'observedAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'bounds':[-122.38,47.58,-122.27,47.69],'exactName':'Dahlia Press','outcome':'UNAVAILABLE'}
def save(name,value):
 raw=json.dumps(value,sort_keys=True,separators=(',',':')).encode();p=OUT/name
 with os.fdopen(os.open(p,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as f:f.write(raw)
 return {'path':str(p.relative_to(ROOT)),'bytes':len(raw),'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest()}
try:
 ids,meta=query_source({'bounds':summary['bounds'],'name':summary['exactName']})
 summary['identities']=save('identities-selected-fields.local.json',{'format':'selected-overture-features-v1','features':ids,'metadata':meta});summary['identityRows']=len(ids)
 assert len(ids)<=3
 if ids:
  contacts,cm=query_source({'bounds':summary['bounds'],'context':meta['context'],'ids':[x['id'] for x in ids]})
  summary['contacts']=save('contacts-selected-fields.local.json',{'format':'selected-overture-features-v1','features':contacts,'metadata':cm});summary['contactRows']=len(contacts)
  proof=json.loads((ROOT/'private/discovery-contact-review-20261205/task150-public-form-review/dahlia/cross-source-comparison.local.json').read_text())
  normalize=lambda v:''.join(x for x in str(v) if x.isdigit())[-10:]
  summary['phoneMatchesFirstParty']=sum(normalize(phone) in proof['phoneOnMerchantContact'] for f in contacts for phone in f['properties'].get('phones',[]))
  summary['sourceDatasets']=sorted(set(s.get('dataset','') for f in contacts for s in f['properties'].get('sources',[])))
 summary['outcome']='FOUND_CANDIDATE' if ids else 'NOT_FOUND_IN_NAMED_REGIONAL_SCOPE'
except Exception as e:summary.update(errorType=type(e).__name__,errorCode=getattr(e,'code',None))
save(SUMMARY.name,summary)
print(json.dumps({k:summary.get(k) for k in ['outcome','identityRows','contactRows','phoneMatchesFirstParty','sourceDatasets','errorType','errorCode']}))
