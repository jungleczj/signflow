from copy import deepcopy
from datetime import date
import unittest
from test_fixed_source_scan import source
try:
    from city_readiness import build_queue, execute_queue
except ImportError:
    def build_queue(*args, **kwargs): return {"jobs": [], "regions": []}
    def execute_queue(*args, **kwargs): return {"reads": []}


def registry():
    item={**source(), "id":7, "kind":"APPLICATION"}
    item["configuration"]["candidateRule"]="seattle-complete-submittal-storefront-v1"
    return {"regions":[{"id":1,"key":"US","type":"COUNTRY","parentId":None},
      {"id":2,"key":"US:XX","type":"STATE","parentId":1},
      {"id":3,"key":"US:XX:CITY:FIXTURE","type":"CITY","parentId":2}],
      "sources":[item],"routes":[{"regionId":3,"sourceId":7,"purpose":"DISCOVER"}],
      "fieldMappings":[{"sourceId":7,"sourceField":f} for f in ["record_id","applied"]]}


def queue(r=None,obs=None):
    return build_queue(r or registry(),since=date(2026,11,11),through=date(2026,12,11),observations=obs or {},mode="REVIEW")


class CityReadinessTests(unittest.TestCase):
    def test_all_registered_states_and_cities_have_a_real_next_action(self):
        q=queue();self.assertEqual(len(q["regions"]),2)
        self.assertEqual(len(q["jobs"]),2)
        self.assertEqual({j["action"] for j in q["jobs"]},{"SCAN_APPLICATIONS","FIND_APPLICATION_SOURCE"})
        self.assertTrue(all("recordCount" not in j for j in q["jobs"]))

    def test_issued_directory_source_is_not_silently_dropped_or_read_as_application(self):
        r=registry();r["sources"][0]["kind"]="ISSUED_PERMIT";r["routes"][0]["purpose"]="DIRECTORY"
        job=next(j for j in queue(r)["jobs"] if j.get("sourceId")==7)
        self.assertIn("ISSUED_ONLY_SOURCE",job["reasons"]);self.assertFalse(job["executable"])

    def test_new_unrouted_source_version_blocks_old_recipe_fallback(self):
        r=registry();r["sources"].append({**deepcopy(r["sources"][0]),"id":8,"version":3})
        job=next(j for j in queue(r)["jobs"] if j.get("sourceId")==8)
        self.assertIn("SOURCE_REGISTRY_LATEST_ROUTE_REQUIRED",job["reasons"])
        self.assertEqual(job["routedSourceId"],7);self.assertFalse(job["executable"])

    def test_parent_state_route_requires_explicit_same_city_coverage(self):
        r=registry();r["routes"]=[{"regionId":2,"sourceId":7,"purpose":"DISCOVER"}]
        jobs=[j for j in queue(r)["jobs"] if j["regionKey"].endswith("FIXTURE")]
        self.assertEqual(len(jobs),1);self.assertIn("PARENT_COVERAGE_UNVERIFIED",jobs[0]["reasons"])
        r["routes"][0]["coverageRegionKeys"]=["US:XX:CITY:FIXTURE"]
        job=next(j for j in queue(r)["jobs"] if j["regionKey"].endswith("FIXTURE"))
        self.assertEqual(job["routeRegionKey"],"US:XX");self.assertFalse(job["executable"]);self.assertEqual(job["action"],"REUSE_PARENT_SCAN")

    def test_latest_explicit_source_observation_stale_or_403_never_becomes_zero(self):
        for observation,reason in [({"latestApplicationDate":"2025-05-09","applicationDateVerified":True},"STALE_APPLICATION_SOURCE"),({"status":403},"SOURCE_ACCESS_DENIED")]:
            obs={"sources":[{"sourceId":7,"sourceKey":"fixture-government","sourceVersion":2,**observation}]}
            job=next(j for j in queue(obs=obs)["jobs"] if j.get("sourceId")==7)
            self.assertIn(reason,job["reasons"]);self.assertFalse(job["executable"]);self.assertNotIn("recordCount",job)

    def test_origin_denial_blocks_related_source_versions_before_any_executor_call(self):
        q=queue(obs={"origins":[{"origin":"https://data.example.gov","status":403}]})
        calls=[];result=execute_queue(registry(),q,execute=lambda **kw:calls.append(kw),max_sources=1)
        self.assertEqual(calls,[]);self.assertEqual(result["reads"],[])

    def test_missing_cursor_mapping_returns_fix_action(self):
        r=registry();r["fieldMappings"].pop();job=next(j for j in queue(r)["jobs"] if j.get("sourceId")==7)
        self.assertIn("SOURCE_REGISTRY_CURSOR_MAPPING_REQUIRED",job["reasons"]);self.assertEqual(job["action"],"REVIEW_NEW_SOURCE_VERSION")

    def test_executor_uses_exact_route_source_version_and_rejects_mutated_snapshot(self):
        r=registry();q=queue(r);calls=[]
        def executor(**kwargs):calls.append(kwargs);return {"outcome":"COMPLETE","allPagesComplete":True,"recordCount":0}
        result=execute_queue(r,q,execute=executor,max_sources=1)
        self.assertEqual(len(calls),1);self.assertEqual(calls[0]["source"]["id"],7)
        self.assertEqual(result["reads"][0]["recordCount"],0)
        r["sources"][0]["version"]=3
        with self.assertRaisesRegex(ValueError,"REGISTRY_CHANGED"):
            execute_queue(r,q,execute=executor,max_sources=1)

    def test_queue_is_deterministic_and_carries_snapshot_scope_without_contact_values(self):
        r=registry();q=queue(r);self.assertEqual(q,queue(deepcopy(r)))
        self.assertEqual(q["window"],{"since":"2026-11-11","throughExclusive":"2026-12-11"})
        self.assertFalse(q["allRegionsRunnable"])
        self.assertIn("registryHash",q)

    def test_source_503_is_waiting_for_recovery_not_an_empty_success(self):
        obs={"sources":[{"sourceId":7,"sourceKey":"fixture-government","sourceVersion":2,"status":503}]}
        job=next(j for j in queue(obs=obs)["jobs"] if j.get("sourceId")==7)
        self.assertEqual(job["action"],"WAIT_SOURCE_RECOVERY");self.assertFalse(job["executable"])

    def test_persisted_stale_application_fact_survives_a_new_process_without_sidecar_observations(self):
        r=registry();r['sources'][0]['configuration'].update(
            latestAppliedDate='2025-05-09',freshnessOutcome='STALE_NOT_RECENT_COVERAGE')
        job=next(j for j in queue(r)['jobs'] if j.get('sourceId')==7)
        self.assertEqual(job['action'],'FIND_CURRENT_APPLICATION_SOURCE')
        self.assertFalse(job['executable']);self.assertIn('STALE_APPLICATION_SOURCE',job['reasons'])

    def test_persisted_freshness_uses_actual_application_day_and_keeps_the_window_boundary(self):
        r=registry();r['sources'][0]['configuration'].update(
            latestAppliedDate='2026-11-11',freshnessOutcome='STALE_NOT_RECENT_COVERAGE')
        job=next(j for j in queue(r)['jobs'] if j.get('sourceId')==7)
        self.assertTrue(job['executable']);self.assertNotIn('STALE_APPLICATION_SOURCE',job['reasons'])

    def test_review_ready_is_never_claimed_automatic_active(self):
        q=build_queue(registry(),since=date(2026,11,11),through=date(2026,12,11),mode="ACTIVE")
        job=next(j for j in q["jobs"] if j.get("sourceId")==7)
        self.assertIn("SOURCE_NOT_ACTIVE",job["reasons"]);self.assertFalse(job["executable"])

if __name__=="__main__":unittest.main()
