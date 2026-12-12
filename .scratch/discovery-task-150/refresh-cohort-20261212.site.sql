-- Single version, one region. Read-only Austin history for site identity, never an application or contact feed.
begin isolation level serializable;
set local lock_timeout='5s';
set local statement_timeout='25s';
set local timezone='UTC';
do $site$
declare
 src private.discovery_source_catalog%rowtype;
 ref private.discovery_source_catalog%rowtype;
 actor constant text := 'system:task150:austin-parcel-validation:20261212';
 policy constant text := 'https://data.austintexas.gov/d/3syk-w9eu';
 cfg jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('TX-AUSTIN-ISSUED-CONSTRUCTION',0));
 select * into strict src from private.discovery_source_catalog where id=98;
 if src.source_key<>'TX-AUSTIN-ISSUED-CONSTRUCTION' or src.source_version<>1 or src.status<>'VERIFIED'
  or src.source_kind<>'ISSUED_PERMIT' or src.permission_status<>'REVIEW_REQUIRED' or src.permission_url is not null
  or src.api_endpoint is distinct from 'https://data.austintexas.gov/resource/3syk-w9eu.json' or src.source_url<>policy
  or not src.sample_readable or src.verification<>'SAMPLE_READ' or src.early_lead_ready
  or encode(sha256(convert_to(src.configuration::text,'UTF8')),'hex')<>'fe7520dc69d9247b3e8b14132fe47275aedeba93ec3d61d67b4d0b7717788d88'
  or exists(select 1 from private.discovery_source_catalog z where z.source_key=src.source_key and z.source_version>2)
  or exists(select 1 from private.discovery_field_mappings where source_id=98)
  or (select count(*) from private.discovery_region_source_routes where source_id=98)<>1
 then raise exception 'SITE_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes t join private.discovery_regions g on g.id=t.region_id
 where g.region_key='US:TX:CITY:AUSTIN' and t.source_id=98 and t.region_id=87 and t.purpose='DIRECTORY' for share;
 if not found then raise exception 'SITE_REGION_DRIFT'; end if;
 cfg:=src.configuration||jsonb_build_object('siteRule','austin-pr-parcel-site-v1',
    'idempotencyKey','task150:austin-pr-parcel-site-v1:98:2','organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
    'autoRefresh',false,'contactUse',false,'applicationUse',false,
    'metadataHash','sha256:2917b04f8f2facb4f0b3c0766eaf19d380f1c91c0ec9c053c7c6818b3e56784f',
    'metadataLicenseId','USGOV_WORKS','sampleHash','sha256:b85ce8788e595da57f77e1dae8c7b7b31c58ad3eb78d3c4027aabfae3cda2480',
    'termsUrl','https://data.austintexas.gov/stories/s/ranj-cccq',
    'siteOnlyFields','tcad_id,original_address1,original_city,original_state,latitude,longitude',
    'publicReadBasis','Official Austin metadata licenseId USGOV_WORKS and ordinary anonymous sample. Address verification only. No claim about copyright, identity, purchase authority or contact consent.');
 if not exists(select 1 from private.discovery_source_catalog where source_key=src.source_key and source_version=2) then
   insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,
    source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,
    permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
   values(src.source_key,2,src.source_kind,src.channel_key,src.provider_platform,src.name,src.source_url,src.api_endpoint,
    src.access_method,src.publication_stage,src.update_frequency,src.verification,'VERIFIED','PUBLIC_READ',policy,true,false,
    'Only for matching full Austin address and TCAD parcel. No tenant, applicant, or new application signal.',cfg,statement_timestamp(),actor)
   returning * into ref;
   insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key)
   values (87,ref.id,'IDENTITY',20,'Austin site identity only. Historical issued permits do not identify the tenant.',actor);
 end if;
 select * into strict ref from private.discovery_source_catalog where source_key=src.source_key and source_version=2;
 if ref.configuration is distinct from cfg or ref.actor_key<>actor or ref.status<>'VERIFIED'
 or ref.permission_status<>'PUBLIC_READ' or ref.permission_url is distinct from policy or ref.early_lead_ready
 or ref.source_kind<>src.source_kind or ref.api_endpoint is distinct from src.api_endpoint
 or (select count(*) from private.discovery_region_source_routes where source_id=ref.id)<>1
 or not exists(select 1 from private.discovery_region_source_routes where source_id=ref.id and region_id=87
    and purpose='IDENTITY' and actor_key=actor)
 then raise exception 'SITE_VERSION_DRIFT'; end if;
end;
$site$;
select s.id, s.source_version, s.status,s.permission_status, s.early_lead_ready, r.purpose,r.region_id,
 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') configuration_hash
from private.discovery_source_catalog s join private.discovery_region_source_routes r on r.source_id=s.id
where s.source_key='TX-AUSTIN-ISSUED-CONSTRUCTION' and s.source_version=2;
commit;
