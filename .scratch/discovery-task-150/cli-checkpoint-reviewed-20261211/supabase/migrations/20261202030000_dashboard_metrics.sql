-- source: supabase/schemas/144_dashboard_metrics.sql
-- Workspace home KPIs. All values are scoped to the actor's active
-- organization. Trend windows are the most recent N days versus the N days
-- immediately before it; cumulative values stay cumulative so the headline
-- numbers never shrink when a window rolls over.
create or replace function api.dashboard_metrics(
  p_actor_user_id uuid,
  p_period_days integer default 7
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_organization_id bigint;
  v_now timestamptz := pg_catalog.now();
  v_current_start timestamptz := pg_catalog.now() - pg_catalog.make_interval(days => p_period_days);
  v_previous_start timestamptz := pg_catalog.now() - pg_catalog.make_interval(days => p_period_days * 2);
  v_total_projects bigint;
  v_projects_current bigint;
  v_projects_previous bigint;
  v_mockups_all bigint;
  v_mockups_current bigint;
  v_mockups_previous bigint;
  v_revenue_all_cents bigint;
  v_revenue_current_cents bigint;
  v_revenue_previous_cents bigint;
  v_decided_all bigint;
  v_won_all bigint;
  v_decided_current bigint;
  v_won_current bigint;
  v_decided_previous bigint;
  v_won_previous bigint;
  v_recent_activity jsonb;
begin
  if auth.uid() is distinct from p_actor_user_id then
    raise exception using errcode = '42501', message = 'ACTOR_MISMATCH';
  end if;
  if p_period_days is null or p_period_days < 1 or p_period_days > 90 then
    raise exception using errcode = '22023', message = 'PERIOD_DAYS_INVALID';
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

  select
    count(*),
    count(*) filter (where project.created_at >= v_current_start and project.created_at < v_now),
    count(*) filter (where project.created_at >= v_previous_start and project.created_at < v_current_start)
  into v_total_projects, v_projects_current, v_projects_previous
  from app.projects as project
  where project.organization_id = v_organization_id;

  select
    count(*) filter (where attempt.state = 'REVIEWED'),
    count(*) filter (
      where attempt.state = 'REVIEWED'
        and attempt.finished_at >= v_current_start
        and attempt.finished_at < v_now
    ),
    count(*) filter (
      where attempt.state = 'REVIEWED'
        and attempt.finished_at >= v_previous_start
        and attempt.finished_at < v_current_start
    )
  into v_mockups_all, v_mockups_current, v_mockups_previous
  from signage.mockup_generation_attempts as attempt
  where attempt.organization_id = v_organization_id;

  -- Revenue is the latest priced proposal for projects whose agreement has
  -- been executed. Historical handoff releases are included as executed deals.
  with priced_projects as materialized (
    select distinct on (event.project_id)
      event.project_id,
      (event.metadata ->> 'priceCents')::bigint as price_cents
    from app.project_stage_events as event
    where event.organization_id = v_organization_id
      and event.milestone in ('pricing_frozen', 'proposal_published')
      and event.metadata ? 'priceCents'
      and (event.metadata ->> 'priceCents') ~ '^[0-9]{1,12}$'
    order by event.project_id, event.occurred_at desc, event.id desc
  ), executed_projects as materialized (
    select event.project_id, pg_catalog.min(event.occurred_at) as executed_at
    from app.project_stage_events as event
    where event.organization_id = v_organization_id
      and event.milestone in ('agreement_executed', 'handoff_released')
    group by event.project_id
  )
  select
    coalesce(sum(priced.price_cents) filter (where executed.executed_at < v_now), 0),
    coalesce(sum(priced.price_cents) filter (
      where executed.executed_at >= v_current_start and executed.executed_at < v_now
    ), 0),
    coalesce(sum(priced.price_cents) filter (
      where executed.executed_at >= v_previous_start and executed.executed_at < v_current_start
    ), 0)
  into v_revenue_all_cents, v_revenue_current_cents, v_revenue_previous_cents
  from executed_projects as executed
  join priced_projects as priced on priced.project_id = executed.project_id;

  -- There is no explicit lost/dead outcome column. A "decision" is any
  -- project that reached a published proposal, and a win is an executed
  -- agreement. Execution is itself a decision event so same-window wins count.
  with decision_projects as materialized (
    select event.project_id, pg_catalog.min(event.occurred_at) as decided_at
    from app.project_stage_events as event
    where event.organization_id = v_organization_id
      and event.milestone in ('proposal_published', 'agreement_executed', 'handoff_released')
    group by event.project_id
  ), won_projects as materialized (
    select event.project_id, pg_catalog.min(event.occurred_at) as won_at
    from app.project_stage_events as event
    where event.organization_id = v_organization_id
      and event.milestone in ('agreement_executed', 'handoff_released')
    group by event.project_id
  )
  select
    (select count(*) from decision_projects),
    (select count(*) from won_projects),
    (select count(*) from decision_projects where decided_at >= v_current_start and decided_at < v_now),
    (select count(*) from won_projects where won_at >= v_current_start and won_at < v_now),
    (select count(*) from decision_projects where decided_at >= v_previous_start and decided_at < v_current_start),
    (select count(*) from won_projects where won_at >= v_previous_start and won_at < v_current_start)
  into v_decided_all, v_won_all, v_decided_current, v_won_current, v_decided_previous, v_won_previous;

  select coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', recent.id::text,
        'actorName', case
          when recent.actor_user_id = p_actor_user_id
            and recent.display_name is null then 'You'
          else coalesce(recent.display_name, 'A teammate')
        end,
        'projectName', recent.project_name,
        'milestone', recent.milestone,
        'occurredAt', recent.occurred_at
      )
      order by recent.occurred_at desc, recent.id desc
    )
    from (
      select event.id,
        event.actor_user_id,
        event.milestone,
        event.occurred_at,
        project.name as project_name,
        profile.display_name
      from app.project_stage_events as event
      join app.projects as project
        on project.organization_id = event.organization_id
       and project.id = event.project_id
      left join app.profiles as profile
        on profile.id = event.actor_user_id
      where event.organization_id = v_organization_id
      order by event.occurred_at desc, event.id desc
      limit 4
    ) as recent
  ), '[]'::jsonb) into v_recent_activity;

  return jsonb_build_object(
    'periodDays', p_period_days,
    'totalProjects', jsonb_build_object(
      'value', v_total_projects,
      'current', v_projects_current,
      'previous', v_projects_previous
    ),
    'mockupsGenerated', jsonb_build_object(
      'value', v_mockups_all,
      'current', v_mockups_current,
      'previous', v_mockups_previous
    ),
    'revenueGenerated', jsonb_build_object(
      'value', v_revenue_all_cents,
      'current', v_revenue_current_cents,
      'previous', v_revenue_previous_cents
    ),
    'winRate', jsonb_build_object(
      'value', pg_catalog.round(
        case when v_decided_all = 0 then 0 else v_won_all * 100.0 / v_decided_all end,
        1
      ),
      'current', pg_catalog.round(
        case when v_decided_current = 0 then 0 else v_won_current * 100.0 / v_decided_current end,
        1
      ),
      'previous', pg_catalog.round(
        case when v_decided_previous = 0 then 0 else v_won_previous * 100.0 / v_decided_previous end,
        1
      )
    ),
    'recentActivity', v_recent_activity
  );
end;
$$;

revoke all on function api.dashboard_metrics(uuid, integer)
  from public, anon, service_role;
grant execute on function api.dashboard_metrics(uuid, integer)
  to authenticated;
