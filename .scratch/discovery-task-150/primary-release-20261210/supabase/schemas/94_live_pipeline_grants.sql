revoke all on table private.organization_bootstrap_commands
from public, anon, authenticated;

revoke all on function private.bootstrap_organization(
  uuid, text, text, text, text, text, text
) from public, anon, authenticated;
revoke all on function private.materialize_ingested_opportunities(
  bigint, uuid, text, jsonb, text
) from public, anon, authenticated;
revoke all on function private.ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon, authenticated;
revoke all on function private.authenticated_ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon;

grant execute on function private.bootstrap_organization(
  uuid, text, text, text, text, text, text
) to authenticated;
grant execute on function private.ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to service_role;
grant execute on function private.authenticated_ingest_and_materialize_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to authenticated;

revoke all on function api.bootstrap_organization(
  uuid, text, text, text, text, text, text
) from public, anon;
revoke all on function api.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) from public, anon;

grant execute on function api.bootstrap_organization(
  uuid, text, text, text, text, text, text
) to authenticated;
grant execute on function api.ingest_source_page(
  bigint, uuid, bigint, text, jsonb, text, text, text, text
) to authenticated;

