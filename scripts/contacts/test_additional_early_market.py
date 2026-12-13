"""Synthetic routing and record integrity tests. No personal values."""
from datetime import date
import json
import unittest

from additional_early_market import aggregate, parse_queue, verify_registry, changes, ScanError, GUIDE

HEADER = """DevHub Permit Request Queue  Page 1 of 1
As of
12/11/2026 06:45 AM
Processing Order     Submittal Date     Intake Number      Address      Request #
"""
ROW = "1   11-13-2026 16:12:43 PM    26-000001-TEST   999 FIXTURE ST   0000001"
FOOTER = "Generated 12/11/2026 06:45 AM Pacific Time"
THROUGH = date(2026,12,13)


def page(row=ROW):
    return HEADER + row + '\n' + FOOTER + '\n\f'


class QueueReview(unittest.TestCase):
    def test_unknown_project_type_and_no_citywide_claim(self):
        queue = parse_queue(page())
        report = aggregate(queue, THROUGH)
        self.assertEqual(report['queueRows'], 1)
        self.assertEqual(report['withinWindow'], 1)
        self.assertEqual(report['unresolvedUse'], 1)
        self.assertIsNone(report['qualifiedStorefronts'])
        self.assertEqual(report['contactStatus'], 'NOT_RUN')
        self.assertNotIn('FIXTURE',json.dumps(report))
        self.assertNotIn('TEST',json.dumps(report))

    def test_date_window_uses_actual_submittal_day_not_report_generation(self):
        queue = parse_queue(page(ROW.replace('11-13','11-12')))
        self.assertEqual(aggregate(queue, THROUGH)['withinWindow'], 0)
        self.assertEqual(aggregate(parse_queue(page()), date(2026,11,13))['withinWindow'], 0)

    def test_incomplete_or_duplicate_or_unrecognised_rows_fail_closed(self):
        for body in (page().replace('1 of 1','1 of 2'), page(ROW+'\n2'+ROW[1:]),
                     page(ROW+'\nunrecognized-line'), page(ROW.replace('11-13','12-13')),
                     page(ROW.replace('0000001','---')), page().replace('Submittal Date','Issue Date')):
            with self.subTest(body=body), self.assertRaises(ScanError):parse_queue(body)

    def test_only_observed_address_wraps_are_preserved(self):
        q = parse_queue(page(ROW+'\n'+' '*66+'TEST'))
        self.assertEqual(q['entries'][0]['address'],'999 FIXTURE ST TEST')

    def test_snapshot_comparison_uses_intake_not_position_or_address(self):
        before = parse_queue(page(ROW+'\n2'+ROW[1:].replace('000001-TEST','000003-TEST')))
        first = ROW.replace('000001-TEST','000002-TEST')
        moved = '2'+ROW[1:].replace('999','998')
        after = parse_queue(page(first+'\n'+moved).replace('12/11/', '12/12/'))
        delta = changes(before,after)
        self.assertEqual((delta['firstObserved'],delta['stillPresent'],delta['noLongerListed']), (1,1,1))
        self.assertEqual(delta['changedFields'], {'address':1,'requestNumber':0,'submitted':0})
        self.assertNotIn('TEST',json.dumps(delta))
        with self.assertRaises(ScanError):changes(after,before)

    def test_decoupled_guide_never_activates_or_uses_portlandmaps(self):
        source = dict(key='OR-PORTLAND-PERMIT-REPORTS',id=84,version=1,status='VERIFIED',
                      kind='APPLICATION',configuration={'evidence_url':GUIDE})
        db = dict(regions=[dict(key='US:OR:CITY:PORTLAND',id=75)],sources=[source],
                  routes=[dict(regionId=75,sourceId=84,purpose='DISCOVER')])
        verify_registry(db)
        for replacement in [dict(status='PAUSED'),dict(id=85),dict(configuration={'evidence_url':GUIDE+'/other'})]:
            with self.subTest(replacement=replacement), self.assertRaises(ScanError):
                verify_registry({**db,'sources':[source,{**source,'version':2,**replacement}]})
