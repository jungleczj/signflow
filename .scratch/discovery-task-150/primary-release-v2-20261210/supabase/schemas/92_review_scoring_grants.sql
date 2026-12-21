revoke all on table app.entity_match_candidates from anon, authenticated;
revoke all on table app.opportunity_score_versions from anon, authenticated;
revoke all on table app.entity_suppressions from anon, authenticated;
revoke all on table app.opportunity_operation_events from anon, authenticated;

grant select on table app.entity_match_candidates to authenticated;
grant select on table app.opportunity_score_versions to authenticated;
grant select on table app.entity_suppressions to authenticated;
grant select on table app.opportunity_operation_events to authenticated;
