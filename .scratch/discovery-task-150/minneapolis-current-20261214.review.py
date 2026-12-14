"""Reproducible metadata/guide semantic audit; no original application values."""
from pathlib import Path
from html import unescape
from html.parser import HTMLParser
from urllib.parse import urlsplit
from datetime import date
import json,sys,re,ast
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant,_private_file
from run_discovery import ScanError
D=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212'
A=ROOT/'.scratch/discovery-task-150'
RULE='minneapolis-registered-metadata-semantics-v1'
def check(ok,code):
 if not ok:raise ScanError('MPLS_RECIPE_'+code)

def captures(path,expected):
 raw=_private_file(path,'manifest.json').read_bytes();items=_json(raw)
 check(len(items)==len(expected),'CAPTURE_COUNT')
 rows=[]
 for x,(kind,url,status) in zip(items,expected):
  body=_private_file(path,x['rawFile']).read_bytes();_instant(x['observedAt'])
  check((x['kind'],x['url'],x['status'])==(kind,url,status),'CAPTURE_SCOPE')
  check(len(body)==x['bytes']<=8000000 and _hash(body)==x['rawHash'],'RAW_HASH')
  rows.append(dict(x,body=body))
 return rows,_hash(raw)

def visible_main(body):
 text=body.decode('utf8')
 match=re.search(r'<main\b[^>]*>([\s\S]*?)</main>',text,re.I)
 check(match is not None,'GUIDE_MAIN')
 return unescape(' '.join(re.sub('<[^>]+>',' ',match.group(1)).split()))

def metadata_review(datasets):
 check(isinstance(datasets,list) and len(datasets)==284,'CATALOG_SIZE')
 matches=[x for x in datasets if x.get('title')=='CCS_Permits']
 check(len(matches)==1,'CCS_IDENTITY')
 item=matches[0]
 check(item['identifier']=='https://www.arcgis.com/home/item.html?id=df4bfccbe60b42a6a93fb7bc1fd84cc0&sublayer=0'
  and item['license']=='https://creativecommons.org/publicdomain/zero/1.0' and item['accessLevel']=='public','CCS_PROVENANCE')
 text=unescape(' '.join(re.sub('<[^>]+>',' ',item['description']).split()))
 check(all(x in text for x in ('IssueDate','CompleteDate','ApplicantName','FullName','Comments','PermitType','OccupancyType','WorkType')),'DICTIONARY_FIELDS')
 check('IssueDate – this is the date the permit has passed reviews' in text
  and 'Status – shows where in the life cycle' in text,'DATE_STATUS_SEMANTICS')
 check(not any(x in text for x in ('ApplyDate','AppliedDate','ApplicationDate','ReceivedDate')),'NEW_APPLICATION_SEMANTICS_REQUIRES_REVIEW')
 endpoint=next(x.get('accessURL') for x in item['distribution'] if x.get('title')=='ArcGIS GeoService')
 check(endpoint=='https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/CCS_Permits/FeatureServer','PUBLISHED_ENDPOINT')
 # Explicitly a dictionary of fields mentioned by the publisher, NOT an
 # exhaustive physical schema and NOT evidence of any actual contact value.
 roles={'ApplicantName':'PERMIT_APPLICANT_CONTRACTOR_OR_OWNER_AS_PUBLISHED',
        'FullName':'PROPERTY_OWNER'}
 return dict(datasetIdentifier=item['identifier'],landingPage=item['landingPage'],
  publisher=(item.get('publisher') or {}).get('name'),license=item['license'],
  metadataModifiedAt=item['modified'],publishedEndpoint=endpoint,
  applicationDateField=None,applicationDateSemantics='NOT_DOCUMENTED_IN_CATALOG',
  issuedDateField='IssueDate',completionDateField='CompleteDate',
  roleFieldsMentioned=roles,phoneEmailFieldsMentioned=[],
  physicalSchemaRead=False,originalValuesRead=False,contactAvailability='UNKNOWN',
  rawContactsTab='NOT_RUN',rawAttachments='NOT_RUN',recordFetchAllowed=False,
  roleConfidenceCalculated=False,buyerAuthority='UNKNOWN',reachability='UNKNOWN',supplierSelection='UNKNOWN',
  commercialClassInsufficient=True,requiredStorefrontDescriptionField='Comments')

def main():
 registry_raw=(D/'registered-registry-1213.private.json').read_bytes()
 registry=_json(registry_raw)['rows'][0]['registry']
 check(registry['projectRef']=='cqgahycxekkmjgowwldo','PROJECT')
 source=next(x for x in registry['sources'] if x['id']==381)
 check(source['key']=='catalog:arcgis-hub:opendata.minneapolismn.gov' and source['version']==1
  and source['kind']=='CATALOG' and source['status']=='DISCOVERED' and source['permission']=='REVIEW_REQUIRED','SOURCE')
 check(any(r['sourceId']==381 and r['regionId']==47 and r['purpose']=='DIRECTORY' for r in registry['routes']),'ROUTE')
 feed,feedpin=captures(D/'minneapolis-current/opendata-feed',[
  ('CACHED_ROBOTS_REFERENCE','https://opendata.minneapolismn.gov/robots.txt',200),
  ('OFFICIAL_DCAT_US_FEED','https://opendata.minneapolismn.gov/api/feed/dcat-us/1.1.json',200)])
 check(feed[-1]['rawHash']=='sha256:86198ef10a45511b525d90296e0f7a6b850c81498982ff34f674fed7432bfb93','FEED_PIN')
 old=_json(feed[-1]['body'])['dataset'];result=metadata_review(old)
 # A new metadata shape must never silently activate a formerly blocked source.
 for mutation in ({'title':'other'},{'description':'ApplyDate: actual date'},{'accessLevel':'private'}):
  from copy import deepcopy
  changed=deepcopy(old)
  next(x for x in changed if x['title']=='CCS_Permits').update(mutation)
  try:metadata_review(changed)
  except ScanError:pass
  else:raise AssertionError('MUTATED_METADATA_ACCEPTED')
 base='https://www.minneapolismn.gov/business-services/licenses-permits-inspections/construction-permits/'
 guide,guidepin=captures(D/'minneapolis-current-20261214/guides',[
  ('ROBOTS','https://www.minneapolismn.gov/robots.txt',404),
  ('PUBLIC_APPLICATION_GUIDE',base+'building-safety/plan-review/',200),
  ('PUBLIC_APPLICATION_GUIDE',base+'projectdox/',200)])
 plan=visible_main(guide[1]['body']);projectdox=visible_main(guide[2]['body'])
 check('before the City issues a permit' in plan,'PLAN_STAGE')
 check('Submit your permit application to us by email.' in projectdox
  and "we'll send a link to ProjectDox" in projectdox,'PROJECTDOX_DELIVERY')
 from urllib.robotparser import RobotFileParser
 robots=RobotFileParser();robots.parse(['User-agent: *','Disallow:'])
 check(all(robots.can_fetch('SignFlow-public-source-review',r['url']) for r in guide[1:]),'ROBOTS')
 for path in A.glob('minneapolis-current-20261214.*.py'):ast.parse(path.read_text())
 safe=dict(evidence='OBSERVED',rule=RULE,sourceId=381,sourceVersion=1,regionId=47,
  registryHash=_hash(registry_raw),feedManifestHash=feedpin,currentGuideManifestHash=guidepin,
  reusedDatasetMetadata=284,newHTTPRequests=3,previousFeedRequestsRepeated=0,
  currentRobotsHTTP=404,robotsErrorBodyCapturedBytes=100001,robotsErrorBodyComplete=False,
  currentGuidesObservedAt=guide[-1]['observedAt'],metadata=result,
  actualApplicationCount=None,cityOpportunityCount=None,originalContactCount=None,
  state='BLOCKED_FOR_CURRENT_APPLICATION_SCANNING',
  reasons=['APPLICATION_DATE_UNVERIFIED','DATA_ORIGIN_PRIOR_ROBOTS403','ORIGINAL_RECORDS_NOT_READ'],
  sourceActivated=False,cloudWrites=0,contactWrites=0,confidenceCalculated=False,
  projectDoxEntry='INVITE_LINK_AFTER_EMAILED_SUBMISSION_AS_DESCRIBED',
  anonymousProjectDoxSearchObserved=False,commentsAreStorefrontEvidenceOnlyAfterRecordRead=True)
 (A/'minneapolis-current-20261214.actual.json').write_text(json.dumps(safe,indent=2)+'\n')
 print(json.dumps({k:v for k,v in safe.items() if k!='metadata'},indent=2))
if __name__=='__main__':main()
