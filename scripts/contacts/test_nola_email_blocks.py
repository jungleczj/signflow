"""Synthetic drawing blocks. No archived contact literals are used here."""
from unittest import TestCase

from nola_email_blocks import drawing_fields


CIVIL = [(150, 50, 'CONSULTANTS, LLC'), (160, 95, '202-555-0110'),
         (150, 130, 'PROFESSIONAL SERVICES'), (150, 145, 'civil@example.invalid')]
PAIR = [(230, 510, '(P) 202-555-0111'), (230, 530, '(E) mail@example.invalid')]


class DrawingFieldTests(TestCase):
    def test_repeated_panels_are_one_field_each_with_all_locations(self):
        fields = drawing_fields([CIVIL, PAIR, PAIR, CIVIL], '202.555.0110')
        self.assertEqual([(r['role'], r['channel'], r['pages']) for r in fields], [
            ('CIVIL/STRUCTURAL', 'EMAIL', [1, 4]),
            ('TITLE BLOCK (P)', 'PHONE', [2, 3]),
            ('TITLE BLOCK (E)', 'EMAIL', [2, 3]),
        ])
        self.assertEqual(fields[2]['selector'], 'pdf:page=2#x=230:y=530')
        self.assertEqual(fields[2]['contactValue'], 'mail@example.invalid')
        self.assertTrue(all(r['method'] == 'PRIMARY_APPLICATION_RECORD' for r in fields))

    def test_unrelated_email_never_inherits_a_professional_role(self):
        for page in (CIVIL[1:], CIVIL[:2]+CIVIL[3:], [CIVIL[-1]], PAIR[1:],
                     [(10, 510, PAIR[0][2]), PAIR[1]], PAIR + [PAIR[0]],
                     [*PAIR, (2, 43, 'help@example.invalid')]):
            with self.assertRaisesRegex(ValueError, 'UNBOUND'):
                drawing_fields([page], '202-555-0110')

    def test_other_cover_phone_and_conflicting_repetitions_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'UNBOUND'):
            drawing_fields([CIVIL], '202-555-0119')
        with self.assertRaisesRegex(ValueError, 'CONFLICT'):
            drawing_fields([PAIR, [PAIR[0], (230, 530, '(E) other@example.invalid')]], '202-555-0110')

    def test_no_email_hits_does_not_invent_a_fallback(self):
        self.assertEqual(drawing_fields([[PAIR[0]]], '202-555-0110'), [])
