-- New immutable config version; do not mutate original discovered URL.
begin;
insert into private.discovery_source_catalog (
  source_key,source_version,source_kind,channel_key,provider_platform,name,
  source_url,access_method,publication_stage,verification,status,
  permission_status,sample_readable,early_lead_ready,limitations,checked_at,actor_key
)
select source_key,2,source_kind,channel_key,provider_platform,name,
  'https://countyclerk.traviscountytx.gov/departments/recording/dbas/',
  'Official county DBA guidance; linked public index requires separate record-level verification.',
  publication_stage,'VERIFIED_CONTENT','VERIFIED','REVIEW_REQUIRED',false,false,
  'Official guidance read: county no longer files incorporated assumed names since 2019-09-01; those go to Texas SOS. No merchant identity match from this directory page.',
  now(),'system:reviewed-public-discovery:20261205'
from private.discovery_source_catalog
where source_key='contact:travis-dba' and source_version=1
on conflict (source_key,source_version) do nothing;
insert into private.discovery_region_source_routes (region_id,source_id,purpose,priority,coverage_scope,actor_key)
select r.id,s.id,'IDENTITY',10,'Austin/Travis county non-incorporated DBA research; record search not completed.',
  'system:reviewed-public-discovery:20261205'
from private.discovery_regions r cross join private.discovery_source_catalog s
where r.region_key='US:TX:CITY:AUSTIN' and s.source_key='contact:travis-dba' and s.source_version=2
on conflict (region_id,source_id,purpose) do nothing;
commit;
