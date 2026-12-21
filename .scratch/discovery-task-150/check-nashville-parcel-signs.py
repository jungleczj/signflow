"""Supplement exact-address sign lookup with the official parcel key.

No contact fields, source promotion, lead decisions or database writes.
"""
from pathlib import Path
import json,urllib.request,urllib.parse,hashlib,time
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'private/discovery-contact-review-20261205/task150-nashville-qualified'
OUT=ROOT/'private/discovery-contact-review-20261205/task150-nashville-parcels'
OUT.mkdir(mode=0o700,exist_ok=True)
selected=json.loads((ROOT/'.scratch/discovery-task-150/nashville-qualified.json').read_text())
ids={x['recordId'] for x in selected['items']}
rows=[f['attributes'] for f in json.loads((BASE/'pending-remodels.response').read_text())['features'] if f['attributes']['Permit__'] in ids]
assert len(rows)==len(ids) and all(r.get('Parcel') for r in rows)
parcels=','.join("'"+str(s).replace("'","''")+"'" for s in sorted({r['Parcel'] for r in rows}))
sources=[('pending','Building_Permit_Applications_Feature_Layer_view'),('issued','Building_Permits_Issued_2')]
manifest=[];signs=[]
for label,service in sources:
 time.sleep(1.2)
 url=f'https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/{service}/FeatureServer/0/query?'+urllib.parse.urlencode({'where':f"UPPER(Permit_Type_Description) LIKE '%SIGN%' AND Parcel IN ({parcels})",'outFields':'Permit__,Permit_Type_Description,Date_Entered,Date_Issued,Address,Parcel,ObjectId','returnGeometry':'false','resultRecordCount':1001,'f':'json'})
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SignFlowPublicEvidenceReview/1.0'}),timeout=25) as response:raw=response.read(1500001)
 assert len(raw)<=1500000
 data=json.loads(raw)
 assert 'error' not in data and not data.get('exceededTransferLimit') and len(data['features'])<1001
 path=OUT/(label+'.response');path.write_bytes(raw);path.chmod(0o600)
 manifest.append({'source':label,'url':url,'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest(),'observedAt':datetime.now(timezone.utc).isoformat(),'rowCount':len(data['features']),'rawPath':str(path)})
 signs.extend([dict(f['attributes'],source=label) for f in data['features']])
summary=[]
for row in rows:
 matches=[s for s in signs if s['Parcel']==row['Parcel']]
 summary.append({'recordId':row['Permit__'],'parcelSignCount':len(matches),'exactAddressSignCount':sum(s.get('Address')==row['Address'] for s in matches),'signCheck':'BUILDING_MATCH_NEEDS_UNIT_TENANT_REVIEW' if matches else 'NO_MATCH_IN_PUBLISHED_PARCEL_SCOPE','buyerAuthority':'UNKNOWN','supplierSelection':'UNKNOWN'})
mp=OUT/'manifest.local.json';mp.write_text(json.dumps(manifest,indent=2));mp.chmod(0o600)
result={'observedAt':datetime.now(timezone.utc).isoformat(),'scope':'All dates published by pending applications plus issued service, exact parcel set; source completeness and suite/tenant linkage not presumed. A sign on another tenancy is not a matching project.','items':summary,'manifest':str(mp)}
(ROOT/'.scratch/discovery-task-150/nashville-parcel-signs.json').write_text(json.dumps(result,indent=2))
print(json.dumps({'parcelsChecked':len({r['Parcel'] for r in rows}),'sourceResponses':len(manifest),'signRows':len(signs),'candidatesWithParcelMatch':sum(x['parcelSignCount']>0 for x in summary)}))
