-- Forward-only enrichment of the member discovery archive projection.
-- Coordinates and public business facts already exist in private.discovery_leads;
-- only the read projection omitted them. No synthetic score or coordinate is
-- created here. Scoring is computed in the read model from these real fields.

create or replace function private.discovery_archive_with_geo(p_archive jsonb)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_set(
    p_archive,
    '{items}',
    coalesce((
      select jsonb_agg(
        item.value || jsonb_build_object(
          'latitude', lead.latitude,
          'longitude', lead.longitude,
          'industryLabel', lead.industry_label,
          'openingText', lead.opening_text,
          'websiteUrl', lead.website_url
        )
        order by item.ordinality
      )
      from jsonb_array_elements(p_archive -> 'items') with ordinality as item(value, ordinality)
      join private.discovery_leads lead
        on lead.id = (item.value ->> 'id')::bigint
    ), '[]'::jsonb),
    false
  );
$$;

create or replace function api.read_discovery_archive(
  p_organization_id bigint,
  p_region_key text,
  p_days integer default 30
)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select private.discovery_archive_with_geo(
    private.read_discovery_archive(p_organization_id, p_region_key, p_days)
  );
$$;

revoke all on function private.discovery_archive_with_geo(jsonb)
  from public, anon, authenticated, service_role;
revoke all on function api.read_discovery_archive(bigint, text, integer)
  from public, anon, authenticated, service_role;
grant execute on function api.read_discovery_archive(bigint, text, integer)
  to authenticated;
