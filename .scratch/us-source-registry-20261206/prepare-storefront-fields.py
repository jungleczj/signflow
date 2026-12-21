"""Normalize the two verified source records into scoped private SQL.

Only whitelisted public business facts are projected. Missing/conflicting facts
stay missing; no contact values, guessed business identity or geocoding service.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import runpy

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/field-enrichment-20261206'
build = runpy.run_path(str(ROOT / 'scripts/contacts/build-discovery-archive.py'))
insert, record, sid, literal, sql = (build[x] for x in ['insert','record','source_id','literal','SQL'])
manifest = json.loads((PRIVATE/'fetch-manifest.local.json').read_text()) + json.loads((PRIVATE/'followup-manifest.local.json').read_text())
by_label = {m['label']: m for m in manifest}


def payload(label):
    entry = by_label[label]
    assert entry['state'] == 'READ'
    raw = Path(entry['rawPath']).read_bytes()
    assert 'sha256:' + hashlib.sha256(raw).hexdigest() == entry['rawHash']
    return entry, raw


insert('source_catalog', {'source_key':'TX-AUSTIN-ADDRESS-LOCATOR','source_version':1,
                          'source_kind':'IDENTITY','provider_platform':'ArcGIS','name':'City of Austin Address Locator',
                          'source_url':'https://maps.austintexas.gov/arcgis/rest/services/Shared/Locators/MapServer/0',
                          'api_endpoint':'https://maps.austintexas.gov/arcgis/rest/services/Shared/Locators/MapServer/0/query',
                          'access_method':'Bounded public exact FULL_STREET_NAME query; no applicant or contact columns',
                          'publication_stage':'OFFICIAL_ADDRESS_REFERENCE','verification':'SAMPLE_READ','status':'VERIFIED',
                          'permission_status':'PUBLIC_READ','permission_url':'https://maps.austintexas.gov/arcgis/rest/services/Shared/Locators/MapServer/0',
                          'sample_readable':True,'early_lead_ready':False,
                          'limitations':'Parent street address may not establish suite-specific postal code. Resolve conflicting project registrations explicitly.',
                          'checked_at':by_label['address-locator-metadata']['observedAt']})
insert('region_source_routes', {'purpose':'IDENTITY','priority':15,'coverage_scope':'Austin official address reference only'},
       {'region_id':build['region_id']('US:TX:CITY:AUSTIN'),'source_id':sid('TX-AUSTIN-ADDRESS-LOCATOR')})

website_entry, website_raw = payload('muse-homepage')
assert b'1212' in website_raw and b'Muse' in website_raw
website_record = record('contact:merchant-website','muse-homepage-fields',website_entry['url'],website_raw,
                        observed_at=website_entry['observedAt'],city='Austin',state_code='TX',unit='101')
news_path = ROOT/'private/discovery-contact-review-20261205/recheck-20261206/syndicated_owner_interview.response'
news = news_path.read_bytes()
assert re.search(rb'late February or early March 2027',news,re.I), 'REPORTED_OPENING_NOT_FOUND'
news_url='https://www.whatsopening.com/opening/muse-coffee-austin-tx'
opening_record = record('contact:whatsopening','muse-coffee-austin-tx',news_url,news,city='Austin',state_code='TX',unit='101')

summary=[]
for record_id,label,industry in [('13812621','cannon','Restaurant'),('13803182','muse','Coffee shop')]:
    entry, raw = payload('pr-'+record_id)
    rows=json.loads(raw)
    assert len(rows)==1 and str(rows[0]['folderrsn'])==record_id
    row=rows[0]
    assert row['location']['type']=='Point'
    longitude,latitude=row['location']['coordinates']
    assert -180<=longitude<=180 and -90<=latitude<=90
    primary=record('TX-AUSTIN-PLAN-REVIEW',record_id,entry['url'],raw,observed_at=entry['observedAt'],
                   applied_on=row['applied_date'][:10],source_status=row['status_current'],
                   address=row['project_name'],unit='101' if label=='muse' else None,city='Austin',state_code='TX')
    address_entry,address_raw=payload(label+'-address-locator')
    addresses=json.loads(address_raw)['features']
    assert len(addresses)==1
    addr=addresses[0]['attributes']
    assert addr['STATE']=='TX' and addr['CITY']=='AUSTIN'
    address_record=record('TX-AUSTIN-ADDRESS-LOCATOR',str(addr['PLACE_ID']),address_entry['url'],address_raw,
                          observed_at=address_entry['observedAt'],address=addr['FULL_STREET_NAME'],city='Austin',state_code='TX',postal_code=str(addr['ZIPCODE']))
    values={'permit_number':row['permit_number'],'permit_type':row['permit_type'],'work_class':row['work_class'],
            'sub_type':row['sub_type'],'scope_description':row['folder_description'],'city':'Austin','state_code':'TX',
            'postal_code':str(addr['ZIPCODE']) if label=='cannon' else None,
            'postal_status':'VERIFIED' if label=='cannon' else 'CONFLICT',
            'postal_notes':None if label=='cannon' else 'City address reference lists 78702 for the parent address; TDLR project registration lists 78701 for Suite 101. ZIP withheld pending review.',
            'latitude':latitude,'longitude':longitude,'industry_label':industry,
            'website_url':'https://www.brewedatmuse.com/' if label=='muse' else None,
            'opening_text':'Late February or early March 2027' if label=='muse' else None}
    pairs=[k+'='+literal(v) if not isinstance(v,float) else k+'='+str(v) for k,v in values.items()]
    pairs+=['field_record_id='+primary,'renovation_record_id='+primary,'address_record_id='+address_record,
            'website_record_id='+(website_record if label=='muse' else 'null'),
            'opening_record_id='+(opening_record if label=='muse' else 'null'),'updated_at=now()']
    sql.append('update private.discovery_leads set '+','.join(pairs)+' where lead_key='+literal('US:TX:AUSTIN:PR:'+record_id)+" and supplier_selection='UNKNOWN';")
    summary.append({'recordId':record_id,'permitNumber':row['permit_number'],'coordinatesFromOfficialPR':True,
                    'postalStatus':values['postal_status'],'hasWebsite':bool(values['website_url']),
                    'hasReportedOpening':bool(values['opening_text']),'contactPublished':False})

sql.append('commit;')
out=PRIVATE/'storefront-fields-import.local.sql'
out.write_text('\n'.join(sql)+'\n')
os.chmod(out,0o600)
(WORK/'storefront-fields-manifest.json').write_text(json.dumps({'items':summary,'sql_sha256':hashlib.sha256(out.read_bytes()).hexdigest(),'scope':'TWO_EXACT_LEAD_KEYS_ONLY'},indent=2))
print(json.dumps({'normalizedLeads':len(summary),'officialCoordinates':2,'zipConflicts':1,'guessedContactValues':0}))
