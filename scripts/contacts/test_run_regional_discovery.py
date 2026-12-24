import base64
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import test_primary_batch_plan as fixtures
from test_primary_batch_plan import digest
from primary_batch_plan import plan_primary_batch, PROJECT_REF, ORGANIZATION
from primary_document_runner import run_primary_documents
from run_regional_discovery import ACTOR, primary_plan, run_regions, new_candidates
from test_discovery_archive_packet import registry, SINCE, THROUGH


class RegionalTest(unittest.TestCase):
    def test_tdlr_rechecks_exact_unit_and_labeled_street_even_if_old_address_in_footer(self):
        reg, target = fixtures.PrimaryBatchPlanTest().tdlr()
        doc = target['publishedDocument']
        body = base64.b64decode(doc['bodyBase64']).replace(b'Fictional St', b'Fictional Street Suite 12')
        doc.update(bodyBase64=base64.b64encode(body).decode(), rawHash=digest(body))
        target['parentRecord'].update(address='100 Fictional St Unit 12', unit='12')
        target.update(addressNeedle='100 Fictional St Unit 12', unitNeedle='12')
        def plan():
            return plan_primary_batch(reg, [target], project_ref=PROJECT_REF, organization=ORGANIZATION, actor=ACTOR)
        binding = plan()['entries'][0]['manifest']['binding']
        self.assertEqual(binding['addressNeedle'], target['parentRecord']['address'])
        def read(data):
            def fetch(url, **kwargs):
                return dict(status=200, body=data, url=url, contentType='text/html', observedAt='2026-10-01T00:00:00Z')
            return run_primary_documents(reg['sources'][1], binding, transport=fetch,
                capture=lambda env: dict(captureCommitted=True,rawHash=digest(env['body'])))
        self.assertEqual(read(body)['surfaces']['DETAIL'], 'READ')
        wrong = body.replace(b'Suite 12', b'Suite 120') + b'<p>100 Fictional Street Suite 12</p>'
        self.assertFalse(read(wrong)['archiveCommands'])
        for other in (b'Suite 120', b'Suite 13', b'', b'Suite 12 B'):
            bad = body.replace(b'Suite 12', other)
            doc.update(bodyBase64=base64.b64encode(bad).decode(), rawHash=digest(bad))
            with self.assertRaisesRegex(ValueError,'DOCUMENT_SITE'):
                plan()

    def test_scope_cannot_drop_leads_or_fake_project(self):
        data = dict(projectRef=PROJECT_REF,organization=ORGANIZATION,leads=[],count=1)
        with self.assertRaisesRegex(ValueError, 'SCOPE'):
            primary_plan(registry(), data, [])
        data.update(count=0,projectRef='other')
        with self.assertRaisesRegex(ValueError, 'SCOPE'):
            primary_plan(registry(), data, [])

    def test_seen_identity_spans_versions_but_not_sources(self):
        leads = [dict(parentSourceKey='A',parent=dict(source_record_id='1',source_id=25))]
        candidates = [dict(recordId='1'),dict(recordId='2')]
        self.assertEqual(new_candidates(leads,'A',candidates),candidates[1:])
        self.assertEqual(new_candidates(leads,'B',candidates),candidates)
        with self.assertRaisesRegex(ValueError,'DUPLICATE'):
            new_candidates(leads,'A',candidates*2)

    def test_region_gaps_and_missing_captures_never_count_as_empty(self):
        reg = registry()
        reg['projectRef'] = PROJECT_REF
        reg['regions'][0].update(type='CITY',parentId=4)
        reg['regions'].append(dict(key='US:XX',type='STATE',id=4))
        scope = dict(projectRef=PROJECT_REF,organization=ORGANIZATION,count=0,leads=[])
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            result=run_regions(reg,scope,[],SINCE,THROUGH,root)
            self.assertEqual(len(result['regions']),2)
            self.assertEqual(result['totals']['completeSources'],0)
            self.assertTrue(all(r['candidateCount'] is None for r in result['regions']))
            self.assertFalse(result['allRegionsComplete'])
            self.assertEqual(result['cloudWrites'],0)
            self.assertNotIn('addressNeedle',json.dumps(result))
