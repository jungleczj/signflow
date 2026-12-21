revoke all on all tables in schema signage from public, anon, authenticated;
revoke all on all sequences in schema signage from public, anon, authenticated;

revoke all on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps
from public, anon, authenticated;

revoke all on private.idempotency_keys,
  private.project_audit_events,
  private.project_outbox_messages
from public, anon, authenticated;

grant select, insert, update, delete
on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps,
  signage.project_surveyors,
  signage.signs,
  signage.sign_map_pins
to service_role;

grant select, insert, update, delete
on private.idempotency_keys,
  private.project_audit_events,
  private.project_outbox_messages
to service_role;

grant select
on app.clients,
  app.contacts,
  app.client_locations,
  app.projects,
  app.project_sites,
  app.project_contacts,
  app.project_opportunity_links,
  app.project_stage_events,
  app.project_maps,
  signage.project_surveyors,
  signage.signs,
  signage.sign_map_pins
to authenticated;

grant usage, select on all sequences in schema signage to service_role;
grant usage, select on all sequences in schema app to service_role;
grant usage, select on all sequences in schema private to service_role;

revoke all on function private.authenticated_create_project(jsonb)
from public, anon, service_role;
revoke all on function private.authenticated_link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function private.authenticated_unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;

grant execute on function private.authenticated_create_project(jsonb)
to authenticated;
grant execute on function private.authenticated_link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function private.authenticated_unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;

revoke all on function api.create_project(jsonb)
from public, anon, service_role;
revoke all on function api.link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function api.unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) from public, anon, service_role;
revoke all on function api.projects_page(uuid, integer, timestamptz, bigint)
from public, anon, service_role;
revoke all on function api.project_workspace(uuid, bigint)
from public, anon, service_role;

grant execute on function api.create_project(jsonb)
to authenticated;
grant execute on function api.link_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function api.unlink_project_opportunity(
  bigint,
  bigint,
  bigint,
  text,
  text,
  text
) to authenticated;
grant execute on function api.projects_page(uuid, integer, timestamptz, bigint)
to authenticated;
grant execute on function api.project_workspace(uuid, bigint)
to authenticated;

alter default privileges in schema signage revoke all on tables
from public, anon, authenticated;
alter default privileges in schema signage revoke all on sequences
from public, anon, authenticated;
