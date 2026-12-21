create schema if not exists app;
create schema if not exists private;

create extension if not exists postgis with schema extensions;
create extension if not exists pgtap with schema extensions;

revoke all on schema app from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;

grant usage on schema app to authenticated;
grant usage on schema private to authenticated;
grant usage on schema private to service_role;

create table app.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_display_name_not_blank check (
    display_name is null or btrim(display_name) <> ''
  ),
  constraint profiles_status_check check (status in ('active', 'disabled'))
);

create table app.organizations (
  id bigint generated always as identity primary key,
  name text not null,
  slug text not null,
  timezone text not null default 'UTC',
  currency text not null default 'USD',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organizations_name_not_blank check (btrim(name) <> ''),
  constraint organizations_slug_format check (
    slug = lower(slug)
    and slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'
  ),
  constraint organizations_currency_iso check (currency ~ '^[A-Z]{3}$'),
  constraint organizations_status_check check (status in ('active', 'disabled')),
  constraint organizations_version_positive check (version > 0),
  constraint organizations_slug_unique unique (slug)
);

create table app.organization_members (
  id bigint generated always as identity primary key,
  organization_id bigint not null references app.organizations (id) on delete restrict,
  user_id uuid not null references auth.users (id) on delete restrict,
  role text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  version bigint not null default 1,
  constraint organization_members_role_check check (
    role in ('owner', 'admin', 'sales', 'estimator', 'designer', 'surveyor', 'viewer')
  ),
  constraint organization_members_status_check check (status in ('active', 'disabled')),
  constraint organization_members_version_positive check (version > 0),
  constraint organization_members_org_user_unique unique (organization_id, user_id)
);

create index organization_members_user_status_org_idx
on app.organization_members (user_id, status, organization_id);

create index organization_members_organization_id_idx
on app.organization_members (organization_id);

alter table app.profiles enable row level security;
alter table app.profiles force row level security;
alter table app.organizations enable row level security;
alter table app.organizations force row level security;
alter table app.organization_members enable row level security;
alter table app.organization_members force row level security;

create or replace function private.has_active_membership(requested_organization_id bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = requested_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
  );
$$;

create or replace function private.has_organization_role(
  requested_organization_id bigint,
  allowed_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from app.organization_members as membership
    where membership.organization_id = requested_organization_id
      and membership.user_id = (select auth.uid())
      and membership.status = 'active'
      and membership.role = any (allowed_roles)
  );
$$;

revoke all on function private.has_active_membership(bigint) from public, anon;
revoke all on function private.has_organization_role(bigint, text[]) from public, anon;
grant execute on function private.has_active_membership(bigint) to authenticated;
grant execute on function private.has_organization_role(bigint, text[]) to authenticated;

create policy profiles_select
on app.profiles
for select
to authenticated
using (id = (select auth.uid()));

create policy profiles_update
on app.profiles
for update
to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy organizations_select
on app.organizations
for select
to authenticated
using (private.has_active_membership(id));

create policy organizations_update
on app.organizations
for update
to authenticated
using (private.has_organization_role(id, array['owner', 'admin']))
with check (private.has_organization_role(id, array['owner', 'admin']));

create policy organization_members_select
on app.organization_members
for select
to authenticated
using (private.has_active_membership(organization_id));

create policy organization_members_insert
on app.organization_members
for insert
to authenticated
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy organization_members_update
on app.organization_members
for update
to authenticated
using (
  private.has_organization_role(organization_id, array['owner', 'admin'])
)
with check (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

create policy organization_members_delete
on app.organization_members
for delete
to authenticated
using (
  private.has_organization_role(organization_id, array['owner', 'admin'])
);

revoke all on all tables in schema app from public, anon, authenticated;
revoke all on all sequences in schema app from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke all on all sequences in schema private from public, anon, authenticated;

grant select, insert, update, delete
on app.profiles, app.organizations, app.organization_members
to service_role;

grant select, update
on app.profiles, app.organizations
to authenticated;

grant select, insert, update, delete
on app.organization_members
to authenticated;

grant usage, select
on all sequences in schema app
to service_role;

alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke all on sequences from public, anon, authenticated;
alter default privileges in schema private revoke all on tables from public, anon, authenticated;
alter default privileges in schema private revoke all on sequences from public, anon, authenticated;
