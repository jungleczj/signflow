revoke all on function api.opportunity_workspace_page(uuid, integer, timestamptz, bigint)
from public, anon, service_role;

grant execute on function api.opportunity_workspace_page(uuid, integer, timestamptz, bigint)
to authenticated;
