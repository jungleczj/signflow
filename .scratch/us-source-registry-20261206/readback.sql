begin read only;
set local statement_timeout='15s';
with latest_sources as (
  select distinct on(source_key) * from private.discovery_source_catalog
  order by source_key,source_version desc
), local_verification as (
  select r.state_code, bool_or(s.verification in ('VERIFIED_CONTENT','SAMPLE_READ')) as has_verified_representative
  from private.discovery_regions r
  join private.discovery_region_source_routes q on q.region_id=r.id
  join private.discovery_source_catalog old on old.id=q.source_id
  join latest_sources s on s.source_key=old.source_key
  where r.region_type in ('CITY','COUNTY') and s.channel_key is null
  group by r.state_code
)
select jsonb_build_object(
  'state_jurisdictions',(select count(*) from private.discovery_regions where region_type='STATE'),
  'states_with_representative_entry',(select count(*) from local_verification),
  'states_with_representative_content_verified',(select count(*) from local_verification where has_verified_representative),
  'logical_permit_sources',(select count(*) from latest_sources where channel_key is null),
  'logical_contact_source_paths',(select count(*) from latest_sources where channel_key is not null),
  'configuration_versions',(select count(*) from private.discovery_source_catalog),
  'auto_active_sources',(select count(*) from latest_sources where status='ACTIVE'),
  'leads',(select count(*) from private.discovery_leads),
  'candidates',(select count(*) from private.discovery_contact_candidates),
  'contact_evidence_links',(select count(*) from private.discovery_contact_evidence),
  'raw_records',(select count(*) from private.discovery_records),
  'raw_hashes_valid',(select bool_and(raw_hash='sha256:'||encode(sha256(decode(raw_payload->>'body','base64')),'hex')) from private.discovery_records),
  'new_business_email_candidates',(select count(*) from private.discovery_contact_candidates where candidate_key='US:TX:AUSTIN:13803182:WEBSITE:BRAND_EMAIL' and candidate_kind='BUSINESS_CHANNEL' and identity_status='CANDIDATE' and buyer_authority='UNKNOWN'),
  'supplier_still_unknown',(select bool_and(supplier_selection='UNKNOWN') from private.discovery_leads where lead_key in ('US:TX:AUSTIN:PR:13812621','US:TX:AUSTIN:PR:13803182'))
) as archive_readback;

with evidence as (
 select e.candidate_id,e.claim_type,e.independence_key,
   min(lower(btrim(s.provider_platform))||'|'||lower(btrim(coalesce(s.channel_key,s.source_kind)))) as family
 from private.discovery_contact_evidence e
 join private.discovery_records r on r.id=e.record_id
 join private.discovery_source_catalog s on s.id=r.source_id
 where e.claim_type in ('IDENTITY','CONTACT_VALUE','ROLE')
 group by e.candidate_id,e.claim_type,e.independence_key
), metrics as (
 select c.id,c.candidate_kind,
 count(distinct e.family) filter(where e.claim_type='IDENTITY')::int as identity_channels,
 count(distinct e.family) filter(where e.claim_type='CONTACT_VALUE')::int as contact_channels,
 count(distinct e.family) filter(where e.claim_type='ROLE')::int as role_channels,
 exists(select 1 from private.discovery_contact_evidence f where f.candidate_id=c.id and f.claim_type='CONTACT_VALUE' and f.first_party) as has_first_party_contact
 from private.discovery_contact_candidates c left join evidence e on e.candidate_id=c.id
 join private.discovery_leads l on l.id=c.lead_id
 where l.lead_key='US:TX:AUSTIN:PR:13803182'
 group by c.id
)
select candidate_kind,identity_channels,contact_channels,role_channels,has_first_party_contact,
  20*least(identity_channels,2)+20*least(contact_channels,2)+10*least(role_channels,1)+case when has_first_party_contact then 10 else 0 end as diagnostic_score_not_probability,
  (identity_channels>=2 and contact_channels>=2 and has_first_party_contact) as meets_evidence_gate
from metrics order by diagnostic_score_not_probability desc;
commit;
