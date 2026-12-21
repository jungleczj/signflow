"""Narrow parcel ambiguity to address, then government business identity.

No addresses, legal person names, or contact values go to stdout. A same-number
business is only a candidate until exact street/suite AND permit brand agree.
"""
from pathlib import Path
from datetime import date
from hashlib import sha256
import json
import re
import runpy
import sys
from urllib.parse import urlencode
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from los_angeles_storefront import review_storefront_application
from directory_worker import address_key, norm
sys.argv=[sys.argv[0],'la'];reader=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/review-additional-city-sources.py'))
fetch=reader['fetch'];cohort=[]
for entry in json.loads(reader['MAN'].read_text()):
    if entry['name'].startswith('commercial-cohort-page-'):
        raw=(ROOT/entry['rawPath']).read_bytes();assert entry['rawHash']=='sha256:'+sha256(raw).hexdigest();cohort+=json.loads(raw)
candidates=[row for row in cohort if review_storefront_application(row,date(2026,11,8),date(2026,12,8))]
def lit(value):return "'"+value.replace("'","''")+"'"
addresses=sorted({row['primary_address'] for row in candidates})
sign_params={'$select':'primary_address,count(*) as rows,max(submitted_date) as latest_submitted',
 '$where':"permit_type = 'Sign' AND primary_address in("+','.join(map(lit,addresses))+')',
 '$group':'primary_address','$limit':100}
body=fetch('candidate-sign-exact-address-groups','https://data.lacity.org/resource/gwh9-jnip.json?'+urlencode(sign_params));assert body is not None
sign_groups=json.loads(body);assert len(sign_groups)<100
numbers=sorted({re.match(r'^\s*(\d+)\b',address)[1] for address in addresses if re.match(r'^\s*(\d+)\b',address)})
params={'$select':'location_account,business_name,dba_name,street_address,city,zip_code,naics,primary_naics_description,location_start_date,location_end_date,location_1',
 '$where':' OR '.join('starts_with(street_address,'+lit(number+' ')+')' for number in numbers),'$limit':200}
body=fetch('active-business-address-prefix-candidates','https://data.lacity.org/resource/6rrh-rzua.json?'+urlencode(params));assert body is not None
businesses=json.loads(body)
items=[]
for row in candidates:
    key=address_key(row['primary_address']);same_street=[business for business in businesses if key and key==address_key(business.get('street_address',''))]
    # This is only an identity hint. It does not establish a person's identity,
    # a new tenant's suite, purchasing authority, or a current contact channel.
    matching=[];scope=' '+norm(row.get('work_desc'))+' '
    for business in same_street:
        for label in str(business.get('dba_name') or '').split('|'):
            name=norm(label)
            if len(name)>=5 and len(name.split())>=2 and name not in ('coffee shop','retail store','new restaurant') and ' '+name+' ' in scope:
                matching.append(business['location_account']);break
    signs=next((group for group in sign_groups if group['primary_address']==row['primary_address']),None)
    items.append({'permitNumber':row['permit_nbr'],'sameStreetBusinessCandidates':len(same_street),'permitDbaTextHintCount':len(set(matching)),
                  'identityStatus':'CANDIDATE' if matching else 'UNKNOWN','exactAddressSignCount':int(signs['rows']) if signs else 0,
                  'sameStoreSign':'UNKNOWN','sourceDelayed':True,'supplierSelection':'UNKNOWN'})
result={'candidateCount':len(candidates),'businessRowsRead':len(businesses),'businessReadTruncated':len(businesses)==200,
 'legalOrContactValuesPrinted':False,'businessLicense':'CC0_10','businessUpdateCadence':'MONTHLY','businessSnapshotDay':'2026-11-16',
 'registeredActiveDoesNotProveCurrentNewTenant':True,'signHistoryScope':'ALL_PUBLISHED_2020_PLUS_AT_EXACT_SOURCE_ADDRESS',
 'parcelSignsCountPreviouslyObserved':435,'parcelSignsNeverTreatedAsSameStore':True,'sourceLatestDay':'2026-11-28',
 'contactsCertified':0,'publishedLeads':0,'cloudWrites':0,'items':items}
(ROOT/'.scratch/discovery-task-150/la-identity-sign-review.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
