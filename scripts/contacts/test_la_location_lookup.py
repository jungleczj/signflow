"""Synthetic, private-by-default contracts for LA registry review."""
import unittest
from urllib.parse import parse_qs, urlsplit

import la_location_lookup as lookup
from test_los_angeles_business_registry import row, target
from discovery_archive_packet import _hash, _json_bytes


def info(**override):
    return dict({'id': '6rrh-rzua', 'licenseId': 'CC0_10', 'rowsUpdatedAt': 123,
                 'columns': [{'fieldName': k} for k in lookup.FIELDS]}, **override)


def permit(**override):
    return dict(target(recordId='SYNTHETIC', primaryHash='s', provenance={}), **override)


def reader(*pages):
    seen = []
    def read(kind, url):
        body = _json_bytes(pages[len(seen)])
        seen.append(url)
        return body, {'kind': kind, 'url': url, 'observedAt': '2026-12-01T00:00:00+00:00',
                      'status': 200, 'rawHash': _hash(body)}
    return read, seen


class LocationReview(unittest.TestCase):
    def test_complete_pages_and_exact_unit_are_not_contact_or_tenancy(self):
        read, urls = reader(info(), [row(location_account='01', street_address='100 W TEST BLVD #20')],
                            [row(location_account='02')], [])
        result = lookup.lookup([permit()], read, size=1)
        self.assertIn("location_account > '01'", parse_qs(urlsplit(urls[2]).query)['$where'][0])
        attempt = result['attempts'][0]
        self.assertEqual(attempt['outcome'], 'FOUND')
        self.assertEqual(attempt['rejectionCounts'], {'DIFFERENT_UNIT': 1})
        self.assertFalse(attempt['canBind'])
        self.assertEqual(attempt['currentTenant'], 'UNKNOWN')
        self.assertEqual(attempt['contactCount'], 0)
        self.assertEqual(attempt['candidates'][0]['sourceEvidence']['url'], urls[2])
        self.assertNotIn('SYNTHETIC', str(lookup.summary(result)))

    def test_refresh_rechecks_only_unseen_address_when_snapshot_unchanged(self):
        first = lookup.lookup([permit()], reader(info(), [row()])[0])
        other = permit(recordId='SYNTHETIC-2', address='200 S EXAMPLE ST')
        read, urls = reader(info(), [])
        result = lookup.lookup([permit(), other], read, prior=first)
        self.assertEqual([a['outcome'] for a in result['attempts']], ['FOUND', 'NOT_FOUND'])
        self.assertNotIn('%100 %', parse_qs(urlsplit(urls[1]).query)['$where'][0])
        self.assertEqual(result['reusedScopes'], 1)
        read, urls = reader(info(rowsUpdatedAt=124), [])
        result = lookup.lookup([permit()], read, prior=first)
        self.assertEqual(result['reusedScopes'], 0)
        self.assertEqual(result['attempts'][0]['outcome'], 'NOT_FOUND')
        self.assertEqual(len(urls), 2)

    def test_bad_license_or_detail_fields_stop_before_query(self):
        for meta in [info(licenseId='UNKNOWN'), info(columns=[])]:
            read, urls = reader(meta)
            with self.assertRaisesRegex(ValueError, 'METADATA'):
                lookup.lookup([permit()], read)
            self.assertEqual(len(urls), 1)

    def test_stale_cursor_and_overflow_cannot_be_complete_or_empty(self):
        with self.assertRaisesRegex(ValueError, 'CURSOR'):
            lookup.lookup([permit()], reader(info(), [row()], [row()])[0], size=1)
        with self.assertRaisesRegex(ValueError, 'LIMIT'):
            lookup.lookup([permit()], reader(info(), [row()])[0], size=1, max_pages=1)

    def test_missing_address_stops_instead_of_fuzzy_lookup(self):
        with self.assertRaisesRegex(ValueError, 'LOCATION'):
            lookup.lookup([permit(postalCode='')], reader(info())[0])

    def test_changed_suite_at_same_house_is_rechecked_even_if_data_static(self):
        first = lookup.lookup([permit()], reader(info(), [row()])[0])
        changed = permit(address='100 W TEST BOULEVARD #20', unit='20')
        read, urls = reader(info())
        repeat = lookup.lookup([changed], read, prior=first)
        self.assertEqual(len(urls), 1)
        self.assertEqual(repeat['attempts'][0]['outcome'], 'NOT_FOUND')
        self.assertEqual(repeat['attempts'][0]['rejectionCounts'], {'DIFFERENT_UNIT': 1})

    def test_stale_active_source_cannot_override_latest_suspension(self):
        permit_source = dict(id=332, version=2, key=lookup.LA, status='VERIFIED',
                             permission='PUBLIC_READ', sampleReadable=True)
        registry_source = dict(permit_source, id=328, version=1, key=lookup.SOURCE_KEY, kind='IDENTITY',
                               endpoint=lookup.ENDPOINT, permissionUrl='https://data.lacity.org/d/6rrh-rzua',
                               channelKey='BUSINESS_REGISTRY', configuration={'declaredLicense': 'CC0_10'})
        packet = dict(region={'key': lookup.REGION, 'id': 11}, source=permit_source, scan={'allPagesComplete': True})
        registry = dict(sources=[permit_source, registry_source], routes=[
            {'regionId': 11, 'sourceId': 328, 'purpose': 'IDENTITY'}])
        lookup.validate_sources(registry, packet)
        with self.assertRaisesRegex(ValueError, 'ROUTE'):
            lookup.validate_sources(dict(registry, routes=[]), packet)
        registry['sources'].append(dict(registry_source, id=999, version=2, status='PAUSED'))
        with self.assertRaisesRegex(ValueError, 'SOURCE_REVIEW'):
            lookup.validate_sources(registry, packet)

    def test_unreadable_or_wrong_route_must_stop(self):
        with self.assertRaisesRegex(ValueError, 'SOURCE'):
            lookup.validate_sources({'sources': [], 'routes': []}, {})


if __name__ == '__main__':
    unittest.main()
