"""Bounded inactive-source write contract, quoting and raw proof validation."""
import base64
import json
from pathlib import Path
import tempfile
import unittest
from catalog_archive import source_definition,records,sql_quote,append,render,capture,ACTOR,SCOPE
from discovery_archive_packet import _hash,_json_bytes
from regional_catalog import ScanError

class ArchiveTests(unittest.TestCase):
    def test_metadata_only_definitions_never_grant_permit_or_contact_fetch(self):
        s=source_definition('catalog:socrata:data.fixture.gov',[1],
         'https://data.fixture.gov/api/catalog/v1','https://data.fixture.gov/api/catalog/v1',
         'CATALOG','Fixture directory',{'observedAt':'2026-01-01T00:00:00Z'})
        self.assertFalse(s['early_lead_ready'])
        self.assertFalse(s['sample_readable'])
        self.assertEqual((s['status'],s['permission_status']),('DISCOVERED','REVIEW_REQUIRED'))
        item=dict(body=b'[]',kind='CATALOG',url=s['source_url'],status=200,
          observedAt='2026-01-01T00:00:00Z',rawHash=_hash(b'[]'))
        x=records(s,[item])[0]
        self.assertTrue(x['raw_payload']['captureOnly'])
        self.assertEqual(base64.b64decode(x['raw_payload']['body']),b'[]')
        self.assertEqual(x['raw_payload']['archiveReview']['organization'],SCOPE)

    def test_sql_is_insert_only_value_escaped_and_row_replay_checked(self):
        self.assertEqual(sql_quote("O'Brien"),"'O''Brien'")
        sql=append('discovery_source_catalog',dict(name="O'Brien"))
        self.assertIn('on conflict do nothing',sql)
        self.assertIn("is not distinct from 'O''Brien'",sql)
        self.assertIn('raise exception',sql)
        for packet in ({'actor':'other','organization':SCOPE,'items':[1]},
          {'actor':ACTOR,'organization':SCOPE,'items':[]},
          {'actor':ACTOR,'organization':'tenant','items':[1]}):
            with self.assertRaises(ScanError):render(packet)

    def test_capture_traversal_hash_time_and_robots_cannot_be_ignored(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);seq=[]
            def save(body,kind,url):
                h=_hash(body);name=h[7:]+'.response'
                (root/name).write_bytes(body)
                return dict(kind=kind,url=url,rawHash=h,rawFile=name,bytes=len(body),status=200,
                  observedAt='2026-01-01T00:00:00Z')
            a=save(b'User-agent: *\nAllow: /','ROBOTS','https://data.fixture.gov/robots.txt')
            b=save(b'[]','CATALOG','https://data.fixture.gov/api/catalog/v1')
            def run(x,y):
                raw=_json_bytes([x,y]);(root/'manifest.json').write_bytes(raw)
                return capture(root,_hash(raw))
            self.assertEqual(len(run(a,b)),2)
            for invalid in (dict(b,url='https://other.gov/api'),dict(b,rawFile='../raw'),dict(b,rawHash='bad'),
                            dict(b,status=403),dict(b,bytes=500),dict(b,observedAt='9999-01-01T00:00:00Z')):
                with self.assertRaises(ValueError):run(a,invalid)
            deny=save(b'User-agent: *\nDisallow: /','ROBOTS',a['url'])
            with self.assertRaises(ValueError):run(deny,b)

    def test_database_typed_fields_are_compared_without_timestamp_json_formatting(self):
        definition=dict(source_key='fixture',source_version=1,checked_at='2026-01-01T00:00:00.010000Z')
        sql=append('discovery_source_catalog',definition,expr="(j->'source')")
        self.assertIn('jsonb_populate_record(null::private.discovery_source_catalog',sql)
        self.assertIn('s.checked_at is not distinct from v.checked_at',sql)
        self.assertNotIn('to_jsonb(s) @>',sql)
        self.assertNotIn(definition['checked_at'],sql)

    def test_refresh_requires_exact_existing_source_and_known_registered_directory(self):
        from catalog_archive import refresh
        registry={'projectRef':'cqgahycxekkmjgowwldo','sources':[],'regions':[],'routes':[]}
        raw=_json_bytes({'rows':[{'registry':registry}]})
        prior=dict(actor=ACTOR,organization=SCOPE,items=[],regions=[])
        with self.assertRaisesRegex(ScanError,'REFRESH_UNREGISTERED'):
            refresh(prior,raw,_hash(raw),Path('/not-read'),{'unregistered.example':'pin'})
        with self.assertRaisesRegex(ScanError,'REGISTRY_PIN'):
            refresh(prior,raw,'bad',Path('/not-read'),{})
