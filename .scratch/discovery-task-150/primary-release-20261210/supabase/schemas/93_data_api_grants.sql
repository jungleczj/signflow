revoke all on schema api from public, anon;
grant usage on schema api to authenticated, service_role;

revoke all on table
  api.active_memberships,
  api.opportunities,
  api.opportunity_evidence,
  api.opportunity_scores,
  api.entity_match_candidates,
  api.source_health
from public, anon;

grant select on table
  api.active_memberships,
  api.opportunities,
  api.opportunity_evidence,
  api.opportunity_scores,
  api.entity_match_candidates,
  api.source_health
to authenticated, service_role;

revoke all on function private.authenticated_apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) from public, anon;
revoke all on function private.authenticated_apply_opportunity_operation(
  bigint, bigint, uuid, text, bigint, uuid, text, timestamptz, text, text, text
) from public, anon;
revoke all on function private.authenticated_suppress_opportunity(
  bigint, bigint, uuid, bigint, text, text, text, text
) from public, anon;

grant usage on schema private to authenticated;
grant execute on function private.authenticated_apply_opportunity_review(
  bigint, bigint, uuid, text, bigint, bigint, text, text, text, text
) to authenticated;
grant execute on function private.authenticated_apply_opportunity_operation(
  bigint, bigint, uuid, text, bigint, uuid, text, timestamptz, text, text, text
) to authenticated;
grant execute on function private.authenticated_suppress_opportunity(
  bigint, bigint, uuid, bigint, text, text, text, text
) to authenticated;

revoke all on function api.review_opportunity(
  bigint, bigint, text, bigint, bigint, text, text, text, text
) from public, anon;
revoke all on function api.assign_opportunity(
  bigint, bigint, bigint, uuid, text, text, text
) from public, anon;
revoke all on function api.set_opportunity_next_action(
  bigint, bigint, bigint, text, timestamptz, text, text, text
) from public, anon;
revoke all on function api.suppress_opportunity(
  bigint, bigint, bigint, text, text, text, text
) from public, anon;

grant execute on function api.review_opportunity(
  bigint, bigint, text, bigint, bigint, text, text, text, text
) to authenticated, service_role;
grant execute on function api.assign_opportunity(
  bigint, bigint, bigint, uuid, text, text, text
) to authenticated, service_role;
grant execute on function api.set_opportunity_next_action(
  bigint, bigint, bigint, text, timestamptz, text, text, text
) to authenticated, service_role;
grant execute on function api.suppress_opportunity(
  bigint, bigint, bigint, text, text, text, text
) to authenticated, service_role;
