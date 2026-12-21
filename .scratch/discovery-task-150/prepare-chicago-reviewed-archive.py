"""Reviewable immutable archive only. Does not execute SQL or publish a lead.

Chicago requires a site disclaimer. Hold the lead publication until that
visible requirement has passed the existing UI scope/acceptance gate.
"""
from pathlib import Path
from html.parser import HTMLParser
from datetime import date
import base64,hashlib,html,json,math,os,re,sys
ROOT=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT/'scripts/contacts'))
from chicago_storefront import review_storefront_application
P=ROOT/'private/discovery-contact-review-20261205'
W=ROOT/'.scratch/discovery-task-150'
OUT=P/'task150-chicago-reviewed';OUT.mkdir(mode=0o700,exist_ok=True)
ACTOR='system:task150:chicago-reviewed:20261207'
INTENT='task150:chicago-source-archive-v1:20261207'
REGION='US:IL:CITY:CHICAGO'
PERMIT='us-il-chicago-issued-permits'
LICENSE='contact:chicago-business-licenses'
NOTICE='contact:chicago-bacp-notices'
GROUP='contact:fifty50group-official'
KINDLING='contact:kindling-official'
GEO='identity:us-census-public-geocoder'
TERMS='https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html'
def manifest(path):return {e['name']:e for e in json.loads((P/path/'requests.json').read_text())}
m=manifest(Path('task150-three-issued-review/chicago'))
i=manifest(Path('task150-chicago-identity'))
b=manifest(Path('task150-public-form-review/chicago-bacp'))
g=manifest(Path('task150-public-form-review/fifty50'))
k=manifest(Path('task150-public-form-review/kindling'))
t=manifest(Path('task150-public-form-review/chicago-policy'))
c=manifest(Path('task150-public-form-review/wacker-geocode'))
def checked(entry):
 assert entry['status']==200 and entry['bytes']<5_000_000
 raw=(ROOT/entry['path']).read_bytes();assert entry['rawHash']=='sha256:'+hashlib.sha256(raw).hexdigest();return raw
rows=json.loads(checked(m['storefront-rows']));assert len(rows)==11
eligible=[r for r in rows if review_storefront_application(r,date(2026,11,7),date(2026,12,7))]
assert len(eligible)==1 and eligible[0]['permit_']=='101089416'
sign=json.loads(checked(i['two-address-issued-sign-rows']));assert len(sign)==3 and all(r['application_start_date'][:4]<'2024' for r in sign)
licenses=json.loads(checked(i['two-address-license-rows']));assert len(licenses)==26
class Visible(HTMLParser):
 def __init__(self):super().__init__();self.skip=0;self.parts=[];self.links=[]
 def handle_starttag(self,tag,attrs):
  d=dict(attrs)
  if tag in ('script','style'):self.skip+=1
  if tag=='a' and d.get('href'):self.links.append(d['href'])
 def handle_endtag(self,tag):
  if tag in ('script','style'):self.skip=max(0,self.skip-1)
 def handle_data(self,data):
  if not self.skip and data.strip():self.parts.append(data.strip())
def visible(entry):
 p=Visible();p.feed(checked(entry).decode());return p
terms=' '.join(visible(t['data-terms']).parts)
disclaimer=re.search(r'“(This site provides applications.*?own.{0,3}risk\.)”',terms).group(1)
assert 'shall do the following' in terms and 'Include the following disclaimer' in terms
group=visible(g['contact']);kind=visible(k['management'])
assert re.search(r'111\s+West\s+Wacker',' '.join(kind.parts),re.I)
socials=list(dict.fromkeys(u for u in group.links if re.fullmatch(r'https://(?:www\.)?(?:linkedin\.com/company|facebook\.com|instagram\.com)/[^?#]+/?',u)))
assert len(socials)==3
whatsapp=any('wa.me/' in u or 'whatsapp.com/' in u for u in group.links+kind.links)
assert not whatsapp
geo={name:json.loads(checked(c[name]))['result']['addressMatches'] for name in ['south-address','west-address']}
assert all(len(v)==1 for v in geo.values())
s=geo['south-address'][0];west=geo['west-address'][0]
assert s['addressComponents']['preDirection']=='S' and west['addressComponents']['preDirection']=='W'
def dist(a,b):
 return 2*6371008.8*math.asin(math.sqrt(math.sin(math.radians(a['y']-b['y'])/2)**2+math.cos(math.radians(a['y']))*math.cos(math.radians(b['y']))*math.sin(math.radians(a['x']-b['x'])/2)**2))
distance=round(dist(s['coordinates'],west['coordinates']))
permit_point={'x':float(eligible[0]['longitude']),'y':float(eligible[0]['latitude'])}
permit_distance=round(dist(s['coordinates'],permit_point))
assert distance>700 and permit_distance<30
location={'evidenceLabel':'OBSERVED','permitCoordinates':permit_point,'southCensusCoordinates':s['coordinates'],'westCensusCoordinates':west['coordinates'],'southAddress':s['matchedAddress'],'westAddress':west['matchedAddress'],'betweenLiteralAddressesMetres':distance,'permitToSouthGeocodeMetres':permit_distance,'coordinateSemantics':'Census points are interpolated along street address ranges, not measured storefront centroids. Permit coordinates remain unchanged.','brandPageTargetCoordinates':None,'geographicConclusion':'Two distinct real addresses; not interchangeable direction abbreviations','entityConclusion':'Recruiting preview is consistent with South. Merchant page says West; exact store/person association unresolved.'}
(W/'chicago-wacker-location-comparison.json').write_text(json.dumps(location,indent=2)+'\n')
def q(v):return 'null' if v is None else "'"+str(v).replace("'","''")+"'"
def j(v):return q(json.dumps(v,sort_keys=True))+'::jsonb'
def sid(key,version=1):return '(select id from private.discovery_source_catalog where source_key='+q(key)+' and source_version='+str(version)+')'
sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='30s';",'select pg_advisory_xact_lock(hashtextextended('+q(INTENT)+',0));']
counts={}
def insert(table,values):
 counts[table]=counts.get(table,0)+1
 sql.append('insert into private.discovery_'+table+' ('+','.join(values)+') values ('+','.join(values.values())+') on conflict do nothing;')
sql.append("do $$ begin if (select count(*) from private.discovery_regions where region_key="+q(REGION)+")<>1 then raise exception 'CHICAGO_REGION_MISSING'; end if; if exists(select 1 from private.discovery_source_catalog where source_key="+q(PERMIT)+" and source_version>1 and actor_key<>"+q(ACTOR)+") then raise exception 'CHICAGO_VERSION_CHANGED'; end if; end; $$;")
for key in [LICENSE,NOTICE,GROUP,KINDLING,GEO]:
 sql.append('do $$ begin if exists(select 1 from private.discovery_source_catalog where source_key='+q(key)+' and actor_key<>'+q(ACTOR)+") then raise exception 'CHICAGO_NEW_SOURCE_CONFLICT'; end if; end; $$;")
cfg={'reviewIntent':INTENT,'autoRefresh':False,'buyerAuthority':'UNKNOWN','reachability':'UNKNOWN','supplierSelection':'UNKNOWN','sameBuildingIsNotSameTenant':True,'rawSnapshotsImmutable':True}
source_defs=[
 (PERMIT,2,'ISSUED_PERMIT',None,'SOCRATA','Chicago Department of Buildings','https://data.cityofchicago.org/d/ydr8-5enu','https://data.cityofchicago.org/resource/ydr8-5enu.json','MIXED_ISSUED_CONSTRUCTION_PERMITS',TERMS,'VERIFIED',m['storefront-rows'],{'applicationDateField':'application_start_date','sourceTimeSemantics':'SOURCE_APPLICATION_START_DAY','sourceLicense':'SEE_TERMS_OF_USE','requiresSiteDisclaimer':disclaimer,'publicationGate':'AWAITING_EXISTING_UI_ATTRIBUTION_APPROVAL','pendingSignCoverage':'NOT_PROVEN','cohortRows':11,'cohortLimit':100,'publicReadBasis':'Official anonymous published dataset and reviewed City Data Terms; no ownership, sublicense or outreach consent','termsHash':t['data-terms']['rawHash'],'websiteDisclaimerHash':t['website-disclaimer']['rawHash']}),
 (LICENSE,1,'IDENTITY','BUSINESS_LICENSES','SOCRATA','Chicago BACP business licenses','https://data.cityofchicago.org/d/r5kz-chrr','https://data.cityofchicago.org/resource/r5kz-chrr.json','EXISTING_AND_HISTORICAL_BUSINESS_LICENSES',TERMS,'DISCOVERED',i['two-address-license-rows'],{'scope':'Two exact building addresses; license start from2024; existing office-floor or former restaurants are not the new tenant','joinKey':'account_number','identityRoleBoundary':'Only exact current tenant association can establish this merchant; owner/contractor/property not substituted','requiresSiteDisclaimer':disclaimer}),
 (NOTICE,1,'IDENTITY','BUSINESS_APPLICATION_NOTICES','PUBLIC_HTML','Chicago BACP pending liquor notices','https://webapps1.chicago.gov/bacplicenseapplications/liquor',None,'PUBLISHED_PAYMENT_NOTICE',TERMS,'DISCOVERED',b['liquor-applications'],{'dateSemantics':'PAYMENT_DAY_NOT_INITIAL_FILING','scope':'34 parsed public notices/30 unique addresses; neither target building matched','privacy':'Only business/address/notice date parsed; owner detail links not followed'}),
 (GROUP,1,'CONTACT','MERCHANT_WEBSITE','PUBLIC_HTML','The Fifty/50 Group official business contact',g['contact']['url'],None,'FIRST_PARTY_CORPORATE_CONTACT',g['contact']['url'],'DISCOVERED',g['contact'],{'sourceFamily':'FIFTY50_MERCHANT_FIRST_PARTY','independenceKey':'merchant:fifty50group','publicSocialUrls':socials,'whatsappPublishedOnCapturedPages':False,'storeLinkStatus':'UNRESOLVED','emailLinkWarning':'Displayed business email and placeholder mailto are different; do not use placeholder mailto as a contact'}),
 (KINDLING,1,'CONTACT','MERCHANT_WEBSITE','PUBLIC_HTML','Kindling official management and upcoming projects',k['management']['url'],None,'FIRST_PARTY_MANAGEMENT_AND_PROJECT_DESCRIPTION',k['management']['url'],'DISCOVERED',k['management'],{'sourceFamily':'FIFTY50_MERCHANT_FIRST_PARTY','independenceKey':'merchant:fifty50group','sameGroupNotIndependent':True,'targetStreetDirection':'W','permitStreetDirection':'S','targetProjectMapProvided':False,'unresolvedStoreLink':True}),
 (GEO,1,'IDENTITY','ADDRESS_LOCATION','US_CENSUS','US Census public address-range geocoder','https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html','https://geocoding.geo.census.gov/geocoder/locations/onelineaddress','PUBLIC_ADDRESS_RANGE_LOCATION_ONLY','https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html','DISCOVERED',c['south-address'],{'scope':'Geographic consistency only; never merchant identity, person, buyer authority or measured rooftop coordinates','coordinateSemantics':'INTERPOLATED_ADDRESS_RANGE','benchmark':'Public_AR_Current','freeAnonymousRead':True}),
]
for key,version,kind,channel,platform,title,url,api,stage,policy,status,entry,extra in source_defs:
 checked(entry)
 insert('source_catalog',dict(source_key=q(key),source_version=str(version),source_kind=q(kind),channel_key=q(channel),provider_platform=q(platform),name=q(title),source_url=q(url),api_endpoint=q(api),access_method=q('Reviewed bounded anonymous GET; fixed published source URL, robots checked, immutable actual response bytes retained'),publication_stage=q(stage),update_frequency=q('UNKNOWN'),verification=q('SAMPLE_READ'),status=q(status),permission_status=q('PUBLIC_READ'),permission_url=q(policy),sample_readable='true',early_lead_ready='false',limitations=q('Current merchant, buyer and supplier are unconfirmed. Search/website mirrors count once. Source is not automatically active. Chicago-derived application display requires the reviewed disclaimer before lead publication.' if key!=GEO else 'Address range interpolation only; no ownership/contact information.'),configuration=j({**cfg,**extra}),checked_at=q(entry['observedAt']),actor_key=q(ACTOR)))
routes=[(PERMIT,2,'DISCOVER',10),(PERMIT,2,'SIGN_EXCLUSION',10),(LICENSE,1,'IDENTITY',10),(NOTICE,1,'IDENTITY',20),(GROUP,1,'CONTACT',30),(KINDLING,1,'CONTACT',30),(GEO,1,'IDENTITY',40)]
for key,version,purpose,priority in routes:
 insert('region_source_routes',dict(region_id='(select id from private.discovery_regions where region_key='+q('US' if key==GEO else REGION)+')',source_id=sid(key,version),purpose=q(purpose),priority=str(priority),coverage_scope=q('Address consistency only; no tenant/person claim' if key==GEO else 'Chicago captured scope only. Existing SIGN_EXCLUSION enum means sign matching; confirmed same-store sign only lowers priority and never excludes this renovation.'),actor_key=q(ACTOR)))
for key,version,mapping in [
 (PERMIT,2,[('permit_','permit_number','Published permit application identifier'),('application_start_date','applied_on','Source application start nominal day; never issue or update time'),('issue_date','issued_on','Construction issuance, not completion or supplier selection'),('work_description','source_scope','Original private scope; curated public summary separately'),('latitude','latitude','Official source point; do not substitute Census street interpolation'),('longitude','longitude','Official source point; store not tenant identity')]),
 (LICENSE,1,[('account_number','entity_account_key','Government account number for owner table join, not a private person'),('doing_business_as_name','business_name_candidate','Current tenant link required'),('address','address','Exact building and floor/unit must agree'),('license_start_date','supporting_date','License term start not renovation application day')]),
 (NOTICE,1,[('Date of Payment','supporting_date','Payment day, not initial filing'),('Address','address','Exact street direction retained')]),
 (GROUP,1,[('a[href^=tel:]','phone_candidate','Public group main business line; not personal/direct buyer'),('social href','social_url_candidate','Published official profile link; profile itself not read'),('visible email / mailto','email_candidate','Reject placeholder mailto; no guessed or synthesized mailbox')]),
 (KINDLING,1,[('UPCOMING PROJECTS text','store_match_conflict','West address differs from South permit; actual target coordinates absent'),('management role','role_candidate','Public management role does not establish current store or signage buying authority')]),
 (GEO,1,[('matchedAddress','normalized_address','Literal supplied address geocoded, not current merchant'),('coordinates','location_check','Calculated street-range coordinate, not rooftop/suite'),('input.benchmark','source_version','Benchmark returned by server retained in raw response')]),
]:
 for field,canonical,semantics in mapping:insert('field_mappings',dict(source_id=sid(key,version),source_field=q(field),canonical_field=q(canonical),data_type=q('text'),semantics=q(semantics),actor_key=q(ACTOR)))
defs=[('renovation',PERMIT,2,m['storefront-rows'],'101089416'),('issued-signs',PERMIT,2,i['two-address-issued-sign-rows'],'TWO_ADDRESS_ISSUED_SIGN_SCOPE:20261206'),('business-licenses',LICENSE,1,i['two-address-license-rows'],'TWO_ADDRESS_LICENSE_SCOPE:20261206'),('pending-notices',NOTICE,1,b['liquor-applications'],'PUBLISHED_NOTICE_PAGE:20261206'),('group-contact',GROUP,1,g['contact'],'CONTACT:20261207'),('group-careers',GROUP,1,g['careers'],'CAREERS:20261207'),('kindling-management',KINDLING,1,k['management'],'MANAGEMENT:20261207'),('census-south',GEO,1,c['south-address'],'111_S_WACKER_DR:20261207'),('census-west',GEO,1,c['west-address'],'111_W_WACKER_DR:20261207'),('data-terms',PERMIT,2,t['data-terms'],'DATA_TERMS:20261207'),('website-disclaimer',PERMIT,2,t['website-disclaimer'],'WEBSITE_DISCLAIMER:20261207')]
refs={}
for name,key,version,entry,record_id in defs:
 raw=checked(entry);payload={'format':'http-response-bytes-base64-v1','body':base64.b64encode(raw).decode(),'byte_count':len(raw)}
 if name=='renovation':payload['selection']={'permit_':'101089416','jsonArrayIndex':rows.index(eligible[0]),'originalRequestRowCount':11}
 values=dict(source_id=sid(key,version),source_record_id=q(record_id),source_url=q(entry['url']),observed_at=q(entry['observedAt']),raw_hash=q(entry['rawHash']),permission_status=q('PUBLIC_READ'),permission_url=q(TERMS if key in (PERMIT,LICENSE,NOTICE) else entry['url'] if key in (GROUP,KINDLING) else 'https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html'),raw_payload=j(payload),actor_key=q(ACTOR))
 if name=='renovation':values.update(applied_on=q(eligible[0]['application_start_date'][:10]),issued_on=q(eligible[0]['issue_date'][:10]),source_status=q('ACTIVE'),source_time_text=q(eligible[0]['application_start_date']))
 insert('records',values);refs[name]='(select id from private.discovery_records where source_id='+sid(key,version)+' and source_record_id='+q(record_id)+' and raw_hash='+q(entry['rawHash'])+')'
for table,count in counts.items():sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(ACTOR)+')<>'+str(count)+" then raise exception 'CHICAGO_ARCHIVE_SCOPE_COUNT'; end if; end; $$;")
sql.append('commit;');content='\n'.join(sql)+'\n';file=OUT/'reviewed-source-archive.local.sql'
if file.exists():assert file.read_text()==content
else:
 with os.fdopen(os.open(file,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(content)
plan={'evidenceLabel':'OUR DESIGN','cloudTarget':'cqgahycxekkmjgowwldo','actor':ACTOR,'idempotencyKey':INTENT,'organization':None,'sharedPublicResearchArchive':True,'insertCounts':counts,'newLeads':0,'newCandidates':0,'newSearches':0,'autoActiveSources':0,'schemaOrAuthOrProjectsChanged':False,'publicationHold':'City disclaimer must be added within explicitly approved UI scope before publishing the prepared lead. No contact is qualified.','preparedQualifiedRenovationCount':1,'observedDirectionDistanceMetres':distance,'newQualifiedContacts':0,'sqlSha256':hashlib.sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
(W/'chicago-source-archive-plan.json').write_text(json.dumps(plan,indent=2)+'\n')
preview='<!doctype html><meta charset="utf-8"><title>Chicago source statement — review</title><style>body{font:16px/1.6 system-ui;background:#f8faf8;color:#354030;max-width:780px;margin:40px auto;padding:24px}article{background:white;border:1px solid #d9dfd4;border-radius:12px;padding:24px}small{color:#687361}a{color:#146b51}.statement{border-top:1px solid #e1e6dc;margin-top:20px;padding-top:16px;color:#687361;font-size:13px}</style><h2>Evidence · proposed source statement</h2><p>Only the source statement below is proposed. Existing page layout remains unchanged.</p><article><small>Chicago Department of Buildings</small><h3>New restaurant tenant interior renovation</h3><p>111 S WACKER DR, Chicago, IL · Permit 101089416</p><p>Application started Nov 12, 2026 · Issued Nov 16, 2026 · Source status ACTIVE</p><p>Supplier selection and current restaurant identity are unconfirmed.</p><a href="https://data.cityofchicago.org/d/ydr8-5enu" target="_blank" rel="noreferrer">Open original source ↗</a><p class="statement">'+html.escape(disclaimer)+'</p><p><a href="'+TERMS+'">City data terms</a></p></article><p>CSV: append the same source statement to the source-attribution field for Chicago rows only. No real contact details are shown here.</p>'
(W/'chicago-source-preview.html').write_text(preview)
print(json.dumps(plan))

if '--prepare-publication' in sys.argv:
 # Product Owner explicitly approved this exact addition in this conversation:
 # Evidence source notice and per-row CSV attribution only, no layout change.
 ui=(ROOT/'apps/web/src/lib/opportunities/source-attribution.ts').read_text()
 assert ' '.join(disclaimer.split()) in ui
 publish_actor='system:task150:chicago-published:20261207'
 publish_intent='task150:chicago-publish-v2:20261207'
 sql=['begin;',"set local lock_timeout='5s';","set local statement_timeout='30s';",'select pg_advisory_xact_lock(hashtextextended('+q(publish_intent)+',0));'];counts={}
 sql.append("do $$ begin if (select count(*) from private.discovery_records where actor_key="+q(ACTOR)+")<>11 or (select count(*) from private.discovery_source_catalog where actor_key="+q(ACTOR)+")<>6 then raise exception 'CHICAGO_ARCHIVE_REQUIRED'; end if; if exists(select 1 from private.discovery_leads where lead_key='US:IL:CHICAGO:BUILDING:101089416' and actor_key<>"+q(publish_actor)+") then raise exception 'CHICAGO_LEAD_OWNERSHIP_CHANGED'; end if; end; $$;")
 lead='US:IL:CHICAGO:BUILDING:101089416';lead_id='(select id from private.discovery_leads where lead_key='+q(lead)+')'
 review=review_storefront_application(eligible[0],date(2026,11,7),date(2026,12,7));source=refs['renovation']
 current_sign=[r for r in sign if str(r['street_number'])=='111' and r['street_direction']=='S']
 assert len(current_sign)==2
 sign_scope={'status':'PARTIAL_ISSUED_SIGN_SCOPE_CURRENT_TENANT_UNCONFIRMED','sign_construction_query_url':i['two-address-issued-sign-rows']['url'],'sign_construction_rows':2,'scopeCompleteness':'ISSUED_PERMITS_ONLY_PENDING_SIGN_APPLICATIONS_NOT_PROVEN','historicalSignApplications':'2017 and2019, not this new tenant','sameTenantSignMatch':'UNKNOWN','signageNeed':'UNKNOWN','supplierSelection':'UNKNOWN','locationCheck':location,'publicationScopeApproval':'2026-12-07 Product Owner: source notice in Evidence and CSV only'}
 sign_sql=j(sign_scope)+"||jsonb_build_object('recordRefs',jsonb_build_object('issuedSigns',"+refs['issued-signs']+",'censusSouth',"+refs['census-south']+",'censusWest',"+refs['census-west']+'))'
 insert('leads',dict(lead_key=q(lead),region_id='(select id from private.discovery_regions where region_key='+q(REGION)+')',renovation_record_id=source,business_name='null',entity_name='null',identity_status=q('UNKNOWN'),address=q('111 S WACKER DR'),unit='null',planned_use=q(review['plannedUse']),applied_on=q(review['appliedOn']),sign_check_status=q('AMBIGUOUS'),sign_checked_at=q(i['two-address-issued-sign-rows']['observedAt']),sign_check_evidence=sign_sql,supplier_selection=q('UNKNOWN'),qualification_version=q(review['ruleVersion']),actor_key=q(publish_actor),permit_number=q('101089416'),permit_type=q(eligible[0]['permit_type']),work_class=q('Interior alteration'),scope_description=q(review['publicScope']),city=q('Chicago'),state_code=q('IL'),postal_code=q(s['addressComponents']['zip']),postal_status=q('VERIFIED'),postal_notes=q('US Census address-range geocoder corroborates South Wacker, within14m of official permit coordinates. This confirms the address, not the new tenant. West Wacker is839m away.'),latitude=str(permit_point['y']),longitude=str(permit_point['x']),industry_label=q('Restaurant'),field_record_id=source,address_record_id=refs['census-south']))
 # Retain the discovered group line as a conflicted, non-published candidate.
 # No person, direct buyer, inferred mailbox or WhatsApp account is invented.
 phones=list(dict.fromkeys(re.sub(r'\D','',u[4:]) for u in group.links if u.startswith('tel:')))
 assert len(phones)==1 and len(phones[0]) in (10,11)
 phone='+'+('1' if len(phones[0])==10 else '')+phones[0]
 candidate=publish_intent+':unresolved-group-phone';candidate_id='(select id from private.discovery_contact_candidates where candidate_key='+q(candidate)+')'
 insert('contact_candidates',dict(candidate_key=q(candidate),lead_id=lead_id,candidate_kind=q('BUSINESS_CHANNEL'),display_name='null',business_name=q('The Fifty/50 Group (unresolved store association)'),role_label=q('Corporate business channel; not a verified buyer'),channel=q('PHONE'),contact_value=q(phone),identity_status=q('CONFLICT'),identity_record_id=refs['kindling-management'],authority_status=q('UNKNOWN'),buyer_authority=q('UNKNOWN'),reachability=q('UNKNOWN'),confidence_level=q('CANDIDATE'),permission_status=q('PUBLIC_BUSINESS'),suppression_status=q('UNASSESSED'),actor_key=q(publish_actor)))
 for claim,record,rationale in [('CONTACT_VALUE','group-contact','First-party corporate phone is published; no claim of personal/direct buyer contact.'),('IDENTITY','group-contact','Identifies the group only. Current storefront linkage is unresolved and the candidate remains CONFLICT.'),('CONFLICT','kindling-management','The public upcoming project says West Wacker, while the permit and employer recruiting preview say South. Census locates the two literal addresses839m apart. No target coordinates on the brand page resolve this.')]:
  insert('contact_evidence',dict(candidate_id=candidate_id,record_id=refs[record],claim_type=q(claim),first_party='true',independence_key=q('merchant:fifty50group'),rationale=q(rationale),actor_key=q(publish_actor)))
 searches=[('business-license',LICENSE,'AMBIGUOUS',i['two-address-license-rows'],'business-licenses',0,'Existing licenses have former restaurants or other office floors; no confirmed new first-floor tenant.'),('pending-notices',NOTICE,'NOT_FOUND',b['liquor-applications'],'pending-notices',0,'No target building match among34 current published notices; payment date is not initial filing. Not proof that the tenant is unregistered.'),('corporate-contact',GROUP,'AMBIGUOUS',g['contact'],'group-contact',1,'Published corporate line found but exact new-store association unresolved. Candidate is withheld.'),('merchant-team',KINDLING,'AMBIGUOUS',k['management'],'kindling-management',1,'Public team and project names found, but the upcoming project states a different real address. No person bound to this lead.'),('linkedin',GROUP,'NOT_RUN',g['contact'],'group-contact',0,'Official company profile link found on merchant site; LinkedIn profile itself was not fetched. Same merchant attribution is not a second independent identity source.'),('facebook',GROUP,'NOT_RUN',g['contact'],'group-contact',0,'Official Facebook link found; social profile not fetched and no independent contact claim counted.'),('instagram',GROUP,'NOT_RUN',g['contact'],'group-contact',0,'Official Instagram link found; social profile not fetched and no independent contact claim counted.'),('whatsapp',GROUP,'NOT_FOUND',g['contact'],'group-contact',0,'No explicit WhatsApp link on the captured group/contact and Kindling team pages; not a claim that the phone has no WhatsApp account. No account probing performed.')]
 for key,source_key,outcome,entry,record,count,note in searches:
  insert('contact_searches',dict(search_key=q(publish_intent+':'+key),lead_id=lead_id,source_id=sid(source_key),outcome=q(outcome),checked_at='null' if outcome=='NOT_RUN' else q(entry['observedAt']),evidence_record_id='null' if outcome=='NOT_RUN' else refs[record],result_count='null' if outcome=='NOT_RUN' else str(count),notes=q(note),actor_key=q(publish_actor)))
 for table,count in counts.items():sql.append('do $$ begin if (select count(*) from private.discovery_'+table+' where actor_key='+q(publish_actor)+')<>'+str(count)+" then raise exception 'CHICAGO_PUBLICATION_SCOPE_COUNT'; end if; end; $$;")
 sql.append('commit;');content='\n'.join(sql)+'\n';file=OUT/'reviewed-publication-v2.local.sql'
 if file.exists():assert file.read_text()==content
 else:
  with os.fdopen(os.open(file,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'w') as f:f.write(content)
 plan={'cloudTarget':'cqgahycxekkmjgowwldo','actor':publish_actor,'idempotencyKey':publish_intent,'organization':None,'insertCounts':counts,'newQualifiedContacts':0,'newSchemasOrAuthOrProjects':False,'allBuyerSupplierReachabilityUnknown':True,'sameStoreSignNeverExcludes':True,'sourceStatementUiApproval':'2026-12-07 explicit user response','sqlSha256':hashlib.sha256(content.encode()).hexdigest(),'sqlBytes':len(content.encode())}
 (W/'chicago-publication-plan.json').write_text(json.dumps(plan,indent=2)+'\n');print(json.dumps(plan))
