"""Compare two literal street directions using official permit coordinates.

No owner/contact selection, paid geocoding, personal search, or cloud writes.
Different permit records are location evidence, not current tenant evidence.
"""
from pathlib import Path
import importlib.util,json,math,os
s=importlib.util.spec_from_file_location('chicago',Path('.scratch/discovery-task-150/fetch-chicago-identity.py'));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
fields='permit_,street_number,street_direction,street_name,application_start_date,latitude,longitude'
raw=m.soda('west-wacker-coordinate-control','ydr8-5enu',{'$select':fields,'$where':"street_number='111' AND street_direction='W' AND street_name='WACKER DR' AND latitude IS NOT NULL AND longitude IS NOT NULL",'$order':'application_start_date DESC','$limit':'1'})
south=m.soda('exact-south-restaurant','ydr8-5enu',{'$select':'permit_,permit_status,permit_type,application_start_date,issue_date,street_number,street_direction,street_name,work_description,latitude,longitude','$where':"permit_='101089416'",'$limit':'1'})
if raw is not None and south is not None:
 a=json.loads(raw);b=json.loads(south);assert len(b)==1 and len(a)<=1
 r={'evidenceLabel':'OBSERVED','southPermit':b[0]['permit_'],'southCoordinates':{'latitude':float(b[0]['latitude']),'longitude':float(b[0]['longitude'])},'westRows':len(a),'storeIdentity':'UNKNOWN','supplierSelection':'UNKNOWN','websiteTargetMapPresent':False}
 if a:
  la,lo=float(a[0]['latitude']),float(a[0]['longitude']);lb,ln=float(b[0]['latitude']),float(b[0]['longitude'])
  dlat=math.radians(lb-la);dlon=math.radians(ln-lo)
  distance=2*6371008.8*math.asin(math.sqrt(math.sin(dlat/2)**2+math.cos(math.radians(la))*math.cos(math.radians(lb))*math.sin(dlon/2)**2))
  r.update(westControlPermit=a[0]['permit_'],westCoordinates={'latitude':la,'longitude':lo},straightLineMetres=round(distance),geographicVerdict='DISTINCT_LOCATIONS_NOT_ADDRESS_ALIASES')
  assert distance>150
 p=Path('.scratch/discovery-task-150/chicago-wacker-location-comparison.json');p.write_text(json.dumps(r,indent=2)+'\n');print(json.dumps(r))
