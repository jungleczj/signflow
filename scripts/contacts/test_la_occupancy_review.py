"""Synthetic count-only contracts. No requests or contact records."""
from copy import deepcopy
import unittest
from urllib.parse import parse_qs, urlsplit

from discovery_archive_packet import _hash, _json_bytes
import la_occupancy_review as occ


def make_packet(*numbers):
    packet = {'region': {'id': 11, 'key': occ.REGION}, 'scan': {'allPagesComplete': True},
              'source': {'status': 'VERIFIED', 'id': 332, 'version': 2, 'key': occ.LA,
                         'permission': 'PUBLIC_READ', 'endpoint': occ.APPLICATION},
              'records': [], 'candidates': []}
    for number in numbers or ('00000-00000-00001',):
        raw = {'permit_nbr': number, 'primary_address': '100 TEST ST', 'submitted_date': '2026-01-02T00:00:00'}
        evidence = {'sourceId': 332, 'sourceVersion': 2, 'rawHash': _hash(b'synthetic'),
                    'sourceKey': occ.LA, 'regionKey': occ.REGION, 'permission': 'PUBLIC_READ'}
        record = {'recordId': number, 'appliedOn': '2026-01-02', 'provenance': evidence}
        packet['records'].append(dict(record, rawPayload=raw, rowCanonicalHash=_hash(_json_bytes(raw))))
        packet['candidates'].append(dict(record, address=raw['primary_address']))
    return packet


def receipt(url, data, **options):
    body = _json_bytes(data)
    return {'url': url, 'status': 200, 'bytes': len(body), 'rawHash': _hash(body),
            'observedAt': '2026-02-01T10:00:00+00:00', **options}, body


def metadata(**patch):
    fields = list(occ.INDEX)
    r = dict(id=occ.DATASET, name=occ.NAME, attribution='LADBS', provenance='official',
             data_updated_at='2026-01-10T00:00:00Z', type='dataset', columns_field_name=fields,
             columns_datatype=list(occ.INDEX.values()),
             columns_description=['this same number becomes the Permit Number' if k == 'pcis_permit' else '' for k in fields])
    return {'results': [{'resource': dict(r, **patch), 'permalink': occ.PAGE}]}


class OccupancyTest(unittest.TestCase):
    def test_count_only_with_sorted_exact_numbers_never_dates_or_contacts(self):
        packet = make_packet('00000-00000-00002', '00000-00000-00001')
        query = urlsplit(occ.count_url(packet))
        self.assertEqual(query.scheme + '://' + query.netloc + query.path, occ.ENDPOINT)
        self.assertEqual(parse_qs(query.query), {'$select': ['count(*) as records'],
            '$where': ["pcis_permit in ('00000-00000-00001','00000-00000-00002')"]})

    def test_invalid_foreign_or_duplicate_targets_cannot_expand_scope(self):
        for packet in [make_packet("1' or 1=1"), make_packet('０0000-00000-00001'),
                       make_packet('00000-00000-00001', '00000-00000-00001'),
                       make_packet(*[f'00000-00000-{i:05}' for i in range(26)])]:
            with self.assertRaises(ValueError):
                occ.count_url(packet)
        for path, patch in [('region', {'id': 10}), ('source', {'permission': 'REVIEW_REQUIRED'}),
                            ('source', {'status': 'PAUSED'}), ('scan', {'allPagesComplete': False})]:
            packet = make_packet()
            packet[path].update(patch)
            with self.assertRaises(ValueError):
                occ.count_url(packet)

    def test_cross_record_mismatch_rejected(self):
        for field in ['recordId', 'address', 'appliedOn']:
            packet = make_packet()
            packet['candidates'][0][field] = 'unrelated'
            with self.assertRaises(ValueError):
                occ.count_url(packet)
        packet = make_packet()
        packet['records'][0]['rawPayload']['primary_address'] = '200 TEST ST'
        with self.assertRaises(ValueError):
            occ.count_url(packet)

    def test_positive_is_aggregate_only_not_per_target_or_authorization(self):
        packet = make_packet()
        for n in [0, 3]:
            rec = occ.review_count(packet, *receipt(occ.count_url(packet), [{'records': str(n)}]))
            self.assertEqual(rec['certificateRows'], n)
            self.assertEqual(rec['targetCount'], 1)
            self.assertFalse(rec['canBind'])
            self.assertNotIn('00000-00000-00001', str(rec))

    def test_stale_response_extra_columns_and_denials_are_not_zero(self):
        packet = make_packet()
        url = occ.count_url(packet)
        good = [{'records': '0'}]
        for wrong in [receipt(url, good, status=403), receipt(url+'x', good),
                      receipt(url, good, rawHash=_hash(b'changed')), receipt(url, [{'records': '0', 'id': 1}]),
                      receipt(url, [{'records': '-1'}]), receipt(url, []), receipt(url, good + good)]:
            with self.assertRaises(ValueError):
                occ.review_count(packet, *wrong)

    def test_catalog_discovers_without_promoting_same_publisher(self):
        evidence = receipt(occ.CATALOG, metadata())
        proposal = occ.occupancy_source(*evidence)
        self.assertEqual(proposal['status'], 'DISCOVERED')
        self.assertEqual(proposal['permission'], 'REVIEW_REQUIRED')
        self.assertEqual(proposal['publisherGroup'], 'publisher:data.lacity.org')
        self.assertEqual(proposal['originalPublisherSourceKey'], occ.LA)
        self.assertFalse(proposal['activationAllowed'])
        self.assertFalse(proposal['sampleReadable'])
        self.assertEqual(proposal['metadata']['rawHash'], evidence[0]['rawHash'])

    def test_changed_schema_wrong_publisher_and_unrelated_directory_fail(self):
        for patch in [{'attribution': 'OTHER'}, {'id': 'OTHER'}, {'columns_field_name': ['other']},
                      {'provenance': 'community'}, {'columns_description': ['changed'] * len(occ.INDEX)}]:
            with self.assertRaises(ValueError):
                occ.occupancy_source(*receipt(occ.CATALOG, metadata(**patch)))
        with self.assertRaises(ValueError):
            occ.occupancy_source(*receipt(occ.CATALOG + '#other', metadata()))


if __name__ == '__main__':
    unittest.main()
