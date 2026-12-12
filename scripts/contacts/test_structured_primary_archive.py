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
    def test_archive_adapter_accepts_the_same_implicit_url_input_as_the_real_cli(self):
        values=list(inputs());values[0]['binding'].pop('url');before=deepcopy(values[0])
        self.assertEqual(self.build(values),self.build())
        self.assertEqual(values[0],before)
    def test_current_catalog_permission_reference_avoids_refetching_policy_each_row(self):
        m,r,body,p,permissions=inputs()
        item=archive.build_archive_manifest(m,r,original_body=body,preflight=p,
            permission_records=permissions[:1],intent_key='fixture:catalog-reuse:39')
        self.assertEqual([x['kind'] for x in item['records']],['ORIGINAL','ROBOTS'])
        self.assertEqual(item['permission']['catalogReference'],{
            'sourceId':345,'sourceVersion':4,'configurationHash':p['source']['configurationHash'],
            'permissionStatus':'PUBLIC_READ','permissionUrl':NYC_POLICY})
        self.assertNotIn('policyRecordId',item['permission'])
        sql=render_primary_archive_sql(item)
        self.assertNotIn('insert into private.discovery_source_catalog',sql)
        for mutate in (lambda v:v.update(sourceMode='APPEND_REVIEWED_VERSION'),
                       lambda v:v['permission']['catalogReference'].update(sourceId=344),
                       lambda v:v['permission']['catalogReference'].update(configurationHash='sha256:'+'0'*64),
                       lambda v:v['source'].update(permissionStatus='REVIEW_REQUIRED')):
            invalid=deepcopy(item);mutate(invalid)
            with self.subTest(mutation=mutate),self.assertRaises(ValueError):render_primary_archive_sql(invalid)

    def test_empty_but_exact_original_archives_without_inventing_contacts_or_complete_surfaces(self):
        m,_,_,p,permissions=inputs()
        row={'job_filing_number':m['binding']['recordNeedle'],'house_no':'100','street_name':'Fictional St'}
        body=json.dumps([row],sort_keys=True).encode();io=IO()
        io.value={'status':200,'body':body,'contentType':'application/json','observedAt':'2026-12-11T08:00:00Z'}
        result=io.run()
        item=archive.build_archive_manifest(m,result,original_body=body,preflight=p,
            permission_records=permissions,intent_key='fixture:empty-mapped-fields:39')
        self.assertEqual(item['records'][0]['subjects'],[]);self.assertEqual(item['tuples'],[])
        self.assertEqual(item['records'][0]['surfaces'],{s:'NOT_RUN' for s in ('DETAIL','CONTACTS','ATTACHMENTS')})
        self.assertIn("receipt_outcome:=case when receipt_count=0 then 'NOT_FOUND' else 'FOUND' end",render_primary_archive_sql(item))
        canonical=deepcopy(item);canonical['sourceOffset']=0
        fp='sha256:'+sha256(json.dumps(canonical,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
        original=item['records'][0]
        proof={'projectRef':item['projectRef'],'sourceConfigurationHash':item['source']['configurationHash'],
            'parents':[{'leadId':39,'parentRecordId':140,'rawHash':item['lead']['parentRecordHash']}],
            'originals':[{'leadId':39,'sourceId':345,'rawRecordId':151,'receiptKey':item['intentKey']+':PRIMARY',
            'receiptNotesHash':'sha256:'+sha256(('PRIMARY_ARCHIVE_V1:'+fp).encode()).hexdigest(),
            'resultCount':0,'outcome':'NOT_FOUND','actorKey':item['actorKey'],'rawHash':original['rawHash'],
            'observedAt':original['observedAt'],'hashValid':True,'parentRecordId':'140',
            'capturedSource':{'id':345,'version':4},'rowSelector':'$[0]','subjects':0,'contacts':0,
            'confidenceCalculated':False,'detailsStatus':'NOT_RUN','contactsStatus':'NOT_RUN','attachmentsStatus':'NOT_RUN'}]}
        receipt=archive.receipt_from_readback(item,result,proof,run_manifest=m)
        self.assertTrue(receipt['archiveCommitted'])
        again=io.run(receipt=receipt)
        self.assertEqual(again['outcome'],'UNCHANGED_ARCHIVED');self.assertEqual(again['archiveCommands'],[])
        wrong=deepcopy(proof);wrong['originals'][0]['outcome']='FOUND'
        with self.assertRaises(ValueError):archive.receipt_from_readback(item,result,wrong,run_manifest=m)

    def test_same_adapter_builds_chicago_original_with_its_exact_policy_and_routes(self):
        from test_primary_archive_sql import chicago_manifest
        from primary_structured_runner import primary_row_request
        a=chicago_manifest();s={'id':500,'version':3,'key':a['source']['key'],'endpoint':a['source']['endpoint'],
            'status':'VERIFIED','permission':'PUBLIC_READ','permissionUrl':a['source']['permissionUrl'],
            'configuration':{'primaryContactRecipe':a['recipe']}}
        lead=a['lead'];b={'sourceId':500,'sourceVersion':3,'leadId':lead['id'],'leadKey':lead['key'],
            'regionKey':'US:IL:CITY:CHICAGO','renovationRecordId':lead['parentRecordId'],
            'parentRecord':{'id':lead['parentRecordId'],'recordId':lead['parentSourceRecordId']},
            'recordNeedle':lead['parentSourceRecordId'],'addressNeedle':lead['address'],
            'unitNeedle':lead['unit'],'actorKey':a['actorKey']}
        b['url']=primary_row_request(s,b)
        run={'projectRef':a['projectRef'],'organization':a['organization'],'registry':{'sources':[s]},'binding':b}
        body=base64.b64decode(a['records'][0]['bodyBase64']);io=IO()
        io.value={'status':200,'body':body,'contentType':'application/json','observedAt':'2026-12-11T08:00:00Z'}
        r=run_primary_rows(s,b,transport=io.transport,capture=io.capture)
        p={'projectRef':a['projectRef'],'source':{**a['source'],'id':500,'version':3,'latest':True,
            'primaryRecipe':a['recipe']},'lead':{**lead,'regionKey':b['regionKey']},'discoveryCopy':a['discoveryCopy']}
        result=archive.build_archive_manifest(run,r,original_body=body,preflight=p,
            permission_records=a['records'][1:],intent_key='fixture:chicago:1')
        self.assertEqual(result['recipe'],a['recipe']);self.assertEqual(result['sourceMode'],'REUSE_CURRENT_VERSION')
        self.assertEqual(result['tuples'],[]);self.assertEqual(len(result['discoveryCopy']['routes']),2)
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
            lambda v:v[0]['binding'].update(url='https://data.cityofnewyork.us/resource/wrong.json'),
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
        implicit=inputs()[0];implicit['binding'].pop('url');before=deepcopy(implicit)
        self.assertEqual(archive.receipt_from_readback(item,result,proof,run_manifest=implicit),receipt)
        self.assertEqual(implicit,before)
        self.assertEqual(IO().run(receipt=receipt)['outcome'],'UNCHANGED_ARCHIVED')
        for patch in ({'rawHash':'sha256:'+'0'*64},{'hashValid':False},{'sourceId':344},
                      {'rawRecordId':None},{'resultCount':0},{'receiptNotesHash':'sha256:'+'0'*64}):
            invalid=deepcopy(proof);invalid['originals'][0].update(patch)
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                archive.receipt_from_readback(item,result,invalid,run_manifest=inputs()[0])
        changed=deepcopy(result);changed['fingerprint']='sha256:'+'0'*64
        with self.assertRaises(ValueError):
            archive.receipt_from_readback(item,changed,proof,run_manifest=inputs()[0])

        # Initial source onboarding archives the honest old capture into the
        # new reviewed version. A later identical read may reuse that proof;
        # it must preserve the old capturedSource rather than relabel bytes.
        appended=deepcopy(item);appended['sourceMode']='APPEND_REVIEWED_VERSION'
        canonical=deepcopy(appended);canonical['sourceOffset']=1
        fp='sha256:'+sha256(json.dumps(canonical,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()).hexdigest()
        current=source();current.update(id=500,version=5)
        current_binding=binding();current_binding.update(sourceId=500,sourceVersion=5)
        run=inputs()[0];run['registry']['sources']=[current];run['binding']=current_binding
        io=IO();current_result=run_primary_rows(current,current_binding,transport=io.transport,capture=io.capture)
        p=deepcopy(proof);p['originals'][0].update(sourceId=500,
            receiptNotesHash='sha256:'+sha256(('PRIMARY_ARCHIVE_V1:'+fp).encode()).hexdigest())
        p['archiveSource']={'id':500,'version':5,'key':current['key'],'endpoint':current['endpoint'],
            'status':current['status'],'permissionStatus':current['permission'],'permissionUrl':current['permissionUrl'],
            'primaryRecipe':NYC_RECIPE,'actorKey':appended['actorKey'],'latest':True}
        receipt=archive.receipt_from_readback(appended,current_result,p,run_manifest=run)
        self.assertEqual(receipt['fingerprint'],current_result['fingerprint'])
        self.assertEqual(p['originals'][0]['capturedSource'],{'id':345,'version':4})
        for patch in ({'version':6},{'id':345},{'latest':False},{'primaryRecipe':{}},
                      {'permissionStatus':'REVIEW_REQUIRED'},{'actorKey':'system:other'}):
            wrong=deepcopy(p);wrong['archiveSource'].update(patch)
            with self.subTest(catalog=patch),self.assertRaises(ValueError):
                archive.receipt_from_readback(appended,current_result,wrong,run_manifest=run)
