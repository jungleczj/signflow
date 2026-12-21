revoke all on function private.authenticated_advance_project_workflow(
  bigint, bigint, text, jsonb, text, text, text
) from public, anon, service_role;
grant execute on function private.authenticated_advance_project_workflow(
  bigint, bigint, text, jsonb, text, text, text
) to authenticated;

revoke all on function api.advance_project_workflow(
  bigint, bigint, text, jsonb, text, text, text
) from public, anon, service_role;
grant execute on function api.advance_project_workflow(
  bigint, bigint, text, jsonb, text, text, text
) to authenticated;
