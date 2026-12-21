revoke all on function private.authenticated_update_project_details(
  bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
revoke all on function api.update_project_details(
  bigint, bigint, jsonb, text, text, text
) from public, anon, service_role;
revoke all on function api.project_workspace(uuid, bigint)
from public, anon, service_role;

grant execute on function private.authenticated_update_project_details(
  bigint, bigint, jsonb, text, text, text
) to authenticated;
grant execute on function api.update_project_details(
  bigint, bigint, jsonb, text, text, text
) to authenticated;
grant execute on function api.project_workspace(uuid, bigint)
to authenticated;
