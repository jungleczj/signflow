"""Synthetic catalog scope, pagination and early-source hints."""
import unittest
from regional_catalog import plan, inspect_page, collect, ScanError

DOMAIN='data.fixture.gov'
def registry():
    return dict(projectRef='cqgahycxekkmjgowwldo',regions=[
      dict(id=1,key='US:AA',type='STATE'),dict(id=2,key='US:AA:CITY:EXAMPLE',type='CITY')],
      sources=[dict(id=10,key='gov-feed',version=1,platform='Socrata',kind='ISSUED_PERMIT',
                    url='https://'+DOMAIN+'/d/aaaa-bbbb',endpoint='https://'+DOMAIN+'/resource/aaaa-bbbb.json')],
      routes=[dict(regionId=2,sourceId=10,purpose='DISCOVER')])

def page(n=1,**extra):
    resource=dict(id='aaaa-bbbb',name='Building Permit Applications',provenance='official',type='dataset',
       columns_field_name=['application_date','project_description','address','applicant_phone'],
       columns_datatype=['Calendar date','Text','Text','Text'],columns_description=['']*4)
    return dict(resultSetSize=n,results=[dict(resource=resource,metadata=dict(domain=DOMAIN),
                      permalink='https://'+DOMAIN+'/d/aaaa-bbbb')],**extra)

class CatalogTests(unittest.TestCase):
    def test_registry_backed_domains_only_and_every_region_has_a_status(self):
        result=plan(registry())
        self.assertEqual(result['targets'][0]['domain'],DOMAIN)
        self.assertEqual(result['targets'][0]['regionIds'],[2])
        self.assertEqual(result['regions'],[dict(id=1,key='US:AA',status='NO_REGISTERED_SOCRATA_DOMAIN'),
                                           dict(id=2,key='US:AA:CITY:EXAMPLE',status='CATALOG_LOOKUP')])
        for host in ('localhost','127.0.0.1','data.fixture.gov@bad.example'):
            r=registry()
            r['sources'][0].update(url='https://'+host+'/d/aaaa-bbbb',endpoint='https://'+host+'/resource/aaaa-bbbb.json')
            with self.assertRaises(ScanError):plan(r)

    def test_metadata_hints_do_not_establish_dates_roles_or_permission(self):
        item=inspect_page(page(),DOMAIN,100)[0][0]
        self.assertEqual(item['candidateStatus'],'DISCOVERED_REVIEW_REQUIRED')
        self.assertEqual(item['applicationFields'],['application_date'])
        self.assertEqual(item['contactFields'],['applicant_phone'])
        self.assertFalse(item['earlyLeadReady'])
        self.assertIsNone(item['opportunities'])
        self.assertEqual(item['dateSemantics'],'UNVERIFIED')

    def test_wrong_domain_schema_and_malformed_result_count_stop(self):
        for x in (dict(page(),resultSetSize=-1),dict(page(),resultSetSize='1'),dict(page(),results={}),
                  dict(page(),results=[dict(page()['results'][0],metadata={'domain':'other.gov'})])):
            with self.assertRaises(ScanError):inspect_page(x,DOMAIN,100)

    def test_incomplete_catalog_stays_incomplete_and_duplicate_pages_fail(self):
        calls=[]
        def get(url):
            calls.append(url)
            return dict(resultSetSize=200,results=page()['results']*100)
        with self.assertRaises(ScanError):collect(DOMAIN,get)
        self.assertEqual(len(calls),1)

    def test_single_complete_page_preserves_exact_dataset_and_public_entry(self):
        result=collect(DOMAIN,lambda u:page())
        self.assertTrue(result['complete'])
        self.assertEqual(result['total'],1)
        self.assertEqual(result['datasets'][0]['entryUrl'],'https://'+DOMAIN+'/d/aaaa-bbbb')
        self.assertEqual(result['datasetIds'],['aaaa-bbbb'])
