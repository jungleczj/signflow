"""Offline current-source audit. No people, cloud or network access."""
from pathlib import Path
import ast
from datetime import timedelta
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser
import sys,json
ROOT=Path(__file__).resolve().parents[2];sys.path.insert(0,str(ROOT/'scripts/contacts'))
from discovery_archive_packet import _json,_hash,_instant,_private_file
P=ROOT/'private/discovery-contact-review-20261205/incremental-refresh-20261212/minneapolis-current'
A=ROOT/'.scratch/discovery-task-150'
names=['property-guide','opendata-entry','property-information-guide','opendata-sitemap',
       'property-address-app','opendata-datasets','opendata-feed']
all_items=[];manifests={}
for name in names:
 raw=_private_file(P/name,'manifest.json').read_bytes();manifests[name]=_hash(raw)
 items=_json(raw);assert 1<=len(items)<=2
 for item in items:
  _instant(item['observedAt']);body=_private_file(P/name,item['rawFile']).read_bytes()
  assert _hash(body)==item['rawHash'] and len(body)==item['bytes'] and len(body)<=8000000
  assert urlsplit(item['url']).hostname in ('www.minneapolismn.gov','opendata.minneapolismn.gov','apps.ci.minneapolis.mn.us')
  all_items.append(dict(item,captureGroup=name))
real=[x for x in all_items if x['kind']!='CACHED_ROBOTS_REFERENCE']
assert len(all_items)==12 and len(real)==9
app=_json((P/'property-address-app/manifest.json').read_bytes())
assert len(app)==1 and app[0]['kind']=='ROBOTS' and app[0]['status']==403
opendata=[x for x in real if urlsplit(x['url']).hostname=='opendata.minneapolismn.gov']
assert len(opendata)==4 and all(x['status']==200 for x in opendata)
assert all(_instant(b['observedAt'])-_instant(a['observedAt'])>=timedelta(seconds=60)
 for a,b in zip(opendata,opendata[1:]))
policy=RobotFileParser()
policy.parse(_private_file(P/'opendata-entry',opendata[0]['rawFile']).read_text().splitlines())
assert policy.crawl_delay('SignFlow-public-source-review')==60
assert all(policy.can_fetch('SignFlow-public-source-review',x['url']) for x in opendata[1:])
assert not any(urlsplit(x['url']).hostname.endswith('arcgis.com') for x in real)
feed=opendata[-1]
assert feed['kind']=='OFFICIAL_DCAT_US_FEED'
data=_json(_private_file(P/'opendata-feed',feed['rawFile']).read_bytes())
assert len(data['dataset'])==284
ccs=next(x for x in data['dataset'] if x['title']=='CCS_Permits')
food=next(x for x in data['dataset'] if x['title']=='Food_Inspections')
assert ccs['accessLevel']=='public' and ccs['license']=='https://creativecommons.org/publicdomain/zero/1.0'
assert ccs['identifier']=='https://www.arcgis.com/home/item.html?id=df4bfccbe60b42a6a93fb7bc1fd84cc0&sublayer=0'
endpoint=next(x['accessURL'] for x in ccs['distribution'] if x['title']=='ArcGIS GeoService')
assert endpoint=='https://services.arcgis.com/afSMGVsC7QlRK1kZ/arcgis/rest/services/CCS_Permits/FeatureServer'
scripts=list(A.glob('minneapolis-current-20261213.*.py'))
assert len(scripts)==7
for script in scripts:ast.parse(script.read_text())
summary=dict(evidence='OBSERVED',sourceId=54,sourceVersion=1,regionId=47,
 regionKey='US:MN:CITY:MINNEAPOLIS',requests=9,rawCaptures=12,robotsCacheReferences=3,
 uniqueResponseURLsAndHashes=len({(x['url'],x['rawHash']) for x in real}),manifestHashes=manifests,
 originalApplicationCount=None,cityOpportunityCount=None,originalContactCount=None,
 applicationDetails='NOT_RUN',contactsTab='NOT_RUN',publicAttachments='NOT_RUN',
 propertyAddressApp='STOPPED_ROBOTS403',openDataCatalog='READABLE_METADATA_ONLY',
 policyCrawlDelaySeconds=60,policyDelaysObserved=True,servicesArcgisComRequested=False,
 officialCatalogDatasets=284,officialCCSItem='df4bfccbe60b42a6a93fb7bc1fd84cc0',
 ccsDirectoryLicense=ccs['license'],ccsDirectoryModified=ccs['modified'],ccsDateSemanticsNotVerified=True,
 foodInspectionMetadataFound=True,astScripts=7,
 newLeadWrites=0,newContactWrites=0,cloudWrites=0,sourceActivated=False)
text=json.dumps(summary,indent=2)+'\n'
(A/'minneapolis-current-20261213.actual.json').write_text(text)
proposal=dict(evidence='OUR DESIGN',status='DISCOVERED',permissionStatus='REVIEW_REQUIRED',
 sourceKey='us-mn-minneapolis-opendata-catalog',sourceKind='CATALOG',provider='ARCGIS_HUB',
 sourceUrl='https://opendata.minneapolismn.gov/datasets',apiEndpoint=feed['url'],
 regionId=47,purpose='DIRECTORY',discoveredFromSource=dict(id=54,version=1),
 discoveredVia='REGISTERED_GOVERNMENT_GUIDE_AND_PUBLISHED_ROBOTS_SITEMAP',
 observedAt=feed['observedAt'],catalogHash=feed['rawHash'],manifestHashes=manifests,
 catalogDatasets=284,robotsCrawlDelaySeconds=60,
 publishedDatasetReferences=[{k:x.get(k) for k in ('identifier','title','license','modified','landingPage','accessLevel')}
   for x in (ccs,food)],publishedCCSEndpoint=endpoint,recordFetchAllowed=False,
 permittedReadScope='PUBLIC_GUIDES_AND_METADATA_DIRECTORY_ONLY',
 limitations='Official DCAT catalogue only. No original application/contact values read. Property app robots403. Published CCS endpoint known but service origin restricted and record/date semantics unverified.',
 scanRecipe=None,applicationDateField=None,contactFields=None,earlyLeadReady=False,
 contactPublicationApproved=False,autoRefresh=False,codeDynamicRegistrationRequired=True,
 activationAllowed=False,cloudWrites=0)
(A/'minneapolis-current-20261213.source-proposal.json').write_text(json.dumps(proposal,indent=2)+'\n')
print(text,end='')
