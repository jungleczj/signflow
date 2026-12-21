"""Regressions for entity mixing; only fictional records."""
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location("contact_pilot", Path(__file__).with_name("pilot.py"))
pilot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)


def place(address="100 Example Street Suite 2", raw=None):
    return {"name":"Example Cafe", "address":address, "phones":[], "emails":[], "socials":[], "websites":[], "raw":raw or {"id":"fictional-one"}}


def opportunity(address="100 Example St Ste 2"):
    return {"businessName":"Example Cafe", "address":address, "source_rows":[]}


class MatchingRegressions(unittest.TestCase):
    def test_same_entity_from_two_sources_is_one_candidate(self):
        first, second = place(), place(raw={"id":"fictional-two"})
        first["phones"] = ["+1-202-555-0100"]
        second["emails"] = ["business@example.invalid"]
        merged = pilot.merge_place_matches([first,second])
        self.assertEqual(len(merged),1)
        self.assertEqual(len(merged[0]["source_record_hashes"]),2)
        self.assertEqual(len(merged[0]["phones"]),1)
        self.assertEqual(len(merged[0]["emails"]),1)

    def test_different_units_are_not_merged(self):
        self.assertEqual(len(pilot.merge_place_matches([place(),place("100 Example St Unit 3")])),2)

    def test_conflicting_unit_is_not_a_match(self):
        self.assertFalse(pilot.matched(opportunity("100 Example St Suite 3"),place()))

    def test_street_suffix_prefix_is_not_a_match(self):
        self.assertFalse(pilot.matched(opportunity("100 Example Starlight Suite 2"),place()))

    def test_house_number_prefix_is_not_a_match(self):
        self.assertFalse(pilot.matched(opportunity("1000 Example St Suite 2"),place()))

    def test_name_and_normalized_address_match(self):
        self.assertTrue(pilot.matched(opportunity(),place()))

    def test_unrelated_business_is_not_a_match(self):
        item=opportunity()
        item["businessName"]="Different Bakery"
        self.assertFalse(pilot.matched(item,place()))


if __name__ == "__main__":
    unittest.main()
