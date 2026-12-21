-- source: supabase/schemas/69_cleanup_evaluation_six_dollar_budget.sql
-- OUR DESIGN: increase this owner's existing three-route Cleanup evaluation
-- budget from US$5 to US$6. Keep the original authorization, exact accounting
-- cutoff, started jobs, route price ceilings, and shared claim lock unchanged.
create or replace function private.cleanup_evaluation_allowed(p_route text,p_organization_id bigint,p_actor_user_id uuid,p_created_at timestamptz,p_started_at timestamptz default null,p_recovery boolean default false)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_start timestamptz; v_budget_start timestamptz;
  v_route_cost integer; v_spent numeric;
begin
  select * into v_registry from private.ai_model_registry where route_key = p_route;
  if not found or v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then return false; end if;
  v_scope := v_registry.request_limits->'evaluation';
  if jsonb_typeof(v_scope) is distinct from 'object'
    or (v_scope->>'organizationId') is distinct from p_organization_id::text
    or (v_scope->>'actorUserId') is distinct from p_actor_user_id::text
    or (v_scope->>'mode') is distinct from 'COST_CAPPED'
    or (v_scope->'expiresAt') is distinct from 'null'::jsonb
    or (v_scope->'budgetMicros') is distinct from '6000000'::jsonb
    or (v_scope->>'budgetStartsAt') is distinct from '2026-10-13T07:00:00.000Z' then return false; end if;
  v_start := (v_scope->>'startsAt')::timestamptz;
  v_budget_start := (v_scope->>'budgetStartsAt')::timestamptz;
  if v_start is null or v_budget_start is null or v_budget_start < v_start or now() < v_budget_start
    or p_created_at is null or p_created_at < v_start or p_created_at < v_budget_start or p_created_at > now()
    or (p_started_at is not null and p_started_at is distinct from v_start) then return false; end if;
  v_route_cost := case p_route when 'image.cleanup.detect' then 900000
    when 'image.cleanup.generate' then 50000 when 'image.cleanup.refine' then 50000 else null end;
  if v_route_cost is null or v_registry.unit_cost_micros is distinct from v_route_cost
    or (v_registry.request_limits->'max_cost_micros') is distinct from to_jsonb(v_route_cost)
    or (v_registry.request_limits->'cost_is_upper_bound') is distinct from 'true'::jsonb
    or (v_registry.request_limits->>'endpoint') is distinct from (case p_route
      when 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
      else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end)
    or (p_route = 'image.cleanup.detect' and (
      v_registry.provider <> 'GOOGLE' or v_registry.model_id <> 'gemini-3.8-flash' or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'
      or (v_registry.request_limits->'max_output_tokens') is distinct from '4096'::jsonb
      or (v_registry.request_limits->'input_price_micros_per_million') is distinct from '750000'::jsonb
      or (v_registry.request_limits->'output_price_micros_per_million') is distinct from '3750000'::jsonb))
    or (p_route <> 'image.cleanup.detect' and (
      v_registry.provider <> 'BLACK_FOREST_LABS' or v_registry.model_id <> 'flux-pro-1.0-fill'
      or v_registry.purpose <> (case p_route when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) then return false; end if;
  if not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = p_organization_id and member.user_id = p_actor_user_id and member.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then return false; end if;
  -- Recovery calls no provider and remains available after the cap, allowing
  -- ambiguous already-started leases to be resolved without another charge.
  if p_recovery then return true; end if;
  -- All three routes share one period. Failed, rejected and ambiguous work
  -- reserves its route ceiling; only valid persisted success usage discounts it.
  select coalesce(sum(case
    when job.status in ('DETECTED','SUCCEEDED') and jsonb_typeof(job.result->'usage'->'estimatedCostMicros') = 'number'
      then case when (job.result->'usage'->>'estimatedCostMicros')::numeric between 1 and
        (case job.operation when 'DETECT' then 900000 else 50000 end)
        and (job.result->'usage'->>'estimatedCostMicros')::numeric = trunc((job.result->'usage'->>'estimatedCostMicros')::numeric)
        then (job.result->'usage'->>'estimatedCostMicros')::numeric
        else case job.operation when 'DETECT' then 900000 else 50000 end end
    else case job.operation when 'DETECT' then 900000 else 50000 end
  end),0) into v_spent
  from signage.cleanup_session_jobs as job
  where job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id
    and job.started_at >= v_budget_start and job.started_at is not null
    and job.operation in ('DETECT','GENERATE','REFINE');
  return v_spent + v_route_cost <= 6000000;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then return false;
end;
$$;
revoke all on function private.cleanup_evaluation_allowed(text,bigint,uuid,timestamptz,timestamptz,boolean) from public,anon,authenticated,service_role;

-- Lock every affected registry row, reject drift, and update only the budget.
-- The migration transaction makes the function replacement and scope update
-- atomic; an identical second application does not write any row.
do $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_actor uuid;
  v_organization bigint; v_seen integer := 0; v_updated integer;
begin
  for v_registry in select * from private.ai_model_registry
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
    order by route_key for update loop
    v_seen := v_seen + 1;
    if v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then
      raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
    if v_seen = 1 then
      v_scope := v_registry.request_limits->'evaluation';
      if jsonb_typeof(v_scope) is distinct from 'object'
        or v_scope->>'mode' is distinct from 'COST_CAPPED'
        or ((v_scope->'budgetMicros') is distinct from '5000000'::jsonb
          and (v_scope->'budgetMicros') is distinct from '6000000'::jsonb)
        or (v_scope->'expiresAt') is distinct from 'null'::jsonb
        or v_scope ? 'maxRequests' or v_scope ? 'priceReviewAt'
        or v_scope->>'budgetStartsAt' is distinct from '2026-10-13T07:00:00.000Z' then
        raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      v_actor := (v_scope->>'actorUserId')::uuid;
      v_organization := (v_scope->>'organizationId')::bigint;
      if (v_scope->>'startsAt')::timestamptz is distinct from timestamptz '2026-10-12T10:27:29.588Z'
        or v_actor is null or v_organization is null then
        raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
    elsif v_registry.request_limits->'evaluation' is distinct from v_scope then
      raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH'; end if;
    if v_registry.unit_cost_micros is distinct from (case v_registry.route_key when 'image.cleanup.detect' then 900000 else 50000 end)
      or (v_registry.request_limits->'max_cost_micros') is distinct from to_jsonb(case v_registry.route_key when 'image.cleanup.detect' then 900000 else 50000 end)
      or (v_registry.request_limits->'cost_is_upper_bound') is distinct from 'true'::jsonb
      or (v_registry.request_limits->>'endpoint') is distinct from (case v_registry.route_key
        when 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
        else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end)
      or (v_registry.route_key = 'image.cleanup.detect' and (
        v_registry.provider <> 'GOOGLE' or v_registry.model_id <> 'gemini-3.8-flash' or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'
        or (v_registry.request_limits->'max_output_tokens') is distinct from '4096'::jsonb
        or (v_registry.request_limits->'input_price_micros_per_million') is distinct from '750000'::jsonb
        or (v_registry.request_limits->'output_price_micros_per_million') is distinct from '3750000'::jsonb))
      or (v_registry.route_key <> 'image.cleanup.detect' and (
        v_registry.provider <> 'BLACK_FOREST_LABS' or v_registry.model_id <> 'flux-pro-1.0-fill'
        or v_registry.purpose <> (case v_registry.route_key when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) then
      raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  end loop;
  if v_seen <> 3 or not exists (select 1 from app.organization_members as member
      join app.organizations as organization on organization.id = member.organization_id
      where member.organization_id = v_organization and member.user_id = v_actor and member.status = 'active'
        and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then
    raise exception 'CLEANUP_EVALUATION_MEMBER_REQUIRED'; end if;
  if v_scope->'budgetMicros' = '6000000'::jsonb then return; end if;
  update private.ai_model_registry
    set request_limits = jsonb_set(request_limits,'{evaluation,budgetMicros}','6000000'::jsonb,false),updated_at = now()
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
      and status = 'PENDING_EVALUATION' and evaluated_at is null and request_limits->'evaluation' = v_scope;
  get diagnostics v_updated = row_count;
  if v_updated <> 3 then raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH'; end if;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then
  raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED';
end;
$$;
