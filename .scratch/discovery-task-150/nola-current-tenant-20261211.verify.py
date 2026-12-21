"""Offline evidence verifier and bounded channel outcomes; no contact disclosure."""
from datetime import datetime,timezone
from hashlib import sha256
import ast,json,re
from pathlib import Path

root=Path(__file__).resolve().parents[2]
base=root/'.scratch/discovery-task-150/nola-current-tenant-20261211'
private=root/'private/discovery-contact-review-20261205/task150-nola-current-tenant-20261211'

def digest(raw):return 'sha256:'+sha256(raw).hexdigest()
def canonical(value):return json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False,allow_nan=False).encode()

packet_path=root/'private/discovery-contact-review-20261205/task150-common-archive-nola-20261210/packet.private.json'
packet=json.loads(packet_path.read_bytes());row=next(x for x in packet['records'] if x['recordId']=='1127554')
assert row['rawPayload']['address']=='7605 Maple St'
assert 'ice cream production kitchen and retail ice cream shop' in row['rawPayload']['descr']
assert 'formerly occupied by a veterinary clinic' in row['rawPayload']['descr']
assert 'formerly occupied by a chiropractic office' in row['rawPayload']['descr']
primary_dir=root/'private/discovery-contact-review-20261205/task150-nola-primary-three-20261210'
primary_path=primary_dir/'details-terminal.private.json';primary=json.loads(primary_path.read_bytes())
target=next(x for x in primary['targets'] if x['recordId']=='1127554')
assert target['detailsStatus']==target['contactsStatus']=='READ'
assert target['attachmentsStatus']=='NO_VISIBLE_LINKS'
subjects=target['primaryExtraction']['subjects']
assert len(subjects)==1 and subjects[0]['role']=='CONTRACTOR'
assert not subjects[0].get('phone') and not subjects[0].get('email')
assert target['binding']['detailSiteExact'] and target['binding']['publishedItemIdExact']
captures=json.loads((primary_dir/'captures.private.json').read_bytes())
primary_capture=next(x for x in captures if x['url']==target['primaryExtraction']['pageUrl'])
assert digest((primary_dir/primary_capture['bodyFile']).read_bytes())==primary_capture['storedBodyHash']
assert primary_capture['rawProofReady'] is False and primary_capture['originalBytesPersisted'] is False
license_path=root/'private/discovery-contact-review-20261205/task150-nola-license-three-20261211/result.private.json'
license_data=json.loads(license_path.read_bytes());history=next(x for x in license_data['targets'] if x['recordId']=='1127554')
assert history['address']==row['rawPayload']['address']
http_path=private/'http-result.private.json';http=json.loads(http_path.read_bytes())
assert http['requests']==7 and http['requestLimit']==8 and len(http['targets'])==4
raw_checks=[];channels=[]
for item in http['targets']:
    for capture in item.get('captures',[]):
        raw_path=private/item['key']/capture['rawFile'];raw=raw_path.read_bytes()
        assert digest(raw)==capture['rawHash'] and len(raw)==capture['bytes']
        raw_checks.append({'originKey':item['key'],'kind':capture.get('kind'),
                           'status':capture['status'],'rawHash':capture['rawHash'],
                           'observedAt':capture['observedAt'],'bytes':capture['bytes']})
    # Marker gates are conservative: their presence does not prove a whole
    # origin is forbidden or an actual full-page challenge was completed.
    channels.append({'key':item['key'],'entryUrl':item['url'],'status':'UNAVAILABLE',
                     'reason':'LOGIN_OR_CHALLENGE_MARKER_STOPPED_NOT_ORIGIN_WIDE_DENIAL' if item.get('reason')=='HUMAN_OR_LOGIN_CHALLENGE_NO_INTERACTION' else item.get('reason'),
                     'requests':item['requests'],'recordsQueried':False,'currentTenantEvidenceAccepted':False})
assert sum(x['requests'] for x in channels)==7
queries=['"7605 Maple" "ice cream"','"7605 Maple" New Orleans business',
         '"7605 Maple" ice cream shop opening','"7605 Maple" "ice cream" New Orleans -chiropractic -npi',
         '"Crowell Properties" "ice cream" New Orleans','"Maple Street" "ice cream" "New Orleans" opening',
         '"7605 Maple" (site:instagram.com OR site:facebook.com OR site:linkedin.com)',
         '"7605 Maple Street" "cream" "New Orleans"']
assert len(queries)==8 and all('@' not in x for x in queries)
# Public business terms only. Raw web snippets that incidentally contained
# unrelated names/channels were never promoted into this public evidence.
web_evidence={'observedAt':datetime.now(timezone.utc).isoformat(),'operationCount':8,'queries':queries,
              'newMerchantFound':False,'facebook':'NOT_ALLOWED_ROBOTS_REPORTED_BY_WEB_TOOL_NO_RETRY',
              'currentIceCreamBrandAtExactSite':'NOT_FOUND_IN_LIMITED_INDEX_SEARCH',
              'businessAnnouncements':'NOT_FOUND_IN_LIMITED_INDEX_SEARCH',
              'instagram':'NO_EXACT_CURRENT_MERCHANT_FOUND_IN_BUDGET',
              'linkedin':'NO_EXACT_CURRENT_MERCHANT_FOUND_IN_BUDGET',
              'propertyPublisherUrls':['https://townofcarrolltonwatch.org/wordpress/property-transfers/',
                                       'https://elifinrealty.com/properties/orleans/streets/maple-st/'],
              'independence':'Property publications may derive from the same land records; no independent current-tenancy evidence counted.'}
web_path=Path(str(base)+'.web.json');web_path.write_text(json.dumps(web_evidence,indent=2)+'\n')
research={'recordId':'1127554','leadId':35,'address':row['rawPayload']['address'],
          'currentTenant':None,'currentTenantBinding':'UNPROVEN','identityStatus':'UNKNOWN',
          'merchantContactCandidate':None,'buyerAuthority':'UNKNOWN','supplierSelection':'UNKNOWN',
          'reachability':'UNKNOWN','currentMerchantWebsite':'NOT_RUN_MERCHANT_UNRESOLVED',
          'currentMerchantWhatsApp':'NOT_RUN_MERCHANT_UNRESOLVED_NO_PUBLIC_WHATSAPP_LINK',
          'currentMerchantLinkedIn':'NOT_RUN_MERCHANT_UNRESOLVED_NO_ROLE_BINDING',
          'propertyEntityIsNotTenant':True,'oldLicenseBusinessIsNotTenant':True,
          'primaryContractorIsNotBuyer':True,'channelOutcomes':channels,
          'webOperations':8,'normalHttpAttempts':7,'contactsPublished':False,'archiveCommitted':False}
research_path=private/'result.private.json'
if research_path.exists():assert json.loads(research_path.read_bytes())==research
else:
    research_path.write_bytes(canonical(research)+b'\n');research_path.chmod(0o600)
proof={'evidenceLabel':'OBSERVED / bounded current-tenant research; identity remains unproven',
       'verifiedAt':datetime.now(timezone.utc).isoformat(),'leadId':35,'sourceRecordId':'1127554',
       'sourceId':335,'sourceVersion':1,'targetUse':'Ice cream production kitchen and customer retail shop',
       'existingUse':'Veterinary/chiropractic spaces, explicitly former in current application',
       'currentTenantBinding':'UNPROVEN','businessNamePublished':False,'contactCandidatePublished':False,
       'primarySurfaceRead':{'details':'READ','contacts':'READ','attachments':'NO_VISIBLE_LINKS',
           'roles':['CONTRACTOR'],'contactChannels':0,'rawProofReady':False,
           'storedRedactedBytesVerified':True,'originalBytesNotPersisted':True,
           'limitation':'Only the stored redacted capture can be reread; original response hash is a reported identifier, not byte-verified here.'},
       'budgets':{'webSearchOrOpenOperations':8,'webLimit':8,'normalHttpAttempts':7,'httpLimit':8,
                  'httpResponseCaptures':len(raw_checks),'paidAiCalls':0},
       'httpRawReadback':raw_checks,'channelOutcomes':channels,
       'identityEvidenceGroupsAccepted':0,'contactEvidenceGroupsAccepted':0,
       'independencePolicy':'Property/MLS/land-record reprints are one underlying record family; same address/history alone never proves current tenant.',
       'notProven':['Current merchant/legal operator or brand for the new ice cream project.',
                    'Any legacy license phone belongs to this operator.',
                    'Public merchant WhatsApp account or LinkedIn current role.',
                    'Purchase authority, reachability, or supplier status.'],
       'nextFixedChannels':[{'key':'official-food-directory-entry','url':'https://eatsafe.la.gov/',
          'state':'UNAVAILABLE_NO_ROBOTS_RESPONSE','action':'Restore normally readable official entry/robots evidence before any exact-address food-establishment query; no TLS/robots bypass.'},
          {'key':'official-business-directory-entry','url':'https://coraweb.sos.la.gov/CommercialSearch/CommercialSearch.aspx',
           'state':'CAPTCHA_MARKER_NO_QUERY','action':'Keep automatic query stopped. A lawful public merchant/DBA name must first be observed; property LLC cannot substitute for the tenant.'},
          {'key':'existing-city-occupational-license','state':'PREVIOUSLY_READ_HISTORICAL_ONLY',
           'action':'Reuse saved historical rows; future fixed incremental public-name/address record changes must explicitly bind the new operator and current use before comparing phones. No repeat download in this task.'}],
       'allFixedChannelsExhausted':False,'aiFallbackEligible':False,
       'inputs':[{'path':str(p.relative_to(root)),'sha256':digest(p.read_bytes())}
                 for p in (packet_path,primary_path,license_path,http_path,web_path,research_path)],
       'cloudWrites':0,'gitWrites':0,'outreach':False,'newSourceActivated':False,
       'sourceRegistrationState':'Local discovered/access-limited evidence only; no DB catalog write authorized in this subtask.',
       'contactValuesInSafeOutput':False}
output=Path(str(base)+'.evidence.json');output.write_text(json.dumps(proof,indent=2)+'\n')
for p in (Path(str(base)+'.capture.py'),Path(str(base)+'.verify.py')):
    ast.parse(p.read_text());assert all(v.rstrip()==v for v in p.read_text().splitlines())
print(json.dumps({'currentTenantBinding':'UNPROVEN','webOperations':8,'normalHttpAttempts':7,
                  'verifiedHttpCaptures':len(raw_checks),'merchantContactsPublished':0,
                  'allFixedChannelsExhausted':False,'aiFallbackEligible':False,'cloudWrites':0}))
