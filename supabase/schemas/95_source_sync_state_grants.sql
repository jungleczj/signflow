revoke all on function private.authenticated_source_sync_state(bigint, uuid)
from public, anon;
revoke all on function api.source_sync_state(bigint, uuid)
from public, anon;

grant execute on function private.authenticated_source_sync_state(bigint, uuid)
to authenticated;
grant execute on function api.source_sync_state(bigint, uuid)
to authenticated;
