-- source: supabase/schemas/29_opportunity_workspace_pagination.sql
create index if not exists opportunities_org_created_desc_idx
on app.opportunities (organization_id, created_at desc, id desc);

create or replace function api.opportunity_workspace_page(
  p_actor_user_id uuid,
  p_limit integer,
  p_after_created_at timestamptz default null,
  p_after_id bigint default null
)
returns table (
  membership jsonb,
  opportunities jsonb,
  evidence jsonb,
  source_health jsonb,
  next_cursor jsonb
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_organization_id bigint;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception using errcode = '22023', message = 'OPPORTUNITY_LIMIT_INVALID';
  end if;
  if (p_after_created_at is null) is distinct from (p_after_id is null) then
    raise exception using errcode = '22023', message = 'OPPORTUNITY_CURSOR_INVALID';
  end if;

  select active.organization_id
  into v_organization_id
  from api.active_memberships as active
  where active.user_id = p_actor_user_id
    and active.status = 'active'
  order by active.organization_id
  limit 1;
  if v_organization_id is null then
    raise exception using errcode = '42501', message = 'ACTIVE_MEMBERSHIP_REQUIRED';
  end if;

  return query
  with selected_window as materialized (
    select opportunity.*
    from app.opportunities as opportunity
    where opportunity.organization_id = v_organization_id
      and (
        p_after_created_at is null
        or (opportunity.created_at, opportunity.id) < (p_after_created_at, p_after_id)
      )
    order by opportunity.created_at desc, opportunity.id desc
    limit p_limit + 1
  ),
  selected as materialized (
    select selected_window.*
    from selected_window
    order by selected_window.created_at desc, selected_window.id desc
    limit p_limit
  ),
  latest_score as materialized (
    select distinct on (version.opportunity_id)
      version.opportunity_id,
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
    join selected on selected.id = version.opportunity_id
      and selected.organization_id = version.organization_id
    order by version.opportunity_id, version.calculated_at desc, version.id desc
  ),
  linked_evidence as materialized (
    select
      link.organization_id,
      link.opportunity_id,
      signal.id as signal_id,
      signal.signal_type,
      signal.source_key,
      definition.provider as source_provider,
      signal.source_record_id,
      signal.source_url,
      signal.observed_at,
      signal.raw_hash,
      signal.license_decision,
      definition.license_url,
      signal.address_line_1,
      signal.city,
      signal.state,
      signal.postal_code,
      signal.latitude,
      signal.longitude
    from selected
    join app.opportunity_signals as link
      on link.organization_id = selected.organization_id
     and link.opportunity_id = selected.id
    join app.signals as signal
      on signal.organization_id = link.organization_id
     and signal.id = link.signal_id
    join app.source_definitions as definition
      on definition.organization_id = signal.organization_id
     and definition.source_key = signal.source_key
  ),
  evidence_summary as materialized (
    select
      linked.opportunity_id,
      (array_agg(linked.signal_type order by linked.observed_at desc, linked.signal_id desc))[1]
        as primary_signal_type,
      (array_agg(linked.address_line_1 order by linked.observed_at desc, linked.signal_id desc))[1]
        as address_line_1,
      (array_agg(linked.city order by linked.observed_at desc, linked.signal_id desc))[1]
        as city,
      (array_agg(linked.state order by linked.observed_at desc, linked.signal_id desc))[1]
        as state,
      (array_agg(linked.postal_code order by linked.observed_at desc, linked.signal_id desc))[1]
        as postal_code,
      (array_agg(linked.latitude order by linked.observed_at desc, linked.signal_id desc))[1]
        as latitude,
      (array_agg(linked.longitude order by linked.observed_at desc, linked.signal_id desc))[1]
        as longitude,
      count(*)::integer as evidence_count,
      count(distinct linked.source_key)::integer as source_count
    from linked_evidence as linked
    group by linked.opportunity_id
  )
  select
    (
      select to_jsonb(active)
      from api.active_memberships as active
      where active.organization_id = v_organization_id
        and active.user_id = p_actor_user_id
      limit 1
    ),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', selected.id,
          'organization_id', selected.organization_id,
          'business_name', selected.business_name,
          'stage', selected.stage,
          'assignee_user_id', selected.assignee_user_id,
          'next_action', selected.next_action,
          'next_action_due_at', selected.next_action_due_at,
          'merged_into_opportunity_id', selected.merged_into_opportunity_id,
          'version', selected.version,
          'created_at', selected.created_at,
          'updated_at', selected.updated_at,
          'total_score', score.total_score,
          'score_bucket', score.bucket,
          'score_policy_version', score.policy_version,
          'score_calculated_at', score.calculated_at,
          'score_breakdown', score.breakdown,
          'primary_signal_type', summary.primary_signal_type,
          'address_line_1', summary.address_line_1,
          'city', summary.city,
          'state', summary.state,
          'postal_code', summary.postal_code,
          'latitude', summary.latitude,
          'longitude', summary.longitude,
          'evidence_count', coalesce(summary.evidence_count, 0),
          'source_count', coalesce(summary.source_count, 0)
        ) order by selected.created_at desc, selected.id desc
      )
      from selected
      left join latest_score as score on score.opportunity_id = selected.id
      left join evidence_summary as summary on summary.opportunity_id = selected.id
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'organization_id', linked.organization_id,
          'opportunity_id', linked.opportunity_id,
          'signal_id', linked.signal_id,
          'source_key', linked.source_key,
          'source_provider', linked.source_provider,
          'source_record_id', linked.source_record_id,
          'source_url', linked.source_url,
          'observed_at', linked.observed_at,
          'raw_hash', linked.raw_hash,
          'license_decision', linked.license_decision,
          'license_url', linked.license_url
        ) order by linked.observed_at, linked.signal_id
      )
      from linked_evidence as linked
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(to_jsonb(health) order by health.source_key)
      from api.source_health as health
      where health.organization_id = v_organization_id
    ), '[]'::jsonb),
    case
      when (select count(*) from selected_window) > p_limit then (
        select jsonb_build_object(
          'createdAt', selected.created_at,
          'id', selected.id::text
        )
        from selected
        order by selected.created_at, selected.id
        limit 1
      )
      else null
    end;
end;
$$;

-- source: supabase/schemas/97_opportunity_workspace_pagination_grants.sql
revoke all on function api.opportunity_workspace_page(uuid, integer, timestamptz, bigint)
from public, anon, service_role;

grant execute on function api.opportunity_workspace_page(uuid, integer, timestamptz, bigint)
to authenticated;
