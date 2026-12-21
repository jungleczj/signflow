-- source: supabase/schemas/66_cleanup_budget_evaluation.sql
-- OUR DESIGN: remove only the explicitly configured member's evaluation expiry.
-- Preserve original startsAt, paid request consumption and pending model status.
-- No configuration is executed by this migration; the database owner must opt in.
create or replace function private.cleanup_evaluation_allowed(p_route text,p_organization_id bigint,p_actor_user_id uuid,p_created_at timestamptz,p_started_at timestamptz default null,p_recovery boolean default false)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_start timestamptz; v_end timestamptz; v_review timestamptz; v_max integer; v_count bigint;
begin
  select * into v_registry from private.ai_model_registry where route_key = p_route;
  if not found or v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then return false; end if;
  v_scope := v_registry.request_limits->'evaluation';
  if jsonb_typeof(v_scope) is distinct from 'object'
    or (v_scope->>'organizationId') is distinct from p_organization_id::text
    or (v_scope->>'actorUserId') is distinct from p_actor_user_id::text then return false; end if;
  v_start := (v_scope->>'startsAt')::timestamptz; v_max := (v_scope->>'maxRequests')::integer;
  if v_start is null or v_max is null or v_max not between 1 and 5 or now() < v_start
    or p_created_at is null or p_created_at < v_start or p_created_at > now()
    or (p_started_at is not null and p_started_at is distinct from v_start) then return false; end if;
  if v_scope->>'mode' = 'BUDGET_BOUNDED' then
    -- A missing expiry is not opt-in. Price review gates new paid claims, while
    -- recovery still marks expired leases MANUAL_REVIEW without a provider call.
    v_review := (v_scope->>'priceReviewAt')::timestamptz;
    if (v_scope->'expiresAt') is distinct from 'null'::jsonb or v_max <> 5
      or v_review is null or v_review <> timestamptz '2027-01-01T00:00:00Z'
      or v_review <= v_start or (not p_recovery and now() >= v_review)
      or p_route not in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
      or v_registry.unit_cost_micros is distinct from (case p_route when 'image.cleanup.detect' then 900000 else 50000 end)
      or (v_registry.request_limits->'max_cost_micros') is distinct from to_jsonb(case p_route when 'image.cleanup.detect' then 900000 else 50000 end)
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
  else
    -- Legacy bounded scopes retain the prior 24-hour rules unchanged. Unknown
    -- explicit modes fail closed rather than being treated as legacy consent.
    if v_scope ? 'mode' then return false; end if;
    v_end := (v_scope->>'expiresAt')::timestamptz;
    if v_end is null or v_end <= v_start or v_end - v_start > interval '24 hours'
      or (not p_recovery and now() >= v_end) then return false; end if;
  end if;
  if not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = p_organization_id and member.user_id = p_actor_user_id and member.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then return false; end if;
  if p_recovery then return true; end if;
  -- Count every started attempt, including failures, cancellations and ambiguous
  -- leases. The unchanged claim function locks each route before this count.
  -- Fixed route caps imply cumulative reservation <= 5*.90 + 5*.05 + 5*.05 = $5.
  select count(*) into v_count from signage.cleanup_session_jobs as job
    where job.organization_id = p_organization_id and job.actor_user_id = p_actor_user_id and job.created_at >= v_start and job.started_at is not null
      and job.operation = case p_route when 'image.cleanup.detect' then 'DETECT' when 'image.cleanup.generate' then 'GENERATE' when 'image.cleanup.refine' then 'REFINE' else '' end;
  return v_count < v_max;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then return false;
end;
$$;
revoke all on function private.cleanup_evaluation_allowed(text,bigint,uuid,timestamptz,timestamptz,boolean) from public,anon,authenticated,service_role;

-- Owner-only conversion of the SAME scope; not a new authorization window.
create function private.configure_cleanup_user_evaluation_without_expiry(p_organization_id bigint,p_actor_user_id uuid)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare v_registry private.ai_model_registry%rowtype; v_scope jsonb; v_previous jsonb; v_start timestamptz; v_end timestamptz; v_limits jsonb; v_cost integer; v_seen integer := 0; v_updated integer;
begin
  if now() >= timestamptz '2027-01-01T00:00:00Z' then raise exception 'CLEANUP_EVALUATION_PRICE_REVIEW_REQUIRED'; end if;
  if not exists (select 1 from app.organization_members as member join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = p_organization_id and member.user_id = p_actor_user_id and member.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor') and organization.status = 'active') then raise exception 'CLEANUP_EVALUATION_MEMBER_REQUIRED'; end if;
  for v_registry in select * from private.ai_model_registry
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine') order by route_key for update loop
    v_seen := v_seen + 1;
    if v_registry.status <> 'PENDING_EVALUATION' or v_registry.evaluated_at is not null then raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
    if v_seen = 1 then
      v_scope := v_registry.request_limits->'evaluation';
      if jsonb_typeof(v_scope) is distinct from 'object'
        or (v_scope->>'organizationId') is distinct from p_organization_id::text
        or (v_scope->>'actorUserId') is distinct from p_actor_user_id::text
        or (v_scope->'maxRequests') is distinct from '5'::jsonb then raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      v_start := (v_scope->>'startsAt')::timestamptz;
      if v_start is null or v_start > now() then raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      if v_scope->>'mode' = 'BUDGET_BOUNDED' then
        if (v_scope->'expiresAt') is distinct from 'null'::jsonb
          or (v_scope->>'priceReviewAt') is distinct from '2027-01-01T00:00:00.000Z' then raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      else
        v_end := (v_scope->>'expiresAt')::timestamptz;
        if v_scope ? 'mode' or v_end is null or v_end <= v_start or v_end - v_start > interval '24 hours' then raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED'; end if;
      end if;
    elsif (v_registry.request_limits->'evaluation') is distinct from v_scope then
      raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH';
    end if;
    v_cost := case v_registry.route_key when 'image.cleanup.detect' then 900000 else 50000 end;
    v_limits := jsonb_build_object('max_input_bytes',12582912,'max_output_bytes',12582912,'max_pixels',4000000,'timeout_ms',60000,
      'endpoint',case when v_registry.route_key = 'image.cleanup.detect' then 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent' else 'https://api.bfl.ai/v1/flux-pro-1.0-fill' end,
      'max_cost_micros',v_cost,'cost_is_upper_bound',true) || case when v_registry.route_key = 'image.cleanup.detect' then jsonb_build_object(
        'max_output_tokens',4096,'temperature',0,'input_price_micros_per_million',750000,'output_price_micros_per_million',3750000)
      else jsonb_build_object('steps',50,'guidance',30,'safety_tolerance',2,'max_poll_attempts',60,'poll_interval_ms',2000) end;
    if (v_registry.request_limits - 'evaluation') is distinct from v_limits or v_registry.unit_cost_micros is distinct from v_cost
      or (v_registry.route_key = 'image.cleanup.detect' and (v_registry.provider <> 'GOOGLE' or v_registry.model_id <> 'gemini-3.8-flash' or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'))
      or (v_registry.route_key <> 'image.cleanup.detect' and (v_registry.provider <> 'BLACK_FOREST_LABS' or v_registry.model_id <> 'flux-pro-1.0-fill'
        or v_registry.purpose <> (case v_registry.route_key when 'image.cleanup.generate' then 'SIGN_REMOVAL' else 'SIGN_REMOVAL_REFINEMENT' end))) then raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  end loop;
  if v_seen <> 3 then raise exception 'CLEANUP_EVALUATION_PROFILE_REVIEW_REQUIRED'; end if;
  v_previous := v_scope;
  v_scope := v_scope || jsonb_build_object('expiresAt',null,'mode','BUDGET_BOUNDED','priceReviewAt','2027-01-01T00:00:00.000Z');
  if v_scope = v_previous then return v_scope; end if;
  update private.ai_model_registry set request_limits = jsonb_set(request_limits,'{evaluation}',v_scope,false),updated_at = now()
    where route_key in ('image.cleanup.detect','image.cleanup.generate','image.cleanup.refine')
      and status = 'PENDING_EVALUATION' and evaluated_at is null and request_limits->'evaluation' = v_previous;
  get diagnostics v_updated = row_count;
  if v_updated <> 3 then raise exception 'CLEANUP_EVALUATION_SCOPE_MISMATCH'; end if;
  return v_scope;
exception when invalid_text_representation or datetime_field_overflow or numeric_value_out_of_range then
  raise exception 'CLEANUP_EVALUATION_EXISTING_SCOPE_REQUIRED';
end;
$$;
revoke all on function private.configure_cleanup_user_evaluation_without_expiry(bigint,uuid) from public,anon,authenticated,service_role;
