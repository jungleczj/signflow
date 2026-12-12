"""Regional background lookup contracts. Synthetic source facts only."""
from copy import deepcopy
from datetime import datetime, timezone
import unittest
from directory_review import review_sites, geographic_bounds


def registry():
    return {'regions':[{'id':1,'key':'US','type':'COUNTRY','parentId':None},
                       {'id':2,'key':'US:WA','type':'STATE','parentId':1},
                       {'id':3,'key':'US:WA:CITY:SEATTLE','type':'CITY','parentId':2},
                       {'id':4,'key':'US:TX','type':'STATE','parentId':1},
                       {'id':5,'key':'US:TX:CITY:AUSTIN','type':'CITY','parentId':4}],
            'sources':[{'id':10,'key':'contact:overture-places','version':1,'kind':'CONTACT','status':'DISCOVERED','permission':'PUBLIC_READ'}],
            'routes':[{'regionId':1,'sourceId':10,'purpose':'CONTACT'}]}

def site(**patch):
    return {'opportunityId':'fixture-wa','regionKey':'US:WA:CITY:SEATTLE','streetAddress':'100 Example St',
            'city':'Seattle','state':'WA','postalCode':'98101','latitude':47.61,'longitude':-122.33,
            'hints':['Synthetic Coffee'],**patch}

class Backend:
    def __init__(self,bounds): self.bounds=bounds;self.contact_ids=[]
    def load_identities(self):
        wa=self.bounds[0]<-120
        self.feature={'type':'Feature','id':'fixture-wa' if wa else 'fixture-tx','geometry':{'type':'Point','coordinates':[-122.33,47.61] if wa else [-97.74,30.27]},'properties':{
            'names':{'primary':'Synthetic Coffee'},'addresses':[{'freeform':'100 Example St','locality':'Seattle' if wa else 'Austin','region':'WA' if wa else 'TX','postcode':'98101' if wa else '78701'}]}}
        self.meta={'provider':'OVERTURE','version':'2026-11-18.0','observedAt':'2026-12-07T00:00:00Z','recordUrl':'https://overturemaps-us-west-2.s3.amazonaws.com/release/2026-11-18.0/theme=places/type=place/fixture.parquet'}
        return [self.feature],self.meta
    def load_contacts(self,ids):
        self.contact_ids+=ids
        return [{'id':ids[0],'properties':{'phones':['+1 202 555 0100'],'websites':['https://synthetic.example']}}],self.meta


class DirectoryReviewContracts(unittest.TestCase):
    def run_sites(self,sites,factory=Backend,db=None):
        instances=[];captures=[]
        def backend(bounds):
            value=factory(bounds);instances.append(value);return value
        report=review_sites(db or registry(),sites,backend_factory=backend,capture=lambda key,value:captures.append((key,value)),mode='REVIEW')
        return report,instances,captures

    def test_city_coordinates_choose_a_small_local_window_never_austin_default(self):
        box=geographic_bounds(site())
        self.assertTrue(box[0]<=-122.33<=box[2]);self.assertTrue(box[1]<=47.61<=box[3]);self.assertLess((box[2]-box[0])*(box[3]-box[1]),.02)

    def test_missing_coordinates_is_unavailable_not_an_empty_source_read(self):
        report,instances,_=self.run_sites([site(latitude=None)])
        self.assertEqual(report['results'][0]['outcome'],'SOURCE_REGION_REQUIRED');self.assertEqual(instances,[])

    def test_default_mode_does_not_silently_activate_a_discovered_contact_source(self):
        with self.assertRaisesRegex(ValueError,'CONTACT_SOURCE_NOT_ACTIVE'):
            review_sites(registry(),[site()],backend_factory=Backend,capture=lambda *_:None)

    def test_latest_paused_source_blocks_the_older_readable_version(self):
        db=registry();db['sources'].append({**db['sources'][0],'id':11,'version':2,'status':'PAUSED'})
        with self.assertRaisesRegex(ValueError,'CONTACT_SOURCE_NOT_PERMITTED'):
            self.run_sites([site()],db=db)

    def test_two_cities_with_same_street_keep_source_context_and_contact_ids_separate(self):
        tx=site(opportunityId='fixture-tx',regionKey='US:TX:CITY:AUSTIN',city='Austin',state='TX',postalCode='78701',latitude=30.27,longitude=-97.74)
        report,instances,captures=self.run_sites([site(),tx])
        self.assertEqual(len(instances),2)
        self.assertEqual(sorted(value.contact_ids for value in instances),[['fixture-tx'],['fixture-wa']])
        self.assertEqual([row['outcome'] for row in report['results']],['CANDIDATE_REQUIRES_CORROBORATION']*2)
        self.assertEqual(report['qualifiedContacts'],0);self.assertNotIn('+1 202',str(report))
        self.assertEqual(len(captures),4)

    def test_a_directory_at_the_address_does_not_identify_the_new_tenant(self):
        report,instances,_=self.run_sites([site(hints=[])])
        self.assertEqual(report['results'][0]['outcome'],'IDENTITY_UNKNOWN')
        self.assertEqual(report['results'][0]['addressCandidates'],1);self.assertEqual(instances[0].contact_ids,[])

    def test_different_suite_is_not_the_new_tenant_contact(self):
        report,instances,_=self.run_sites([site(streetAddress='100 Example St Unit 2')])
        self.assertEqual(report['results'][0]['outcome'],'NO_IDENTITY_MATCH_IN_SCOPE');self.assertEqual(instances[0].contact_ids,[])

    def test_source_failure_is_not_certified_as_no_contact(self):
        class Failed(Backend):
            def load_identities(self):raise RuntimeError('sensitive source body')
        report,_,_=self.run_sites([site()],factory=Failed)
        self.assertEqual(report['results'][0]['outcome'],'SOURCE_UNAVAILABLE');self.assertNotIn('sensitive',str(report))

    def test_conflicting_records_do_not_win_by_array_order(self):
        class Ambiguous(Backend):
            def load_identities(self):
                rows,meta=super().load_identities();return rows+[{**deepcopy(rows[0]),'id':'second-record'}],meta
        report,instances,_=self.run_sites([site()],factory=Ambiguous)
        self.assertEqual(report['results'][0]['outcome'],'AMBIGUOUS_IDENTITY');self.assertEqual(instances[0].contact_ids,[])

    def test_permanently_closed_directory_business_cannot_be_the_new_tenant(self):
        class Closed(Backend):
            def load_identities(self):
                rows,meta=super().load_identities()
                rows[0]['properties']['operating_status']='permanently_closed'
                return rows,meta
        report,instances,_=self.run_sites([site()],factory=Closed)
        self.assertEqual(report['results'][0]['outcome'],'NO_IDENTITY_MATCH_IN_SCOPE')
        self.assertEqual(instances[0].contact_ids,[])

    def test_missing_operating_status_does_not_assert_business_is_open(self):
        report,_,_=self.run_sites([site()])
        self.assertEqual(report['results'][0]['outcome'],'CANDIDATE_REQUIRES_CORROBORATION')
        self.assertEqual(report['results'][0]['operatingStatus'],'UNKNOWN')

if __name__=='__main__':unittest.main()
