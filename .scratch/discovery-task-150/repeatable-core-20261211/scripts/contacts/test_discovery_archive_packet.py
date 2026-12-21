"""Private archive packets; synthetic public-source records only."""
from copy import deepcopy
from datetime import date, datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from fixed_source_scan import scan_source, ScanError
from run_discovery import REVIEWERS

try:
    from discovery_archive_packet import build_packet, write_packet
except ImportError:
    build_packet = write_packet = None

SINCE, THROUGH = date(2026, 11, 10), date(2026, 12, 10)
REGION = 'US:XX:CITY:FIXTURE'


def registry(platform='SOCRATA'):
    arc = platform == 'ARCGIS'
    fields = ['objectid', 'permitnum', 'applieddate', 'originaladdress1', 'description'] if arc else [
        'prmtid', 'permitnumber', 'application_submitted', 'address', 'descr']
    recipe = {'version': 1, 'platform': platform, 'stream': 'APPLICATIONS',
              'idField': fields[0], 'dateField': fields[2], 'idMode': 'INTEGER' if arc else 'TEXT',
              'dateMode': 'UTC_EPOCH_MS' if arc else 'NOMINAL_ISO', 'select': fields}
    source = {'id': 7, 'key': 'fixture-source', 'version': 2, 'kind': 'APPLICATION',
              'status': 'VERIFIED', 'permission': 'PUBLIC_READ', 'url': 'https://data.example.gov/about',
              'endpoint': 'https://data.example.gov/FeatureServer/0/query' if arc else
              'https://data.example.gov/resource/abcd-efgh.json',
              'configuration': {'scanRecipe': recipe, 'candidateRule':
                  'raleigh-first-tenant-fitout-v1' if arc else 'nola-submitted-storefront-v1'}}
    return {'regions': [{'id': 3, 'key': REGION}], 'sources': [source],
            'routes': [{'regionId': 3, 'sourceId': 7, 'purpose': 'DISCOVER'}],
            'fieldMappings': [{'sourceId': 7, 'sourceField': f, 'canonicalField': c,
                               'semantics': 'Synthetic source-published fact'} for f, c in zip(
                                   fields, ['source_record_id', 'permit_number', 'applied_on', 'address', 'source_scope'])]}


def row(number=1, platform='SOCRATA'):
    if platform == 'ARCGIS':
        return {'objectid': number, 'permitnum': f'BLDNR-{number:06}-2026',
                'permittypemapped': 'Building', 'permitclassmapped': 'Non-Residential',
                'statuscurrent': 'Submitted', 'applieddate': int(datetime(2026, 12, 2, tzinfo=timezone.utc).timestamp()*1000),
                'originaladdress1': '100 Fictional St SUITE 2',
                'description': 'Fixture Cafe - Interior completion of vacant shell restaurant.'}
    return {'prmtid': str(number), 'permitnumber': '26-99999-RNVN',
            'address': '100 Fictional St SUITE 2', 'application_submitted': '2026-12-02T00:00:00.000',
            'issue_date': '2026-12-08T00:00:00.000', 'd_create': '2026-12-09T00:00:00.000',
            'class': 'Building', 'landuse': 'Business Use', 'type': 'Renovation',
            'currentstatus': 'Application Submitted', 'isclosed': 'False', 'isdeleted': 'False',
            'descr': 'Renovation of existing building into coffee shop.'}


def digest(raw):
    return 'sha256:' + sha256(raw).hexdigest()


class ArchivePacketTest(unittest.TestCase):
    def setUp(self):
        self.assertTrue(callable(build_packet), 'build_packet feature must exist')
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)
        self.data = registry()

    def capture(self, pages=None, platform='SOCRATA', max_pages=5):
        self.data = registry(platform)
        pages = [[row(platform=platform)]] if pages is None else pages
        manifest = []
        def save(value):
            body = value['body']; name = sha256(body).hexdigest() + '.response'
            (self.directory/name).write_bytes(body)
            manifest.append({**{k: v for k, v in value.items() if k != 'body'},
                             'bytes': len(body), 'rawHash': digest(body), 'rawFile': name})
        save({'kind': 'ROBOTS', 'url': 'https://data.example.gov/robots.txt', 'status': 200,
              'observedAt': '2026-12-10T01:00:00Z', 'body': b'User-agent: *\nAllow: /\n'})
        def read(url):
            batch = pages.pop(0)
            payload = batch if platform == 'SOCRATA' else {'features': [{'attributes': r} for r in batch]}
            return {'status': 200, 'observedAt': '2026-12-10T01:01:00Z', 'body': json.dumps(payload).encode()}
        scan = scan_source(self.data['sources'][0], region_key=REGION, since=SINCE, through=THROUGH,
                           read=read, capture=save, mode='REVIEW', page_size=100, max_pages=max_pages)
        rule = self.data['sources'][0]['configuration']['candidateRule']
        field = self.data['sources'][0]['configuration']['scanRecipe']['idField']
        candidates = [{'recordId': r[field], 'facts': facts} for r in scan['records']
                      if (facts := REVIEWERS[rule](r, SINCE, THROUGH))]
        self.manifest = manifest
        self.save_manifest()
        (self.directory/'candidate-facts.json').write_text(json.dumps(candidates))
        return scan

    def save_manifest(self):
        (self.directory/'manifest.json').write_text(json.dumps(self.manifest))
        self.manifest_hash = digest((self.directory/'manifest.json').read_bytes())

    def build(self, **patch):
        return build_packet(self.data, capture_directory=self.directory, region_key=REGION,
                            source_key='fixture-source', source_id=7, source_version=2,
                            manifest_hash=self.manifest_hash, since=SINCE, through=THROUGH,
                            mode='REVIEW', **patch)

    def test_missing_saved_facts_can_be_explicitly_recomputed_from_verified_originals(self):
        self.capture(); (self.directory/'candidate-facts.json').unlink()
        with self.assertRaisesRegex(ScanError,'PACKET_CAPTURE_FILE_REQUIRED'):self.build()
        packet=self.build(facts_mode='RECOMPUTE_FROM_CAPTURE')
        self.assertEqual(packet['input']['candidateFactsOrigin'],'RECOMPUTED_FROM_CAPTURE')
        self.assertEqual(len(packet['candidates']),1)
        self.assertFalse(packet['archiveCommitted']);self.assertFalse(packet['publishable'])

    def test_recompute_never_overrides_a_present_conflicting_facts_file(self):
        self.capture(); (self.directory/'candidate-facts.json').write_text('[]')
        with self.assertRaisesRegex(ScanError,'PACKET_CANDIDATE_FACTS_MISMATCH'):
            self.build(facts_mode='RECOMPUTE_FROM_CAPTURE')

    def test_future_capture_observation_cannot_become_original_evidence(self):
        self.capture()
        for item in self.manifest:item['observedAt']='2999-12-10T10:00:00Z'
        self.save_manifest()
        with self.assertRaisesRegex(ScanError,'PACKET_OBSERVED_TIME_IN_FUTURE'):self.build()

    def test_unknown_facts_mode_fails_closed(self):
        self.capture()
        with self.assertRaisesRegex(ScanError,'PACKET_FACTS_MODE_INVALID'):self.build(facts_mode='IGNORE')

    def replace_page(self, payload):
        body = json.dumps(payload).encode(); item = self.manifest[-1]
        name = sha256(body).hexdigest()+'.response'; (self.directory/name).write_bytes(body)
        item.update(rawFile=name, rawHash=digest(body), bytes=len(body)); self.save_manifest()

    def test_socrata_packet_preserves_raw_and_nominal_day_without_publication(self):
        self.capture(); before = deepcopy(self.data); packet = self.build()
        self.assertEqual(self.data, before)
        self.assertEqual(packet['visibility'], 'PRIVATE')
        self.assertEqual(packet['source']['id'], 7)
        self.assertEqual(packet['source']['version'], 2)
        self.assertEqual(packet['scan']['outcome'], 'COMPLETE')
        self.assertTrue(packet['scan']['allPagesComplete'])
        self.assertEqual(len(packet['records']), 1)
        self.assertEqual(len(packet['candidates']), 1)
        record = packet['records'][0]
        self.assertEqual(record['rawPayload'], row())
        self.assertEqual(record['mappedFields']['address'], row()['address'])
        lead = packet['candidates'][0]
        self.assertEqual(lead['appliedOn'], '2026-12-02')
        self.assertEqual(lead['dateSemantics'], 'SOURCE_APPLICATION_SUBMITTED_DAY')
        self.assertEqual(lead['address'], row()['address'])
        self.assertIsNone(lead['unit'])
        self.assertEqual(lead['signCheckStatus'], 'NOT_CHECKED')
        self.assertEqual(lead['contactSearchStatus'], 'NOT_RUN')
        self.assertEqual(lead['buyerAuthority'], 'UNKNOWN')
        self.assertEqual(lead['supplierSelection'], 'UNKNOWN')
        self.assertFalse(packet['publishable'])
        self.assertFalse(packet['archiveCommitted'])
        self.assertEqual(packet['checkpointsAdvanced'], 0)
        self.assertIn('bodyBase64', packet['responses'][1])
        self.assertEqual(packet, self.build())

    def test_arcgis_packet_uses_utc_application_day_and_integer_cursor(self):
        self.capture(platform='ARCGIS'); packet = self.build()
        self.assertEqual(packet['records'][0]['recordId'], '1')
        self.assertEqual(packet['candidates'][0]['appliedOn'], '2026-12-02')
        self.assertEqual(packet['candidates'][0]['dateSemantics'], 'SOURCE_APPLIED_DATE_UTC')
        self.assertEqual(packet['candidates'][0]['address'], '100 Fictional St SUITE 2')

    def test_incomplete_page_budget_preserves_pending_rows_without_checkpoint_or_absence_claim(self):
        self.capture(pages=[[row(n) for n in range(100, 200)]], max_pages=1)
        packet = self.build()
        self.assertFalse(packet['scan']['allPagesComplete'])
        self.assertEqual(packet['scan']['outcome'], 'PARTIAL_CAPTURE')
        self.assertEqual(packet['status'], 'PENDING_INCOMPLETE_SCAN')
        self.assertEqual(len(packet['candidates']), 100)
        self.assertEqual(packet['checkpointsAdvanced'], 0)
        self.assertFalse(packet['publishable'])
        self.assertEqual(packet['scan']['wholeJurisdictionCompleteness'], 'NOT_PROVEN')

    def test_candidate_facts_tampering_missing_rows_extra_rows_and_duplicates_are_rejected(self):
        self.capture(); path = self.directory/'candidate-facts.json'; original=json.loads(path.read_text())
        altered=deepcopy(original); altered[0]['facts']['appliedOn']='2026-12-09'
        for value in (altered, [], original+original, [{'recordId': '999', 'facts': original[0]['facts']}]):
            with self.subTest(value=value):
                path.write_text(json.dumps(value))
                with self.assertRaisesRegex(ScanError, 'PACKET_CANDIDATE_FACTS_MISMATCH'): self.build()

    def test_raw_response_tampering_and_manifest_digest_mismatch_are_rejected(self):
        self.capture(); path=self.directory/self.manifest[-1]['rawFile']; path.write_bytes(b'[]')
        with self.assertRaisesRegex(ScanError, 'PACKET_RAW_HASH_MISMATCH'): self.build()
        self.capture(); self.manifest[-1]['observedAt']='2026-12-10T02:00:00Z'
        (self.directory/'manifest.json').write_text(json.dumps(self.manifest))
        with self.assertRaisesRegex(ScanError, 'PACKET_MANIFEST_HASH_MISMATCH'): self.build()

    def test_registry_latest_route_status_permission_and_exact_id_are_enforced(self):
        for change in ('paused', 'permission', 'route', 'version', 'id', 'kind'):
            with self.subTest(change=change):
                self.capture()
                if change=='paused': self.data['sources'][0]['status']='PAUSED'
                if change=='permission': self.data['sources'][0]['permission']='NOT_ALLOWED'
                if change=='route': self.data['routes']=[]
                if change=='version': self.data['sources'].append({**deepcopy(self.data['sources'][0]), 'id':8, 'version':3})
                if change=='id': self.data['sources'][0]['id']=9; self.data['routes'][0]['sourceId']=9
                if change=='kind': self.data['sources'][0]['kind']='ISSUED_PERMIT'
                with self.assertRaises(ScanError): self.build()

    def test_manifest_scope_origin_time_window_and_source_version_mismatches_are_rejected(self):
        for field, value in [('sourceKey','other'), ('sourceVersion',1), ('regionKey','US:YY'),
                             ('since','2020-01-01'), ('through','2026-12-11'), ('scopeKey','0'*64),
                             ('url','https://evil.example.gov/query'), ('page',2),
                             ('observedAt','2026-12-10T01:01:00'), ('observedAt','2026-12-09T00:00:00Z')]:
            with self.subTest(field=field, value=value):
                self.capture(); self.manifest[-1][field]=value; self.save_manifest()
                with self.assertRaises(ScanError): self.build()

    def test_record_duplicate_and_old_application_cannot_be_relabelled_recent(self):
        self.capture(); self.replace_page([row(), row()])
        with self.assertRaises(ScanError): self.build()
        self.capture(); self.replace_page([{**row(), 'application_submitted':'2026-01-02T00:00:00.000'}])
        with self.assertRaisesRegex(ScanError, 'SOURCE_WINDOW_MISMATCH'): self.build()

    def test_invalid_or_unauthorized_robots_and_http_denial_fail_closed(self):
        for change in ('robots_missing', 'robots_deny', 'http'):
            with self.subTest(change=change):
                self.capture()
                if change=='robots_missing': self.manifest.pop(0)
                elif change=='http': self.manifest[-1]['status']=403
                else:
                    body=b'User-agent: *\nDisallow: /\n'; name=sha256(body).hexdigest()+'.response'
                    (self.directory/name).write_bytes(body)
                    self.manifest[0].update(rawFile=name, rawHash=digest(body), bytes=len(body))
                self.save_manifest()
                with self.assertRaises(ScanError): self.build()

    def test_path_escape_duplicate_json_keys_and_nonfinite_payload_are_rejected(self):
        self.capture(); self.manifest[-1]['rawFile']='../outside.response'; self.save_manifest()
        with self.assertRaises(ScanError): self.build()
        self.capture(); (self.directory/'candidate-facts.json').write_text('[{"recordId":"1","recordId":"1"}]')
        with self.assertRaisesRegex(ScanError, 'PACKET_JSON_DUPLICATE_KEY'): self.build()
        self.capture(); self.replace_page([{**row(), 'latitude': float('nan')}])
        with self.assertRaisesRegex(ScanError, 'PACKET_JSON_NONFINITE_VALUE'): self.build()

    def test_missing_date_semantics_mismatch_and_conflicting_mappings_fail_closed(self):
        for change in ('date_mapping', 'date_semantics', 'mapping_conflict', 'unsupported'):
            with self.subTest(change=change):
                self.capture()
                if change=='date_mapping': self.data['fieldMappings'][2]['canonicalField']='issued_on'
                if change=='date_semantics': self.data['sources'][0]['configuration']['sourceDateSemantics']='SOURCE_CREATED_DAY'
                if change=='mapping_conflict': self.data['fieldMappings'].append({**self.data['fieldMappings'][0], 'sourceField':'address'})
                if change=='unsupported': self.data['sources'][0]['configuration']['scanRecipe']['platform']='HTML_TABLE'
                with self.assertRaises(ScanError): self.build()

    def test_missing_facts_are_explicitly_unverified_and_cannot_be_silently_rederived(self):
        self.capture(); (self.directory/'candidate-facts.json').unlink()
        with self.assertRaisesRegex(ScanError, 'PACKET_CAPTURE_FILE_REQUIRED'): self.build()

    def test_extra_page_after_terminal_scan_is_rejected(self):
        self.capture(); extra=deepcopy(self.manifest[-1]); extra['page']=2
        self.manifest.append(extra); self.save_manifest()
        with self.assertRaisesRegex(ScanError, 'PACKET_UNCONSUMED_CAPTURE_PAGES'): self.build()

    def test_private_writer_refuses_overwrite_and_safe_summary_contains_no_payload(self):
        self.capture(); packet=self.build(); path=self.directory/'packet.json'
        receipt=write_packet(packet, path)
        self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        self.assertEqual(receipt['recordCount'], 1)
        self.assertEqual(receipt['candidateCount'], 1)
        self.assertNotIn('Fictional', json.dumps(receipt))
        with self.assertRaises(FileExistsError): write_packet(packet, path)


if __name__ == '__main__':
    unittest.main()
