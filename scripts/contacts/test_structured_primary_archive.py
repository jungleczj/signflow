"""Private original-row run -> existing reviewed archive command contract."""
import base64
from copy import deepcopy
from hashlib import sha256
import json
from unittest import TestCase

from primary_archive_sql import NYC_POLICY, NYC_RECIPE, render_primary_archive_sql
from primary_structured_runner import run_primary_rows
from test_primary_structured_runner import IO, source, binding
import structured_primary_archive as archive


def record(kind,url,body,key):
    return {'kind':kind,'url':url,'httpStatus':200,'observedAt':'2026-12-11T08:00:00Z',
            'bodyBase64':base64.b64encode(body).decode(),'rawHash':'sha256:'+sha256(body).hexdigest(),
            'recordId':key}


def inputs():
    s,b=source(),binding();io=IO();result=io.run()
    manifest={'projectRef':'cqgahycxekkmjgowwldo','organization':'NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
              'registry':{'sources':[s]},'binding':b}
    preflight={'projectRef':manifest['projectRef'],'source':{'id':345,'version':4,'key':s['key'],
        'endpoint':s['endpoint'],'status':s['status'],'permissionStatus':s['permission'],
        'permissionUrl':s['permissionUrl'],'configurationHash':'sha256:'+'a'*64,'primaryRecipe':NYC_RECIPE,
        'latest':True},'lead':{'id':b['leadId'],'key':b['leadKey'],'parentRecordId':140,
        'parentRecordHash':'sha256:'+'b'*64,'parentSourceRecordId':b['recordNeedle'],
        'address':b['addressNeedle'],'unit':b['unitNeedle'],'regionId':65,'regionKey':b['regionKey']},
        'discoveryCopy':{'regionId':65,'routes':[{'regionId':65,'purpose':'DISCOVER','priority':10,
            'coverageScope':'Fixture NYC scope'}],'fieldMappings':[{'sourceField':'job_filing_number',
            'canonicalField':'source_record_id','dataType':'TEXT','semantics':'Fixture application ID'}]}}
    permissions=[record('ROBOTS','https://data.cityofnewyork.us/robots.txt',b'User-agent: *\nDisallow:\n','FIXTURE:ROBOTS'),
                 record('POLICY',NYC_POLICY,b'Fixture public data policy.','FIXTURE:POLICY')]
    return manifest,result,io.captures[0]['body'],preflight,permissions


class StructuredPrimaryArchiveTest(TestCase):
    def build(self,values=None):
        m,r,body,p,permissions=inputs() if values is None else values
        return archive.build_archive_manifest(m,r,original_body=body,preflight=p,
            permission_records=permissions,intent_key='fixture:structured-original:39')

    def test_private_live_capture_uses_actual_literals_and_reuses_current_source(self):
        self.assertTrue(callable(getattr(archive,'build_archive_manifest',None)),
                        'LIVE_ORIGINAL_ARCHIVE_ADAPTER_REQUIRED')
        item=self.build()
        self.assertEqual(item['sourceMode'],'REUSE_CURRENT_VERSION')
        self.assertEqual(item['source']['id'],345);self.assertEqual(item['source']['version'],4)
        self.assertEqual(item['tuples'],[])
        original,= [r for r in item['records'] if r['kind']=='ORIGINAL']
        self.assertEqual(len(original['subjects']),2)
        self.assertEqual(original['capturedSource'],{'id':345,'version':4})
        self.assertEqual(original['parentRecordId'],140)
        self.assertEqual(original['surfaces'],{s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')})
        sql=render_primary_archive_sql(item)
        self.assertNotIn('insert into private.discovery_source_catalog',sql)
        self.assertNotIn('"UPGRADE"',sql)

    def test_body_source_parent_and_literal_result_cannot_drift(self):
        self.assertTrue(callable(getattr(archive,'build_archive_manifest',None)),
                        'LIVE_ORIGINAL_ARCHIVE_ADAPTER_REQUIRED')
        mutations=[lambda v:v.__setitem__(2,b'[]'),
            lambda v:v[3]['source'].update(id=344),
            lambda v:v[3]['source'].update(latest=False),
            lambda v:v[3]['source'].update(primaryRecipe={}),
            lambda v:v[3]['lead'].update(parentRecordId=141),
            lambda v:v[3]['lead'].update(address='101 Fictional St'),
            lambda v:v[1]['archiveCommands'][0]['primaryExtraction']['subjects'][0].update(name='Wrong Fixture'),
            lambda v:v[1].update(fingerprint='sha256:'+'0'*64),
            lambda v:v[1]['archiveCommands'][0]['captureReceipt'].update(rawHash='sha256:'+'0'*64)]
        for mutate in mutations:
            values=list(deepcopy(inputs()));mutate(values)
            with self.subTest(mutation=mutate),self.assertRaises(ValueError):self.build(values)

    def test_failed_or_already_committed_read_does_not_create_another_command(self):
        self.assertTrue(callable(getattr(archive,'build_archive_manifest',None)),
                        'LIVE_ORIGINAL_ARCHIVE_ADAPTER_REQUIRED')
        for outcome in ('UNAVAILABLE','PRIMARY_REVIEW_PENDING','UNCHANGED_ARCHIVED','NOT_FOUND_ORIGINAL_FIELDS'):
            values=list(inputs());values[1]['outcome']=outcome
            with self.subTest(outcome=outcome),self.assertRaises(ValueError):self.build(values)

    def test_committed_receipt_requires_exact_actual_archive_readback(self):
        self.assertTrue(callable(getattr(archive,'receipt_from_readback',None)),
                        'ARCHIVE_READBACK_RECEIPT_REQUIRED')
        item=self.build();result=inputs()[1]
        canonical=deepcopy(item);canonical['sourceOffset']=0
        fingerprint='sha256:'+sha256(json.dumps(canonical,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
        original=item['records'][0]
        row={'leadId':39,'sourceId':345,'rawRecordId':151,'receiptKey':item['intentKey']+':PRIMARY',
            'receiptNotesHash':'sha256:'+sha256(('PRIMARY_ARCHIVE_V1:'+fingerprint).encode()).hexdigest(),
            'resultCount':2,'outcome':'FOUND','actorKey':item['actorKey'],'rawHash':original['rawHash'],
            'observedAt':original['observedAt'],'hashValid':True,'parentRecordId':'140',
            'capturedSource':{'id':345,'version':4},'rowSelector':'$[0]','subjects':2,'contacts':0,
            'confidenceCalculated':False,'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN'}
        proof={'projectRef':item['projectRef'],'sourceConfigurationHash':item['source']['configurationHash'],
            'originals':[row],'parents':[{'leadId':39,'parentRecordId':140,'rawHash':item['lead']['parentRecordHash']}]}
        receipt=archive.receipt_from_readback(item,result,proof,run_manifest=inputs()[0])
        self.assertEqual(receipt['fingerprint'],result['fingerprint']);self.assertTrue(receipt['archiveCommitted'])
        self.assertEqual(IO().run(receipt=receipt)['outcome'],'UNCHANGED_ARCHIVED')
        for patch in ({'rawHash':'sha256:'+'0'*64},{'hashValid':False},{'sourceId':344},
                      {'rawRecordId':None},{'resultCount':0},{'receiptNotesHash':'sha256:'+'0'*64}):
            invalid=deepcopy(proof);invalid['originals'][0].update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                archive.receipt_from_readback(item,result,invalid,run_manifest=inputs()[0])
        changed=deepcopy(result);changed['fingerprint']='sha256:'+'0'*64
        with self.assertRaises(ValueError):
            archive.receipt_from_readback(item,changed,proof,run_manifest=inputs()[0])
