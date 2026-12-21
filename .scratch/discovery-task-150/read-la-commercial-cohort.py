"""Complete bounded LA commercial-alteration cohort; exact bytes private."""
from pathlib import Path
from datetime import date
import json
import runpy
import sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from fixed_source_scan import scan_source
sys.argv=[sys.argv[0],'la']
transport=runpy.run_path(str(ROOT/'.scratch/discovery-task-150/review-additional-city-sources.py'))
fetch=transport['fetch']
source={'key':'us-ca-los-angeles-submitted-building','version':1,'status':'VERIFIED','permission':'PUBLIC_READ',
 'endpoint':'https://data.lacity.org/resource/gwh9-jnip.json',
 'configuration':{'scanRecipe':{'version':1,'platform':'SOCRATA','stream':'APPLICATIONS','idField':'permit_nbr','dateField':'submitted_date','dateMode':'NOMINAL_ISO','idMode':'TEXT',
 'select':['permit_nbr','primary_address','zip_code','pin_nbr','apn','permit_type','permit_sub_type','use_desc','submitted_date','issue_date','cofo_date','status_desc','lat','lon','work_desc','refresh_time'],
 'baseWhere':"permit_type = 'Bldg-Alter/Repair' AND permit_sub_type = 'Commercial'"}}}
captures=[]
def read(url):
 entries=json.loads(transport['MAN'].read_text())
 name='commercial-cohort-page-'+str(len(captures)+1)
 body=fetch(name,url)
 latest=next(row for row in json.loads(transport['MAN'].read_text()) if row['name']==name)
 return {'body':body if body is not None else b'', 'status':latest.get('status'), 'observedAt':latest['observedAt']}
result=scan_source(source,region_key='US:CA:CITY:LOS_ANGELES',since=date(2026,11,8),through=date(2026,12,8),read=read,capture=lambda item: captures.append(item),mode='REVIEW',page_size=100,max_pages=4)
out={'sourceKey':source['key'],'sourceDateField':'submitted_date','recordCount':result['recordCount'],'allPagesComplete':result['allPagesComplete'],'pages':len(captures),'outcome':result['outcome'],
 'rawArchive':'PRIVATE_LOCAL_ONLY_NOT_DB_COMMITTED','publicReadBasis':'Official data.gov DCAT accessLevel public plus source robots allow; reuse license still unspecified, no publication/activation.',
 'sourceActivated':False,'cloudWrites':0,'publishedLeads':0}
(ROOT/'.scratch/discovery-task-150/la-commercial-cohort-summary.json').write_text(json.dumps(out,indent=2))
print(json.dumps(out))
