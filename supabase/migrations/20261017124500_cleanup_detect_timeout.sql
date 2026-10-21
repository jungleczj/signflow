-- source: supabase/schemas/72_cleanup_detect_timeout.sql
-- OUR DESIGN: Gemini detection exceeded the 60-second provider deadline on
-- job 19. Extend only this pending owner-evaluation route to three minutes.
-- Existing job snapshots, the shared US$6 cap, and other routes stay intact.
do $$
declare
  v_registry private.ai_model_registry%rowtype;
  v_scope jsonb;
  v_organization bigint;
  v_actor uuid;
  v_updated integer;
begin
  select * into v_registry from private.ai_model_registry
    where route_key = 'image.cleanup.detect' for update;
  if not found or v_registry.provider <> 'GOOGLE'
    or v_registry.model_id <> 'gemini-3.8-flash'
    or v_registry.purpose <> 'SIGN_COMPONENT_DETECTION'
    or v_registry.status <> 'PENDING_EVALUATION'
    or v_registry.evaluated_at is not null
    or v_registry.unit_cost_micros is distinct from 900000
    or (v_registry.request_limits->'max_cost_micros') is distinct from '900000'::jsonb
    or (v_registry.request_limits->>'endpoint') is distinct from
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent'
    or (v_registry.request_limits->'timeout_ms') not in ('60000'::jsonb,'180000'::jsonb)
  then raise exception 'CLEANUP_DETECT_TIMEOUT_PROFILE_REVIEW_REQUIRED'; end if;

  v_scope := v_registry.request_limits->'evaluation';
  if jsonb_typeof(v_scope) is distinct from 'object'
    or v_scope->>'mode' is distinct from 'COST_CAPPED'
    or (v_scope->'budgetMicros') is distinct from '6000000'::jsonb
    or (v_scope->'expiresAt') is distinct from 'null'::jsonb
    or v_scope->>'budgetStartsAt' is distinct from '2026-10-13T07:00:00.000Z'
    or v_scope->>'startsAt' is distinct from '2026-10-12T10:27:29.588Z'
  then raise exception 'CLEANUP_DETECT_TIMEOUT_SCOPE_REVIEW_REQUIRED'; end if;
  v_organization := (v_scope->>'organizationId')::bigint;
  v_actor := (v_scope->>'actorUserId')::uuid;
  if v_organization is null or v_actor is null or not exists (
    select 1 from app.organization_members as member
      join app.organizations as organization on organization.id = member.organization_id
    where member.organization_id = v_organization and member.user_id = v_actor
      and member.status = 'active' and organization.status = 'active'
      and member.role in ('owner','admin','sales','estimator','designer','surveyor')
  ) then raise exception 'CLEANUP_DETECT_TIMEOUT_MEMBER_REQUIRED'; end if;

  if (v_registry.request_limits->'timeout_ms') = '180000'::jsonb then return; end if;
  update private.ai_model_registry
    set request_limits = jsonb_set(request_limits,'{timeout_ms}','180000'::jsonb,false),
      updated_at = now()
    where route_key = 'image.cleanup.detect'
      and request_limits->'timeout_ms' = '60000'::jsonb
      and request_limits->'evaluation' = v_scope;
  get diagnostics v_updated = row_count;
  if v_updated <> 1 then raise exception 'CLEANUP_DETECT_TIMEOUT_PROFILE_REVIEW_REQUIRED'; end if;
end;
$$;
