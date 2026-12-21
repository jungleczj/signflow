"""Capture the five reviewed candidate records, keeping all PII private.

This does not promote source permissions or write to the database.
"""
from pathlib import Path
import urllib.request,urllib.parse,urllib.robotparser,json,hashlib,time
from datetime import datetime,timezone
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'private/discovery-contact-review-20261205/task150-nashville-archive'
OUT.mkdir(mode=0o700,exist_ok=True)
manifest=[]
def read(url,label):
 time.sleep(1.2)
 with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'SignFlowPublicEvidenceReview/1.0'}),timeout=25) as response:
  raw=response.read(2500001);status=response.status
 assert status==200 and len(raw)<2500001
 path=OUT/(label+'.response');path.write_bytes(raw);path.chmod(0o600)
 meta={'label':label,'url':url,'observedAt':datetime.now(timezone.utc).isoformat(),'rawHash':'sha256:'+hashlib.sha256(raw).hexdigest(),'rawPath':str(path),'byteCount':len(raw),'httpStatus':status}
 manifest.append(meta)
 return raw
for origin in ['https://www.nashville.gov','https://services2.arcgis.com']:
 raw=read(origin+'/robots.txt','robots-'+urllib.parse.urlparse(origin).hostname)
 robots=urllib.robotparser.RobotFileParser();robots.parse(raw.decode('utf-8',errors='replace').splitlines())
 target=origin+('/departments/government/terms-service' if origin.endswith('nashville.gov') else '/HdTo6HJqh92wn4D8/arcgis/rest/services/Building_Permit_Applications_Feature_Layer_view/FeatureServer/0/query')
 assert robots.can_fetch('SignFlowPublicEvidenceReview',target),'ROBOTS_DENIED'
terms=read('https://www.nashville.gov/departments/government/terms-service','official-open-data-terms')
assert b'Open Data Portal' in terms and b'commercial use' in terms
cohort=json.loads((ROOT/'.scratch/discovery-task-150/nashville-review-summary.json').read_text())
items=[x for x in cohort['items'] if x['candidateState']=='EARLY_STOREFRONT_CANDIDATE_ONLY']
assert len(items)==5
base='https://services2.arcgis.com/HdTo6HJqh92wn4D8/arcgis/rest/services/Building_Permit_Applications_Feature_Layer_view/FeatureServer/0/query'
fields='Permit__,Permit_Type_Description,Permit_Subtype_Description,Per_Ty,Date_Entered,Date_Issued,Address,City,State,ZIP,Parcel,Purpose,Lon,Lat,ObjectId'
for item in items:
 record_id=item['recordId'];assert record_id.startswith('T') and record_id[1:].isdigit()
 raw=read(base+'?'+urllib.parse.urlencode({'where':"Permit__='"+record_id+"'",'outFields':fields,'returnGeometry':'false','resultRecordCount':2,'f':'json'}),record_id)
 data=json.loads(raw)
 assert 'error' not in data and len(data['features'])==1 and not data.get('exceededTransferLimit')
 row=data['features'][0]['attributes']
 assert row['Permit__']==record_id and row['Date_Issued'] is None and row['Per_Ty'] in ['CACR','CACT','CACA']
 assert row['Address']==item['address'] and row['Date_Entered'] is not None
mp=OUT/'manifest.local.json';mp.write_text(json.dumps(manifest,indent=2));mp.chmod(0o600)
print(json.dumps({'recordsCaptured':len(items),'permissionEvidence':1,'robotsChecked':2,'databaseWrites':0}))
