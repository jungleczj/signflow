create schema if not exists app;
create schema if not exists private;

create extension if not exists postgis with schema extensions;
create extension if not exists pgtap with schema extensions;

revoke all on schema app from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

grant usage on schema app to authenticated;
grant usage on schema private to authenticated;
grant usage on schema private to service_role;
