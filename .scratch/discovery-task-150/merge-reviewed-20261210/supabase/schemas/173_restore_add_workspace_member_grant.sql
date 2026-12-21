-- A `create or replace function api.add_workspace_member(...)` in a later
-- migration rebuilt the function and dropped its ACL, leaving only
-- postgres=X/postgres. Owner invites then failed from the authenticated
-- session with `permission denied for function add_workspace_member`, which
-- the members API surfaced as HTTP 503. Re-assert the grant so member invites
-- keep working and the production fix is reproducible from migrations.
revoke all on function api.add_workspace_member(uuid, text) from public, anon, service_role;
grant execute on function api.add_workspace_member(uuid, text) to authenticated;
