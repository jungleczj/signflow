revoke all on function private.authenticated_record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) from public, anon;
revoke all on function api.record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) from public, anon;

grant execute on function private.authenticated_record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) to authenticated;
grant execute on function api.record_source_sync_failure(
  bigint, uuid, bigint, text, text, text
) to authenticated;
