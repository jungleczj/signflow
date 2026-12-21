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
