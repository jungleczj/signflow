"""All published sign history at candidate parcels, never a 30-day sign cut."""
from pathlib import Path
from datetime import date
from hashlib import sha256
import json
import runpy
import sys
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from los_angeles_storefront import review_storefront_application
sys.argv=[sys.argv[0],'la'];reader=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/review-additional-city-sources.py'))
fetch=reader['fetch'];entries=json.loads(reader['MAN'].read_text());cohort=[]
for entry in entries:
    if entry['name'].startswith('commercial-cohort-page-'):
        raw=(ROOT/entry['rawPath']).read_bytes();assert entry['rawHash']=='sha256:'+sha256(raw).hexdigest();cohort+=json.loads(raw)
candidates=[row for row in cohort if review_storefront_application(row,date(2026,11,8),date(2026,12,8))]
assert len(candidates)==17
def literal(value):return "'"+value.replace("'","''")+"'"
conditions=[]
for field in ['apn','pin_nbr','primary_address']:
    values=sorted({row[field] for row in candidates if isinstance(row.get(field),str) and row[field].strip()})
    if values:conditions.append(field+' in('+','.join(map(literal,values))+')')
where="permit_type = 'Sign' AND ("+' OR '.join(conditions)+')'
base='https://data.lacity.org/resource/gwh9-jnip.json'
def query(name,params):
    raw=fetch(name,base+'?'+urlencode(params));assert raw is not None;return json.loads(raw)
count=int(query('candidate-sign-count-all-published',{'$select':'count(*) as rows','$where':where,'$limit':1})[0]['rows'])
assert count<=200
signs=query('candidate-sign-records-all-published',{'$select':'permit_nbr,primary_address,apn,pin_nbr,permit_type,permit_sub_type,submitted_date,issue_date,status_desc,work_desc,refresh_time',
 '$where':where,'$order':'submitted_date asc,permit_nbr asc','$limit':200})
assert len(signs)==count
items=[]
for row in candidates:
    matches=[sign for sign in signs if any(row.get(field) and row[field]==sign.get(field) for field in ['apn','pin_nbr','primary_address'])]
    items.append({'permitNumber':row['permit_nbr'],'signScopeMatchCount':len(matches),'sameStoreConfirmed':False,
                  'signStatus':'AMBIGUOUS' if matches else 'NO_MATCH_IN_PUBLISHED_PARCEL_SCOPE_WITH_DELAY',
                  'supplierSelection':'UNKNOWN'})
result={'sourceKey':'us-ca-los-angeles-submitted-building','candidateCount':len(candidates),'signRows':len(signs),'signHistoryWindow':'ALL_PUBLISHED_FROM_2020_NOT_LAST30DAYS',
 'pendingIncluded':True,'sourceRefreshDay':'2026-11-28','currentCityCompleteness':'UNKNOWN_DELAYED','sameTenantMatching':'UNVERIFIED_PARCEL_IS_NOT_SAME_STORE',
 'license':'REVIEW_REQUIRED_NOT_PUBLISHED','leadExclusionsDueToSign':0,'cloudWrites':0,'items':items}
(ROOT/'.scratch/discovery-task-150/la-sign-scope-review.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
