"""Synthetic permit and source rows. Neither tenant lookup nor network access."""
from copy import deepcopy
import json
from pathlib import Path
import tempfile
import unittest

from external_backfill import review_external_backfill, site_from_scope
from primary_batch_plan import ORGANIZATION, PROJECT_REF
from primary_document_runner import run_primary_documents
import test_primary_document_runner as document
import test_primary_external_research as directory


def example(body=document.BODY, committed=False):
    registry = directory.registry()
    b = document.binding(leadKey='FIXTURE:LEAD', regionKey=directory.binding()['regionKey'],
                         sourceId=345, sourceVersion=4)
    b['parentRecord'].update(rawHash='sha256:'+'c'*64, sourceId=345,
                             address=b['addressNeedle'], unit=b['unitNeedle'])
    primary = document.source(id=345, kind='APPLICATION')
    registry['sources'].append(primary)
    registry['routes'][0].update(priority=10, coverageScope='state')
    registry['routes'].append(dict(regionId=3, sourceId=345, purpose='CONTACT', priority=5, coverageScope='city'))
    manifest = dict(projectRef=PROJECT_REF, organization=ORGANIZATION, binding=b, registry=registry)
    site = dict(directory.site(), streetAddress=b['addressNeedle'], unit=b['unitNeedle'])
    io = document.Adapters({document.URL:document.response(body)})
    result = run_primary_documents(primary, b, transport=io.transport, capture=io.capture)
    if committed:
        result = run_primary_documents(primary, b, transport=io.transport, capture=io.capture,
            receipt=dict(archiveCommitted=True, fingerprint=result['fingerprint']))
    result['sourceId'] = primary['id']
    return manifest, result, site


class Reader(directory.Reader):
    def load_identities(self):
        rows, metadata = super().load_identities()
        rows[0]['properties']['addresses'][0]['freeform'] = '100 Fictional St Unit 1'
        return rows, metadata


class ExternalBackfillTest(unittest.TestCase):
    def test_verification_sql_only_returns_deidentified_aggregates(self):
        from external_backfill import verification_sql
        sql = verification_sql([44,3])
        self.assertEqual(sql, verification_sql([3,44]))
        self.assertTrue(sql.startswith('begin read only;'))
        self.assertIn('l.id in (3,44)',sql)
        self.assertIn("c.verification_method = 'EXTERNAL_MULTISOURCE'",sql)
        self.assertIn('group by c.lead_id having count(*) = 1',sql)
        self.assertIn("verification_method='PRIMARY_APPLICATION_RECORD'",sql)
        self.assertNotIn('direct_candidates as',sql)
        self.assertNotIn('applied_on',sql)
        self.assertNotIn('v_now',sql)
        self.assertNotIn('organization_suppressions',sql)
        self.assertNotRegex(sql.lower(),r'\b(insert|update|delete|truncate|drop|alter|contact_value\s+as|display_name)\b')
        self.assertNotIn('jsonb_agg(',sql)
        self.assertNotIn('lead_id',sql.split('select jsonb_build_object(',1)[-1])
        for invalid in ([],[False],[1,1],list(range(1,502)),[-1],['1); SELECT 3;'], [2**63]):
            with self.assertRaisesRegex(ValueError,'LEAD_IDS'):
                verification_sql(invalid)

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.capture = Path(folder.name)/'external'
        self.readers = []

    def run_case(self, manifest, result, site, **kwargs):
        def factory(plan):
            reader = Reader(plan)
            self.readers.append(reader)
            return reader
        return review_external_backfill(manifest, result, site=site, capture_directory=self.capture,
            reader_factory=factory, suppressed=kwargs.pop('suppressed',False), **kwargs)

    def test_actual_primary_extraction_preserves_phone_and_only_requests_email(self):
        m, p, site = example()
        before = deepcopy(p)
        summary = self.run_case(m,p,site)
        self.assertEqual(before,p)
        self.assertEqual(summary['missingFields'],['email'])
        self.assertEqual(summary['readerCalls'],2)
        self.assertEqual(summary['sources'][0]['outcome'],'FOUND')
        self.assertEqual(summary['candidateCount'],1)
        self.assertEqual(summary['qualifiedContacts'],0)
        self.assertFalse(summary['aiFallbackAllowed'])
        self.assertEqual(summary['cloudWrites'],0)
        self.assertNotIn('fixture@example.invalid',json.dumps(summary))
        self.assertNotIn('Fixture Cafe',json.dumps(summary))
        saved = self.capture/'result.private.json'
        self.assertEqual(saved.stat().st_mode & 0o077,0)
        private = json.loads(saved.read_bytes())
        candidate = private['candidates'][0]
        self.assertEqual(candidate['channels'],{'emails':['fixture@example.invalid']})
        self.assertFalse(candidate['confidenceCalculated'])
        self.assertEqual(candidate['verificationMethod'],'EXTERNAL_MULTISOURCE')
        self.assertEqual(len(list(self.capture.glob('*.projection.json'))),2)
        p['fixedExternalResearch']=private
        repeated=self.run_case(m,p,site)
        self.assertEqual(len(self.readers),1)
        self.assertEqual(repeated['readerCalls'],0)
        self.assertEqual(repeated['candidateCount'],1)

    def test_committed_original_does_not_cancel_missing_lookup(self):
        m,p,site=example(document.BASE+document.NAME+b'</table>',committed=True)
        self.assertEqual(p['archiveCommands'],[])
        summary=self.run_case(m,p,site)
        self.assertEqual(summary['missingFields'],['phone','email'])
        self.assertEqual(summary['readerCalls'],2)

    def test_identity_match_with_no_missing_channel_is_not_a_found_contact(self):
        class NoEmail(Reader):
            def load_contacts(self, ids):
                rows, metadata = super().load_contacts(ids)
                rows[0]['properties']['emails'] = []
                return rows, metadata
        m,p,s=example()
        result=review_external_backfill(m,p,suppressed=False,site=s,
            capture_directory=self.capture,reader_factory=NoEmail)
        self.assertEqual(result['outcome'],'NOT_FOUND')
        self.assertEqual(result['reason'],'NO_MISSING_CHANNEL_IN_MATCHED_RECORD')
        self.assertEqual(result['sources'][0]['searchOutcome'],'FOUND')
        self.assertEqual(result['candidateCount'],0)
        self.assertFalse(result['aiFallbackAllowed'])

    def test_ambiguous_identity_retains_evidence_without_claiming_a_channel(self):
        m,p,s=example()
        s['hints']=[]
        result=self.run_case(m,p,s)
        self.assertEqual(result['outcome'],'NOT_RUN')
        self.assertEqual(result['readerCalls'],1)
        self.assertEqual(result['sources'][0]['searchOutcome'],'FOUND')
        self.assertEqual(result['candidateCount'],0)

    def test_no_missing_fields_or_incomplete_surfaces_or_bad_binding_never_start(self):
        for body in (document.BASE+document.NAME+document.PHONE+document.EMAIL+b'</table>',
                     document.BODY+b'<a href="/login">Contacts</a>'):
            m,p,site=example(body)
            self.assertEqual(self.run_case(m,p,site)['readerCalls'],0)
        for mutate in (
            lambda m,p,s: p.update(missingFields=['phone','email']),
            lambda m,p,s: p['archiveCommands'][0].update(parentRecordId=999),
            lambda m,p,s: p['archiveCommands'][0]['record'].update(leadId=100),
            lambda m,p,s: p['archiveCommands'][0]['primaryExtraction']['contacts'][0].update(channel='UNKNOWN'),
            lambda m,p,s: p['archiveCommands'][0]['primaryExtraction']['contacts'][0].update(leadId=100),
            lambda m,p,s: p['archiveCommands'][0]['primaryExtraction']['contacts'][0].update(rawHash='sha256:'+'c'*64),
            lambda m,p,s: p['attempts'][0].update(outcome='UNAVAILABLE'),
            lambda m,p,s: p['attempts'][0].update(rawHash='sha256:'+'a'*64),
            lambda m,p,s: m.update(projectRef='other'),
            lambda m,p,s: s.update(unit='3'),
            lambda m,p,s: m['registry']['sources'][0].update(permission='NOT_ALLOWED'),
            lambda m,p,s: m['registry']['routes'][0].update(purpose='DIRECTORY'),
            lambda m,p,s: m['registry']['routes'][-1].update(regionId=1),
            lambda m,p,s: m['registry']['sources'][0]['configuration'].update(candidateResearchScope={'leadKeys':['OTHER']}),
            lambda m,p,s: m['registry']['sources'].append(dict(m['registry']['sources'][0],id=90,version=3,status='PAUSED'))):
            m,p,site=example()
            mutate(m,p,site)
            self.assertEqual(self.run_case(m,p,site)['readerCalls'],0)
        for suppressed in (None,True):
            self.assertEqual(self.run_case(*example(),suppressed=suppressed)['readerCalls'],0)
        self.assertEqual(self.readers,[])
        self.assertFalse(self.capture.exists())

    def test_default_offline_and_review_are_independent(self):
        m,p,site=example()
        offline=review_external_backfill(m,p,site=site,suppressed=False)
        self.assertEqual(offline['readerCalls'],0)
        self.assertEqual(offline['sources'][0]['outcome'],'NOT_RUN')
        m['registry']['sources'][0]['status']='DISCOVERED'
        self.assertEqual(self.run_case(m,p,site)['readerCalls'],0)
        self.assertEqual(self.run_case(m,p,site,review=True)['readerCalls'],2)

    def test_real_reader_failure_is_not_absence(self):
        def fail(_):
            raise OSError('sensitive data')
        m,p,site=example()
        summary=review_external_backfill(m,p,site=site,capture_directory=self.capture,
            suppressed=False,reader_factory=fail)
        self.assertEqual(summary['sources'][0]['outcome'],'UNAVAILABLE')
        self.assertNotIn('sensitive',json.dumps(summary))
        self.assertEqual(summary['qualifiedContacts'],0)

    def test_scope_uses_same_parent_site_and_unit_without_date_cutoff(self):
        m,p,s=example()
        b=m['binding']
        row=dict(regionKey=b['regionKey'],
            lead=dict(id=b['leadId'],lead_key=b['leadKey'],renovation_record_id=b['parentRecord']['id'],
                region_id=3, address=s['streetAddress'],unit=s['unit'],city=s['city'],state_code=s['state'],
                longitude=s['longitude'],latitude=s['latitude'],business_name=s['hints'][0],applied_on='2001-01-01'),
            parent=dict(id=b['parentRecord']['id'],source_record_id=b['parentRecord']['recordId'],
                source_id=345,raw_hash=b['parentRecord']['rawHash'],address=s['streetAddress'],unit=s['unit']))
        scope=dict(projectRef=PROJECT_REF,organization=ORGANIZATION,count=1,leads=[row])
        self.assertEqual(site_from_scope(m,{'rows':[{'scope':scope}]}),s)
        for mutate in (lambda x:x['lead'].update(unit='Unit 2'),lambda x:x['lead'].update(address='200 Fictional'),
                       lambda x:x['parent'].update(raw_hash='sha256:'+'a'*64),
                       lambda x:x['lead'].update(region_id=4),lambda x:x['parent'].update(id=11)):
            altered=deepcopy(scope)
            mutate(altered['leads'][0])
            self.assertEqual(site_from_scope(m,altered),{})
