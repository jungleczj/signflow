"""Read pending storefront remodel applications and exact-address sign history.

No contacts printed, no permission promotion, no DB writes. Incomplete sign
coverage remains UNKNOWN; issued history is not an early application source.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT/'private/discovery-contact-review-20261205/task150-nashville-qualified'
OUT.mkdir(mode=0o700,exist_ok=True)
WORK = Path(__file__).resolve().parent
APPLICATION='https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Building_Permit_Applications_Feature_Layer_view/FeatureServer/0'
ISSUED='https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Building_Permits_Issued_2/FeatureServer/0'
FROM='2026-11-07 00:00:00'; THROUGH='2026-12-07 00:00:00'
manifest=[]
def read(base,params,label):
 time.sleep(1.1)
 url=base+'?'+urllib.parse.urlencode(params)
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SignFlowPublicEvidenceReview/1.0'}),timeout=25) as response:
  raw=response.read(2500001)
 if len(raw)>2500000:raise ValueError('SIZE_LIMIT')
 data=json.loads(raw)
 if 'error' in data:raise ValueError('SOURCE_QUERY_ERROR')
 path=OUT/(label+'.response');path.write_bytes(raw);path.chmod(0o600)
 meta={'label':label,'url':url,'rawPath':str(path),'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest(),'observedAt':datetime.now(timezone.utc).isoformat()}
 manifest.append(meta)
 return data,meta

where=f"Date_Entered >= timestamp '{FROM}' AND Date_Entered < timestamp '{THROUGH}' AND Per_Ty IN ('CACR','CACT','CACA') AND (UPPER(Permit_Subtype_Description) LIKE '%RESTAURANT%' OR UPPER(Permit_Subtype_Description) LIKE '%RETAIL%' OR UPPER(Permit_Subtype_Description) LIKE '%SALON%' OR UPPER(Purpose) LIKE '%COFFEE%' OR UPPER(Purpose) LIKE '%BAKERY%')"
data,meta=read(APPLICATION+'/query',{'where':where,'outFields':'Permit__,Permit_Type_Description,Permit_Subtype_Description,Per_Ty,Date_Entered,Date_Issued,Address,City,State,ZIP,Parcel,Purpose,Lon,Lat,ObjectId','orderByFields':'Date_Entered DESC,Permit__ ASC','returnGeometry':'false','resultRecordCount':201,'f':'json'},'pending-remodels')
rows=[f['attributes'] for f in data['features']]
assert not data.get('exceededTransferLimit') and len(rows)<201,'TRUNCATED_COHORT'
reject=re.compile(r'(?i)no (?:construction|work)|no work described|use (?:and|&) occupancy only|use and occupancy for|work currently not proposed|previously constructed|demo of unpermitted|separate build out permits|existing tenant|existing restaurant')
work=re.compile(r'(?i)interior (?:renovations|alteration)|tenant improvement|build.?out|finish.?out|new partitions|kitchen|renovations')
selected=[]
for row in rows:
 scope=row.get('Purpose') or ''
 if reject.search(scope) or not work.search(scope):continue
 if row.get('Date_Issued') is not None:continue
 # A permit description may state a separate sign permit is required; that is
 # not a declaration that a sign application has not been submitted.
 selected.append(row)

addresses=sorted({x['Address'] for x in selected})
quoted=','.join("'"+x.replace("'","''")+"'" for x in addresses)
signs=[]
for label,layer in [('sign-pending',APPLICATION),('sign-issued',ISSUED)]:
 data,sign_meta=read(layer+'/query',{'where':f"UPPER(Permit_Type_Description) LIKE '%SIGN%' AND Address IN ({quoted})",'outFields':'Permit__,Permit_Type_Description,Permit_Subtype_Description,Date_Entered,Date_Issued,Address,Parcel,Purpose,ObjectId','returnGeometry':'false','resultRecordCount':501,'f':'json'},label)
 assert not data.get('exceededTransferLimit') and len(data['features'])<501,'SIGN_SCOPE_TRUNCATED'
 signs.extend([{'source':label,**f['attributes']} for f in data['features']])

results=[]
for row in selected:
 same=[x for x in signs if x['Address']==row['Address']]
 # Same parcel/building is broad. Any sign match is held for unit/date review;
 # no personal or procurement inference is made from these public records.
 state='SAME_BUILDING_SIGN_NEEDS_REVIEW' if same else 'NO_MATCH_IN_QUERIED_PUBLIC_DATA'
 results.append({'recordId':row['Permit__'],'address':row['Address'],'city':row.get('City'),'state':'TN','unit':None,'appliedOn':datetime.fromtimestamp(row['Date_Entered']/1000,timezone.utc).date().isoformat(),'businessName':None,'identityStatus':'UNKNOWN','signCheck':state,'signMatches':len(same),'supplierSelection':'UNKNOWN'})
(OUT/'manifest.local.json').write_text(json.dumps(manifest,indent=2));(OUT/'manifest.local.json').chmod(0o600)
(WORK/'nashville-qualified.json').write_text(json.dumps({'observedAt':datetime.now(timezone.utc).isoformat(),'sourceRows':len(rows),'qualificationRows':len(selected),'publicSignRows':len(signs),'items':results,'scope':'Exact official address strings, all available published sign dates; suite and completeness limits retained. No vendor-open claim.','sourceManifest':str(OUT/'manifest.local.json')},indent=2))
print(json.dumps({'sourceRows':len(rows),'storefrontWorkRows':len(selected),'sameBuildingSigns':sum(bool(x['signMatches']) for x in results),'noMatchesInScope':sum(x['signMatches']==0 for x in results),'contactsPublished':0}))
