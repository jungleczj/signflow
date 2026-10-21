-- source: supabase/schemas/52_mockup_command_execution_grant.sql
-- Forward-only permission correction for schema 38.
-- api.apply_mockup_command is SECURITY INVOKER: authenticated needs EXECUTE
-- on its private callee. The callee still derives auth.uid(), checks active
-- Project membership and Sign ownership, and uses a fixed empty search_path.
-- Do not replace the wrapper with SECURITY DEFINER or grant table access.
revoke all on function private.authenticated_apply_mockup_command(
  bigint, bigint, text, jsonb, text, text, text
) from public, anon, service_role;

grant execute on function private.authenticated_apply_mockup_command(
  bigint, bigint, text, jsonb, text, text, text
) to authenticated;
