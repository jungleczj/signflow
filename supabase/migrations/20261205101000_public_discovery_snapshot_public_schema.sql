-- source: supabase/schemas/152_public_discovery_snapshot_public_schema.sql
-- FORWARD FIX from 20261205100000: that migration created the anonymous
-- snapshot only in the api schema, where anon has no schema USAGE and PostgREST rejects
-- the call with 42501. This forward migration recreates the identical fixed
-- projection in the public schema (anon has USAGE there) and revokes the
-- unreachable api entry point. No deployed migration is edited.
-- OUR DESIGN: anonymous, read-only projection of the shared public research
-- archive for the no-login opportunities preview. This is public-source
-- intelligence, NOT tenant CRM and NOT outreach state. It intentionally
-- withholds contact values, raw payloads, owner/applicant people fields,
-- organization ownership and every write surface. Only the display fields
-- required to render an early-storefront opportunity are exposed.
--
-- The projection deliberately mirrors the shape consumed by
-- projectDiscoveryArchive so the web app can reuse the same validated
-- read model. contacts is always empty: multi-source contact publication is
-- a separate member-gated contract and never crosses this anonymous boundary.
-- Placed in `public` (not `api`) on purpose: anon has USAGE on `public` but not
-- on `api`, which is reserved for authenticated/service surfaces. PostgREST can
-- therefore invoke this anonymous entry point while every underlying private
-- table stays denied (anon has no USAGE on private).
create or replace function public.read_public_discovery_snapshot(
  p_region_key text,
  p_days integer default 30,
  p_limit integer default 200
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
set timezone = 'UTC'
as $$
declare
  v_now timestamptz := statement_timestamp();
  v_today date := (v_now at time zone 'UTC')::date;
  v_region private.discovery_regions%rowtype;
  v_result jsonb;
begin
  -- Anonymous callers never see an auth-specific error; malformed input is
  -- rejected uniformly so the boundary cannot be probed for membership state.
  if p_days is null or p_days < 1 or p_days > 30
     or p_limit is null or p_limit < 1 or p_limit > 200
     or p_region_key is null or length(p_region_key) > 120
     or p_region_key !~ '^[A-Z0-9][A-Z0-9:_-]{1,119}$' then
    raise exception using errcode = '22023', message = 'DISCOVERY_QUERY_INVALID';
  end if;

  select r.* into v_region from private.discovery_regions r
  where r.region_key = p_region_key;
  if not found then
    return jsonb_build_object(
      'regionKey', p_region_key, 'coverageStatus', 'UNAVAILABLE',
      'checkedAt', null, 'items', '[]'::jsonb,
      'matchingLeadCount', 0, 'itemsTruncated', false,
      'sourceStatus', jsonb_build_array(jsonb_build_object(
        'readStatus', 'REGION_NOT_REGISTERED'))
    );
  end if;

  with matching_leads as materialized (
    select l.* from private.discovery_leads l
    where l.region_id = v_region.id
      and l.applied_on >= v_today - (p_days - 1)
      and l.applied_on <= v_today
  ), selected_leads as materialized (
    select l.* from matching_leads l
    order by l.applied_on desc, l.id desc limit p_limit
  ), public_records as materialized (
    select r.id, s.source_key, r.source_record_id, r.source_url,
      r.observed_at, r.raw_hash, r.permission_status, r.permission_url,
      r.source_status
    from private.discovery_records r
    join private.discovery_source_catalog s on s.id = r.source_id
    where r.permission_status in ('PUBLIC_READ', 'APPROVED')
      and r.observed_at <= v_now
  ), projected_items as (
    select l.applied_on, l.id, jsonb_build_object(
      -- No durable tenant identity: anonymous callers get a non-tenant marker.
      'id', l.id::text,
      'leadKey', l.lead_key,
      'organizationId', 'public',
      'regionKey', p_region_key,
      'businessName', l.business_name,
      'address', l.address,
      'unit', l.unit,
      'plannedUse', l.planned_use,
      'appliedOn', l.applied_on,
      'signCheckStatus', l.sign_check_status,
      'signCheckedAt', l.sign_checked_at,
      'signCheckEvidence', jsonb_build_object(
        'scope', jsonb_build_object('address', l.address, 'unit', l.unit),
        'status', l.sign_check_evidence ->> 'status',
        'sbRows', case when jsonb_typeof(l.sign_check_evidence -> 'sb_rows') = 'number'
          then l.sign_check_evidence -> 'sb_rows' else null end,
        'signConstructionRows', case when jsonb_typeof(l.sign_check_evidence -> 'sign_construction_rows') = 'number'
          then l.sign_check_evidence -> 'sign_construction_rows' else null end
      ),
      'supplierSelection', 'UNKNOWN',
      'identityStatus', l.identity_status,
      'qualificationVersion', l.qualification_version,
      'renovationEvidence', jsonb_build_object(
        'sourceKey', p.source_key,
        'recordId', p.source_record_id,
        'url', p.source_url,
        'observedAt', p.observed_at,
        'rawHash', p.raw_hash,
        'permissionStatus', p.permission_status,
        'permissionUrl', p.permission_url,
        'permitNumber', null,
        'recordStatus', p.source_status
      ),
      -- Contacts are never published through the anonymous boundary.
      'contacts', '[]'::jsonb
    ) as item
    from selected_leads l
    join public_records p on p.id = l.renovation_record_id
  )
  select jsonb_build_object(
    'regionKey', p_region_key,
    'coverageStatus', v_region.coverage_status,
    'checkedAt', coalesce(v_region.checked_at,
      (select max(r.observed_at) from public_records r)),
    'matchingLeadCount', (select count(*) from matching_leads),
    'itemsTruncated', (select count(*) > p_limit from matching_leads),
    'items', coalesce((select jsonb_agg(i.item order by i.applied_on desc, i.id desc)
      from projected_items i), '[]'::jsonb),
    'sourceStatus', jsonb_build_array(jsonb_build_object(
      'readStatus', 'PUBLIC_RESEARCH_SNAPSHOT',
      'isLive', false,
      'contactPublication', 'MEMBER_GATED'
    ))
  ) into v_result;
  return v_result;
end;
$$;

-- Anonymous execution on the exposed entry point only. The function is
-- security definer solely to read public-source rows through a fixed shape.
revoke all on function public.read_public_discovery_snapshot(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.read_public_discovery_snapshot(text, integer, integer) to anon, authenticated;

-- Remove the earlier unreachable api-schema entry point (forward cleanup).
revoke all on function api.read_public_discovery_snapshot(text, integer, integer)
  from public, anon, authenticated, service_role;
drop function if exists api.read_public_discovery_snapshot(text, integer, integer);
