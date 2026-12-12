-- Single version, one region. Austin public SB scope only. Never a contact lookup or a reason to exclude a lead.
begin isolation level serializable;
set local lock_timeout='5s';
set local statement_timeout='25s';
set local timezone='UTC';
do $sign$
declare
 src private.discovery_source_catalog%rowtype;
 ref private.discovery_source_catalog%rowtype;
 actor constant text := 'system:task150:austin-sb-review:20261212';
 policy constant text := 'https://data.austintexas.gov/d/8wgz-z8nv';
 cfg jsonb;
begin
 perform pg_advisory_xact_lock(hashtextextended('TX-AUSTIN-SIGN-BANNER',0));
 select * into strict src from private.discovery_source_catalog where id=97;
 if src.source_key<>'TX-AUSTIN-SIGN-BANNER' or src.source_version<>1 or src.status<>'VERIFIED'
  or src.source_kind<>'SIGN_APPLICATION' or src.permission_status<>'REVIEW_REQUIRED' or src.permission_url is not null
  or src.api_endpoint is distinct from 'https://data.austintexas.gov/resource/8wgz-z8nv.json' or src.source_url<>policy
  or not src.sample_readable or src.verification<>'SAMPLE_READ' or src.early_lead_ready
  or encode(sha256(convert_to(src.configuration::text,'UTF8')),'hex')<>'c8ee6b6e358051bcfa04ca6c9b5533a5f0801332686c0489c6754e138e535f40'
  or exists(select 1 from private.discovery_source_catalog z where z.source_key=src.source_key and z.source_version>2)
  or exists(select 1 from private.discovery_field_mappings where source_id=97)
  or (select count(*) from private.discovery_region_source_routes where source_id=97)<>1
 then raise exception 'SB_SOURCE_DRIFT'; end if;
 perform 1 from private.discovery_region_source_routes t join private.discovery_regions g on g.id=t.region_id
 where g.region_key='US:TX:CITY:AUSTIN' and t.source_id=97 and t.region_id=87 and t.purpose='SIGN_EXCLUSION' for share;
 if not found then raise exception 'SB_REGION_DRIFT'; end if;
 cfg:=src.configuration||jsonb_build_object('signRule','austin-sign-parent-site-v1',
    'idempotencyKey','task150:austin-sign-parent-site-v1:97:2','organization','NOT_APPLICABLE_SHARED_PUBLIC_REFERENCE',
    'autoRefresh',false,'contactUse',false,'includePending',true,'includeAllDates',true,'excludeMatched',false,
    'metadataHash','sha256:143a1addf71c57fc1931705fa1faa5b8f1abbb689574ec3503a2f67cddf5434c',
    'metadataLicenseId','USGOV_WORKS','sampleHash','sha256:b03e5d00fb147a9c43c488ec2aca474b06ba91dfe404b5ccb31670a26d18f306',
    'termsUrl','https://data.austintexas.gov/stories/s/ranj-cccq',
    'signOnlyFields','permit_id,permit_parent_id,permit_number,permit_location_name,permit_in_date,permit_status,permit_sub_type,permit_work_type,latitude,longitude',
    'publicReadBasis','Official Austin metadata licenseId USGOV_WORKS and ordinary anonymous sample. Published sign filing status only. No claim about copyright, identity, purchase authority or contact consent.');
 if not exists(select 1 from private.discovery_source_catalog where source_key=src.source_key and source_version=2) then
   insert into private.discovery_source_catalog(source_key,source_version,source_kind,channel_key,provider_platform,name,
    source_url,api_endpoint,access_method,publication_stage,update_frequency,verification,status,permission_status,
    permission_url,sample_readable,early_lead_ready,limitations,configuration,checked_at,actor_key)
   values(src.source_key,2,src.source_kind,src.channel_key,src.provider_platform,src.name,src.source_url,src.api_endpoint,
    src.access_method,src.publication_stage,src.update_frequency,src.verification,'VERIFIED','PUBLIC_READ',policy,true,false,
    'Only published Austin SB records. Coverage and lag prevent proof of absence or supplier selection.',cfg,statement_timestamp(),actor)
   returning * into ref;
   insert into private.discovery_region_source_routes(region_id,source_id,purpose,priority,coverage_scope,actor_key)
   values (87,ref.id,'SIGN_EXCLUSION',20,'Austin public SB filing comparison only. Same-site history is not tenant proof. Keep matched leads.',actor);
 end if;
 select * into strict ref from private.discovery_source_catalog where source_key=src.source_key and source_version=2;
 if ref.configuration is distinct from cfg or ref.actor_key<>actor or ref.status<>'VERIFIED'
 or ref.permission_status<>'PUBLIC_READ' or ref.permission_url is distinct from policy or ref.early_lead_ready
 or ref.source_kind<>src.source_kind or ref.api_endpoint is distinct from src.api_endpoint
 or (select count(*) from private.discovery_region_source_routes where source_id=ref.id)<>1
 or not exists(select 1 from private.discovery_region_source_routes where source_id=ref.id and region_id=87
    and purpose='SIGN_EXCLUSION' and actor_key=actor)
 then raise exception 'SB_VERSION_DRIFT'; end if;
end;
$sign$;
select s.id, s.source_version, s.status,s.permission_status, s.early_lead_ready, r.purpose,r.region_id,
 'sha256:'||encode(sha256(convert_to(s.configuration::text,'UTF8')),'hex') configuration_hash
from private.discovery_source_catalog s join private.discovery_region_source_routes r on r.source_id=s.id
where s.source_key='TX-AUSTIN-SIGN-BANNER' and s.source_version=2;
commit;
