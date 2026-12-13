"""Synthetic fixtures for same-filing New Orleans permit checks."""
from unittest import TestCase
from urllib.parse import parse_qs,urlsplit
from nola_permit_roles import extract, permit_url

PARENT=dict(permitnumber='26-00001-RENO',address='100 FIXTURE ST SUITE 4, New Orleans',
            application_submitted='2026-12-01T00:00:00.000',prmtid='1234')
ROW=dict(numstring=PARENT['permitnumber'],address='100 Fixture St Suite 4',
         filingdate=PARENT['application_submitted'],type='Renovation (Structural or Non-structural)',
         applicant='Fixture Studio',owner='Fixture Realty LLC',contractors='Fixture A; Fixture B')


class NolaRoleTests(TestCase):
    def test_original_roles_without_assuming_direct_or_splitting_company_names(self):
        x=extract(PARENT,[ROW])
        self.assertEqual(x['status'],'MATCHED')
        self.assertEqual([s['role'] for s in x['subjects']],['APPLICANT','PROPERTY_OWNER','CONTRACTOR'])
        self.assertEqual(x['subjects'][2]['literal'],ROW['contractors'])
        self.assertEqual(x['subjects'][1]['fieldSelector'],'$[0].owner')
        self.assertFalse(x['confidenceCalculated'])
        self.assertFalse(x['contacts'])
        self.assertEqual(x['buyerAuthority'],'UNKNOWN')
        self.assertEqual(x['attachmentsStatus'],'NOT_RUN')

    def test_no_match_not_absence_and_no_fallback_from_partial_read(self):
        x=extract(PARENT,[])
        self.assertEqual(x['status'],'NOT_IN_ISSUED_FEED')
        self.assertFalse(x['needsExternalLookup'])
        self.assertFalse(x['sourceExhausted'])
        self.assertEqual(x['subjects'],[])

    def test_missing_unit_wrong_date_unrelated_and_duplicate_must_stop(self):
        for other in ([dict(ROW,address='100 Fixture St')],[dict(ROW,address='100 Fixture St Suite 5')],
                      [dict(ROW,filingdate='2026-11-30')],[dict(ROW,numstring='26-00002-RENO')],
                      [dict(ROW,address='100 Fixture St Suite 4, Other')],[ROW,ROW]):
            self.assertNotEqual(extract(PARENT,other)['status'],'MATCHED')
            self.assertFalse(extract(PARENT,other)['subjects'])

    def test_fixed_anonymous_request_exact_ids_no_contact_or_issuance_date_cutoff(self):
        url=permit_url([PARENT]);p=urlsplit(url)
        self.assertEqual(p.hostname,'data.nola.gov')
        q=parse_qs(p.query)
        self.assertEqual(q['$where'],["numstring in ('26-00001-RENO')"])
        self.assertNotIn('description',q['$select'][0])
        self.assertIn('applicant',q['$select'][0])
        for targets in ([],[PARENT,PARENT],[dict(PARENT,permitnumber="26-00001-RENO'")]):
            with self.assertRaises(ValueError):permit_url(targets)

    def test_unexpected_oversize_or_ambiguous_reply_is_not_a_negative(self):
        from nola_permit_roles import evaluate,LIMIT
        for rows in (None,{},[{}],[{'numstring':[]}],[dict(ROW,dummy='x')],[dict(ROW,numstring='26-00002-RENO')],
                     [dict(ROW,applicant=None)],[ROW]*LIMIT):
            with self.assertRaisesRegex(ValueError,'INVALID_RESPONSE'):evaluate([PARENT],rows)
        self.assertEqual(evaluate([PARENT],[ROW,ROW])[0]['status'],'AMBIGUOUS_PERMIT')

    def test_replay_uses_only_pinned_complete_bytes_for_a_negative_receipt(self):
        from nola_permit_roles import replay_issued,KEY,PERMISSION
        from discovery_archive_packet import _hash,_json_bytes
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            def save(body,kind,url,**extra):
                raw_hash=_hash(body)
                name=raw_hash[7:]+'.response'
                (root/name).write_bytes(body)
                return dict(kind=kind,status=200,url=url,observedAt='2026-01-01T00:00:00+00:00',rawFile=name,
                            bytes=len(body),rawHash=raw_hash,**extra)
            robots_url='https://data.nola.gov/robots.txt'
            rob=save(b'User-agent: *\nAllow: /','ROBOTS',robots_url)
            blocked=save(b'User-agent: *\nDisallow: /','ROBOTS',robots_url)
            url=permit_url([PARENT])
            page=save(b'[]','APPLICATION_ROLE_FIELDS',url,sourceId=11,sourceVersion=1,sourceKey=KEY,
                      permission='PUBLIC_READ',permissionUrl=PERMISSION)
            def run(rb,pg,pin=None):
                body=_json_bytes([rb,pg])
                (root/'manifest.json').write_bytes(body)
                return replay_issued(root,pin or _hash(body),dict(id=11,source_version=1),[PARENT],'2025-01-01T00:00:00Z')
            self.assertEqual(run(rob,page)[1],b'[]')
            for invalid in (dict(page,status=403),dict(page,url=url+'x'),dict(page,bytes=1),dict(page,sourceVersion=2),
                            dict(page,rawFile='../bad'),dict(page,permission='DENIED'),
                            dict(page,observedAt='2024-01-01T00:00:00Z')):
                with self.assertRaises(ValueError):run(rob,invalid)
            with self.assertRaises(ValueError):run(blocked,page)
            with self.assertRaises(ValueError):run(rob,page,'altered')
            (root/page['rawFile']).write_bytes(b'{}')
            with self.assertRaises(ValueError):run(rob,page)
