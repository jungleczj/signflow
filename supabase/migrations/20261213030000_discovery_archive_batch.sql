-- Batched discovery archive read. Mirrors schemas/184_discovery_archive_batch.sql verbatim.
-- The unbatched endpoint issues one HTTP round-trip per region key. The default
-- US scope fans out to the whole registered directory (102 entries), so a page
-- load paid that round-trip 102 times even though only a handful of regions
-- hold leads in the 30-day window. This wrapper performs the same per-region
-- projection in a single database round-trip.
--
-- It is a pure fan-out over the existing private.read_discovery_archive. That
-- function already enforces auth.uid(), active membership, active organization,
-- input validation, permission gates, cross-tenant rejection and contact
-- suppression. This wrapper adds no data access and weakens no check: every
-- region key is passed verbatim to the same function, and any rejected key
-- rejects the whole batch. Table grants stay denied; only authenticated may
-- call it, mirroring api.read_discovery_archive.
--
-- Parameter validation uses explicit RAISE (same SQLSTATE 22023 as the single
-- region function) so a malformed batch fails closed instead of looking like
-- an empty result. The projection itself is one set-based query, not a plpgsql
-- FOREACH loop: the loop re-entered the per-region function and was measured
-- far slower than planning all keys in a single pass.
create or replace function api.read_discovery_archive_batch(
  p_organization_id bigint,
  p_region_keys text[],
  p_days integer default 30
)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if p_organization_id is null or p_organization_id <= 0
     or p_days is null or p_days < 1 or p_days > 30
     or p_region_keys is null or coalesce(array_length(p_region_keys, 1), 0) = 0
     or array_length(p_region_keys, 1) > 200
     or exists (
       select 1 from unnest(p_region_keys) as key
       where key is null or length(key) > 120
          or key !~ '^[A-Z0-9][A-Z0-9:_-]{1,119}$'
     ) then
    raise exception using errcode = '22023', message = 'DISCOVERY_QUERY_INVALID';
  end if;

  with ordered as (
    select key, ordinality
    from unnest(p_region_keys) with ordinality as k(key, ordinality)
  )
  select coalesce(
    jsonb_agg(
      jsonb_build_object('regionKey', key, 'archive',
        private.read_discovery_archive(p_organization_id, key, p_days))
      order by ordinality
    ),
    '[]'::jsonb
  ) into v_result
  from ordered;
  return v_result;
end;
$$;

revoke all on function api.read_discovery_archive_batch(bigint, text[], integer)
  from public, anon, authenticated, service_role;
grant execute on function api.read_discovery_archive_batch(bigint, text[], integer)
  to authenticated;
