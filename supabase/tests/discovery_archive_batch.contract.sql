-- Read-only contract for api.read_discovery_archive_batch. Verifies the batch
-- is a strict one-to-one, order-preserving fan-out over the existing per-region
-- function, and that malformed input, empty batches and wrong-tenant calls are
-- rejected. No tenant, Auth, project or evidence mutation survives any check.
begin read only;
set local statement_timeout = '25s';

set local role authenticated;
do $$
declare
  v_organization bigint := current_setting('discovery_contract.organization')::bigint;
  v_other text := current_setting('discovery_contract.other_organization');
  v_result jsonb;
  v_days integer;
begin
  if to_regprocedure('api.read_discovery_archive_batch(bigint,text[],integer)') is null then
    raise exception 'DISCOVERY_ARCHIVE_BATCH_NOT_DEPLOYED';
  end if;

  v_result := api.read_discovery_archive_batch(
    v_organization,
    array['US:TX:CITY:AUSTIN','US:CA:CITY:LOS_ANGELES'],
    30
  );
  if jsonb_typeof(v_result) <> 'array' or jsonb_array_length(v_result) <> 2 then
    raise exception 'DISCOVERY_ARCHIVE_BATCH_SHAPE';
  end if;
  if v_result -> 0 ->> 'regionKey' <> 'US:TX:CITY:AUSTIN'
     or v_result -> 1 ->> 'regionKey' <> 'US:CA:CITY:LOS_ANGELES' then
    raise exception 'DISCOVERY_ARCHIVE_BATCH_ORDER';
  end if;
  if jsonb_typeof(v_result -> 0 -> 'archive') <> 'object'
     or (v_result -> 0 -> 'archive' ->> 'regionKey') <> 'US:TX:CITY:AUSTIN'
     or jsonb_typeof(v_result -> 0 -> 'archive' -> 'items') <> 'array' then
    raise exception 'DISCOVERY_ARCHIVE_BATCH_FORWARDS_PER_REGION_ARCHIVE';
  end if;
  if v_result::text ~ '"(raw_payload|rawPayload|actor_key|actorKey|owner|applicant|other)"[[:space:]]*:' then
    raise exception 'DISCOVERY_ARCHIVE_BATCH_RAW_OR_OWNER_LEAK';
  end if;

  foreach v_days in array array[-1, 0, 31] loop
    begin
      perform api.read_discovery_archive_batch(v_organization, array['US:TX:CITY:AUSTIN'], v_days);
      raise exception 'DISCOVERY_ARCHIVE_BATCH_UNBOUNDED_DAY_ACCEPTED';
    exception when invalid_parameter_value then null;
    end;
  end loop;
  begin
    perform api.read_discovery_archive_batch(v_organization, array[]::text[], 30);
    raise exception 'DISCOVERY_ARCHIVE_BATCH_EMPTY_ACCEPTED';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform api.read_discovery_archive_batch(v_organization, array['US:TX:CITY:AUSTIN','bad key'], 30);
    raise exception 'DISCOVERY_ARCHIVE_BATCH_BAD_KEY_ACCEPTED';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform api.read_discovery_archive_batch(v_other::bigint, array['US:TX:CITY:AUSTIN'], 30);
    raise exception 'DISCOVERY_ARCHIVE_BATCH_CROSS_TENANT_ACCEPTED';
  exception when insufficient_privilege then null;
  end;
end;
$$;
commit;
