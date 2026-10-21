-- source: supabase/schemas/23_data_api.sql
create schema if not exists api;

create view api.active_memberships
with (security_invoker = true)
as
select
  membership.organization_id,
  organization.name as organization_name,
  organization.slug as organization_slug,
  membership.user_id,
  membership.role,
  membership.status
from app.organization_members as membership
join app.organizations as organization
  on organization.id = membership.organization_id
where membership.status = 'active'
  and organization.status = 'active';

create view api.opportunities
with (security_invoker = true)
as
select
  opportunity.id,
  opportunity.organization_id,
  opportunity.business_name,
  opportunity.stage,
  opportunity.assignee_user_id,
  opportunity.next_action,
  opportunity.next_action_due_at,
  opportunity.merged_into_opportunity_id,
  opportunity.version,
  opportunity.created_at,
  opportunity.updated_at,
  score.total_score,
  score.bucket as score_bucket,
  score.policy_version as score_policy_version,
  score.calculated_at as score_calculated_at,
  score.breakdown as score_breakdown,
  evidence.primary_signal_type,
  evidence.address_line_1,
  evidence.city,
  evidence.state,
  evidence.postal_code,
  evidence.latitude,
  evidence.longitude,
  evidence.evidence_count,
  evidence.source_count
from app.opportunities as opportunity
left join lateral (
  select
    version.total_score,
    version.bucket,
    version.policy_version,
    version.calculated_at,
    jsonb_build_object(
      'intent', version.intent_score,
      'timing', version.timing_score,
      'fit', version.fit_score,
      'reachability', version.reachability_score,
      'corroboration', version.corroboration_score,
      'penalty', version.penalty_score
    ) as breakdown
  from app.opportunity_score_versions as version
  where version.organization_id = opportunity.organization_id
    and version.opportunity_id = opportunity.id
  order by version.calculated_at desc, version.id desc
  limit 1
) as score on true
left join lateral (
  select
    (array_agg(signal.signal_type order by signal.observed_at desc, signal.id desc))[1]
      as primary_signal_type,
    (array_agg(signal.address_line_1 order by signal.observed_at desc, signal.id desc))[1]
      as address_line_1,
    (array_agg(signal.city order by signal.observed_at desc, signal.id desc))[1]
      as city,
    (array_agg(signal.state order by signal.observed_at desc, signal.id desc))[1]
      as state,
    (array_agg(signal.postal_code order by signal.observed_at desc, signal.id desc))[1]
      as postal_code,
    (array_agg(signal.latitude order by signal.observed_at desc, signal.id desc))[1]
      as latitude,
    (array_agg(signal.longitude order by signal.observed_at desc, signal.id desc))[1]
      as longitude,
    count(*)::integer as evidence_count,
    count(distinct signal.source_key)::integer as source_count
  from app.opportunity_signals as link
  join app.signals as signal
    on signal.organization_id = link.organization_id
   and signal.id = link.signal_id
  where link.organization_id = opportunity.organization_id
    and link.opportunity_id = opportunity.id
) as evidence on true;

create view api.opportunity_evidence
with (security_invoker = true)
as
select
  link.organization_id,
  link.opportunity_id,
  signal.id as signal_id,
  signal.signal_type,
  signal.business_name,
  signal.source_key,
  definition.provider as source_provider,
  signal.source_record_id,
  signal.source_url,
  signal.observed_at,
  signal.effective_at,
  signal.raw_hash,
  signal.license_decision,
  definition.license_url,
  signal.address_line_1,
  signal.city,
  signal.state,
  signal.postal_code,
  signal.latitude,
  signal.longitude,
  signal.evidence,
  link.linked_at
from app.opportunity_signals as link
join app.signals as signal
  on signal.organization_id = link.organization_id
 and signal.id = link.signal_id
join app.source_definitions as definition
  on definition.organization_id = signal.organization_id
 and definition.source_key = signal.source_key;

create view api.opportunity_scores
with (security_invoker = true)
as
select
  version.id,
  version.organization_id,
  version.opportunity_id,
  version.policy_version,
  version.intent_score,
  version.timing_score,
  version.fit_score,
  version.reachability_score,
  version.corroboration_score,
  version.penalty_score,
  version.total_score,
  version.bucket,
  version.input_signal_ids,
  version.input_hash,
  version.calculated_at
from app.opportunity_score_versions as version;

create view api.entity_match_candidates
with (security_invoker = true)
as
select
  candidate.id,
  candidate.organization_id,
  candidate.left_signal_id,
  candidate.right_signal_id,
  candidate.confidence_bps,
  candidate.reasons,
  candidate.decision,
  candidate.decided_by_user_id,
  candidate.decision_reason,
  candidate.decided_at,
  candidate.version,
  candidate.created_at
from app.entity_match_candidates as candidate;

create view api.source_health
with (security_invoker = true)
as
select
  health.id,
  health.organization_id,
  health.source_definition_id,
  definition.source_key,
  definition.provider,
  definition.status as source_status,
  definition.license_decision,
  health.status,
  health.last_attempt_at,
  health.last_success_at,
  health.last_trace_id,
  health.consecutive_failures,
  health.last_error_code,
  health.updated_at
from app.source_health as health
join app.source_definitions as definition
  on definition.organization_id = health.organization_id
 and definition.id = health.source_definition_id;

create function private.authenticated_apply_opportunity_review(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_action text,
  p_expected_version bigint,
  p_merge_target_opportunity_id bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_stage text, resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.apply_opportunity_review(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_action,
    p_expected_version, p_merge_target_opportunity_id, p_reason,
    p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function private.authenticated_apply_opportunity_operation(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_operation text,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.apply_opportunity_operation(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_operation,
    p_expected_version, p_assignee_user_id, p_next_action,
    p_next_action_due_at, p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function private.authenticated_suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_actor_user_id uuid,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  return query select * from private.suppress_opportunity(
    p_organization_id, p_opportunity_id, p_actor_user_id, p_expected_version,
    p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
end;
$$;

create function api.review_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_action text,
  p_expected_version bigint,
  p_merge_target_opportunity_id bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_stage text, resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_review(
    p_organization_id, p_opportunity_id, (select auth.uid()), p_action,
    p_expected_version, p_merge_target_opportunity_id, p_reason,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.assign_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_assignee_user_id uuid,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_operation(
    p_organization_id, p_opportunity_id, (select auth.uid()), 'ASSIGN',
    p_expected_version, p_assignee_user_id, null, null,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.set_opportunity_next_action(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_next_action text,
  p_next_action_due_at timestamptz,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_apply_opportunity_operation(
    p_organization_id, p_opportunity_id, (select auth.uid()), 'SET_NEXT_ACTION',
    p_expected_version, null, p_next_action, p_next_action_due_at,
    p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

create function api.suppress_opportunity(
  p_organization_id bigint,
  p_opportunity_id bigint,
  p_expected_version bigint,
  p_reason text,
  p_idempotency_key text,
  p_command_hash text,
  p_trace_id text
)
returns table (resulting_version bigint, replayed boolean)
language sql
set search_path = ''
as $$
  select * from private.authenticated_suppress_opportunity(
    p_organization_id, p_opportunity_id, (select auth.uid()),
    p_expected_version, p_reason, p_idempotency_key, p_command_hash, p_trace_id
  );
$$;

-- source: supabase/schemas/93_data_api_grants.sql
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
