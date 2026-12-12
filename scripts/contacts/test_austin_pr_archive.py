"""Synthetic local fixtures for Austin's two-source address and role archive."""
import unittest
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
from austin_pr_archive import capture, unique_phones, SITE_SQL, site_sql_body, ROLE_SQL
from austin_primary_fields import parse_austin_phone_row
from discovery_archive_packet import _hash, _json_bytes


class AustinArchiveTests(unittest.TestCase):
    def test_replay_checks_bytes_pinned_manifest_and_full_url(self):
        with TemporaryDirectory() as folder:
            path=Path(folder)
            url='https://data.austintexas.gov/resource/n8ck-xkda.json?review'
            source=dict(id=1,key='TX-AUSTIN-PLAN-REVIEW',version=2,permissionUrl='https://data.austintexas.gov/d/n8ck-xkda')
            bodies=[b'User-agent: *\nAllow: /\n',b'[]']
            entries=[]
            for i,body in enumerate(bodies):
                name=_hash(body)[7:]+'.response'
                entries.append(dict(kind='ORIGINAL_FIELDS' if i else 'ROBOTS',status=200,
                    url=url if i else 'https://data.austintexas.gov/robots.txt',observedAt='2026-12-01T00:00:00Z',
                    rawHash=_hash(body),rawFile=name,bytes=len(body)))
                (path/name).write_bytes(body)
            entries[1].update(sourceId=1,sourceVersion=2,permissionUrl=source['permissionUrl'])
            raw=_json_bytes(entries); (path/'manifest.json').write_bytes(raw)
            args=(path,_hash(raw),source,'ORIGINAL_FIELDS')
            self.assertEqual(capture(*args,url)[1],[])
            with self.assertRaises(ValueError):capture(*args,url+'other')
            with self.assertRaises(ValueError):capture(path,_hash(b'other'),*args[2:],url)
            (path/entries[1]['rawFile']).write_bytes(b'[{}]')
            with self.assertRaises(ValueError):capture(*args,url)

    def test_one_channel_claim_for_two_identical_fields_but_distinct_people_are_retained(self):
        row=dict(folderrsn='1',applicant_full_name='Fixture Applicant',applicant_phone='5125550112',
                 other_full_name='Fixture Applicant',other_phone='(512) 555-0112')
        parsed=parse_austin_phone_row(row)
        original=deepcopy(parsed)
        phones=unique_phones(parsed,[])
        self.assertEqual(len(phones),1)
        self.assertEqual(len(phones[0]['selectors']),2)
        self.assertEqual(phones[0]['role'],'APPLICANT')
        self.assertEqual(parsed,original)
        self.assertEqual(len(unique_phones(parse_austin_phone_row(dict(row,other_full_name='Fixture Other')),[])),2)
        self.assertEqual(unique_phones(parsed,[{'digitsHash':_hash(b'5125550112')[7:]}]),[])

    def test_unscored_transaction_keeps_review_boundary_and_immutable_snapshots(self):
        body=site_sql_body()
        self.assertIn(SITE_SQL,body)
        self.assertIn('r.id,site_record_id',body)
        self.assertIn('AUSTIN_REFERENCE_DRIFT',body)
        for v in ('REVIEW_REQUIRED','UNASSESSED','PRIMARY_APPLICATION_RECORD','AUSTIN_DUPLICATE_PHONE',
                  'AUSTIN_ROLE_DRIFT','AUSTIN_PARENT_DRIFT','CONTACT_VALUE'):
            self.assertIn(v,ROLE_SQL)
        for v in ('update private.', 'delete from','insert into app.', 'PUBLIC_BUSINESS','EXTERNAL_MULTISOURCE'):
            self.assertNotIn(v,ROLE_SQL)
