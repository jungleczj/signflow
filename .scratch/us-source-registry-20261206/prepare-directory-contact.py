"""Archive one reviewed public directory snapshot; never print contact values."""
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent
PRIVATE = ROOT / 'private/discovery-contact-review-20261205/recheck-20261206'
build = runpy.run_path(str(ROOT / 'scripts/contacts/build-discovery-archive.py'))
insert, record, sid, literal, sql = (build[x] for x in ['insert', 'record', 'source_id', 'literal', 'SQL'])
build['insert'].__globals__['ACTOR'] = 'system:reviewed-public-discovery:20261206'
meta = json.loads((PRIVATE / 'roadtrippers-check.local.json').read_text())
raw_path = Path(meta['rawPath'])
raw = raw_path.read_bytes()
assert meta['raw_hash'] == 'sha256:' + hashlib.sha256(raw).hexdigest()
assert meta['phoneMatches'] and meta['brandDomainMatches'] and meta['existingTruckAddressMatches']
assert len(re.findall(rb'href=["\']tel:', raw, re.I)) == 1
observed = datetime.fromtimestamp(raw_path.stat().st_mtime, timezone.utc).isoformat()
key = 'contact:roadtrippers'
url = meta['source_url']
assert url == 'https://maps.roadtrippers.com/us/austin-tx/food-drink/muse-coffee-truck'
insert('source_catalog', {
    'source_key': key, 'source_version': 1, 'source_kind': 'CONTACT',
    'provider_platform': 'YELP', 'channel_key': 'yelp',
    'name': 'Roadtrippers business listing powered by Yelp',
    'source_url': 'https://maps.roadtrippers.com/',
    'access_method': 'Bounded public exact merchant listing read; robots checked; no login or bypass',
    'publication_stage': 'PUBLIC_BUSINESS_DIRECTORY', 'verification': 'SAMPLE_READ',
    'status': 'VERIFIED', 'permission_status': 'PUBLIC_READ',
    'permission_url': 'https://maps.roadtrippers.com/robots.txt',
    'sample_readable': True, 'early_lead_ready': False, 'checked_at': observed,
    'limitations': 'Yelp-derived listing is one independent family, not an extra source alongside Yelp/Yahoo mirrors. Current truck location is linked to the future store by original interview and TDLR. No reachability, purchase authority or supplier-choice claim.',
})
insert('region_source_routes', {'purpose': 'CONTACT', 'priority': 50, 'coverage_scope': 'Reviewed merchant listing only; not general Austin coverage'},
       {'region_id': build['region_id']('US:TX:CITY:AUSTIN'), 'source_id': sid(key)})
evidence = record(key, 'muse-coffee-truck', url, raw, observed_at=observed, city='Austin', state_code='TX')
candidate_key = 'US:TX:AUSTIN:13803182:TABS:TENANT:PHONE'
candidate = '(select id from private.discovery_contact_candidates where candidate_key=' + literal(candidate_key) + ')'
lead = "(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13803182')"
# The raw directory has exactly one tel link. Compare its digits with the stored
# government phone inside the database; neither value is exported or logged.
sql.append("""do $$
declare v_body text; v_tel text[]; v_phone text;
begin
 select convert_from(decode(r.raw_payload->>'body','base64'),'UTF8') into strict v_body
 from private.discovery_records r where r.id=""" + evidence + ";\n" + """
 v_tel:=regexp_match(v_body, 'href=["'']tel:([^"'']+)', 'i');
 select c.contact_value into strict v_phone from private.discovery_contact_candidates c
 join private.discovery_records original on original.id=c.identity_record_id
 join private.discovery_source_catalog s on s.id=original.source_id
 where c.candidate_key=""" + literal(candidate_key) + """ and c.candidate_kind='PERSON'
 and c.channel='PHONE' and c.role_label ~* 'TENANT' and c.identity_status='VERIFIED'
 and c.permission_status='PUBLIC_BUSINESS' and s.source_key='contact:tdlr-tenant'
 and original.source_record_id='TABS2027003554';
 if v_tel is null or right(regexp_replace(v_tel[1],'[^0-9]','','g'),10)
    <>right(regexp_replace(v_phone,'[^0-9]','','g'),10)
    or position('brewedatmuse.com' in lower(v_body))=0
    or position('5201' in v_body)=0 then
  raise exception 'DIRECTORY_PHONE_BRAND_OR_LOCATION_CROSS_CHECK_FAILED';
 end if;
 if exists(select 1 from private.discovery_contact_evidence where candidate_id=""" + candidate + """ and claim_type='CONFLICT') then
  raise exception 'CONTACT_HAS_UNRESOLVED_CONFLICT';
 end if;
end; $$;""")
insert('contact_evidence', {
    'claim_type': 'CONTACT_VALUE', 'first_party': False,
    'independence_key': 'YELP:MERCHANT-LISTING:MUSE-COFFEE-TRUCK',
    'rationale': 'The single public business phone link exactly matches the original TDLR TENANT phone. Listing links the same merchant website; original interview links this operating truck to the new store. Yelp mirrors count once. Not proof of personal direct line, reachability, supplier availability or sign purchase authority.',
}, {'candidate_id': candidate, 'record_id': evidence})
insert('contact_searches', {
    'search_key': '20261206:13803182:roadtrippers:review-v1', 'outcome': 'FOUND',
    'checked_at': observed, 'result_count': 1,
    'notes': 'Source eligibility manually reviewed: public business phone cross-checked with original government tenant, independent interview and merchant website. No suppressed flag cleared, no outreach consent or authority inferred; organization suppression is checked at every member read.',
}, {'lead_id': lead, 'source_id': sid(key), 'evidence_record_id': evidence})
sql.append("update private.discovery_contact_candidates set confidence_level='VERIFIED_IDENTITY_CHANNEL', suppression_status='CLEAR', actor_key='system:reviewed-public-discovery:20261206' where candidate_key=" + literal(candidate_key) + " and identity_status='VERIFIED' and permission_status='PUBLIC_BUSINESS' and suppression_status='UNASSESSED' and not exists(select 1 from private.discovery_contact_evidence e where e.candidate_id=private.discovery_contact_candidates.id and e.claim_type='CONFLICT');")
insert('contact_searches', {'search_key': '20261206:13812621:catalog:roadtrippers', 'outcome': 'NOT_RUN', 'notes': 'No operator identity for the new restaurant yet; do not search and bind a co-located old merchant.'},
       {'lead_id': "(select id from private.discovery_leads where lead_key='US:TX:AUSTIN:PR:13812621')", 'source_id': sid(key)})
sql.append('commit;')
out = PRIVATE / 'directory-contact-import.local.sql'
out.write_text('\n'.join(sql)+'\n'); os.chmod(out, 0o600)
(WORK / 'directory-contact-manifest.json').write_text(json.dumps({
    'scope': 'ONE_EXACT_CANDIDATE_AND_TWO_EXACT_LEAD_KEYS',
    'newIndependentContactFamilies': 1, 'firstPartyClaim': False,
    'governmentPhoneMatchedBeforePromotion': True, 'outreachOrTenantWrites': 0,
    'observedAt': observed, 'rawHash': meta['raw_hash'],
    'sql_sha256': hashlib.sha256(out.read_bytes()).hexdigest(),
}, indent=2))
print(json.dumps({'publicDirectorySnapshots': 1, 'candidateUpdatesAtMost': 1, 'outreachOrTenantWrites': 0}))
