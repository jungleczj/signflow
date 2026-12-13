"""LA API-field review must never treat inaccessible details as checked."""
import unittest
from discovery_archive_packet import _hash,_json_bytes
from la_application_review import inspect_row,build_plan,render,LA,ENDPOINT,TERMS,ACTOR
from copy import deepcopy

ROW=dict(primary_address='1 EXAMPLE BLVD STE X',permit_nbr='SYNTHETIC',submitted_date='2026-01-01',
         work_desc='Interior tenant improvements for new cafe')
def digest(s):
    return _hash(s.encode())

def fixture():
    source=dict(id=332,source_key=LA,source_version=2,source_kind='APPLICATION',api_endpoint=ENDPOINT,
                permission_url=TERMS,permission_status='PUBLIC_READ',routes=[[11,'DISCOVER']],
                config_hash=digest('config'),sample_readable=True,status='VERIFIED')
    entry=dict(lead=1,parent=2,source_id=332,region_id=11,applied_on=ROW['submitted_date'],
               observed_at='2026-01-02T00:00:00Z',record_key=digest(ROW['permit_nbr']),
               location_key=digest(ROW['primary_address']),unit_key=digest('X'),
               raw_hash=_hash(_json_bytes([ROW])),canonical_hash=_hash(_json_bytes(ROW)),
               format='HTTP_RESPONSE_BODY_BASE64_V1',permission_status='PUBLIC_READ',
               bytes_valid=True,attempts=0)
    return dict(sources=[source],parents=[entry],observed_at='2026-01-03T00:00:00Z')

class LAApplicationReview(unittest.TestCase):
    def test_review_distinguishes_published_columns_from_unread_detail(self):
        item=inspect_row(fixture()['parents'][0],_json_bytes([ROW]))
        self.assertEqual(item['selector'],'$[0].work_desc')
        self.assertEqual(item['outcome'],'NOT_FOUND')
        self.assertFalse(item['sourceExhausted'])
        self.assertFalse(item['externalEligible'])
        self.assertFalse(item['confidenceCalculated'])
        self.assertEqual([item[k] for k in ('detail','contacts','attachments')],['NOT_RUN']*3)

    def test_legacy_and_embedded_unit(self):
        entry=fixture()['parents'][0]
        entry.update(format='http-response-bytes-base64-v1',source_id=326,canonical_hash=None)
        self.assertEqual(inspect_row(entry,_json_bytes([ROW]))['outcome'],'NOT_FOUND')
        entry.update(unit_key=None)
        self.assertEqual(inspect_row(entry,_json_bytes([ROW]))['outcome'],'NOT_FOUND')

    def test_hash_selector_fields_and_location_must_bind(self):
        for k,v in (('raw_hash','bad'),('canonical_hash','bad'),('location_key','bad'),('unit_key','bad'),
                    ('record_key','bad'),('applied_on','2026-01-02'),('format','unknown'),('permission_status','DENIED'),
                    ('bytes_valid',False),('region_id',123)):
            with self.assertRaises(ValueError,msg=k):
                inspect_row(dict(fixture()['parents'][0],**{k:v}),_json_bytes([ROW]))
        for rows in ([ROW,ROW],[dict(ROW,applicant='new field')],[dict(ROW,work_desc='')]):
            body=_json_bytes(rows)
            entry=dict(fixture()['parents'][0],raw_hash=_hash(body),canonical_hash=_hash(_json_bytes(rows[0])))
            with self.assertRaises(ValueError):inspect_row(entry,body)

    def test_possible_contacts_and_role_text_do_not_emit_negatives(self):
        for mention in ('Call (000) 555-0000','test@example.invalid','tel: 555-0000','Contact person listed',
                        'OWNER: TEST','contractor name','https://example.invalid/contact','0005550000'):
            row=dict(ROW,work_desc=mention)
            entry=dict(fixture()['parents'][0],raw_hash=_hash(_json_bytes([row])),canonical_hash=_hash(_json_bytes(row)))
            self.assertEqual(inspect_row(entry,_json_bytes([row]))['outcome'],'REVIEW_REQUIRED')

    def test_source_denial_newer_version_and_missing_grant_stop(self):
        scope=fixture()
        pages={scope['parents'][0]['raw_hash']:_json_bytes([ROW])}
        for change in ({'sample_readable':False},{'permission_status':'REVIEW_REQUIRED'},{'status':'PAUSED'},
                       {'routes':[]},{'api_endpoint':TERMS},{'source_kind':'ISSUED_PERMIT'}):
            data=deepcopy(scope)
            data['sources'][0].update(change)
            with self.assertRaises(ValueError):build_plan(data,pages)
        data=deepcopy(scope)
        data['sources'].append(dict(scope['sources'][0],id=999,source_version=3))
        with self.assertRaises(ValueError):build_plan(data,pages)

    def test_idempotent_scoped_insert_with_no_values_or_automatic_fallback(self):
        scope=fixture()
        pages={scope['parents'][0]['raw_hash']:_json_bytes([ROW])}
        sql=render(scope,pages)
        self.assertIn('on conflict(search_key) do nothing',sql)
        self.assertIn('set local role service_role;',sql)
        self.assertIn(ACTOR,sql)
        self.assertNotIn(ROW['primary_address'],sql)
        self.assertNotIn('insert into private.discovery_contact_candidates',sql)
        self.assertNotIn('update private.',sql)
        self.assertEqual(sql,render(scope,pages))
        self.assertEqual(build_plan(scope,{})['items'],[])
        scope['parents'][0].update(attempts=1)
        self.assertEqual(len(build_plan(scope,pages)['items']),1)
        scope['parents'][0].update(reviewed=True)
        self.assertEqual(build_plan(scope,pages)['items'],[])

    def test_local_permit_reference_and_standalone_at_sign_are_not_phone_or_email(self):
        for text in ('New tenant @ 000000 EXAMPLE ST','See existing filing (00000-11111-22222)'):
            row=dict(ROW,work_desc=text)
            entry=dict(fixture()['parents'][0],raw_hash=_hash(_json_bytes([row])),canonical_hash=_hash(_json_bytes(row)))
            self.assertEqual(inspect_row(entry,_json_bytes([row]))['outcome'],'NOT_FOUND')
        for text in ('contact@example.invalid @ 000000 EXAMPLE ST',
                     'Existing filing (00000-11111-22222) 000-555-0000', 'x@000000.example.invalid'):
            row=dict(ROW,work_desc=text)
            entry=dict(fixture()['parents'][0],raw_hash=_hash(_json_bytes([row])),canonical_hash=_hash(_json_bytes(row)))
            self.assertEqual(inspect_row(entry,_json_bytes([row]))['outcome'],'REVIEW_REQUIRED')
