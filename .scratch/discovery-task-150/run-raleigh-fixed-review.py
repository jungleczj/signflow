"""Two bounded real reads of a proposed Raleigh recipe, clearly not DB config."""
from pathlib import Path
from datetime import date
from hashlib import sha256
import json,sys,os
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from fixed_source_scan import scan_source
from run_discovery import PublicReadTransport
from raleigh_storefront import review_storefront_application

source={'key':'us-nc-raleigh-building-applications','version':1,'kind':'APPLICATION','status':'VERIFIED','permission':'PUBLIC_READ',
 'endpoint':'https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/Building_Permits/FeatureServer/0/query',
 'configuration':{'candidateRule':'raleigh-first-tenant-fitout-v1','autoRefresh':False,'scanRecipe':{
 'version':1,'platform':'ARCGIS','stream':'APPLICATIONS','idField':'permitnum','idMode':'TEXT','dateField':'applieddate','dateMode':'UTC_EPOCH_MS',
 'select':['permitnum','permittypemapped','permitclassmapped','description','originaladdress1','originalcity','originalstate','originalzip','pin','applieddate','issueddate','coissueddate','statuscurrent','latitude_perm','longitude_perm','OBJECTID'],
 'baseWhere':"permittypemapped = 'Building' AND permitclassmapped = 'Non-Residential'"}}}
proposal={'boundary':'LOCAL_REVIEW_PROPOSAL_NOT_DB_CONFIG','source':source,'permissionBasis':{
 'officialItem':'https://www.arcgis.com/home/item.html?id=bdfad82b15344d37beb28d7f90b6c4be',
 'officialDatasetLicenseInfo':'Open Raleigh Data Policy','policyUrl':'https://cityofraleigh0drupal.blob.core.usgovcloudapi.net/drupal-prod/COR21/Open%20Raleigh%20Data%20Policy.pdf',
 'publicApiUseGuide':'https://raleighnc.gov/apps-maps-and-open-data/services/gis-and-open-data',
 'readPermissionNotPublicDomain':True,'personalFieldsSelected':False}}
(ROOT/'.scratch/discovery-task-150/raleigh-fixed-recipe-proposal.json').write_text(json.dumps(proposal,indent=2))
out=ROOT/'private/discovery-contact-review-20261205/task150-raleigh-fixed-review-20261207'
out.mkdir(mode=0o700,exist_ok=False)
report={'sourceKey':source['key'],'boundary':proposal['boundary'],'runs':[],'cloudWrites':0,'sourceActivations':0,'checkpointsAdvanced':0}
for i in (1,2):
 transport=PublicReadTransport(out/str(i),request_limit=8)
 try:
  transport.prepare(source['endpoint'])
  scan=scan_source(source,region_key='US:NC:CITY:RALEIGH',since=date(2026,11,8),through=date(2026,12,8),read=transport.read,capture=transport.capture,mode='REVIEW',page_size=100,max_pages=3)
  candidates=[{'recordId':r['permitnum'],'facts':f} for r in scan['records'] if (f:=review_storefront_application(r,date(2026,11,8),date(2026,12,8)))]
  digest=sha256(json.dumps(scan['records'],sort_keys=True,separators=(',',':')).encode()).hexdigest()
  with os.fdopen(os.open(transport.directory/'candidates.json',os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as handle:json.dump(candidates,handle)
  report['runs'].append({'outcome':scan['outcome'],'recordCount':scan['recordCount'],'candidateCount':len(candidates),'allPagesComplete':scan['allPagesComplete'],'rowsSha256':digest,'requests':transport.requests})
 except Exception as error:
  report['runs'].append({'outcome':'STOPPED','reason':str(error) if isinstance(error,ValueError) else type(error).__name__,'requests':transport.requests});break
report['sameRows']=len(report['runs'])==2 and all(r.get('rowsSha256')==report['runs'][0].get('rowsSha256') and r.get('outcome')=='COMPLETE' for r in report['runs'])
(ROOT/'.scratch/discovery-task-150/raleigh-fixed-review-result.json').write_text(json.dumps(report,indent=2));print(json.dumps(report))
