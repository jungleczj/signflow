revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all sequences in schema app from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

grant select, insert, update, delete
on app.profiles, app.organizations, app.organization_members
to service_role;

grant select, insert, update, delete
on app.source_definitions,
  app.signals,
  app.opportunities,
  app.opportunity_signals,
  app.opportunity_review_events
to service_role;

grant select, insert
on private.raw_source_snapshots
to service_role;

grant select, update
on app.profiles, app.organizations
to authenticated;

grant select, insert, update, delete
on app.organization_members
to authenticated;

grant select
on app.source_definitions,
  app.signals,
  app.opportunities,
  app.opportunity_signals,
  app.opportunity_review_events
to authenticated;

grant usage, select
on all sequences in schema app
to service_role;

alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on tables from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;
