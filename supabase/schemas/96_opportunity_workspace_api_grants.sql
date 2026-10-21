revoke all on function api.opportunity_workspace(uuid, integer)
from public, anon, service_role;

grant execute on function api.opportunity_workspace(uuid, integer)
to authenticated;
