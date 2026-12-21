from copy import deepcopy
import unittest
from source_dispatch import discovery_plan
from test_fixed_source_scan import source


def registry():
    s={**source(),'id':7,'kind':'APPLICATION'};s['configuration']['candidateRule']='seattle-complete-submittal-storefront-v1'
    return {'regions':[{'id':1,'key':'US','type':'COUNTRY','parentId':None},{'id':2,'key':'US:WA','type':'STATE','parentId':1},{'id':3,'key':'US:WA:CITY:SEATTLE','type':'CITY','parentId':2},{'id':4,'key':'US:XX','type':'STATE','parentId':1}],
            'sources':[s],'routes':[{'regionId':3,'sourceId':7,'purpose':'DISCOVER'}],
            'fieldMappings':[{'sourceId':7,'sourceField':f} for f in ['record_id','applied']]}


class SourceDispatchContract(unittest.TestCase):
    def test_nola_review_rule_dispatches_without_claiming_other_regions_ready(self):
        r=registry()
        r['sources'][0]['configuration']['candidateRule']='nola-submitted-storefront-v1'
        p=discovery_plan(r,mode='REVIEW')
        self.assertEqual(p['readyTargets'],1)
        self.assertFalse(p['allRegionsRunnable'])

    def test_every_registered_state_city_county_is_kept_even_without_a_ready_source(self):
        plan=discovery_plan(registry(),mode='REVIEW')
        self.assertEqual(plan['regionCount'],3);self.assertEqual(plan['readyTargets'],1)
        self.assertEqual(len([r for r in plan['regions'] if r['outcome']=='NO_DISCOVERY_ROUTE']),2)
        self.assertFalse(plan['allRegionsRunnable'])

    def test_state_search_expands_registered_children_only_and_city_is_exact(self):
        self.assertEqual(discovery_plan(registry(),region_key='US:WA',mode='REVIEW')['regionCount'],2)
        self.assertEqual(discovery_plan(registry(),region_key='US:WA:CITY:SEATTLE',mode='REVIEW')['regionCount'],1)
        with self.assertRaises(ValueError):discovery_plan(registry(),region_key='US:UNKNOWN',mode='REVIEW')

    def test_runtime_does_not_activate_verified_research(self):
        plan=discovery_plan(registry())
        self.assertEqual(plan['readyTargets'],0)
        self.assertEqual(plan['regions'][1]['targets'][0]['outcome'],'SOURCE_NOT_ACTIVE')

    def test_missing_recipe_permission_and_qualification_are_distinct_from_zero_records(self):
        for patch,reason in [('permission','SOURCE_PERMISSION_REQUIRED'),('recipe','SCAN_RECIPE_REQUIRED'),('rule','QUALIFICATION_RULE_NOT_CONFIGURED')]:
            r=registry()
            if patch=='permission':r['sources'][0]['permission']='REVIEW_REQUIRED'
            elif patch=='recipe':r['sources'][0]['configuration'].pop('scanRecipe')
            else:r['sources'][0]['configuration'].pop('candidateRule')
            p=discovery_plan(r,mode='REVIEW');self.assertEqual(p['readyTargets'],0);self.assertEqual(p['regions'][1]['targets'][0]['outcome'],reason)
            self.assertNotIn('recordCount',p['regions'][1]['targets'][0])

    def test_latest_unrouted_or_paused_version_prevents_old_source_fallback(self):
        r=registry();r['sources'].append({**deepcopy(r['sources'][0]),'id':8,'version':3,'status':'PAUSED'})
        p=discovery_plan(r,mode='REVIEW');self.assertEqual(p['readyTargets'],0)
        self.assertEqual(p['regions'][1]['targets'][0]['sourceVersion'],3)

    def test_issued_source_is_never_renamed_to_application_source(self):
        r=registry();r['sources'][0]['kind']='ISSUED_PERMIT'
        p=discovery_plan(r,mode='REVIEW');self.assertEqual(p['regions'][1]['targets'][0]['outcome'],'ISSUED_ONLY_SOURCE')


if __name__=='__main__':unittest.main()
