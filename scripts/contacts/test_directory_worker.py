"""Synthetic-only contracts for the private public-directory worker."""
import importlib.util
import pathlib
import threading
import time
import unittest
from unittest.mock import patch
import json
import subprocess
import sys

PATH = pathlib.Path(__file__).with_name("directory_worker.py")
if PATH.exists():
    SPEC = importlib.util.spec_from_file_location("directory_worker", PATH)
    MODULE = importlib.util.module_from_spec(SPEC)
    SPEC.loader.exec_module(MODULE)
else:
    MODULE = None


def feature(record_id="synthetic-record", address="100 Example Street"):
    return {"type": "Feature", "id": record_id,
        "geometry": {"type": "Point", "coordinates": [-97.7, 30.3]},
        "properties": {"id": record_id, "names": {"primary": "Demo Cafe"},
            "addresses": [{"freeform": address, "locality": "Austin", "region": "TX", "postcode": "78701"}]}}


META = {"provider": "OVERTURE", "state": "READY", "version": "synthetic-release",
    "observedAt": "2026-12-04T00:00:00Z", "license": "source-specific-open-data",
    "recordUrl": "https://overturemaps-us-west-2.s3.amazonaws.com/release/synthetic/place.parquet"}


class Backend:
    def __init__(self, gate=None):
        self.gate = gate
        self.warm_calls = 0
        self.contact_calls = 0

    def load_identities(self):
        self.warm_calls += 1
        if self.gate:
            self.gate.wait(2)
        return [feature(), feature("other-record", "200 Other Road")], dict(META)

    def load_contacts(self, ids):
        self.contact_calls += 1
        return [{"type": "Feature", "id": "synthetic-record", "properties": {
            "id": "synthetic-record", "websites": ["https://demo.example"],
            "phones": ["+1 202 555 0100"], "emails": [],
            "socials": ["https://www.instagram.com/demo.example/"], "sources": []}}], dict(META)

    def load_atp(self, sites):
        return [], {"provider": "ALLTHEPLACES", "state": "NO_RELEVANT_BRAND"}


SITE = {"opportunityId": "op-demo", "hints": ["Demo Cafe"],
        "streetAddress": "100 Example St", "city": "Austin", "state": "TX", "postalCode": "78701"}


class DirectoryContracts(unittest.TestCase):
    def setUp(self):
        self.assertIsNotNone(MODULE, "directory worker implementation is missing")

    def ready(self, backend=None):
        directory = MODULE.Directory(backend or Backend())
        directory.handle({"id": "warm", "op": "warm"})
        for _ in range(100):
            if directory.handle({"id": "status", "op": "status"})["state"] != "PENDING":
                return directory
            time.sleep(.005)
        self.fail("synthetic warm did not finish")

    def lookup_ready(self, directory, command):
        for _ in range(100):
            result = directory.handle(command)
            if result["state"] != "PENDING": return result
            time.sleep(.005)
        self.fail("synthetic lookup did not finish")

    def test_warm_returns_pending_without_waiting_and_loads_identity_once(self):
        gate = threading.Event(); backend = Backend(gate); directory = MODULE.Directory(backend)
        first = directory.handle({"id": "1", "op": "warm"})
        self.assertEqual(first["state"], "PENDING")
        self.assertEqual(directory.handle({"id": "2", "op": "lookup", "sites": [SITE]})["state"], "PENDING")
        directory.handle({"id": "3", "op": "warm"}); gate.set()
        for _ in range(100):
            if directory.handle({"id": "4", "op": "status"})["state"] == "READY": break
            time.sleep(.005)
        self.assertEqual(backend.warm_calls, 1)

    def test_lookup_returns_address_candidates_without_pretending_contacts_were_read(self):
        directory = self.ready(); result = self.lookup_ready(directory, {"id": "lookup", "op": "lookup", "sites": [SITE]})
        self.assertEqual(result["id"], "lookup")
        candidates = result["results"][0]["places"]
        self.assertEqual([x["recordId"] for x in candidates], ["synthetic-record"])
        self.assertEqual(candidates[0]["place"]["tags"]["addr:housenumber"], "100")
        self.assertEqual(candidates[0]["contactState"], "NOT_REQUESTED")
        self.assertEqual(candidates[0]["recordUrl"], META["recordUrl"])
        self.assertRegex(candidates[0]["rawHash"], r"^sha256:[a-f0-9]{64}$")

    def test_only_selected_known_ids_get_contact_columns_and_are_cached(self):
        backend = Backend(); directory = self.ready(backend)
        command = {"id": "lookup", "op": "lookup", "sites": [SITE], "recordIds": ["synthetic-record"]}
        first = self.lookup_ready(directory, command); second = self.lookup_ready(directory, command)
        candidate = first["results"][0]["places"][0]
        self.assertEqual(candidate["contactState"], "READY")
        self.assertEqual(candidate["place"]["tags"]["phone"], "+1 202 555 0100")
        self.assertEqual(candidate["place"]["tags"]["contact:instagram"], "https://www.instagram.com/demo.example/")
        self.assertEqual(backend.contact_calls, 1)
        self.assertEqual(second["results"][0]["places"][0]["rawHash"], candidate["rawHash"])

    def test_contacts_run_in_background_and_preserve_native_source_provenance(self):
        gate = threading.Event()
        class Slow(Backend):
            def load_contacts(self, ids):
                gate.wait(2)
                return super().load_contacts(ids)
        directory = self.ready(Slow())
        result = directory.handle({"id": "x", "op": "lookup", "sites": [SITE], "recordIds": ["synthetic-record"]})
        self.assertEqual(result["state"], "PENDING")
        self.assertEqual(directory.handle({"id": "status", "op": "status"})["state"], "READY")
        gate.set()
        final = self.lookup_ready(directory, {"id": "x", "op": "lookup", "sites": [SITE], "recordIds": ["synthetic-record"]})
        native = final["results"][0]["places"][0]["place"]
        self.assertEqual(native["source"]["sourceKey"], "merchant.overture")
        self.assertEqual(native["source"]["license"], "APPROVED")
        self.assertEqual(native["socialLinks"][0]["platform"], "INSTAGRAM")

    def test_failed_contact_read_has_explicit_safe_failure_and_is_not_retried_by_polling(self):
        class FailedContacts(Backend):
            def load_contacts(self, ids):
                self.contact_calls += 1
                raise RuntimeError("Sensitive upstream contact response")
        backend = FailedContacts(); directory = self.ready(backend)
        command = {"id": "x", "op": "lookup", "sites": [SITE], "recordIds": ["synthetic-record"]}
        result = self.lookup_ready(directory, command)
        candidate = result["results"][0]["places"][0]
        self.assertEqual(candidate["contactState"], "FAILED")
        self.assertEqual(candidate.get("contactErrorCode"), "CONTACT_SOURCE_FAILED")
        self.assertNotIn("Sensitive", str(result))
        self.lookup_ready(directory, command)
        self.assertEqual(backend.contact_calls, 1)

    def test_unknown_ids_and_over_budget_sites_are_rejected_before_source_queries(self):
        backend = Backend(); directory = self.ready(backend)
        result = directory.handle({"id": "x", "op": "lookup", "sites": [SITE], "recordIds": ["unknown"]})
        self.assertEqual(result["errorCode"], "UNKNOWN_RECORD_ID")
        self.assertEqual(backend.contact_calls, 0)
        result = directory.handle({"id": "x", "op": "lookup", "sites": [SITE] * 41})
        self.assertEqual(result["errorCode"], "INVALID_LOOKUP_INPUT")

    def test_failed_source_is_distinguished_from_ready_empty_records(self):
        class Failed(Backend):
            def load_identities(self):
                raise RuntimeError("Sensitive upstream body must never be returned")
        directory = self.ready(Failed()); status = directory.handle({"id": "s", "op": "status"})
        self.assertEqual(status["state"], "FAILED")
        self.assertNotIn("Sensitive", str(status))
        self.assertEqual(status["sources"][0]["errorCode"], "IDENTITY_SOURCE_FAILED")

    def test_atp_selects_relevant_published_spider_and_keeps_run_identity(self):
        run = "2026-12-01-00-00-00"
        base = "https://alltheplaces-data.openaddresses.io/runs/" + run + "/"
        data = feature("source-identifier")
        data["properties"] = {"name": "Demo Cafe", "addr:street_address": "100 Example St", "addr:city": "Austin", "addr:state": "TX"}
        def published(url, cap=MODULE.MAX_BYTES):
            if url == MODULE.ATP + "latest.json":
                return {"run_id": run, "output_url": base + "output.zip", "stats_url": base + "stats/_results.json"}
            if url == base + "stats/_results.json":
                return {"count": 2, "results": [{"spider": "demo_cafe_us", "features": 1}, {"spider": "unrelated_brand_us", "features": 1}]}
            if url == base + "output/demo_cafe_us.geojson": return {"features": [data]}
            self.fail("unexpected public source path")
        with patch.object(MODULE, "fetch_json", published):
            rows, meta = MODULE.SourceBackend().load_atp([SITE])
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["id"], run + ":demo_cafe_us:source-identifier")
        self.assertEqual(rows[0]["properties"]["_sourceFile"], base + "output/demo_cafe_us.geojson")
        self.assertEqual(meta["selectedSpiderCount"], 1)

    def test_jsonl_protocol_emits_only_one_correlated_response_per_input_line(self):
        process = subprocess.run([sys.executable, str(PATH)], input='{"id":"one","op":"status"}\n{"id":"two","op":"status"}\ninvalid\n', capture_output=True, text=True, timeout=5)
        self.assertEqual(process.returncode, 0)
        output = [json.loads(line) for line in process.stdout.splitlines()]
        self.assertEqual([x["id"] for x in output], ["one", "two", None])
        self.assertEqual(output[-1]["errorCode"], "INVALID_REQUEST")
        self.assertEqual(process.stderr, "")


if __name__ == "__main__":
    unittest.main()
