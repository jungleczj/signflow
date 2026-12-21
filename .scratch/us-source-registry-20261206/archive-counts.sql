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

commit;
