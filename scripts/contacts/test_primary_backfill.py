from datetime import datetime, timezone
from hashlib import sha256
from unittest import TestCase

from primary_backfill import process_primary_document

BODY = b'<table><tr><td>Project Number</td><td>F-123</td></tr><tr><td>Address</td><td>100 Fictional St</td></tr><tr><td>Contact Type</td><td>GC</td></tr><tr><td>Contact Name</td><td>Fixture Builder</td></tr><tr><td>Contact Phone Number</td><td>2125550140</td></tr></table>'


def job(**patch):
    result={'leadId':1,'regionKey':'US:ND:CITY:FARGO','applicationRecordId':'2612-9999-NEWC',
            'sourceKey':'us-nd-fargo-commercial-plan-reviews','sourceVersion':3,
            'kind':'FARGO_PERMIT','url':'https://permits.fargond.gov/PrmtView.aspx?ref=F-123',
            'rawHash':'sha256:'+sha256(BODY).hexdigest(),'observedAt':'2026-12-08T08:00:00Z',
            'recordNeedle':'F-123','addressNeedle':'100 Fictional St',
            'surfaces':{'DETAIL':'READ','CONTACTS':'READ','ATTACHMENTS':'NO_VISIBLE_LINKS'}}
    return {**result,**patch}


class PrimaryBackfillTest(TestCase):
    def test_original_phone_is_direct_while_only_missing_email_requires_external_lookup(self):
        r=process_primary_document(job(),BODY)
        self.assertEqual(r['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(r['contacts'][0]['verificationMethod'],'PRIMARY_APPLICATION_RECORD')
        self.assertEqual(r['contacts'][0]['role'],'CONTRACTOR')
        self.assertEqual(r['contacts'][0]['buyerAuthority'],'UNKNOWN')
        self.assertEqual(r['contacts'][0]['contactValue'],'2125550140')
        self.assertEqual(r['contacts'][0]['fieldSelector'],'table[0] td:Contact Phone Number')
        self.assertTrue(r['needsExternalLookup'])
        self.assertEqual(r['missingFields'],['email'])
        self.assertFalse(r['archiveCommitted'])
        self.assertNotIn('score',str(r))

    def test_external_lookup_targets_only_the_channel_missing_from_complete_primary(self):
        email_row=b'<tr><td>Contact Email</td><td>fixture-builder@example.invalid</td></tr>'
        phone_row=b'<tr><td>Contact Phone Number</td><td>2125550140</td></tr>'
        for body,missing,channels in (
                (BODY.replace(phone_row,email_row),['phone'],['EMAIL']),
                (BODY.replace(b'</table>',email_row+b'</table>'),[],['PHONE','EMAIL'])):
            with self.subTest(missing=missing):
                r=process_primary_document(job(rawHash='sha256:'+sha256(body).hexdigest()),body)
                self.assertEqual(r['missingFields'],missing)
                self.assertEqual(r['needsExternalLookup'],bool(missing))
                self.assertEqual([c['channel'] for c in r['contacts']],channels)
                self.assertTrue(all(c['verificationMethod']=='PRIMARY_APPLICATION_RECORD' for c in r['contacts']))

    def test_unchecked_or_restricted_surfaces_do_not_claim_missing_fields(self):
        for surface in ('DETAIL','CONTACTS','ATTACHMENTS'):
            for status in ('NOT_RUN','UNAVAILABLE','NOT_ALLOWED'):
                with self.subTest(surface=surface,status=status):
                    surfaces={**job()['surfaces'],surface:status}
                    r=process_primary_document(job(surfaces=surfaces),BODY)
                    self.assertEqual(r['surfaceStatus'],'INCOMPLETE')
                    self.assertEqual(r['missingFields'],[])
                    self.assertFalse(r['needsExternalLookup'])
                    self.assertEqual(r['contacts'][0]['contactValue'],'2125550140')

    def test_raw_hash_record_address_and_unread_surface_stop_false_absence(self):
        for patch,reason in [({'rawHash':'sha256:'+'0'*64},'PRIMARY_RAW_HASH_MISMATCH'),
                             ({'recordNeedle':'OTHER'},'PRIMARY_RECORD_BINDING_MISMATCH'),
                             ({'addressNeedle':'200 Another St'},'PRIMARY_ADDRESS_BINDING_MISMATCH')]:
            with self.subTest(reason=reason),self.assertRaisesRegex(ValueError,reason):
                process_primary_document(job(**patch),BODY)
        r=process_primary_document(job(surfaces={'DETAIL':'READ','CONTACTS':'NOT_RUN','ATTACHMENTS':'NOT_RUN'}),BODY)
        self.assertEqual(r['surfaceStatus'],'INCOMPLETE')
        self.assertFalse(r['needsExternalLookup'])

    def test_repeat_skips_only_committed_exact_same_source_version_bytes_and_rule(self):
        r=process_primary_document(job(),BODY)
        receipt={'fingerprint':r['fingerprint'],'archiveCommitted':True}
        self.assertEqual(process_primary_document(job(),BODY,receipt=receipt)['outcome'],'UNCHANGED_ARCHIVED')
        self.assertEqual(process_primary_document(job(),BODY,receipt={**receipt,'archiveCommitted':False})['outcome'],'READY_TO_ARCHIVE')
        self.assertEqual(process_primary_document(job(sourceVersion=4),BODY,receipt=receipt)['outcome'],'READY_TO_ARCHIVE')

    def test_committed_original_does_not_hide_missing_channel_or_repeat_archive_commands(self):
        r=process_primary_document(job(),BODY)
        repeated=process_primary_document(job(),BODY,receipt={'fingerprint':r['fingerprint'],'archiveCommitted':True})
        self.assertEqual(repeated['outcome'],'UNCHANGED_ARCHIVED')
        self.assertTrue(repeated['archiveCommitted'])
        self.assertEqual(repeated.get('surfaceStatus'),'COMPLETE_VISIBLE_SURFACES')
        self.assertEqual(repeated.get('missingFields'),['email'])
        self.assertTrue(repeated['needsExternalLookup'])
        self.assertNotIn('contacts',repeated)

    def test_missing_original_value_enables_fallback_only_after_all_surfaces_checked(self):
        body=b'<main>F-123 100 Fictional St</main>'
        j=job(rawHash='sha256:'+sha256(body).hexdigest())
        complete=process_primary_document(j,body)
        self.assertTrue(complete['needsExternalLookup'])
        self.assertEqual(complete['missingFields'],['phone','email'])
        r=process_primary_document({**j,'surfaces':{'DETAIL':'READ','CONTACTS':'UNAVAILABLE','ATTACHMENTS':'NOT_RUN'}},body)
        self.assertFalse(r['needsExternalLookup'])
        self.assertEqual(r['missingFields'],[])
        self.assertEqual(r['outcome'],'PRIMARY_REVIEW_PENDING')

    def test_linked_unread_attachment_prevents_claiming_complete(self):
        body=BODY+b'<a href="/Documents/permit.pdf">Attachment</a>'
        r=process_primary_document(job(rawHash='sha256:'+sha256(body).hexdigest()),body)
        self.assertEqual(r['surfaceStatus'],'INCOMPLETE')
        self.assertEqual(len(r['pendingAttachments']),1)
        self.assertEqual(r['missingFields'],[])
        self.assertFalse(r['needsExternalLookup'])
        repeated=process_primary_document(job(rawHash='sha256:'+sha256(body).hexdigest()),body,
            receipt={'fingerprint':r['fingerprint'],'archiveCommitted':True})
        self.assertEqual(repeated.get('surfaceStatus'),'INCOMPLETE')
        self.assertEqual(repeated.get('pendingAttachments'),r['pendingAttachments'])
        self.assertEqual(repeated.get('missingFields'),[])
        self.assertFalse(repeated['needsExternalLookup'])

    def test_unsafe_job_and_non_utc_observation_refused(self):
        for patch in ({'sourceVersion':True},{'leadId':None},{'observedAt':'2026-12-08T08:00:00'},
                      {'sourceKey':''},{'surfaces':{'DETAIL':'MADE_UP'}}):
            with self.subTest(patch=patch),self.assertRaises(ValueError):
                process_primary_document(job(**patch),BODY)
