"""Synthetic input only. No network, credentials or contacts."""
import json
import unittest
from copy import deepcopy
from urllib.parse import parse_qs, urlsplit
from review_permit_cohort import review, resolve, SITES, checks_for, parse_original


def source(name, i=1):
    endpoint, purpose = SITES[name]
    return dict(id=i, key=name, endpoint=endpoint, version=1, permission='PUBLIC_READ',
                status='VERIFIED', permissionUrl='https://data.example.gov/terms')


def registry(names):
    sources = [source(n,i+1) for i,n in enumerate(names)]
    return dict(sources=sources,routes=[dict(sourceId=s['id'],regionId=3,purpose=SITES[s['key']][1]) for s in sources])


class Transport:
    def __init__(self,bodies):
        self.bodies=iter(bodies)
        self.urls=[]
        self.manifest=[]

    def prepare(self,endpoint):
        self.origin=urlsplit(endpoint)

    def read(self,url):
        self.urls.append(url)
        body=next(self.bodies)
        return dict(status=body if type(body) is int else 200,
                    body=json.dumps(body).encode(),observedAt='2026-12-10T00:00:00Z')

    def capture(self,envelope):
        from hashlib import sha256
        self.manifest.append(dict(rawHash='sha256:'+sha256(envelope['body']).hexdigest()))


LA='us-ca-los-angeles-submitted-building'
NY='us-ny-nyc-dob-now-job-application-filings'
TX='TX-AUSTIN-PLAN-REVIEW'
SIG='us-ca-los-angeles-submitted-signs'
LAROW=dict(primary_address='100 TEST BLVD STE 2', apn='1234567890',pin_nbr='12 A 1',permit_nbr='X')
TXROW=dict(folderrsn='12345',permit_number='2026-222222 PR',propertyrsn='1234',project_name='TEST SITE',
           applied_date='2026-12-01T00:00:00.000')


class ReviewTests(unittest.TestCase):
    def test_no_old_route_or_redirected_api(self):
        r=registry([SIG])
        self.assertEqual(resolve(r,3,SIG)['id'],1)
        for delta in (dict(permission='NOT_ALLOWED'),dict(status='PAUSED'),dict(endpoint='https://other.example/test'),dict(version=2,id=2)):
            item=deepcopy(r)
            item['sources'].append({**item['sources'][0],'version':2,**delta})
            with self.assertRaises(ValueError):resolve(item,3,SIG)
        with self.assertRaises(ValueError):resolve(r,7,SIG)

    def test_la_all_history_ambiguous_even_at_exact_address(self):
        t=Transport([[dict(primary_address=LAROW['primary_address'],apn=LAROW['apn'],pin_nbr='ALT',records='3')]])
        result=review(registry([SIG]),3,LA,[LAROW],t)
        self.assertEqual(result['items'][0]['scopeRows'],3)
        self.assertEqual(result['items'][0]['assessment'],'AMBIGUOUS')
        self.assertEqual(result['items'][0]['supplierSelection'],'UNKNOWN')
        q=parse_qs(urlsplit(t.urls[0]).query)
        self.assertIn("permit_type = 'Sign'",q['$where'][0])
        self.assertNotIn('submitted_date',q['$where'][0])
        self.assertNotIn('status_desc',q['$where'][0])
        self.assertTrue(result['evidence'][0]['rawHash'].startswith('sha256:'))

    def test_nyc_three_checks_and_same_job_flag(self):
        rows=[dict(job_filing_number='X',bin='1234567',sign='YES'),dict(job_filing_number='Y',bin='2234567',sign='NO')]
        t=Transport([[],[],[]])
        r=review(registry([k for k in SITES if k.startswith('us-ny-')]),3,NY,rows,t)
        self.assertEqual(len(t.urls),3)
        self.assertEqual([i['assessment'] for i in r['items']],['SAME_JOB_SIGN_FLAG','NO_MATCH_IN_PUBLISHED_SCOPE'])
        self.assertTrue(all(i['supplierSelection']=='UNKNOWN' for i in r['items']))

    def test_denied_truncated_and_wrong_scope_never_count_as_zero(self):
        for body in (403,429,[dict(bin__='1234567',records='1')]*1000,
                     [dict(bin__='0000000',records='1')], [dict(bin__='1234567',records='garbage')]):
            t=Transport([body])
            with self.assertRaises(ValueError):
                review(registry([k for k in SITES if k.startswith('us-ny-')]),3,NY,
                       [dict(job_filing_number='X',bin='1234567',sign='NO')],t)
            self.assertEqual(len(t.urls),1)

    def test_austin_explicit_owner_not_buyer_and_no_guessed_channels(self):
        row={**TXROW,'owner_organization_name':'Fixture Property LLC','other_organization_name':'Fixture Studio'}
        item=parse_original(TXROW,[row])
        self.assertEqual([s['role'] for s in item['subjects']],['PROPERTY_OWNER','PERMIT_CONTACT'])
        self.assertFalse(item['confidenceCalculated'])
        self.assertEqual(item['contacts'],[])
        self.assertEqual(item['siteStatus'],'SITE_NOT_PROVEN')
        self.assertEqual(item['buyerAuthority'],'UNKNOWN')
        self.assertEqual(item['attachmentsStatus'],'NOT_RUN')

    def test_no_wrong_or_duplicate_application_or_site(self):
        for data in ([],[TXROW,TXROW],[{**TXROW,'project_name':'WRONG'}],[{**TXROW,'propertyrsn':'999'}],
                     [{**TXROW,'permit_number':'other'}],[{**TXROW,'applied_date':'2026-12-09'}]):
            with self.assertRaises(ValueError):parse_original(TXROW,data)

    def test_reject_unbound_or_unsafe_criteria(self):
        for bad in ('',None,'1234567 OR 1=1'):
            with self.assertRaises(ValueError):checks_for(NY,[dict(bin=bad)])
        with self.assertRaises(ValueError):checks_for(TX,[dict(folderrsn="') OR 1=1")])
        with self.assertRaises(ValueError):checks_for(LA,[dict(primary_address='')])

    def test_assess_incomplete_identifiers_as_inconclusive(self):
        item=review(registry([SIG]),3,LA,[dict(LAROW,apn='123456789*')],Transport([[]]))['items'][0]
        self.assertEqual(item['assessment'],'INCOMPLETE_IDENTIFIERS')
        ambiguous=review(registry([k for k in SITES if k.startswith('us-ny-')]),3,NY,
                       [dict(job_filing_number='X',bin='1234567')],Transport([[],[],[]]))
        self.assertEqual(ambiguous['items'][0]['assessment'],'INCOMPLETE_IDENTIFIERS')

    def test_role_specific_phones_are_selected_and_keep_exact_origin(self):
        row={**TXROW,'applicant_full_name':'Fixture Applicant','owner_organization_name':'Fixture Property LLC',
             'applicant_phone':'(512) 555-0112','owner_phone':'512-555-0113','other_phone':'512-555-0114'}
        t=Transport([[row]])
        out=review(registry([TX]),3,TX,[TXROW],t)['items'][0]
        fields=parse_qs(urlsplit(t.urls[0]).query)['$select'][0].split(',')
        self.assertTrue({'owner_phone','other_phone','applicant_phone','applicant_full_name',
                         'applicant_organization_name','appraisal_id'}.issubset(fields))
        self.assertNotIn('owner_address',fields)
        self.assertEqual([s['role'] for s in out['subjects']],['APPLICANT','PROPERTY_OWNER','PERMIT_CONTACT'])
        self.assertEqual([s['phone'] for s in out['subjects']],[row[k] for k in ('applicant_phone','owner_phone','other_phone')])
        self.assertIsNone(out['subjects'][2]['name'])
        self.assertEqual(out['contacts'][0]['fieldSelector'],'$.applicant_phone')
        self.assertTrue(all(c['reachability']==c['buyerAuthority']=='UNKNOWN' for c in out['contacts']))
        self.assertFalse(out['confidenceCalculated'])
        self.assertFalse(out['needsExternalLookup'])
        self.assertEqual(out['rowSelector'],'$[0]')

    def test_unusable_phone_does_not_borrow_another_group_or_make_a_channel(self):
        for value in ('',None,1234567890,'0000000000','redacted','N/A','***-***-**12','512-555-0112 / 512-555-0113'):
            row=dict(TXROW,owner_organization_name='Fixture LLC',owner_phone=value,phone='512-555-0112',
                     applicant_organization_name='Fixture applicant LLC')
            out=parse_original(TXROW,[row])
            self.assertEqual(out['contacts'],[])
            self.assertEqual([s['role'] for s in out['subjects']],['APPLICANT','PROPERTY_OWNER'])
            self.assertEqual(out['detailsStatus'],'NOT_RUN')
            self.assertFalse(out['needsExternalLookup'])

    def test_legacy_binding_requires_identical_point_if_no_property_key(self):
        row=dict(TXROW,location={'type':'Point','coordinates':[-97.75,30.25]})
        parent={k:v for k,v in row.items() if k!='propertyrsn'}
        self.assertEqual(parse_original(parent,[row])['recordId'],'12345')
        for point in (None,{},dict(type='Point',coordinates=[-97.75,30.28])):
            with self.assertRaises(ValueError):parse_original(dict(parent,location=point),[row])
        with self.assertRaises(ValueError):parse_original(dict(row,propertyrsn='wrong'),[row])

    def test_new_format_replay_binds_selected_row_and_rejects_edited_original(self):
        import base64
        from review_permit_cohort import include_archive, PROJECT_REF
        from discovery_archive_packet import _hash,_json_bytes
        body=_json_bytes([dict(TXROW,folderrsn='1111'),TXROW])
        payload=dict(body=base64.b64encode(body).decode(),format='HTTP_RESPONSE_BODY_BASE64_V1',
                     httpStatus=200,method='GET',sourceRecordId=TXROW['folderrsn'],rawHash=_hash(body),
                     row=TXROW,rowCanonicalHash=_hash(_json_bytes(TXROW)),rowSelector='$[1]')
        src=dict(id=2,key=TX,version=2)
        region=dict(id=3,key='US:TX:CITY:AUSTIN')
        def read(body_payload):
            lead=dict(sourceKey=TX,sourceRecordId=TXROW['folderrsn'],rawPayload=body_payload,rawHash=_hash(body),
                      appliedOn=TXROW['applied_date'][:10])
            scope=dict(projectRef=PROJECT_REF,source=src,region=region,existingLeads=[lead])
            raw=_json_bytes(dict(rows=[dict(scopes=[scope])]))
            return include_archive([TXROW],src,region,raw,_hash(raw))
        self.assertEqual(read(payload),[TXROW])
        for change in (dict(rowSelector='$[0]'),dict(httpStatus=429),dict(row={}),dict(rawHash='wrong'),
                       dict(sourceRecordId='wrong'),dict(rowCanonicalHash='wrong')):
            with self.assertRaises(ValueError):read(dict(payload,**change))
